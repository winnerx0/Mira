import {
  buildAtHomePageUrls,
  type AtHomeClient,
} from '../data/network/mangadex/atHomeClient';
import {
  loadMergedPages,
  mergedChapterLocation,
} from '../data/sources/merged/reader';
import { MergeType } from '../domain/models/enums';

export function canDownloadChapter(chapterId: string) {
  if (!/^(merge|weebcentral):/.test(chapterId)) return true;
  const source = mergedChapterLocation(chapterId);
  return (
    !!source &&
    source.type !== MergeType.Comix &&
    source.type !== MergeType.Kagane
  );
}

export async function resolveChapterPages(
  client: AtHomeClient,
  chapterId: string,
  dataSaver: boolean | (() => boolean),
  signal?: AbortSignal,
  forcePort443 = false,
) {
  const source = mergedChapterLocation(chapterId);
  if (source) {
    return {
      urls: await loadMergedPages(
        source,
        signal ?? new AbortController().signal,
      ),
      referer: source.base + '/',
    };
  }
  if (!canDownloadChapter(chapterId)) throw new Error('Invalid merged chapter');
  const result = await client.getAtHomeServer(chapterId, forcePort443, signal);
  if (result.isErr()) return { error: result.error.message };
  return {
    urls: buildAtHomePageUrls(
      result.value,
      typeof dataSaver === 'function' ? dataSaver() : dataSaver,
    ),
  };
}
