import {
  fetchMergedChapters,
  parseMergedChapters,
  parseMergeMatches,
} from '../src/data/sources/merged/weebCentral';

afterEach(() => jest.restoreAllMocks());

test('source search keeps the series path and ignores off-site links', () => {
  expect(
    parseMergeMatches(`
      <a href="https://other.example/series/ABC/blue-sky"><div class="flex-1">Other</div></a>
      <a class="btn join-item" href="/series/ABC/blue-sky">
        <div class="flex-1">Blue &amp; Sky</div>
      </a>
    `),
  ).toEqual([{ path: '/series/ABC/blue-sky', title: 'Blue & Sky' }]);
});

test('loads the linked series full chapter list with stable chapter IDs', async () => {
  const html = `
    <a href="/chapters/XYZ"><span class="">Volume 2 - Chapter 7.5</span>
      <time datetime="2026-01-01T00:00:00Z"></time></a>
    <a href="/chapters/XYZ"><span>Chapter 7.5</span></a>
    <a href="https://other.example/chapters/unsafe"><span>Chapter 1</span></a>
  `;
  const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    text: async () => html,
  } as Response);
  const signal = new AbortController().signal;
  const chapters = await fetchMergedChapters(
    { path: '/series/ABC/blue-sky', title: 'Blue Sky' },
    signal,
  );
  expect(fetch).toHaveBeenCalledWith(
    'https://weebcentral.com/series/ABC/full-chapter-list',
    expect.objectContaining({ signal }),
  );
  expect(chapters).toEqual([
    expect.objectContaining({
      id: 'weebcentral:XYZ',
      chapter: '7.5',
      externalUrl: 'https://weebcentral.com/chapters/XYZ',
    }),
  ]);
});

test('rejects a challenge page instead of returning an empty chapter list', async () => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    text: async () => '<title>Attention Required! | Cloudflare</title>',
  } as Response);
  await expect(
    fetchMergedChapters(
      { path: '/series/ABC', title: 'Blue Sky' },
      new AbortController().signal,
    ),
  ).rejects.toThrow('Source unavailable');
});

test('retains volume and date for chapter labels', () => {
  const [chapter] = parseMergedChapters(`
    <a href="/chapters/XYZ"><span class="">Volume 2 - Chapter 7</span>
      <time datetime="2026-01-01T00:00:00Z"></time></a>
  `);
  expect(chapter).toMatchObject({
    volume: '2',
    chapter: '7',
    readableAt: '2026-01-01T00:00:00Z',
  });
});
