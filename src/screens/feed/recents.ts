import { create } from 'zustand';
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
