import {
  aniListSummary,
  isAniList,
  dexLinkKey,
} from '../../data/trackers/aniListCatalog';
import { err, ok, type Result } from 'neverthrow';
import { createAppError, type AppError } from '../../core/result';
import type { MangaRepository } from '../../data/database/repositories/mangaRepository';
import type { MangaDexClient } from '../../data/network/mangadex/mangaDexClient';
import {
  mapChapterDtoToSummary,
  mapMangaDtoToSummary,
  type ChapterSummary,
  type MangaSummary,
} from '../../data/network/mangadex/mappers';
import type { KeyValueStore } from '../../data/preferences/store';
import { writeLibraryCache } from './libraryCache';

const statuses: Record<string, number> = {
  ongoing: 1,
  completed: 2,
  cancelled: 5,
  hiatus: 6,
};

export function mangaMetadata(manga: MangaSummary) {
  return {
    title: manga.title,
    author: manga.authors.join(', '),
    artist: manga.artists.join(', '),
    description: manga.description,
    genre: manga.genres?.join(', ') ?? null,
    thumbnailUrl: manga.coverUrl,
    status: statuses[manga.status] ?? 0,
    lastUpdate: Date.now(),
  };
}

async function fetchChapters(
  client: MangaDexClient,
  id: string,
  languages: readonly string[],
) {
  const chapters = new Map<string, ChapterSummary>();
  let offset = 0;
  while (true) {
    const result = await client.viewChapters(id, languages, {
      includeUnavailable: false,
      offset,
    });
    if (result.isErr()) return err(result.error);
    const page = result.value;
    if (page.offset !== offset || (!page.data.length && offset < page.total)) {
      return err(createAppError('parse', 'Incomplete chapter list'));
    }
    for (const chapter of page.data)
      chapters.set(chapter.id, mapChapterDtoToSummary(chapter));
    offset += page.data.length;
    if (offset >= page.total) return ok([...chapters.values()]);
  }
}

interface Snapshot {
  manga: MangaSummary;
  chapters: Result<ChapterSummary[], AppError>;
}

async function download(
  client: MangaDexClient,
  id: string,
  repository: MangaRepository,
  storage: KeyValueStore | undefined,
  languages: readonly string[],
  linkedId?: string,
): Promise<Result<Snapshot, AppError>> {
  try {
    const catalog = isAniList(id);
    const chapterId = catalog ? linkedId : id;
    const [details, chapters] = await Promise.all([
      catalog
        ? aniListSummary(id).then(manga => ok(manga))
        : client
            .viewManga(id)
            .then(result =>
              result.map(response =>
                mapMangaDtoToSummary(response.data, '512'),
              ),
            ),
      chapterId
        ? fetchChapters(client, chapterId, languages)
        : ok<ChapterSummary[]>([]),
    ]);
    if (details.isErr()) return err(details.error);
    const manga = details.value;
    if (manga.id !== id)
      return err(createAppError('parse', 'Unexpected manga ID'));
    if (chapters.isOk()) {
      const saved = await repository.updateMetadata(
        manga.url,
        mangaMetadata(manga),
      );
      if (saved.isErr()) return err(saved.error);
      if (!catalog || storage?.getString(dexLinkKey(id)) === linkedId)
        writeLibraryCache(storage, manga, chapters.value);
    }
    return ok({ manga, chapters });
  } catch (cause) {
    return err(createAppError('unknown', 'Manga refresh failed', { cause }));
  }
}

// Share a pending download when a library update reaches an open manga.
const pending = new WeakMap<
  MangaDexClient,
  Map<string, ReturnType<typeof download>>
>();

export function refreshManga(
  client: MangaDexClient,
  id: string,
  repository: MangaRepository,
  storage?: KeyValueStore,
  languages: readonly string[] = ['en'],
) {
  const requests =
    pending.get(client) ?? new Map<string, ReturnType<typeof download>>();
  pending.set(client, requests);
  const linkedId = isAniList(id)
    ? storage?.getString(dexLinkKey(id))
    : undefined;
  const key = JSON.stringify([id, languages, linkedId]);
  const current = requests.get(key);
  if (current) return current;
  const request = download(
    client,
    id,
    repository,
    storage,
    languages,
    linkedId,
  ).finally(() => requests.delete(key));
  requests.set(key, request);
  return request;
}
