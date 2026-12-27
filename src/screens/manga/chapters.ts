import type { ChapterSummary } from '../../data/network/mangadex/mappers';

export type ChapterFilter = 'all' | 'read' | 'unread';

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
