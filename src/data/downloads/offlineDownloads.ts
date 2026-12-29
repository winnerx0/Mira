import type { KeyValueStore } from '../preferences/store';
import { useDownloadStore, type DownloadItem } from './downloadStore';

export type ChapterDownload = Pick<
  DownloadItem,
  'chapterId' | 'mangaId' | 'mangaTitle' | 'chapterTitle'
>;
export interface DownloadFolder {
  readonly uri: string;
  readonly name: string;
}

type SavedChapter = ChapterDownload & {
  folder: string;
  totalPages: number;
  external?: { folder: string; pages: readonly string[] };
};

interface DownloadFiles {
  root: string;
  mkdir(path: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  list(path: string): Promise<string[]>;
  remove(path: string): Promise<void>;
  download(url: string, path: string, referer?: string): Promise<void>;
  external?: {
    choose(): Promise<DownloadFolder | null>;
    mkdir(tree: string, name: string): Promise<string>;
    exists(uri: string): Promise<boolean>;
    remove(uri: string): Promise<void>;
    download(
      url: string,
      folder: string,
      index: number,
      referer?: string,
    ): Promise<string>;
  };
}

const manifestKey = 'downloads.completed';
const folderKey = 'downloads.folder';
const stagingKey = 'downloads.stagingFolder';

function isContentUri(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('content://');
}

function readDownloadFolder(
  storage: KeyValueStore,
): DownloadFolder | undefined {
  try {
    const value = JSON.parse(storage.getString(folderKey) ?? 'null');
    if (isContentUri(value?.uri) && typeof value.name === 'string')
      return value;
  } catch {
    // Use the app folder if the saved folder cannot be read.
  }
}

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
        entry.totalPages > 0 &&
        (entry.external === undefined ||
          (isContentUri(entry.external?.folder) &&
            Array.isArray(entry.external.pages) &&
            entry.external.pages.length === entry.totalPages &&
            entry.external.pages.every(isContentUri))),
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
  let selectedFolder = readDownloadFolder(storage);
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
    const pending = storage.getString(stagingKey);
    if (files.external && isContentUri(pending)) {
      if (
        !saved.some(chapter => chapter.external?.folder === pending) &&
        (await files.external.exists(pending))
      ) {
        await files.external.remove(pending);
      }
      storage.delete(stagingKey);
    }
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
        const destination = selectedFolder;
        const external = files.external;
        let externalFolder: string | undefined;
        const externalPages: string[] = [];
        let retries = 0;
        async function retry<T>(operation: () => Promise<T>): Promise<T> {
          try {
            return await operation();
          } catch (error) {
            if (retries === 3) throw error;
            const delay = 300 * 2 ** retries++;
            await new Promise<void>(resolve => setTimeout(resolve, delay));
            return retry(operation);
          }
        }
        store.getState().updateProgress(chapterId, 0);
        try {
          const { urls, referer } = await retry(async () => {
            const result = await resolvePages(chapterId);
            if (!result.urls?.length) throw new Error('Missing chapter pages');
            return { urls: result.urls, referer: result.referer };
          });
          if (destination && external) {
            externalFolder = await retry(() =>
              external.mkdir(destination.uri, folder),
            );
            storage.setString(stagingKey, externalFolder);
          } else {
            await retry(() => files.mkdir(folderPath(folder)));
          }
          store.getState().updateProgress(chapterId, 0, urls.length);
          for (const [index, url] of urls.entries()) {
            const target = externalFolder;
            if (target && external)
              externalPages.push(
                await retry(() =>
                  external.download(url, target, index, referer),
                ),
              );
            else
              await retry(() =>
                files.download(url, pagePath(folder, index), referer),
              );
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
              external: externalFolder
                ? { folder: externalFolder, pages: externalPages }
                : undefined,
            },
          ]);
          store.getState().markCompleted(chapterId);
        } catch {
          if (externalFolder && external)
            await external.remove(externalFolder).catch(() => {});
          else await removeFolder(folder).catch(() => {});
          store.getState().markError(chapterId, 'download_error');
        } finally {
          if (externalFolder) storage.delete(stagingKey);
        }
      }
    } finally {
      running = false;
    }
  }

  return {
    canChangeFolder: files.external !== undefined,
    folder: () => selectedFolder,
    async chooseFolder() {
      const folder = await files.external?.choose();
      if (folder) {
        storage.setString(folderKey, JSON.stringify(folder));
        selectedFolder = folder;
      }
      return selectedFolder;
    },
    resetFolder() {
      storage.delete(folderKey);
      selectedFolder = undefined;
    },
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
        const external = files.external;
        if (chapter.external) {
          if (
            external &&
            (
              await Promise.all(
                chapter.external.pages.map(uri => external.exists(uri)),
              )
            ).every(Boolean)
          )
            return chapter.external.pages;
          return;
        }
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
          if (entry.external) {
            if (!files.external)
              throw new Error('Download folder is unavailable');
            if (await files.external.exists(entry.external.folder))
              await files.external.remove(entry.external.folder);
          } else await removeFolder(entry.folder);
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
