import { createMemoryKeyValueStore } from '../src/data/preferences/store';
import {
  clearMangaCache,
  getMangaCacheSize,
} from '../src/screens/manga/libraryCache';
import {
  persistRecents,
  selectRecents,
  useRecents,
} from '../src/screens/feed/recents';

test('Recents merges opened chapters, filters titles and groups by series', () => {
  const { addChapters, open } = useRecents.getState();
  const series = {
    id: 's',
    title: 'Moon',
    coverUrl: 'cover',
    url: '',
    description: '',
    status: '',
    authors: [],
    artists: [],
    contentRating: '',
  };
  const chapter = {
    id: '1',
    title: 'Dawn',
    url: '',
    chapter: '1',
    volume: '1',
    translatedLanguage: 'en',
    scanlator: '',
    uploader: '',
    pages: 2,
    readableAt: '2020-01-01',
    isUnavailable: false,
    externalUrl: null,
  };
  addChapters(series, [
    chapter,
    { ...chapter, id: '2', title: 'Dusk', readableAt: '2020-01-02' },
  ]);
  expect(useRecents.getState().history).toHaveLength(0);
  open('1');
  open('1');
  const state = useRecents.getState();
  expect(selectRecents(state, 'all', ' MOON ').map(e => e.id)).toEqual([
    '1',
    '2',
  ]);
  expect(selectRecents(state, 'grouped', '').map(e => e.id)).toEqual(['1']);
  expect(selectRecents(state, 'history', '')).toHaveLength(1);
  expect(selectRecents(state, 'updates', 'dusk').map(e => e.id)).toEqual(['2']);
});

test('recents restores updates and reading history while clearing only cached updates', () => {
  const storage = createMemoryKeyValueStore();
  const entry = {
    id: 'c',
    mangaId: 'm',
    cover: '',
    series: 'Moon',
    title: 'Dawn',
    time: 1,
  };
  const disconnect = persistRecents(storage);
  useRecents.setState({ updates: [entry] });
  useRecents.getState().open(entry.id);
  expect(getMangaCacheSize(storage)).toBeGreaterThan(0);
  disconnect();
  useRecents.setState({ updates: [], history: [] });
  const disconnectRestored = persistRecents(storage);
  expect(useRecents.getState().updates).toEqual([entry]);
  expect(useRecents.getState().history[0].id).toBe(entry.id);
  clearMangaCache(storage);
  disconnectRestored();
  const disconnectCleared = persistRecents(storage);
  expect(useRecents.getState().updates).toEqual([]);
  expect(useRecents.getState().history[0].id).toBe(entry.id);
  expect(getMangaCacheSize(storage)).toBe(0);
  disconnectCleared();
});
