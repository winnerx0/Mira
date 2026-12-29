import {
  createDownloadStore,
  type DownloadStatus,
} from '../src/data/downloads/downloadStore';
import { createOfflineDownloads } from '../src/data/downloads/offlineDownloads';
import { createMemoryKeyValueStore } from '../src/data/preferences/store';
import { createReaderStore } from '../src/reader/readerStore';

const chapter = {
  chapterId: 'ch',
  mangaId: 'manga',
  mangaTitle: 'Mira',
  chapterTitle: 'Chapter 1',
};

function setup() {
  const storage = createMemoryKeyValueStore();
  const entries = new Set<string>([
    '/private/downloads',
    '/private/downloads/chapter-interrupted',
  ]);
  const files = {
    root: '/private/downloads',
    mkdir: jest.fn(async (path: string) => {
      entries.add(path);
    }),
    exists: async (path: string) => entries.has(path),
    list: async (path: string) =>
      [...entries]
        .filter(entry => entry.startsWith(path + '/'))
        .map(entry => entry.slice(path.length + 1))
        .filter(entry => !entry.includes('/')),
    remove: jest.fn(async (path: string) => {
      for (const entry of entries) {
        if (entry === path || entry.startsWith(path + '/'))
          entries.delete(entry);
      }
    }),
    download: jest.fn(async (_url: string, path: string, _referer?: string) => {
      entries.add(path);
    }),
  };
  const queue = createDownloadStore();
  const load = jest.fn(async () => ({
    urls: ['https://cdn.example/1', 'https://cdn.example/2'],
    referer: 'https://example.org/',
  }));
  const downloads = createOfflineDownloads(storage, files, load, queue);
  const wait = (status: DownloadStatus) =>
    new Promise<void>(resolve => {
      const unsubscribe = queue.subscribe(state => {
        if (
          state.queue.find(item => item.chapterId === chapter.chapterId)
            ?.status === status
        ) {
          unsubscribe();
          resolve();
        }
      });
    });
  return { storage, entries, files, queue, load, downloads, wait };
}

test('persists complete chapters, opens locally without an At Home request, and deletes their files', async () => {
  const { storage, entries, files, load, downloads, wait } = setup();
  const complete = wait('completed');
  downloads.enqueue(chapter);
  downloads.enqueue(chapter);
  await complete;
  expect(load).toHaveBeenCalledTimes(1);
  expect(entries.has('/private/downloads/chapter-interrupted')).toBe(false);
  expect(
    files.download.mock.calls.map(([url, path, referer]) => [
      url,
      path.split('/').pop(),
      referer,
    ]),
  ).toEqual([
    ['https://cdn.example/1', '0', 'https://example.org/'],
    ['https://cdn.example/2', '1', 'https://example.org/'],
  ]);

  const restoredQueue = createDownloadStore();
  const restored = createOfflineDownloads(storage, files, load, restoredQueue);
  expect(restoredQueue.getState().queue[0]).toMatchObject({
    status: 'completed',
    downloadedPages: 2,
  });
  const client = { getAtHomeServer: jest.fn() };
  const preload = jest.fn();
  const reader = createReaderStore({}, preload);
  await reader
    .getState()
    .loadChapter(
      client,
      chapter.chapterId,
      chapter.chapterTitle,
      false,
      restored,
    );
  expect(client.getAtHomeServer).not.toHaveBeenCalled();
  expect(preload).not.toHaveBeenCalled();
  expect(reader.getState().items[0]).toMatchObject({
    page: {
      imageUrl: expect.stringMatching(/^file:\/\/\/private\/downloads\//),
    },
  });

  await restored.remove(chapter.chapterId);
  expect(await restored.pages(chapter.chapterId)).toBeUndefined();
  expect(restoredQueue.getState().queue).toEqual([]);
  expect([...entries]).toEqual(['/private/downloads']);
});

test('discards a partial download and allows the chapter to be retried', async () => {
  const { downloads, entries, files, queue, wait } = setup();
  for (let attempt = 0; attempt < 4; attempt++) {
    files.download.mockImplementationOnce(async (_url, path) => {
      entries.add(path);
      throw new Error('Connection lost');
    });
  }
  const failed = wait('error');
  downloads.enqueue(chapter);
  await failed;
  expect(files.download).toHaveBeenCalledTimes(4);
  expect(await downloads.pages(chapter.chapterId)).toBeUndefined();
  expect([...entries]).toEqual(['/private/downloads']);

  const complete = wait('completed');
  downloads.enqueue(chapter);
  await complete;
  expect(queue.getState().queue).toHaveLength(1);
  expect(await downloads.pages(chapter.chapterId)).toHaveLength(2);
});

test('the chosen folder persists and changing it leaves earlier downloads accessible', async () => {
  const { storage, files, load } = setup();
  const chosen = { uri: 'content://storage/tree/Manga', name: 'Manga' };
  const external = {
    choose: jest.fn(async () => chosen),
    mkdir: jest.fn(async (uri: string, name: string) => uri + '/' + name),
    exists: jest.fn(async () => true),
    remove: jest.fn(async () => {}),
    download: jest.fn(
      async (_url: string, folder: string, index: number) =>
        folder + '/' + index,
    ),
  };
  const queue = createDownloadStore();
  const shared = { ...files, external };
  const downloads = createOfflineDownloads(storage, shared, load, queue);
  expect(await downloads.chooseFolder()).toEqual(chosen);
  const complete = new Promise<void>(resolve => {
    const unsubscribe = queue.subscribe(state => {
      if (state.queue[0]?.status === 'completed') {
        unsubscribe();
        resolve();
      }
    });
  });
  external.download.mockRejectedValueOnce(new Error('Connection lost once'));
  downloads.enqueue(chapter);
  await complete;
  expect(external.download).toHaveBeenCalledTimes(3);
  const pages = await downloads.pages(chapter.chapterId);
  expect(pages).toEqual([
    expect.stringContaining(chosen.uri),
    expect.stringContaining(chosen.uri),
  ]);
  const restored = createOfflineDownloads(
    storage,
    shared,
    load,
    createDownloadStore(),
  );
  expect(restored.folder()).toEqual(chosen);
  restored.resetFolder();
  expect(restored.folder()).toBeUndefined();
  expect(await restored.pages(chapter.chapterId)).toEqual(pages);
  await restored.remove(chapter.chapterId);
  expect(external.remove).toHaveBeenCalledWith(pages?.[0].replace(/\/0$/, ''));
});
