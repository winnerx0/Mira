import {
  loadMergeSource,
  readMergeSources,
  searchMergeSource,
  sourceKey,
} from '../src/data/sources/merged/mergeSources';
import { MergeType } from '../src/domain/models/enums';

afterEach(() => jest.restoreAllMocks());

test('preserves the old Weeb Central link and reads multiple independently linked series', () => {
  const weeb = { path: '/series/ABC/blue-sky', title: 'Blue Sky' };
  const kagane = {
    type: MergeType.Kagane,
    path: '/series/ABC',
    title: 'Blue Sky',
  };
  const legacy = JSON.stringify(weeb);
  const migrated = readMergeSources(undefined, legacy);
  expect(migrated).toEqual([{ ...weeb, type: MergeType.WeebCentral }]);
  const saved = readMergeSources(
    JSON.stringify([
      ...migrated,
      kagane,
      kagane,
      { ...kagane, path: '/series/DEF' },
      { ...kagane, path: '//untrusted.example/series/ABC' },
    ]),
    legacy,
  );
  expect(saved.map(sourceKey)).toEqual([
    '3:/series/ABC/blue-sky',
    '12:/series/ABC',
    '12:/series/DEF',
  ]);
  expect(readMergeSources('[]', legacy)).toEqual([]);
});

const comix = (items: object[]) =>
  '<script id="initial-data">' +
  JSON.stringify({ queries: { list: { result: { items } } } }) +
  '</script>';

const fixtures = [
  {
    type: MergeType.Toonily,
    search: '<a href="/webtoon/blue-sky/">Blue Sky</a>',
    chapters: '<a href="/webtoon/blue-sky/chapter-7/">Chapter 7</a>',
    path: '/webtoon/blue-sky/chapter-7',
  },
  {
    type: MergeType.MangaBall,
    search: { data: [{ id: 'M1', name: 'Blue Sky' }] },
    chapters: { data: [{ id: 'C7', name: 'New Dawn', lang: 'en', number: 7 }] },
    path: '/chapter-detail/C7',
  },
  {
    type: MergeType.ProjectSuki,
    search: { data: { M1: { value: 'Blue Sky' } } },
    chapters: '<tr><td><a href="/read/M1/C7/1">Chapter 7</a></td></tr>',
    path: '/read/M1/C7/1',
  },
  {
    type: MergeType.Atsumaru,
    search: { hits: [{ document: { id: 'M1', title: 'Blue Sky' } }] },
    chapters: { chapters: [{ id: 'C7', title: 'New Dawn', number: 7 }] },
    path: '/read/M1/C7',
  },
  {
    type: MergeType.Kagane,
    search: { content: [{ series_id: 'M1', title: 'Blue Sky' }] },
    chapters: {
      count: 1,
      fields: ['book_id', 'chapter_no'],
      books: [['C7', '7']],
    },
    path: '/series/M1/reader/C7',
  },
  {
    type: MergeType.Comix,
    search: comix([{ hid: 'M1', title: 'Blue Sky' }]),
    chapters: comix([{ id: 42, number: 7 }]),
    path: '/title/M1/42-chapter-7',
  },
];

function response(value: unknown) {
  return {
    ok: true,
    text: async () => value,
    json: async () => value,
  } as Response;
}

test.each(fixtures)(
  'source $type searches and loads its own chapters',
  async fixture => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(response(fixture.search))
      .mockResolvedValueOnce(response(fixture.chapters));
    const { signal } = new AbortController();
    const [source] = await searchMergeSource(fixture.type, 'Blue Sky', signal);
    expect(source).toMatchObject({ type: fixture.type, title: 'Blue Sky' });
    const chapters = await loadMergeSource(source, signal);
    expect(chapters).toEqual([
      expect.objectContaining({
        id: 'merge:' + fixture.type + ':' + fixture.path,
        chapter: '7',
        externalUrl: expect.stringContaining(fixture.path),
      }),
    ]);
  },
);
