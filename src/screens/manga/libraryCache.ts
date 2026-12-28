import type { KeyValueStore } from '../../data/preferences/store';
import type {
  ChapterSummary,
  MangaSummary,
} from '../../data/network/mangadex/mappers';

const cachePrefix = 'library.cache.';
export const recentsUpdatesCacheKey = 'recents.updates';

function isCacheKey(key: string) {
  return key.startsWith(cachePrefix) || key === recentsUpdatesCacheKey;
}

interface Entry {
  readonly manga: MangaSummary;
  readonly chaptersIncomplete?: boolean;
  readonly chapters: readonly ChapterSummary[];
}
export function readLibraryCache(
  storage: KeyValueStore | undefined,
  id: string,
): Entry | undefined {
  const raw = storage?.getString(cachePrefix + id);
  if (!raw) return;
  try {
    const value = JSON.parse(raw) as Entry;
    if (value.manga?.id === id && Array.isArray(value.chapters)) return value;
  } catch {
    // A damaged cache can be refreshed on the next online visit.
  }
}
export function writeLibraryCache(
  storage: KeyValueStore | undefined,
  manga: MangaSummary,
  chapters: readonly ChapterSummary[],
  chaptersIncomplete = false,
) {
  storage?.setString(
    cachePrefix + manga.id,
    JSON.stringify({ manga, chapters, chaptersIncomplete }),
  );
}

export function getMangaCacheSize(storage: KeyValueStore): number {
  let bytes = 0;
  for (const key of storage.getAllKeys()) {
    if (!isCacheKey(key)) continue;
    for (const character of storage.getString(key) ?? '') {
      const code = character.codePointAt(0)!;
      bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    }
  }
  return bytes;
}

export function clearMangaCache(storage: KeyValueStore) {
  for (const key of storage.getAllKeys()) {
    if (isCacheKey(key)) storage.delete(key);
  }
}
