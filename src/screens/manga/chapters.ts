import type { ChapterSummary } from '../../data/network/mangadex/mappers';

export type ChapterFilter = 'all' | 'read' | 'unread';

export function chapterSources(chapter: ChapterSummary) {
  const names =
    chapter.scanlatorNames ??
    (chapter.scanlator === 'No Group' ? [] : chapter.scanlator.split(', '));
  if (!names.length) return chapter.uploader ? ['@' + chapter.uploader] : [];
  return names.map(name => (name === chapter.uploader ? '@' + name : name));
}

export function previousChapters(
  visible: readonly ChapterSummary[],
  id: string,
  ascending: boolean,
) {
  const index = visible.findIndex(chapter => chapter.id === id);
  if (index < 0) return [];
  return ascending ? visible.slice(0, index) : visible.slice(index + 1);
}

export function selectChapters(
  chapters: readonly ChapterSummary[],
  read: ReadonlySet<string>,
  filter: ChapterFilter,
  query: string,
  ascending: boolean,
) {
  const term = query.trim().toLowerCase();
  const result = chapters.filter(
    c =>
      (filter === 'all' || read.has(c.id) === (filter === 'read')) &&
      (!term ||
        [c.title, c.scanlator, c.uploader].some(value =>
          value.toLowerCase().includes(term),
        )),
  );
  return ascending ? result.reverse() : result;
}

// MangaDex returns chapters in descending volume and chapter order.
export function quickReadChapter(
  chapters: readonly ChapterSummary[],
  read: ReadonlySet<string>,
) {
  const oldestFirst = [...chapters].reverse().filter(c => !c.isUnavailable);
  const next = oldestFirst.find(c => !read.has(c.id));
  const chapter = next ?? oldestFirst[0];
  if (!chapter) return null;
  const label = !next
    ? 'read_again_label'
    : chapter === oldestFirst[0]
    ? 'start_reading'
    : 'continue_reading';
  return { chapter, label };
}
