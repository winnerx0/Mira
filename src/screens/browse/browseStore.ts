import { browseAniList } from '../../data/trackers/aniListCatalog';
import { create } from 'zustand';

import type { MangaDexClient } from '../../data/network/mangadex/mangaDexClient';
import {
  mapMangaDtoToSummary,
  type MangaSummary,
} from '../../data/network/mangadex/mappers';

export type BrowseMode = 'popular' | 'recent' | 'search' | 'anilist';

export interface BrowseState {
  readonly mode: BrowseMode;
  readonly query: string;
  readonly results: readonly MangaSummary[];
  readonly isLoading: boolean;
  readonly error: string | null;
  setQuery(query: string): void;
  setMode(mode: BrowseMode): void;
  load(
    client: MangaDexClient,
    mode?: BrowseMode,
    query?: string,
  ): Promise<void>;
  clearError(): void;
}

export function createBrowseStore() {
  let active: AbortController | undefined;
  return create<BrowseState>((set, get) => ({
    mode: 'popular',
    query: '',
    results: [],
    isLoading: false,
    error: null,

    setQuery: query => set({ query }),
    setMode: mode => set({ mode }),
    clearError: () => set({ error: null }),

    async load(client, overrideMode, overrideQuery) {
      const mode = overrideMode ?? get().mode;
      const query = (overrideQuery ?? get().query).trim();
      active?.abort();
      const job = new AbortController();
      active = job;
      set({ mode, query, isLoading: true, error: null, results: [] });
      if (mode === 'anilist') {
        try {
          const results = await browseAniList(query, job.signal);
          if (!job.signal.aborted) set({ results, isLoading: false });
        } catch {
          if (!job.signal.aborted)
            set({ error: 'anilist_error', isLoading: false });
        }
        return;
      }

      const result =
        mode === 'popular'
          ? await client.popularNewReleases({
              contentRating: ['safe', 'suggestive'],
            })
          : mode === 'recent'
          ? await client.recentlyAdded({
              contentRating: ['safe', 'suggestive'],
            })
          : await client.searchManga({
              title: query || undefined,
              contentRating: ['safe', 'suggestive'],
            });

      if (job.signal.aborted) return;
      if (result.isErr()) {
        set({ isLoading: false, error: result.error.message });
        return;
      }

      set({
        isLoading: false,
        error: null,
        results: result.value.data.map(item => mapMangaDtoToSummary(item)),
      });
    },
  }));
}

export const useBrowseStore = createBrowseStore();
