import type { KeyValueStore } from '../../data/preferences/store';
import type {
  ChapterSummary,
  MangaSummary,
} from '../../data/network/mangadex/mappers';

interface Entry {
  readonly manga: MangaSummary;
  readonly chapters: readonly ChapterSummary[];
}
export function readLibraryCache(
  storage: KeyValueStore | undefined,
  id: string,
): Entry | undefined {
  const raw = storage?.getString('library.cache.' + id);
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
) {
  storage?.setString(
    'library.cache.' + manga.id,
    JSON.stringify({ manga, chapters }),
  );
}
