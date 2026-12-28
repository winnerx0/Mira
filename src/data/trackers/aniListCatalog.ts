import { aniListRequest } from './aniList';
import type { MangaSummary } from '../network/mangadex/mappers';

type Media = {
  id: number;
  isAdult: boolean;
  title: Record<string, string | null>;
  coverImage: { large: string | null; extraLarge: string | null };
  synonyms?: string[];
  description?: string | null;
  status?: string;
  startDate?: { year: number | null };
  genres?: string[];
  chapters?: number | null;
  staff?: { edges: { role: string; node: { name: { full: string } } }[] };
};
const fields =
  'id isAdult title{english romaji native} coverImage{large extraLarge}';
export function isAniList(id: string) {
  return /^anilist-[1-9]\d*$/.test(id);
}
export function dexLinkKey(id: string) {
  return 'manga.dexLink.' + id;
}
function summary(media: Media): MangaSummary {
  const id = 'anilist-' + media.id;
  const names = [
    ...Object.values(media.title),
    ...(media.synonyms ?? []),
  ].filter((value): value is string => !!value);
  const title =
    media.title.english ||
    media.title.romaji ||
    media.title.native ||
    String(media.id);
  const people = (role: RegExp) =>
    Array.from(
      new Set(
        media.staff?.edges
          .filter(edge => role.test(edge.role))
          .map(edge => edge.node.name.full)
          .filter(Boolean),
      ),
    );
  const statuses: Record<string, string> = {
    RELEASING: 'ongoing',
    FINISHED: 'completed',
    CANCELLED: 'cancelled',
    HIATUS: 'hiatus',
  };
  return {
    id,
    url: '/title/' + id,
    aniListId: media.id,
    title,
    alternateTitles: [...new Set(names.filter(name => name !== title))],
    coverUrl: media.coverImage.extraLarge || media.coverImage.large || '',
    description: (media.description ?? '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&amp;/g, '&')
      .trim(),
    year: media.startDate?.year,
    genres: media.genres,
    status: statuses[media.status ?? ''] ?? 'unknown',
    lastChapter: media.chapters ? String(media.chapters) : null,
    authors: people(/story|author/i),
    artists: people(/\bart\b|illustrat/i),
    contentRating: 'non-adult',
  };
}
export async function browseAniList(term: string, signal: AbortSignal) {
  const sort = term ? 'SEARCH_MATCH' : 'POPULARITY_DESC';
  const { Page } = await aniListRequest<{ Page: { media: Media[] } }>(
    `query($search:String){Page(page:1,perPage:40){media(type:MANGA,format_not:NOVEL,isAdult:false,search:$search,sort:[${sort}]){${fields}}}}`,
    term ? { search: term } : {},
    { signal },
  );
  return Page.media.filter(item => item.isAdult === false).map(summary);
}
export async function aniListSummary(id: string) {
  const numeric = Number(id.slice(8));
  const { Media } = await aniListRequest<{ Media: Media | null }>(
    `query($id:Int!){Media(id:$id,type:MANGA,format_not:NOVEL,isAdult:false){${fields} synonyms description(asHtml:false) status startDate{year} genres chapters staff(perPage:10){edges{role node{name{full}}}}}}`,
    { id: numeric },
  );
  if (!Media || Media.id !== numeric || Media.isAdult !== false)
    throw Error('AniList entry unavailable');
  return summary(Media);
}
