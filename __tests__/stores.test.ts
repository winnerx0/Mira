import { browseAniList, dexLinkKey } from '../src/data/trackers/aniListCatalog';
import { refreshManga } from '../src/screens/manga/refreshManga';
import { useRecents } from '../src/screens/feed/recents';
import {
  loadMergedPages,
  mergedChapterLocation,
} from '../src/data/sources/merged/reader';
import {
  readLibraryCache,
  clearMangaCache,
  getMangaCacheSize,
} from '../src/screens/manga/libraryCache';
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

  test('opened manga reopens offline until the cache is cleared', async () => {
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

    await offline
      .getState()
      .loadManga(offlineClient, 'm-1', repository, undefined, storage);
    expect(offline.getState().manga?.title).toBe('Sample');
    expect(offline.getState().chapters.map(chapter => chapter.id)).toEqual([
      'ch-1',
    ]);
    expect(offline.getState().isFavorite).toBe(false);
    expect(getMangaCacheSize(storage)).toBeGreaterThan(0);
    await offline.getState().toggleFavorite(repository);
    await offline.getState().toggleFavorite(repository);
    expect(getMangaCacheSize(storage)).toBeGreaterThan(0);
    storage.setBoolean('chapter.read.ch-1', true);
    clearMangaCache(storage);
    expect(getMangaCacheSize(storage)).toBe(0);
    expect(storage.getBoolean('chapter.read.ch-1')).toBe(true);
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

test('pulling a manga replaces all cached pages and retains them if a later page fails', async () => {
  const repository = createMemoryMangaRepository();
  const storage = createMemoryKeyValueStore();
  const store = createMangaDetailStore();
  const original = makeFakeClient();
  const first = await original.viewChapters('m-1', ['en']);
  if (first.isErr()) throw first.error;
  const load = (client: MangaDexClient, refresh = true) =>
    store
      .getState()
      .loadManga(client, 'm-1', repository, undefined, storage, refresh);
  await load(original, false);
  await store.getState().toggleFavorite(repository);
  storage.setBoolean('chapter.read.ch-1', true);
  const updated = makeFakeClient({
    viewManga: async () =>
      ok({
        result: 'ok',
        data: {
          ...sampleMangaDto,
          attributes: {
            ...sampleMangaDto.attributes,
            title: { en: 'Updated' },
          },
        },
      }),
    viewChapters: async (_, __, options) => {
      const offset = options?.offset ?? 0;
      return ok({
        ...first.value,
        offset,
        limit: 1,
        total: 2,
        data: [{ ...first.value.data[0], id: offset === 0 ? 'ch-2' : 'ch-1' }],
      });
    },
  });
  const refreshing = load(updated);
  expect(store.getState().refreshing).toBe(true);
  expect(store.getState().manga?.title).toBe('Sample');
  await refreshing;
  expect(store.getState().readChapterIds).toEqual(['ch-1']);
  expect(store.getState().chapters.map(ch => ch.id)).toEqual(['ch-2', 'ch-1']);
  const saved = storage.getString('library.cache.m-1');
  expect(JSON.parse(saved!).manga.title).toBe('Updated');
  const favorites = await repository.getFavorites();
  expect(favorites._unsafeUnwrap()[0].title).toBe('Updated');
  await load(
    makeFakeClient({
      viewChapters: async (id, languages, options) =>
        options?.offset
          ? err(createAppError('network', 'Offline'))
          : updated.viewChapters(id, languages, options),
    }),
  );
  expect(store.getState().refreshFailed).toBe(true);
  expect(store.getState().refreshing).toBe(false);
  expect(storage.getString('library.cache.m-1')).toBe(saved);
});

test('library refresh includes hidden titles, continues after failures and skips nonfavorites', async () => {
  const mangaRepository = createMemoryMangaRepository();
  const keyValueStore = createMemoryKeyValueStore();
  const library = createLibraryStore();
  for (const id of ['offline', 'm-1', 'removed']) {
    await mangaRepository.insert({
      source: 1,
      title: id,
      url: '/title/' + id,
      favorite: id !== 'removed',
      dateAdded: 42,
    });
  }
  library.getState().setSearchQuery('offline');
  const requested: string[] = [];
  const mangaDexClient = makeFakeClient({
    viewManga: async id => {
      requested.push(id);
      return id === 'offline'
        ? err(createAppError('network', 'Offline'))
        : ok({ result: 'ok', data: sampleMangaDto });
    },
  });
  const services = {
    mangaRepository,
    keyValueStore,
    mangaDexClient,
    categoryRepository: createMemoryCategoryRepository(),
  };
  await Promise.all([
    library.getState().refreshLibrary(services),
    library.getState().refreshLibrary(services),
  ]);
  expect(requested).toEqual(['offline', 'm-1']);
  expect(library.getState().failedUpdates).toBe(1);
  expect(library.getState().refreshing).toBe(false);
  expect(library.getState().items[1]).toMatchObject({
    title: 'Sample',
    favorite: true,
    dateAdded: 42,
  });
  expect(keyValueStore.getString('library.cache.m-1')).toBeDefined();
});

describe('AniList and merged chapters', () => {
  const media = {
    id: 43,
    title: { english: 'Sky', romaji: 'Sora' },
    coverImage: { large: 'cover' },
    isAdult: false,
  };
  afterEach(() => {
    jest.restoreAllMocks();
    useRecents.setState({ updates: [], history: [] });
  });

  test('catalog keeps AniList identity and excludes adult entries', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          Page: { media: [media, { ...media, id: 44, isAdult: true }] },
        },
      }),
    } as Response);
    const rows = await browseAniList('Sky', new AbortController().signal);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: 'anilist-43',
      aniListId: 43,
      title: 'Sky',
      alternateTitles: ['Sora'],
      coverUrl: 'cover',
    });
  });

  test('a pending refresh from a replaced link cannot overwrite cached chapters', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: { Media: media } }),
    } as Response);
    const id = 'anilist-43';
    const storage = createMemoryKeyValueStore();
    const repo = createMemoryMangaRepository();
    let release!: () => void;
    const wait = new Promise<void>(resolve => {
      release = resolve;
    });
    const original = makeFakeClient();
    const client = makeFakeClient({
      viewChapters: async (series, langs) => {
        if (series === 'old') await wait;
        const result = await original.viewChapters(series, langs);
        return result.map(page => ({
          ...page,
          data: page.data.map(chapter => ({ ...chapter, id: series })),
        }));
      },
    });
    storage.setString(dexLinkKey(id), 'old');
    const first = refreshManga(client, id, repo, storage);
    storage.setString(dexLinkKey(id), 'new');
    const second = await refreshManga(client, id, repo, storage);
    release();
    await first;
    expect(readLibraryCache(storage, id)?.chapters[0].id).toBe('new');
    if (second.isErr() || second.value.chapters.isErr())
      throw Error('Refresh failed');
    const { manga, chapters } = second.value;
    const { addChapters, open } = useRecents.getState();
    addChapters(manga, chapters.value);
    open('new', id);
    addChapters({ ...manga, id: 'dex' }, chapters.value);
    expect(useRecents.getState().updates).toHaveLength(1);
    open('new', id);
    expect(useRecents.getState().history[0].mangaId).toBe(id);
    open('new', 'dex');
    expect(useRecents.getState().history[0].mangaId).toBe('dex');
  });

  test('merged page URLs resolve root and protocol relative images', async () => {
    const source = mergedChapterLocation('weebcentral:ABC');
    if (!source) throw Error('Missing source');
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: async () =>
        '<section><img src="/pages/1.jpg"><img src="//cdn.example.org/2.jpg"></section>',
    } as Response);
    expect(await loadMergedPages(source, new AbortController().signal)).toEqual(
      [source.base + '/pages/1.jpg', 'https://cdn.example.org/2.jpg'],
    );
  });
  test('Weeb Central page fragments support lazy images and srcset without a section', async () => {
    const source = mergedChapterLocation('weebcentral:ABC')!;
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: async () =>
        '<img data-src="/pages/1.jpg" src="data:image/png;base64,a"><img srcset="//cdn.example.org/2-small.jpg 320w, //cdn.example.org/2.jpg 960w">',
    } as Response);
    const { signal } = new AbortController();
    expect(await loadMergedPages(source, signal)).toEqual([
      source.base + '/pages/1.jpg',
      'https://cdn.example.org/2.jpg',
    ]);
    expect(fetch).toHaveBeenCalledWith(
      source.base + source.path + '/images?reading_style=long_strip',
      {
        signal,
        headers: { Referer: source.base + source.path, 'HX-Request': 'true' },
      },
    );
  });
});
