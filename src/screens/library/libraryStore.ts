import { create } from 'zustand';
import type { ServiceContainer } from '../../core/di';
import { useRecents } from '../feed/recents';
import { refreshManga } from '../manga/refreshManga';

import type {
  CategoryRecord,
  CategoryRepository,
} from '../../data/database/repositories/categoryRepository';
import type {
  MangaRecord,
  MangaRepository,
} from '../../data/database/repositories/mangaRepository';

export type LibrarySortMode = 'title' | 'recent';

export interface LibraryState {
  readonly items: readonly MangaRecord[];
  readonly categories: readonly CategoryRecord[];
  readonly selectedCategoryId: number | null;
  readonly searchQuery: string;
  readonly sortMode: LibrarySortMode;
  readonly isLoading: boolean;
  readonly refreshing: boolean;
  readonly failedUpdates: number;
  refreshLibrary(
    services: Pick<
      ServiceContainer,
      | 'mangaRepository'
      | 'categoryRepository'
      | 'mangaDexClient'
      | 'keyValueStore'
    >,
  ): Promise<void>;
  readonly error: string | null;
  setSearchQuery(query: string): void;
  setSelectedCategoryId(categoryId: number | null): void;
  setSortMode(mode: LibrarySortMode): void;
  loadLibrary(
    mangaRepo: MangaRepository,
    categoryRepo: CategoryRepository,
  ): Promise<void>;
}

export function filterAndSortLibrary(
  items: readonly MangaRecord[],
  searchQuery: string,
  sortMode: LibrarySortMode,
  categoryId: number | null = null,
): readonly MangaRecord[] {
  const normalized = searchQuery.trim().toLowerCase();
  const filtered = items.filter(item => {
    if (categoryId !== null && !item.categoryIds?.includes(categoryId))
      return false;
    return (item.userTitle || item.title).toLowerCase().includes(normalized);
  });
  return filtered.sort((a, b) => {
    if (sortMode === 'recent') {
      return (b.dateAdded ?? 0) - (a.dateAdded ?? 0);
    }
    return (a.userTitle || a.title).localeCompare(b.userTitle || b.title);
  });
}

export function createLibraryStore() {
  let loadId = 0;
  return create<LibraryState>((set, get) => ({
    items: [],
    categories: [],
    selectedCategoryId: null,
    searchQuery: '',
    sortMode: 'title',
    isLoading: false,
    refreshing: false,
    failedUpdates: 0,
    error: null,

    setSearchQuery: searchQuery => set({ searchQuery }),
    setSelectedCategoryId: selectedCategoryId => set({ selectedCategoryId }),
    setSortMode: sortMode => set({ sortMode }),

    async refreshLibrary({
      mangaRepository,
      categoryRepository,
      mangaDexClient,
      keyValueStore,
    }) {
      if (get().refreshing) return;
      set({ refreshing: true, failedUpdates: 0, error: null });
      let failedUpdates = 0;
      try {
        const favorites = await mangaRepository.getFavorites();
        if (favorites.isErr()) {
          set({ error: favorites.error.message });
          return;
        }
        for (const item of favorites.value) {
          const id = item.url.replace('/title/', '');
          const result = await refreshManga(
            mangaDexClient,
            id,
            mangaRepository,
            keyValueStore,
          );
          if (result.isErr() || result.value.chapters.isErr()) {
            failedUpdates++;
            continue;
          }
          useRecents
            .getState()
            .addChapters(result.value.manga, result.value.chapters.value);
        }
        await get().loadLibrary(mangaRepository, categoryRepository);
      } finally {
        set({ refreshing: false, failedUpdates });
      }
    },

    async loadLibrary(mangaRepo, categoryRepo) {
      const current = ++loadId;
      set({ isLoading: true, error: null });
      const [favoritesRes, categoriesRes] = await Promise.all([
        mangaRepo.getFavorites(),
        categoryRepo.getAll(),
      ]);

      if (current !== loadId) return;
      if (favoritesRes.isErr()) {
        set({ isLoading: false, error: favoritesRes.error.message });
        return;
      }

      set({
        isLoading: false,
        error: null,
        items: favoritesRes.value,
        categories: categoriesRes.isOk() ? categoriesRes.value : [],
        selectedCategoryId:
          categoriesRes.isOk() &&
          categoriesRes.value.some(c => c.id === get().selectedCategoryId)
            ? get().selectedCategoryId
            : null,
      });
    },
  }));
}

export const useLibraryStore = createLibraryStore();
