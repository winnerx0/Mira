import {
  normalizePreloadAmount,
  READER_PRELOAD_PREFERENCE,
} from '../reader/preloadPolicy';
import { useReaderStore } from '../reader/readerStore';
import {
  initializeSchemaV46,
  openOpSqliteExecutor,
} from '../data/database/client';
import { createMangaRepository } from '../data/database/repositories/mangaRepository';
import { createCategoryRepository } from '../data/database/repositories/categoryRepository';
import {
  createKeychainStore,
  createMmkvStore,
} from '../data/preferences/store';
import { createOfflineDownloads } from '../data/downloads/offlineDownloads';
import { createNativeDownloadFiles } from '../data/downloads/nativeDownloadFiles';
import { createAtHomeClient } from '../data/network/mangadex/atHomeClient';
import { resolveChapterPages } from '../reader/chapterPages';
import { createServiceContainer } from './di';

export async function openServices() {
  const db = openOpSqliteExecutor();
  try {
    const schema = await initializeSchemaV46(db);
    if (schema.isErr()) throw schema.error;
    const keyValueStore = createMmkvStore();
    const mode = keyValueStore.getString('reader.mode');
    useReaderStore.getState().updateSettings({
      mode:
        mode === 'webtoon' || mode === 'rtl' || mode === 'vertical'
          ? mode
          : 'ltr',
      dataSaver: keyValueStore.getBoolean('reader.saver') ?? false,
      preloadPages: normalizePreloadAmount(
        keyValueStore.getNumber(READER_PRELOAD_PREFERENCE),
      ),
    });
    const atHomeClient = createAtHomeClient();
    const offlineDownloads = createOfflineDownloads(
      keyValueStore,
      createNativeDownloadFiles(),
      chapterId =>
        resolveChapterPages(
          atHomeClient,
          chapterId,
          useReaderStore.getState().settings.dataSaver,
        ),
    );
    return createServiceContainer({
      atHomeClient,
      offlineDownloads,
      keyValueStore,
      secureStore: createKeychainStore(),
      mangaRepository: createMangaRepository(db),
      categoryRepository: createCategoryRepository(db),
    });
  } catch (error) {
    db.close();
    throw error;
  }
}
