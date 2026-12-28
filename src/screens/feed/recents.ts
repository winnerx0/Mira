import { create } from 'zustand';
import type { KeyValueStore } from '../../data/preferences/store';
import { recentsUpdatesCacheKey } from '../manga/libraryCache';
import type {
  ChapterSummary,
  MangaSummary,
} from '../../data/network/mangadex/mappers';

export interface Entry {
  readonly id: string;
  readonly mangaId: string;
  readonly cover: string;
  readonly series: string;
  readonly title: string;
  readonly time: number;
}
interface Recents {
  readonly updates: readonly Entry[];
  readonly history: readonly Entry[];
  addChapters: (
    manga: MangaSummary,
    chapters: readonly ChapterSummary[],
  ) => void;
  open: (id: string, mangaId?: string) => void;
}

export const useRecents = create<Recents>(set => ({
  updates: [],
  history: [],
  addChapters: (manga, chapters) =>
    set(state => {
      const entries = new Map<string, Entry>();
      for (const chapter of chapters) {
        entries.set(chapter.id, {
          id: chapter.id,
          mangaId: manga.id,
          series: manga.title,
          cover: manga.coverUrl,
          title: chapter.title,
          time: Date.parse(chapter.readableAt) || 0,
        });
      }
      return {
        updates: [
          ...entries.values(),
          ...state.updates.filter(
            e => e.mangaId !== manga.id && !entries.has(e.id),
          ),
        ]
          .sort((a, b) => b.time - a.time)
          .slice(0, 300),
      };
    }),
  open: (id, mangaId) =>
    set(state => {
      const matches = (entry: Entry) =>
        entry.id === id && (mangaId === undefined || entry.mangaId === mangaId);
      const entry = state.updates.find(matches) ?? state.history.find(matches);
      if (!entry) return state;
      return {
        history: [
          { ...entry, time: Date.now() },
          ...state.history.filter(e => e.id !== id),
        ].slice(0, 100),
      };
    }),
}));

const historyKey = 'recents.history';

function readEntries(
  storage: KeyValueStore,
  key: string,
  limit: number,
): Entry[] {
  const value = storage.getString(key);
  if (!value) return [];
  try {
    const entries: unknown = JSON.parse(value);
    if (!Array.isArray(entries)) return [];
    return entries
      .filter(
        (entry): entry is Entry =>
          entry &&
          typeof entry.id === 'string' &&
          typeof entry.mangaId === 'string' &&
          typeof entry.cover === 'string' &&
          typeof entry.series === 'string' &&
          typeof entry.title === 'string' &&
          typeof entry.time === 'number' &&
          Number.isFinite(entry.time),
      )
      .slice(0, limit);
  } catch {
    return [];
  }
}

export function persistRecents(storage: KeyValueStore) {
  useRecents.setState({
    updates: readEntries(storage, recentsUpdatesCacheKey, 300),
    history: readEntries(storage, historyKey, 100),
  });
  const save = (key: string, entries: readonly Entry[]) => {
    if (entries.length) storage.setString(key, JSON.stringify(entries));
    else storage.delete(key);
  };
  return useRecents.subscribe((current, previous) => {
    if (current.updates !== previous.updates)
      save(recentsUpdatesCacheKey, current.updates);
    if (current.history !== previous.history) save(historyKey, current.history);
  });
}

export function selectRecents(
  { history, updates }: Recents,
  tab: 'grouped' | 'all' | 'history' | 'updates',
  query: string,
) {
  const seen = new Set(history.map(e => e.id));
  const entries =
    tab === 'all' || tab === 'grouped'
      ? [...history, ...updates.filter(e => !seen.has(e.id))].sort(
          (a, b) => b.time - a.time,
        )
      : tab === 'history'
      ? history
      : updates;
  const term = query.trim().toLowerCase();
  const matches = entries.filter(e =>
    (e.series + ' ' + e.title).toLowerCase().includes(term),
  );
  if (tab !== 'grouped') return matches;
  const series = new Set<string>();
  return matches.filter(entry => {
    if (series.has(entry.mangaId)) return false;
    series.add(entry.mangaId);
    return true;
  });
}
