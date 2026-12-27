import {
  chapterSources,
  previousChapters,
  quickReadChapter,
  selectChapters,
} from '../src/screens/manga/chapters';
import { mapChapterDtoToSummary } from '../src/data/network/mangadex/mappers';
import { createMemoryKeyValueStore } from '../src/data/preferences/store';
import { createMangaDetailStore } from '../src/screens/manga/mangaStore';

const chapters = ['3', '2', '1'].map(id =>
  mapChapterDtoToSummary({
    id,
    type: 'chapter',
    relationships: [
      {
        id: 'group',
        type: 'scanlation_group',
        attributes: { name: id === '2' ? 'North' : 'South' },
      },
    ],
    attributes: {
      chapter: id,
      volume: '1',
      title: '',
      translatedLanguage: 'en',
      publishAt: '2025-02-01',
      readableAt: '2025-02-01',
      pages: 7,
    },
  }),
);

test('chapter search combines group and read filters without changing reading order', () => {
  const read = new Set(['1']);
  expect(selectChapters(chapters, read, 'unread', ' nORth ', false)).toEqual([
    chapters[1],
  ]);
  expect(selectChapters(chapters, read, 'read', '', true)).toEqual([
    chapters[2],
  ]);
  expect(
    selectChapters(chapters, read, 'all', '', true).map(c => c.id),
  ).toEqual(['1', '2', '3']);
  expect(quickReadChapter(chapters, read)).toEqual({
    chapter: chapters[1],
    label: 'continue_reading',
  });
});
test('quick read handles new, finished and empty manga', () => {
  expect(quickReadChapter(chapters, new Set())?.chapter.id).toBe('1');
  expect(quickReadChapter(chapters, new Set(['1', '2', '3']))?.label).toBe(
    'read_again_label',
  );
  expect(quickReadChapter([], new Set())).toBeNull();
});

test('mark previous excludes the selected chapter and respects filters and sort', () => {
  const ascending = [...chapters].reverse();
  expect(previousChapters(chapters, '2', false)).toEqual([chapters[2]]);
  expect(previousChapters(ascending, '2', true)).toEqual([chapters[2]]);
  expect(previousChapters([chapters[0], chapters[2]], '3', false)).toEqual([
    chapters[2],
  ]);
  expect(previousChapters(chapters, 'missing', false)).toEqual([]);
  const storage = createMemoryKeyValueStore();
  const store = createMangaDetailStore();
  store.getState().setChaptersRead(['1', '2'], true, storage);
  store.getState().setChaptersRead(['1'], false, storage);
  expect(store.getState().readChapterIds).toEqual(['2']);
  expect(storage.getBoolean('chapter.read.1')).toBe(false);
  expect(storage.getBoolean('chapter.read.2')).toBe(true);
});

test('chapter sources preserve group names and handle cached chapters', () => {
  expect(
    chapterSources({ ...chapters[0], scanlatorNames: ['A, B', 'C'] }),
  ).toEqual(['A, B', 'C']);
  expect(
    chapterSources({
      ...chapters[0],
      scanlatorNames: undefined,
      scanlator: 'No Group',
      uploader: 'Sam',
    }),
  ).toEqual(['@Sam']);
});
