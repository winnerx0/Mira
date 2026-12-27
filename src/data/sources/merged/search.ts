import { MergeType, type MergeTypeId } from '../../../domain/models/enums';
import type { MangaDexClient } from '../../network/mangadex/mangaDexClient';
import { mapMangaDtoToSummary } from '../../network/mangadex/mappers';

export interface SourceMatch {
  readonly id: string;
  readonly title: string;
  readonly path?: string;
  readonly cover?: string;
}

function normalize(title: string) {
  return title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function titlesFromMarkup(html: string, pattern: RegExp) {
  if (/<title>[^<]*(?:access denied|just a moment|captcha)/i.test(html))
    throw new Error('Source unavailable');
  const entities: Record<string, string> = {
    amp: '&',
    quot: '"',
    apos: "'",
    lt: '<',
    gt: '>',
    nbsp: ' ',
  };
  return Array.from(html.matchAll(pattern), match =>
    match[1]
      .replace(/<[^>]*>/g, ' ')
      .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (raw, key: string) => {
        if (!key.startsWith('#')) return entities[key] ?? raw;
        const point =
          key[1] === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
        return point <= 0x10ffff ? String.fromCodePoint(point) : raw;
      })
      .trim(),
  );
}

async function fetchTitles(
  type: MergeTypeId,
  base: string,
  query: string,
  signal: AbortSignal,
): Promise<string[]> {
  const keyword = encodeURIComponent(query);
  async function request(
    path: string,
    body?: string,
    contentType = 'application/json',
  ) {
    const response = await fetch(base + path, {
      signal,
      method: body === undefined ? 'GET' : 'POST',
      body,
      headers:
        body === undefined
          ? {}
          : {
              'Content-Type': contentType,
              'X-Requested-With': 'XMLHttpRequest',
            },
    });
    if (!response.ok) throw new Error('Source search failed');
    return response;
  }
  const form = 'application/x-www-form-urlencoded';
  switch (type) {
    case MergeType.WeebCentral: {
      const response = await request('/search/simple', 'text=' + keyword, form);
      return titlesFromMarkup(
        await response.text(),
        /<div\b[^>]*class=["'][^"']*\bflex-1\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi,
      );
    }
    case MergeType.Toonily: {
      const fields = [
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
      ];
      const response = await request(
        '/wp-admin/admin-ajax.php',
        fields.join('&'),
        form,
      );
      return titlesFromMarkup(
        await response.text(),
        /<div\b[^>]*class=["'][^"']*post-title[^"']*["'][^>]*>[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/gi,
      );
    }
    case MergeType.MangaBall: {
      const response = await request(
        '/api/v1/title/search-advanced?page=1&limit=24&translated_language=en&keyword=' +
          keyword,
      );
      const result = (await response.json()) as { data: { name: string }[] };
      return result.data.map(row => row.name);
    }
    case MergeType.ProjectSuki: {
      const response = await request(
        '/api/book/search',
        JSON.stringify({ hash: null }),
      );
      const result = (await response.json()) as {
        data: Record<string, { value: string }>;
      };
      const term = normalize(query);
      return Object.values(result.data)
        .map(row => row.value)
        .filter(name => name && normalize(name).includes(term));
    }
    case MergeType.Atsumaru: {
      const response = await request(
        '/collections/manga/documents/search?query_by=title,englishTitle,otherNames,authors&page=1&per_page=40&include_fields=title,englishTitle,isAdult&q=' +
          keyword,
      );
      const result = (await response.json()) as {
        hits: {
          document: { title: string; englishTitle?: string; isAdult?: boolean };
        }[];
      };
      return result.hits.flatMap(({ document }) =>
        document.isAdult ? [] : [document.title, document.englishTitle || ''],
      );
    }
    case MergeType.Kagane: {
      const response = await request(
        '/api/v2/search/series?page=0&size=35',
        JSON.stringify({
          title: query,
          content_lang: ['en'],
          content_rating: ['Safe', 'Suggestive'],
        }),
      );
      const result = (await response.json()) as {
        content: { title: string }[];
      };
      return result.content.map(row => row.title);
    }
    case MergeType.Comix: {
      const response = await request(
        '/browse?sort=relevance%3Adesc&page=1&q=' + keyword,
      );
      const raw =
        /<script\b[^>]*\bid=["']initial-data["'][^>]*>([\s\S]*?)<\/script>/i.exec(
          await response.text(),
        )?.[1];
      if (!raw) throw new Error('Search results unavailable');
      const payload = JSON.parse(raw) as {
        queries: Record<string, { result?: { items?: { title: string }[] } }>;
      };
      const items = Object.values(payload.queries).find(entry =>
        Array.isArray(entry.result?.items),
      )?.result?.items;
      if (!items) throw new Error('Search results unavailable');
      return items.map(item => item.title);
    }
    default:
      throw new Error('Unknown search source');
  }
}

export async function searchPublicSource(
  type: MergeTypeId,
  base: string,
  query: string,
  client: MangaDexClient,
  signal: AbortSignal,
): Promise<SourceMatch[]> {
  const [titles, catalog] = await Promise.all([
    fetchTitles(type, base, query, signal),
    client.searchManga(
      { title: query, limit: 100, contentRating: ['safe', 'suggestive'] },
      signal,
    ),
  ]);
  if (catalog.isErr()) throw catalog.error;
  const names = new Set(titles.filter(Boolean).map(normalize).filter(Boolean));
  return catalog.value.data.flatMap(dto => {
    const { title, altTitles, contentRating } = dto.attributes;
    if (contentRating !== 'safe' && contentRating !== 'suggestive') return [];
    const matches = [title, ...(altTitles ?? [])].some(translations =>
      Object.values(translations).some(
        name => name && names.has(normalize(name)),
      ),
    );
    if (!matches) return [];
    const manga = mapMangaDtoToSummary(dto);
    return [{ id: manga.id, title: manga.title, cover: manga.coverUrl }];
  });
}
