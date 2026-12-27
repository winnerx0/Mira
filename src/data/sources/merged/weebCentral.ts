import type { ChapterSummary } from '../../network/mangadex/mappers';
import { MERGE_TYPES, MergeType } from '../../../domain/models/enums';

export const weebCentral = MERGE_TYPES[MergeType.WeebCentral];

export interface MergeMatch {
  readonly path: string;
  readonly title: string;
}

function plainText(markup: string) {
  return markup
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function sourcePath(url: string, section: 'series' | 'chapters') {
  if (url.startsWith(weebCentral.baseUrl + '/')) {
    url = url.slice(weebCentral.baseUrl.length);
  }
  const pattern =
    section === 'series'
      ? /^\/series\/[a-z\d]+(?:\/[a-z\d_-]+)?\/?$/i
      : /^\/chapters\/[a-z\d]+\/?$/i;
  return pattern.test(url) ? url.replace(/\/$/, '') : null;
}

async function fetchMarkup(path: string, signal: AbortSignal, body?: string) {
  const response = await fetch(weebCentral.baseUrl + path, {
    signal,
    method: body === undefined ? 'GET' : 'POST',
    body,
    headers:
      body === undefined
        ? undefined
        : { 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  if (!response.ok) throw new Error('Source request failed');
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

const anchors = /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

export function parseMergeMatches(html: string): MergeMatch[] {
  const matches = new Map<string, MergeMatch>();
  for (const [, href, markup] of html.matchAll(anchors)) {
    const path = sourcePath(href, 'series');
    const titleMarkup =
      /<div\b[^>]*class=["'][^"']*\bflex-1\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(
        markup,
      );
    const title = titleMarkup ? plainText(titleMarkup[1]) : '';
    if (path && title)
      matches.set(path.split('/').slice(0, 3).join('/'), { path, title });
  }
  return [...matches.values()];
}

export async function searchMergeMatches(query: string, signal: AbortSignal) {
  return parseMergeMatches(
    await fetchMarkup(
      '/search/simple',
      signal,
      'text=' + encodeURIComponent(query),
    ),
  );
}

export function parseMergedChapters(html: string): ChapterSummary[] {
  const chapters = new Map<string, ChapterSummary>();
  for (const [, href, markup] of html.matchAll(anchors)) {
    const path = sourcePath(href, 'chapters');
    const titleMarkup =
      /<span(?:\s+class=["']\s*["'])?\s*>([\s\S]*?)<\/span>/i.exec(markup);
    const title = titleMarkup ? plainText(titleMarkup[1]) : '';
    if (!path || !title) continue;
    const externalUrl = weebCentral.baseUrl + path;
    const id = 'weebcentral:' + path.split('/').pop();
    chapters.set(id, {
      id,
      url: path,
      title,
      chapter: /\bChapter\s+(\d+(?:\.\d+)?)/i.exec(title)?.[1] ?? '',
      volume: /\bVolume\s+(\d+(?:\.\d+)?)/i.exec(title)?.[1] ?? '',
      translatedLanguage: 'en',
      scanlator: weebCentral.scanlatorName,
      uploader: '',
      pages: 0,
      readableAt:
        /<time\b[^>]*datetime=["']([^"']+)["']/i.exec(markup)?.[1] ?? '',
      isUnavailable: false,
      externalUrl,
    });
  }
  return [...chapters.values()];
}

export async function fetchMergedChapters(
  match: MergeMatch,
  signal: AbortSignal,
) {
  const path = sourcePath(match.path, 'series');
  if (!path) throw new Error('Invalid source series');
  return parseMergedChapters(
    await fetchMarkup(
      path.split('/').slice(0, 3).join('/') + '/full-chapter-list',
      signal,
    ),
  );
}
