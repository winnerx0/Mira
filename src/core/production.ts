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
    return createServiceContainer({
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
