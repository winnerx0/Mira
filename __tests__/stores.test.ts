import { err, ok } from 'neverthrow';

import {
  createMemoryCategoryRepository,
  createMemoryMangaRepository,
} from '../src/core/di';
import { createMemoryKeyValueStore } from '../src/data/preferences/store';
import { createAppError } from '../src/core/result';
import type { MangaDexClient } from '../src/data/network/mangadex/mangaDexClient';
import { createBrowseStore } from '../src/screens/browse/browseStore';
import { createCategoryStore } from '../src/screens/category/categoryStore';
import {
  createLibraryStore,
  filterAndSortLibrary,
} from '../src/screens/library/libraryStore';
import { createMangaDetailStore } from '../src/screens/manga/mangaStore';

const sampleMangaDto = {
  id: 'm-1',
  type: 'manga',
  attributes: {
    title: { en: 'Sample' },
    description: { en: 'Description' },
    originalLanguage: 'ja',
    status: 'ongoing',
    contentRating: 'safe',
    tags: [],
  },
  relationships: [],
};

function makeFakeClient(
  overrides: Partial<MangaDexClient> = {},
): MangaDexClient {
  const emptyList = ok({
    limit: 20,
    offset: 0,
    total: 0,
    result: 'ok',
    data: [],
  });
  return {
    searchManga: async () =>
      ok({
        limit: 20,
        offset: 0,
        total: 1,
        result: 'ok',
        data: [sampleMangaDto],
      }),
    recentlyAdded: async () => emptyList,
    popularNewReleases: async () =>
      ok({
        limit: 20,
        offset: 0,
        total: 1,
        result: 'ok',
        data: [sampleMangaDto],
      }),
    viewManga: async () => ok({ result: 'ok', data: sampleMangaDto }),
    mangaStatistics: async () => ok({ result: 'ok', statistics: {} }),
    getAggregate: async () => ok({ result: 'ok', volumes: {} }),
    chapterStatistics: async () => ok({ result: 'ok', statistics: {} }),
    viewChapters: async () =>
      ok({
        limit: 500,
        offset: 0,
        total: 1,
        result: 'ok',
        data: [
          {
            id: 'ch-1',
            type: 'chapter',
            attributes: {
              chapter: '1',
              volume: '1',
              title: 'Pilot',
              translatedLanguage: 'en',
              publishAt: '2026-01-01',
              readableAt: '2026-01-01',
              pages: 10,
            },
            relationships: [],
          },
        ],
      }),
    latestChapters: async () =>
      ok({ limit: 100, offset: 0, total: 0, result: 'ok', data: [] }),
    viewArtwork: async () =>
      ok({ limit: 100, offset: 0, total: 0, result: 'ok', data: [] }),
    viewChapter: async () =>
      err(createAppError('http', 'unused', { statusCode: 404 })),
    randomManga: async () => ok({ result: 'ok', data: sampleMangaDto }),
    searchAuthor: async () =>
      ok({ limit: 100, offset: 0, total: 0, result: 'ok', data: [] }),
    authorByUuid: async () =>
      err(createAppError('http', 'unused', { statusCode: 404 })),
    searchGroup: async () =>
      ok({ limit: 100, offset: 0, total: 0, result: 'ok', data: [] }),
    scanlatorGroupByUuid: async () =>
      ok({ limit: 100, offset: 0, total: 0, result: 'ok', data: [] }),
    getSeasonalList: async () => ok({}),
    ...overrides,
  };
}

describe('Phase 2 Zustand controller stores', () => {
  test('browseStore loads popular results and handles errors', async () => {
    const store = createBrowseStore();
    await store.getState().load(makeFakeClient(), 'popular');
    expect(store.getState().results).toHaveLength(1);
    expect(store.getState().error).toBeNull();

    await store.getState().load(
      makeFakeClient({
        searchManga: async () => err(createAppError('network', 'Offline')),
      }),
      'search',
      'test',
    );
    expect(store.getState().error).toBe('Offline');
  });

  test('mangaDetailStore loads manga + chapters and toggles read/favorite', async () => {
    const store = createMangaDetailStore();
    const repository = createMemoryMangaRepository();
    await store.getState().loadManga(makeFakeClient(), 'm-1', repository);

    expect(store.getState().manga?.title).toBe('Sample');
    expect(store.getState().chapters).toHaveLength(1);

    await Promise.all([
      store.getState().toggleFavorite(repository),
      store.getState().toggleFavorite(repository),
    ]);
    expect((await repository.getFavorites())._unsafeUnwrap()).toHaveLength(1);
    const reopened = createMangaDetailStore();
    await reopened.getState().loadManga(makeFakeClient(), 'm-1', repository);
    expect(reopened.getState().isFavorite).toBe(true);
    await reopened.getState().toggleFavorite(repository);
    expect((await repository.getFavorites())._unsafeUnwrap()).toEqual([]);
    await reopened.getState().toggleFavorite(repository);
    expect((await repository.getFavorites())._unsafeUnwrap()[0].id).toBe(1);
    expect(store.getState().isFavorite).toBe(true);

    const storage = createMemoryKeyValueStore();
    store.getState().toggleChapterRead('ch-1', storage);
    await reopened
      .getState()
      .loadManga(makeFakeClient(), 'm-1', repository, undefined, storage);
    expect(reopened.getState().readChapterIds).toEqual(['ch-1']);
    store.getState().toggleChapterRead('ch-1', storage);
    await reopened
      .getState()
      .loadManga(makeFakeClient(), 'm-1', repository, undefined, storage);
    expect(reopened.getState().readChapterIds).toEqual([]);
    expect(store.getState().readChapterIds).toEqual([]);
  });

  test('saved manga details and chapters reopen offline until removed', async () => {
    const repository = createMemoryMangaRepository();
    const storage = createMemoryKeyValueStore();
    const online = createMangaDetailStore();
    const offline = createMangaDetailStore();
    const offlineClient = makeFakeClient({
      viewManga: async () => err(createAppError('network', 'Offline')),
      viewChapters: async () => err(createAppError('network', 'Offline')),
    });
    await online
      .getState()
      .loadManga(makeFakeClient(), 'm-1', repository, undefined, storage);
    await online.getState().toggleFavorite(repository, storage);
    await offline
      .getState()
      .loadManga(offlineClient, 'm-1', repository, undefined, storage);
    expect(offline.getState().manga?.title).toBe('Sample');
    expect(offline.getState().chapters.map(chapter => chapter.id)).toEqual([
      'ch-1',
    ]);
    await offline.getState().toggleFavorite(repository, storage);
    expect(storage.getString('library.cache.m-1')).toBeUndefined();
    await offline
      .getState()
      .loadManga(offlineClient, 'm-1', repository, undefined, storage);
    expect(offline.getState().manga).toBeNull();
    expect(offline.getState().error).toBe('Offline');
  });

  test('categoryStore adds, validates, and deletes categories', async () => {
    const repo = createMemoryCategoryRepository();
    const store = createCategoryStore();

    expect(await store.getState().addCategory(repo, '   ')).toBe(false);
    expect(await store.getState().addCategory(repo, 'Favorites')).toBe(true);
    expect(store.getState().categories).toHaveLength(1);

    const id = store.getState().categories[0].id;
    await store.getState().deleteCategory(repo, id);
    expect(store.getState().categories).toHaveLength(0);
  });

  test('libraryStore loads favorites and filterAndSortLibrary orders items', async () => {
    const mangaRepo = createMemoryMangaRepository();
    const categoryRepo = createMemoryCategoryRepository();
    await mangaRepo.insert({
      source: 1,
      url: '/title/b',
      title: 'Beta',
      favorite: true,
      dateAdded: 200,
    });
    await mangaRepo.insert({
      source: 1,
      url: '/title/a',
      title: 'Alpha',
      favorite: true,
      dateAdded: 100,
    });
    await mangaRepo.insert({
      source: 1,
      url: '/title/c',
      title: 'Hidden',
      favorite: false,
      dateAdded: 300,
    });

    const store = createLibraryStore();
    await store.getState().loadLibrary(mangaRepo, categoryRepo);
    expect(store.getState().items).toHaveLength(2);

    const categorized = store
      .getState()
      .items.map((item, index) => ({ ...item, categoryIds: [index, 42] }));
    expect(filterAndSortLibrary(categorized, '', 'title', 0)).toEqual([
      categorized[0],
    ]);
    expect(filterAndSortLibrary(categorized, '', 'title', 42)).toHaveLength(
      categorized.length,
    );
    const byTitle = filterAndSortLibrary(store.getState().items, '', 'title');
    expect(byTitle.map(i => i.title)).toEqual(['Alpha', 'Beta']);

    const byRecent = filterAndSortLibrary(store.getState().items, '', 'recent');
    expect(byRecent.map(i => i.title)).toEqual(['Beta', 'Alpha']);

    const searched = filterAndSortLibrary(
      store.getState().items,
      'alp',
      'title',
    );
    expect(searched.map(i => i.title)).toEqual(['Alpha']);
  });
});
