import { MergeType } from '../../../domain/models/enums';
import { MERGED_SOURCES } from './registry';

const paths: Record<number, RegExp> = {
  [MergeType.WeebCentral]: /^\/chapters\/[a-z0-9]+$/i,
  [MergeType.Toonily]: /^\/webtoon\/[\w%-]+\/[\w%.-]+$/,
  [MergeType.MangaBall]: /^\/chapter-detail\/[\w%-]+$/,
  [MergeType.ProjectSuki]: /^\/read\/[\w%-]+\/[\w%-]+(?:\/\d+)?$/,
  [MergeType.Atsumaru]: /^\/read\/[\w%-]+\/[\w%-]+$/,
  [MergeType.Comix]: /^\/title\/[\w%.-]+\/[\w%.-]+$/,
  [MergeType.Kagane]: /^\/series\/[\w%-]+\/reader\/[\w%-]+$/,
};

export function mergedChapterLocation(id: string) {
  const match = /^merge:(\d+):(\/.*)$/.exec(id);
  const legacy = /^weebcentral:([a-z0-9]+)$/i.exec(id);
  if (!legacy && !match) return;
  const type = legacy ? MergeType.WeebCentral : Number(match?.[1]);
  const path = legacy ? '/chapters/' + legacy[1] : match?.[2];
  const source = MERGED_SOURCES.find(item => item.type === type);
  if (
    !path ||
    !source ||
    !paths[type]?.test(path) ||
    /\/\.{1,2}(?:\/|$)|%2e|%2f|%5c/i.test(path)
  )
    return;
  return { type: source.type, base: source.baseUrl, path, name: source.name };
}

export type ChapterLocation = NonNullable<
  ReturnType<typeof mergedChapterLocation>
>;

function images(markup: string) {
  return Array.from(markup.matchAll(/<img\b[^>]*>/gi), ([tag]) =>
    (
      /\sdata-(?:lazy-)?src\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1] ||
      /\ssrc\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1] ||
      ''
    )
      .trim()
      .replace(/&amp;/gi, '&'),
  ).filter(Boolean);
}

function weebCentralImages(html: string) {
  const sections = Array.from(
    html.matchAll(/<section\b[^>]*>([\s\S]*?)<\/section>/gi),
    match => match[1],
  );
  const reader = sections.length ? sections.join('\n') : html;
  return [
    ...new Set(
      Array.from(reader.matchAll(/<img\b[^>]*>/gi), ([tag]) => {
        const candidates = /\s(?:data-)?srcset\s*=\s*["']([^"']+)["']/i.exec(
          tag,
        )?.[1];
        const srcset = candidates?.split(',').pop()?.trim().split(/\s+/, 1)[0];
        return (
          images(tag).find(value => !/^data:/i.test(value)) ||
          srcset?.replace(/&amp;/gi, '&') ||
          ''
        );
      }).filter(Boolean),
    ),
  ];
}

export async function loadMergedPages(
  location: ChapterLocation,
  signal: AbortSignal,
) {
  const { type, path, base } = location;
  const [, , first, second] = path.split('/');
  async function request(endpoint: string, body?: object) {
    const response = await fetch(base + endpoint, {
      signal,
      method: body ? 'POST' : 'GET',
      headers: body
        ? {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            Referer: base + '/',
          }
        : { Referer: base + '/' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) throw new Error('Chapter unavailable');
    return response;
  }
  let pages: string[];
  switch (type) {
    case MergeType.WeebCentral: {
      const response = await fetch(
        base + path + '/images?reading_style=long_strip',
        {
          signal,
          headers: { Referer: base + path, 'HX-Request': 'true' },
        },
      );
      if (!response.ok) throw new Error('Chapter unavailable');
      const html = await response.text();
      if (
        /<title>[^<]*(?:access denied|attention required|just a moment|captcha)/i.test(
          html,
        )
      )
        throw new Error('Chapter unavailable');
      pages = weebCentralImages(html);
      break;
    }
    case MergeType.Toonily: {
      const html = await (await request(path + '/')).text();
      pages = Array.from(
        html.matchAll(
          /<(?:div|li)\b[^>]*class=["'][^"']*\b(?:page-break|blocks-gallery-item)\b[^"']*["'][^>]*>([\s\S]*?)<\/(?:div|li)>/gi,
        ),
      ).flatMap(([, item]) => images(item));
      if (!pages.length) {
        const content = html.split(
          /class=["'][^"']*\breading-content\b[^"']*["']/i,
        )[1];
        if (content)
          pages = Array.from(
            content.matchAll(
              /<div\b[^>]*class=["'][^"']*\btext-left\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi,
            ),
          ).flatMap(([, item]) => images(item));
      }
      break;
    }
    case MergeType.ProjectSuki: {
      const response = await request('/callpage', {
        bookid: first,
        chapterid: second,
        first: 'true',
      });
      const data = (await response.json()) as { src: string };
      pages = images(data.src);
      break;
    }
    case MergeType.MangaBall: {
      const response = await request(
        '/api/v1/chapter-detail?chapter_id=' + first,
      );
      const payload = (await response.json()) as {
        data: { chapter: { pages: string[] } };
      };
      pages = payload.data.chapter.pages;
      break;
    }
    case MergeType.Atsumaru: {
      const response = await request(
        '/api/read/chapter?mangaId=' + first + '&chapterId=' + second,
      );
      const payload = (await response.json()) as {
        readChapter: { pages: { image: string }[] };
      };
      pages = payload.readChapter.pages.map(({ image }) =>
        /^(?:https?:)?\/\//i.test(image)
          ? image
          : 'https://cdn.atsu.moe/static/' +
            image.replace(/^\/?(?:static\/)?/, ''),
      );
      break;
    }
    default:
      throw new Error('Source reader required');
  }
  if (!pages.length) throw new Error('Missing chapter pages');
  return pages.map(value => {
    const address = value.startsWith('//')
      ? 'https:' + value
      : value.replace(/^http:/i, 'https:');
    const directory = type === MergeType.ProjectSuki ? base : base + path;
    const absolute = /^[a-z][a-z0-9+.-]*:/i.test(address)
      ? address
      : address.startsWith('/')
      ? base + address
      : directory + '/' + address;
    const url = new URL(absolute);
    if (!value || url.protocol !== 'https:' || url.username || url.password)
      throw new Error('Invalid page URL');
    return url.href;
  });
}
