import { ok } from 'neverthrow';
import type { MangaDexClient } from '../src/data/network/mangadex/mangaDexClient';
import { searchPublicSource } from '../src/data/sources/merged/search';
import { MergeType } from '../src/domain/models/enums';

const fixtures = [
  [MergeType.Toonily, '<div class="post-title"><a>Blue Sky</a></div>'],
  [MergeType.WeebCentral, '<div class="flex-1">Blue Sky</div>'],
  [MergeType.MangaBall, { data: [{ name: 'Blue Sky' }] }],
  [MergeType.ProjectSuki, { data: { a: { value: 'Blue Sky' } } }],
  [
    MergeType.Comix,
    '<script id="initial-data">{"queries":{"browse":{"result":{"items":[{"title":"Blue Sky"}]}}}}</script>',
  ],
  [
    MergeType.Atsumaru,
    { hits: [{ document: { title: 'Blue Sky', isAdult: false } }] },
  ],
  [MergeType.Kagane, { content: [{ title: 'Blue Sky' }] }],
] as const;

afterEach(() => {
  jest.restoreAllMocks();
});

for (const [type, body] of fixtures) {
  test(`source ${type} matches alternate titles and excludes restricted or unrelated entries`, async () => {
    const request = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: async () => String(body),
      json: async () => body,
    } as Response);
    const data = ['safe', 'pornographic', 'safe'].map(
      (contentRating, index) => ({
        id: String(index),
        relationships: [],
        attributes: {
          contentRating,
          title: { en: 'Series ' + index },
          altTitles: [{ en: index === 2 ? 'Other' : 'Blue-Sky' }],
        },
      }),
    );
    const client = {
      searchManga: jest.fn().mockResolvedValue(ok({ data })),
    } as unknown as MangaDexClient;
    const signal = new AbortController().signal;
    const results = await searchPublicSource(
      type,
      'https://example.org',
      'blue',
      client,
      signal,
    );
    expect(request).toHaveBeenCalledWith(
      expect.stringMatching(/^https:\/\/example\.org\//),
      expect.objectContaining({ signal }),
    );
    expect(results.map(item => item.id)).toEqual(['0']);
  });
}
