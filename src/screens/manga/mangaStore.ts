import { readLibraryCache, writeLibraryCache } from './libraryCache';
import type { KeyValueStore } from '../../data/preferences/store';
import type { MangaRepository } from '../../data/database/repositories/mangaRepository';
import { mangaMetadata, refreshManga } from './refreshManga';
import { create } from 'zustand';

import type { MangaDexClient } from '../../data/network/mangadex/mangaDexClient';
import {
  type ChapterSummary,
  type MangaSummary,
} from '../../data/network/mangadex/mappers';

export interface MangaDetailState {
  readonly manga: MangaSummary | null;
  readonly chaptersFailed: boolean;
  readonly chapters: readonly ChapterSummary[];
  readonly readChapterIds: readonly string[];
  readonly saving: boolean;
  readonly saveError: string | null;
  readonly isFavorite: boolean;
  readonly isLoading: boolean;
  readonly refreshing: boolean;
  readonly refreshFailed: boolean;
  readonly error: string | null;
  loadManga(
    client: MangaDexClient,
    mangaId: string,
    repository: MangaRepository,
    languages?: readonly string[],
    storage?: KeyValueStore,
    refresh?: boolean,
  ): Promise<void>;
  toggleFavorite(repository: MangaRepository): Promise<void>;
  toggleChapterRead(chapterId: string, storage?: KeyValueStore): void;
  setChaptersRead(
    ids: readonly string[],
    read: boolean,
    storage?: KeyValueStore,
  ): void;
}

export function createMangaDetailStore() {
  let request = 0;
  return create<MangaDetailState>((set, get) => ({
    manga: null,
    chaptersFailed: false,
    chapters: [],
    readChapterIds: [],
    isFavorite: false,
    saving: false,
    saveError: null,
    isLoading: false,
    refreshing: false,
    refreshFailed: false,
    error: null,

    async loadManga(
      client,
      mangaId,
      repository,
      languages = ['en'],
      storage,
      refresh = false,
    ) {
      const keepVisible = refresh && get().manga?.id === mangaId;
      if (keepVisible && get().refreshing) return;
      const current = ++request;
      const read = (chapters: readonly ChapterSummary[]) =>
        storage
          ? chapters
              .filter(ch => storage.getBoolean('chapter.read.' + ch.id))
              .map(ch => ch.id)
          : get().readChapterIds;
      if (keepVisible) {
        set({ refreshing: true, refreshFailed: false });
      } else {
        set({
          isLoading: true,
          refreshing: false,
          refreshFailed: false,
          error: null,
          manga: null,
          chapters: [],
          saveError: null,
          isFavorite: false,
          chaptersFailed: false,
        });
        const local = await repository.getByUrl('/title/' + mangaId);
        if (current !== request) return;
        if (local.isErr()) {
          set({ isLoading: false, error: local.error.message });
          return;
        }
        const cached = readLibraryCache(storage, mangaId);
        set({ isFavorite: local.value?.favorite ?? false });
        if (cached)
          set({
            manga: cached.manga,
            chapters: cached.chapters,
            isLoading: false,
            chaptersFailed: cached.chaptersIncomplete ?? false,
            readChapterIds: read(cached.chapters),
          });
      }
      const result = await refreshManga(
        client,
        mangaId,
        repository,
        storage,
        languages,
      );
      if (current !== request) return;
      if (result.isErr()) {
        set({
          isLoading: false,
          refreshing: false,
          refreshFailed: keepVisible,
          error: get().manga ? null : result.error.message,
        });
        return;
      }
      const { manga, chapters } = result.value;
      if (chapters.isErr()) {
        if (!get().manga) {
          writeLibraryCache(storage, manga, [], true);
          set({ manga, chaptersFailed: true, readChapterIds: [] });
        }
        set({
          isLoading: false,
          refreshing: false,
          refreshFailed: keepVisible,
        });
        return;
      }
      set({
        manga,
        chapters: chapters.value,
        isLoading: false,
        refreshing: false,
        chaptersFailed: false,
        readChapterIds: read(chapters.value),
      });
    },

    async toggleFavorite(repository) {
      const { manga, saving } = get();
      if (!manga || saving) return;
      set({ saving: true, saveError: null });
      try {
        const existing = await repository.getByUrl(manga.url);
        if (existing.isErr()) {
          set({ saveError: existing.error.message });
          return;
        }
        const favorite = !existing.value?.favorite;
        const result = existing.value
          ? await repository.setFavorite(
              existing.value.id,
              favorite,
              favorite ? Date.now() : undefined,
            )
          : await repository.insert({
              source: 1,
              url: manga.url,
              ...mangaMetadata(manga),
              favorite: true,
              dateAdded: Date.now(),
              initialized: true,
            });
        if (get().manga?.id !== manga.id) return;
        if (result.isErr()) set({ saveError: result.error.message });
        else set({ isFavorite: favorite });
      } finally {
        set({ saving: false });
      }
    },

    toggleChapterRead: (chapterId, storage) => {
      get().setChaptersRead(
        [chapterId],
        !get().readChapterIds.includes(chapterId),
        storage,
      );
    },
    setChaptersRead(ids, read, storage) {
      const next = new Set(get().readChapterIds);
      for (const id of ids) {
        const key = 'chapter.read.' + id;
        if (storage && Boolean(storage.getBoolean(key)) !== read) {
          storage.setBoolean(key, read);
        }
        if (read) next.add(id);
        else next.delete(id);
      }
      set({ readChapterIds: [...next] });
    },
  }));
}

export const useMangaDetailStore = createMangaDetailStore();
