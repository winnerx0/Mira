import type { KeyValueStore } from '../preferences/store';
import { useDownloadStore, type DownloadItem } from './downloadStore';

export type ChapterDownload = Pick<
  DownloadItem,
  'chapterId' | 'mangaId' | 'mangaTitle' | 'chapterTitle'
>;
type SavedChapter = ChapterDownload & { folder: string; totalPages: number };

interface DownloadFiles {
  root: string;
  mkdir(path: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  list(path: string): Promise<string[]>;
  remove(path: string): Promise<void>;
  download(url: string, path: string, referer?: string): Promise<void>;
}

const manifestKey = 'downloads.completed';

function readManifest(storage: KeyValueStore): SavedChapter[] {
  try {
    const entries: unknown = JSON.parse(storage.getString(manifestKey) ?? '[]');
    if (!Array.isArray(entries)) return [];
    return entries.filter(
      (entry): entry is SavedChapter =>
        entry &&
        typeof entry.chapterId === 'string' &&
        typeof entry.mangaId === 'string' &&
        typeof entry.mangaTitle === 'string' &&
        typeof entry.chapterTitle === 'string' &&
        typeof entry.folder === 'string' &&
        /^[a-z0-9-]+$/.test(entry.folder) &&
        Number.isSafeInteger(entry.totalPages) &&
        entry.totalPages > 0,
    );
  } catch {
    return [];
  }
}

export function createOfflineDownloads(
  storage: KeyValueStore,
  files: DownloadFiles,
  resolvePages: (
    chapterId: string,
  ) => Promise<{ urls?: readonly string[]; referer?: string }>,
  store = useDownloadStore,
) {
  let saved = readManifest(storage);
  store.setState({
    queue: saved.map(entry => ({
      chapterId: entry.chapterId,
      mangaId: entry.mangaId,
      mangaTitle: entry.mangaTitle,
      chapterTitle: entry.chapterTitle,
      status: 'completed',
      totalPages: entry.totalPages,
      downloadedPages: entry.totalPages,
      error: null,
    })),
  });

  function save(entries: SavedChapter[]) {
    storage.setString(manifestKey, JSON.stringify(entries));
    saved = entries;
  }
  const folderPath = (folder: string) => files.root + '/' + folder;
  const pagePath = (folder: string, index: number) =>
    folderPath(folder) + '/' + index;
  let running = false;
  const removing = new Set<string>();

  async function removeFolder(folder: string) {
    const path = folderPath(folder);
    if (await files.exists(path)) await files.remove(path);
  }

  const recover = (async () => {
    if (!(await files.exists(files.root))) return;
    const complete = new Set(saved.map(chapter => chapter.folder));
    for (const folder of await files.list(files.root)) {
      if (/^chapter-[a-z0-9-]+$/.test(folder) && !complete.has(folder)) {
        await removeFolder(folder).catch(() => {});
      }
    }
  })().catch(() => {});

  async function drain() {
    if (running) return;
    running = true;
    try {
      await recover;
      for (
        let item = store
          .getState()
          .queue.find(entry => entry.status === 'queued');
        item;
        item = store.getState().queue.find(entry => entry.status === 'queued')
      ) {
        const { chapterId, mangaId, mangaTitle, chapterTitle } = item;
        const folder =
          'chapter-' +
          Date.now().toString(36) +
          '-' +
          Math.random().toString(36).slice(2);
        store.getState().updateProgress(chapterId, 0);
        try {
          const { urls, referer } = await resolvePages(chapterId);
          if (!urls?.length) throw new Error('Missing chapter pages');
          await files.mkdir(folderPath(folder));
          store.getState().updateProgress(chapterId, 0, urls.length);
          for (const [index, url] of urls.entries()) {
            await files.download(url, pagePath(folder, index), referer);
            store.getState().updateProgress(chapterId, index + 1);
          }
          save([
            ...saved,
            {
              chapterId,
              mangaId,
              mangaTitle,
              chapterTitle,
              totalPages: urls.length,
              folder,
            },
          ]);
          store.getState().markCompleted(chapterId);
        } catch {
          await removeFolder(folder).catch(() => {});
          store.getState().markError(chapterId, 'download_error');
        }
      }
    } finally {
      running = false;
    }
  }

  return {
    enqueue(chapter: ChapterDownload) {
      if (removing.has(chapter.chapterId)) return;
      const previous = store
        .getState()
        .queue.find(item => item.chapterId === chapter.chapterId);
      if (previous?.status === 'error')
        store.getState().remove(chapter.chapterId);
      store.getState().enqueue({ ...chapter, totalPages: 0 });
      drain();
    },
    async pages(chapterId: string) {
      const chapter = saved.find(entry => entry.chapterId === chapterId);
      if (!chapter || removing.has(chapterId)) return;
      const paths = Array.from({ length: chapter.totalPages }, (_, index) =>
        pagePath(chapter.folder, index),
      );
      try {
        if (
          (await Promise.all(paths.map(path => files.exists(path)))).every(
            Boolean,
          )
        )
          return paths.map(path => 'file://' + encodeURI(path));
      } catch {
        // Fall back to the online reader if a local file is unavailable.
      }
    },
    async remove(chapterId: string) {
      if (removing.has(chapterId)) return;
      const item = store
        .getState()
        .queue.find(entry => entry.chapterId === chapterId);
      if (item?.status === 'downloading') return;
      removing.add(chapterId);
      try {
        const entry = saved.find(chapter => chapter.chapterId === chapterId);
        if (entry) {
          await removeFolder(entry.folder);
          save(saved.filter(chapter => chapter.chapterId !== chapterId));
        }
        store.getState().remove(chapterId);
      } finally {
        removing.delete(chapterId);
      }
    },
  };
}

export type OfflineDownloads = ReturnType<typeof createOfflineDownloads>;
