import {
  quickReadChapter,
  selectChapters,
} from '../src/screens/manga/chapters';
import { mapChapterDtoToSummary } from '../src/data/network/mangadex/mappers';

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
