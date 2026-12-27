import { readLibraryCache, writeLibraryCache } from './libraryCache';
import type { KeyValueStore } from '../../data/preferences/store';
import type { MangaRepository } from '../../data/database/repositories/mangaRepository';
import { create } from 'zustand';

import type { MangaDexClient } from '../../data/network/mangadex/mangaDexClient';
import {
  mapChapterDtoToSummary,
  mapMangaDtoToSummary,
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
  readonly error: string | null;
  loadManga(
    client: MangaDexClient,
    mangaId: string,
    repository: MangaRepository,
    languages?: readonly string[],
    storage?: KeyValueStore,
  ): Promise<void>;
  toggleFavorite(
    repository: MangaRepository,
    storage?: KeyValueStore,
  ): Promise<void>;
  toggleChapterRead(chapterId: string, storage?: KeyValueStore): void;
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
    error: null,

    async loadManga(client, mangaId, repository, languages = ['en'], storage) {
      const current = ++request;
      set({
        isLoading: true,
        error: null,
        manga: null,
        chapters: [],
        saveError: null,
        isFavorite: false,
      });
      const local = await repository.getByUrl('/title/' + mangaId);
      if (current !== request) return;
      if (local.isErr()) {
        set({ isLoading: false, error: local.error.message });
        return;
      }
      const favorite = local.value?.favorite ?? false;
      const cached = favorite ? readLibraryCache(storage, mangaId) : undefined;
      const read = (chapters: readonly ChapterSummary[]) =>
        storage
          ? chapters
              .filter(ch => storage.getBoolean('chapter.read.' + ch.id))
              .map(ch => ch.id)
          : get().readChapterIds;
      if (cached)
        set({
          ...cached,
          isFavorite: true,
          isLoading: false,
          chaptersFailed: false,
          readChapterIds: read(cached.chapters),
        });
      const [mangaRes, chaptersRes] = await Promise.all([
        client.viewManga(mangaId),
        client.viewChapters(mangaId, languages, { includeUnavailable: false }),
      ]);
      if (current !== request) return;
      if (mangaRes.isErr()) {
        if (!cached) set({ isLoading: false, error: mangaRes.error.message });
        return;
      }
      const manga = mapMangaDtoToSummary(mangaRes.value.data, '512');
      const chapters = chaptersRes.isOk()
        ? chaptersRes.value.data.map(mapChapterDtoToSummary)
        : cached?.chapters ?? [];
      const isFavorite = cached ? get().isFavorite : favorite;
      if (isFavorite && chaptersRes.isOk())
        writeLibraryCache(storage, manga, chapters);
      set({
        manga,
        chapters,
        isFavorite,
        isLoading: false,
        error: null,
        chaptersFailed: chaptersRes.isErr() && !cached,
        readChapterIds: read(chapters),
      });
    },

    async toggleFavorite(repository, storage) {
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
              title: manga.title,
              author: manga.authors.join(', '),
              artist: manga.artists.join(', '),
              description: manga.description,
              thumbnailUrl: manga.coverUrl,
              favorite: true,
              dateAdded: Date.now(),
              initialized: true,
            });
        if (result.isOk()) {
          if (favorite)
            writeLibraryCache(
              storage,
              manga,
              get().manga?.id === manga.id ? get().chapters : [],
            );
          else storage?.delete('library.cache.' + manga.id);
        }
        if (get().manga?.id !== manga.id) return;
        if (result.isErr()) set({ saveError: result.error.message });
        else set({ isFavorite: favorite });
      } finally {
        set({ saving: false });
      }
    },

    toggleChapterRead: (chapterId, storage) => {
      const current = get().readChapterIds;
      const next = current.includes(chapterId)
        ? current.filter(id => id !== chapterId)
        : [...current, chapterId];
      storage?.setBoolean(
        'chapter.read.' + chapterId,
        next.includes(chapterId),
      );
      set({ readChapterIds: next });
    },
  }));
}

export const useMangaDetailStore = createMangaDetailStore();
