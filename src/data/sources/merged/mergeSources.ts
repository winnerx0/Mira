import {
  MERGE_TYPES,
  MergeType,
  type MergeTypeId,
} from '../../../domain/models/enums';
import type { ChapterSummary } from '../../network/mangadex/mappers';
import { MERGED_SOURCES } from './registry';
import {
  fetchMergedChapters as fetchWeebChapters,
  searchMergeMatches as searchWeeb,
  type MergeMatch,
} from './weebCentral';

export interface LinkedSource extends MergeMatch {
  readonly type: MergeTypeId;
}

export function sourceKey(source: LinkedSource) {
  return source.type + ':' + source.path;
}

export function isMergedChapter(chapter: ChapterSummary) {
  return (
    chapter.id.startsWith('merge:') || chapter.id.startsWith('weebcentral:')
  );
}

function localPath(base: string, url: string) {
  const path = url.startsWith(base + '/') ? url.slice(base.length) : url;
  return /^\/(?!\/)[\w%./-]+\/?$/.test(path) && !path.split('/').includes('..')
    ? path.replace(/\/$/, '')
    : null;
}

function idPart(value: string | number) {
  return encodeURIComponent(String(value));
}

type JsonRow = {
  id: string;
  name?: string;
  title?: string;
  number?: number;
  volume?: number;
  lang?: string;
  url?: string;
  created_at?: string;
};

type ComixItem = {
  id?: number;
  hid?: string;
  title?: string;
  name?: string;
  number?: number;
  url?: string;
};

async function request(
  base: string,
  path: string,
  signal: AbortSignal,
  body?: string,
  form = false,
) {
  const response = await fetch(base + path, {
    signal,
    method: body === undefined ? 'GET' : 'POST',
    body,
    headers:
      body === undefined
        ? undefined
        : {
            'Content-Type': form
              ? 'application/x-www-form-urlencoded'
              : 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
  });
  if (!response.ok) throw new Error('Source request failed');
  return response;
}

async function markup(response: Response) {
  const html = await response.text();
  if (
    /<title>[^<]*(?:access denied|attention required|just a moment|captcha)/i.test(
      html,
    )
  ) {
    throw new Error('Source unavailable');
  }
  return html;
}

function links(html: string, base: string, pattern: RegExp) {
  return Array.from(
    html.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi),
    ([, href, label]) => ({
      path: localPath(base, href),
      title: label
        .replace(/<[^>]*>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim(),
    }),
  ).flatMap(({ path, title }) =>
    path && title && pattern.test(path) ? [{ path, title }] : [],
  );
}

async function comixLists(response: Response) {
  const html = await markup(response);
  const raw =
    /<script\b[^>]*\bid=["']initial-data["'][^>]*>([\s\S]*?)<\/script>/i.exec(
      html,
    )?.[1];
  if (!raw) throw new Error('Source data unavailable');
  const data = JSON.parse(raw) as {
    queries: Record<string, { result?: { items?: ComixItem[] } }>;
  };
  return Object.values(data.queries).flatMap(
    query => query.result?.items ?? [],
  );
}

export async function searchMergeSource(
  type: MergeTypeId,
  term: string,
  signal: AbortSignal,
): Promise<LinkedSource[]> {
  const { baseUrl: base } = MERGE_TYPES[type];
  const keyword = encodeURIComponent(term);
  const get = (path: string) => request(base, path, signal);
  const post = (path: string, body: object) =>
    request(base, path, signal, JSON.stringify(body));
  let matches: MergeMatch[];
  switch (type) {
    case MergeType.WeebCentral:
      matches = await searchWeeb(term, signal);
      break;
    case MergeType.Toonily: {
      const body = [
        'action=madara_load_more',
        'page=0',
        'template=madara-core/content/content-search',
        'vars[paged]=1',
        'vars[template]=archive',
        'vars[sidebar]=right',
        'vars[post_type]=wp-manga',
        'vars[post_status]=publish',
        'vars[manga_archives_item_layout]=big_thumbnail',
        'vars[s]=' + keyword,
      ].join('&');
      const html = await markup(
        await request(base, '/wp-admin/admin-ajax.php', signal, body, true),
      );
      matches = links(html, base, /^\/webtoon\/[^/]+$/i);
      break;
    }
    case MergeType.MangaBall: {
      const data = (await (
        await get(
          '/api/v1/title/search-advanced?page=1&limit=24&translated_language=en&keyword=' +
            keyword,
        )
      ).json()) as { data: JsonRow[] };
      matches = data.data.flatMap(row =>
        row.id && row.name
          ? [{ path: '/' + idPart(row.id), title: row.name }]
          : [],
      );
      break;
    }
    case MergeType.ProjectSuki: {
      const data = (await (
        await post('/api/book/search', { hash: null })
      ).json()) as { data: Record<string, { value: string }> };
      const words = term.toLowerCase().split(/\s+/);
      matches = Object.entries(data.data).flatMap(([id, row]) =>
        row.value && words.every(word => row.value.toLowerCase().includes(word))
          ? [{ path: '/book/' + idPart(id), title: row.value }]
          : [],
      );
      break;
    }
    case MergeType.Atsumaru: {
      const data = (await (
        await get(
          '/collections/manga/documents/search?query_by=title,englishTitle,otherNames,authors&page=1&per_page=40&include_fields=id,title,englishTitle,isAdult&q=' +
            keyword,
        )
      ).json()) as {
        hits: {
          document: {
            id: string;
            title: string;
            englishTitle?: string;
            isAdult?: boolean;
          };
        }[];
      };
      matches = data.hits.flatMap(({ document }) =>
        document.id && document.title && !document.isAdult
          ? [
              {
                path: '/' + idPart(document.id),
                title: document.englishTitle || document.title,
              },
            ]
          : [],
      );
      break;
    }
    case MergeType.Kagane: {
      const data = (await (
        await post('/api/v2/search/series?page=0&size=35', {
          title: term,
          content_lang: ['en'],
          content_rating: ['Safe', 'Suggestive'],
        })
      ).json()) as { content: { series_id: string; title: string }[] };
      matches = data.content.flatMap(row =>
        row.series_id && row.title
          ? [
              {
                path: '/series/' + idPart(row.series_id),
                title: row.title,
              },
            ]
          : [],
      );
      break;
    }
    case MergeType.Comix: {
      const items = await comixLists(
        await get('/browse?sort=relevance%3Adesc&page=1&q=' + keyword),
      );
      matches = items.flatMap(item => {
        const path =
          (item.url && localPath(base, item.url)) ||
          (item.hid && '/title/' + idPart(item.hid));
        return path && path.startsWith('/title/') && item.title
          ? [{ path, title: item.title }]
          : [];
      });
      break;
    }
    default:
      throw new Error('Unsupported merge source');
  }
  return [
    ...new Map(matches.map(match => [match.path, { ...match, type }])).values(),
  ];
}

export async function loadMergeSource(
  source: LinkedSource,
  signal: AbortSignal,
): Promise<ChapterSummary[]> {
  const { type } = source;
  if (type === MergeType.WeebCentral) return fetchWeebChapters(source, signal);
  const { baseUrl: base, scanlatorName } = MERGE_TYPES[type];
  const path = localPath(base, source.path);
  if (!path) throw new Error('Invalid source series');
  const get = (endpoint: string) => request(base, endpoint, signal);
  const post = (endpoint: string, body?: object) =>
    request(base, endpoint, signal, body ? JSON.stringify(body) : '');
  const seriesId = path.slice(path.lastIndexOf('/') + 1);

  function chapter(
    href: string,
    title: string,
    number?: string | number,
    volume?: string | number,
    date = '',
  ): ChapterSummary {
    return {
      id: 'merge:' + type + ':' + href,
      url: href,
      title: title || 'Ch. ' + (number ?? ''),
      chapter: String(
        number ??
          /\b(?:chapter|ch\.?)\s*(\d+(?:\.\d+)?)/i.exec(title)?.[1] ??
          '',
      ),
      volume: String(volume ?? ''),
      translatedLanguage: 'en',
      scanlator: scanlatorName,
      uploader: '',
      pages: 0,
      readableAt: date,
      isUnavailable: false,
      externalUrl: base + href,
    };
  }

  switch (type) {
    case MergeType.Toonily: {
      const html = await markup(await post(path + '/ajax/chapters'));
      return links(html, base, /^\/webtoon\/[^/]+\/[^/]+$/i)
        .filter(link => link.path.startsWith(path + '/'))
        .map(link => chapter(link.path, link.title));
    }
    case MergeType.ProjectSuki:
      return links(
        await markup(await get(path)),
        base,
        /^\/read\/[^/]+\/[^/]+(?:\/[^/]+)?$/i,
      ).map(link => chapter(link.path, link.title));
    case MergeType.MangaBall: {
      const data = (await (
        await post('/api/v1/chapter/chapter-listing-by-title-id', {
          title_id: decodeURIComponent(seriesId),
        })
      ).json()) as { data: JsonRow[] };
      return data.data
        .filter(row => row.id && row.lang === 'en')
        .map(row =>
          chapter(
            '/chapter-detail/' + idPart(row.id),
            row.name ?? '',
            row.number,
            row.volume,
            row.created_at,
          ),
        );
    }
    case MergeType.Atsumaru: {
      const data = (await (
        await get('/api/manga/allChapters?mangaId=' + seriesId)
      ).json()) as { chapters: JsonRow[] };
      return data.chapters
        .filter(row => row.id)
        .map(row =>
          chapter(
            '/read/' + seriesId + '/' + idPart(row.id),
            row.title ?? '',
            row.number,
          ),
        );
    }
    case MergeType.Kagane: {
      const data = (await (
        await get('/api/v2' + path + '/books/index?fields=List')
      ).json()) as {
        count: number;
        fields: string[];
        books: (string | number | null)[][];
      };
      if (
        data.books.length !== data.count ||
        !data.fields.includes('book_id')
      ) {
        throw new Error('Incomplete chapter list');
      }
      const field = (row: (string | number | null)[], name: string) =>
        row[data.fields.indexOf(name)] ?? undefined;
      return data.books.flatMap(row => {
        const id = field(row, 'book_id');
        return id
          ? [
              chapter(
                path + '/reader/' + idPart(id),
                String(field(row, 'title') ?? ''),
                field(row, 'chapter_no') ?? field(row, 'sort_no'),
                field(row, 'volume_no'),
              ),
            ]
          : [];
      });
    }
    case MergeType.Comix: {
      const items = await comixLists(await get(path));
      const chapters = items.flatMap(row => {
        if (row.id === undefined || row.number === undefined) return [];
        const href = row.url && localPath(base, row.url);
        return [
          chapter(
            href && href.startsWith(path + '/')
              ? href
              : path + '/' + row.id + '-chapter-' + row.number,
            row.name ?? '',
            row.number,
          ),
        ];
      });
      if (!chapters.length) throw new Error('Source chapter list unavailable');
      return chapters;
    }
    default:
      throw new Error('Unsupported merge source');
  }
}

function parseStored(value: string | undefined): unknown {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function readMergeSources(
  value: string | undefined,
  legacy: string | undefined,
): LinkedSource[] {
  const data = parseStored(value);
  const original = parseStored(legacy);
  const entries = Array.isArray(data)
    ? data
    : original && typeof original === 'object'
    ? [{ ...original, type: MergeType.WeebCentral }]
    : [];
  const sources = new Map<string, LinkedSource>();
  for (const entry of entries) {
    const descriptor = MERGED_SOURCES.find(
      source => source.type === entry?.type,
    );
    if (
      !descriptor ||
      typeof entry.path !== 'string' ||
      typeof entry.title !== 'string' ||
      !localPath(descriptor.baseUrl, entry.path)
    )
      continue;
    sources.set(sourceKey(entry), {
      type: descriptor.type,
      path: entry.path,
      title: entry.title,
    });
  }
  return [...sources.values()];
}
