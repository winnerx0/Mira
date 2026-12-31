import {
  create,
  fromBinary,
  toBinary,
  type MessageInitShape,
} from '@bufbuild/protobuf';
import { gzipSync, Gunzip } from 'fflate';
import type { Result } from 'neverthrow';
import type { AppError } from '../../core/result';
import type { ServiceContainer } from '../../core/di';
import type { Entry } from '../../screens/feed/recents';
import { readLibraryCache } from '../../screens/manga/libraryCache';
import { MergeType } from '../../domain/models/enums';
import { dexLinkKey, isAniList } from '../trackers/aniListCatalog';
import { readMergeSources, sourceKey } from '../sources/merged/mergeSources';
import {
  BackupSchema,
  BackupMangaSchema,
  type Backup,
  type BackupManga,
} from './proto/backup_pb';

export const MAX_BACKUP_BYTES = 32 * 1024 * 1024;
const readPrefix = 'chapter.read.';
const mergePrefix = 'manga.merge.sources.';
const coverPrefix = 'manga.cover.';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

type LibraryServices = Pick<
  ServiceContainer,
  'keyValueStore' | 'mangaRepository' | 'categoryRepository'
>;
type MangaInit = MessageInitShape<typeof BackupMangaSchema>;

export function requireResult<T>(result: Result<T, AppError>) {
  if (result.isErr()) throw new Error(result.error.message);
  return result.value;
}

export function mangaDexId(url: string) {
  const id =
    /^(?:https:\/\/mangadex\.org)?\/(?:title|manga)\/([^/?#]+)/i.exec(
      url,
    )?.[1] ?? url;
  return uuid.test(id) ? id.toLowerCase() : undefined;
}

function dexChapterId(url: string) {
  const id =
    /^(?:https:\/\/mangadex\.org)?\/chapter\/([^/?#]+)/i.exec(url)?.[1] ?? url;
  return uuid.test(id) ? id.toLowerCase() : undefined;
}

function validReadId(id: string) {
  return (
    !!dexChapterId(id) ||
    /^(?:merge:\d+:\/|weebcentral:)[\w.%:/-]{1,350}$/.test(id)
  );
}

function chapterId(url: string) {
  return dexChapterId(url) ?? (validReadId(url) ? url : undefined);
}

function splitBackup(bytes: Uint8Array) {
  if (!bytes.length) throw new Error('Backup is empty');
  if (bytes.length > MAX_BACKUP_BYTES) throw new Error('Backup is too large');
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  if (bytes.length < 20 || bytes[2] !== 8)
    throw new Error('Invalid gzip backup');
  const expected = new DataView(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength,
  ).getUint32(bytes.length - 4, true);
  if (expected > MAX_BACKUP_BYTES) throw new Error('Backup is too large');
  const chunks: Uint8Array[] = [];
  let length = 0;
  const decoder = new Gunzip(chunk => {
    length += chunk.length;
    if (length > MAX_BACKUP_BYTES) throw new Error('Backup is too large');
    chunks.push(chunk);
  });
  for (let i = 0; i < bytes.length; i += 4096) {
    decoder.push(bytes.subarray(i, i + 4096), i + 4096 >= bytes.length);
  }
  if (length !== expected) throw new Error('Incomplete gzip backup');
  const output = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

export function decodeLibraryBackup(bytes: Uint8Array): Backup {
  const backup = fromBinary(BackupSchema, splitBackup(bytes));
  if (
    !backup.backupManga.length &&
    !backup.backupCategories.length &&
    !backup.miraCatalogEntries.length &&
    !backup.miraReadChapters.length &&
    bytes.length &&
    (backup.$unknown?.length ?? 0) > 0
  ) {
    throw new Error('Unrecognized backup');
  }
  return backup;
}

export async function exportLibraryBackup(
  services: LibraryServices,
  history: readonly Entry[],
) {
  const {
    mangaRepository,
    categoryRepository,
    keyValueStore: storage,
  } = services;
  const [favorites, categories] = await Promise.all([
    mangaRepository.getFavorites().then(requireResult),
    categoryRepository.getAll().then(requireResult),
  ]);
  const categoryOrder = new Map(
    categories.map((category, order) => [category.id, order]),
  );
  const backupManga: MangaInit[] = [];
  const miraCatalogEntries: MangaInit[] = [];

  for (const row of favorites) {
    const catalogId = row.url.replace(/^\/title\//, '');
    const id =
      mangaDexId(row.url) ?? (isAniList(catalogId) ? catalogId : undefined);
    if (!id) continue;
    const recent = history.filter(entry => entry.mangaId === id);
    const cached = readLibraryCache(storage, id);
    const pageRecords = new Map<
      string,
      { url: string; name: string; read: boolean }
    >();
    for (const chapter of cached?.chapters ?? []) {
      const read = storage.getBoolean(readPrefix + chapter.id) === true;
      if (read)
        pageRecords.set(chapter.id, {
          url: chapter.url,
          name: chapter.title,
          read,
        });
    }
    for (const entry of recent) {
      const url = dexChapterId(entry.id) ? '/chapter/' + entry.id : entry.id;
      if (!pageRecords.has(entry.id))
        pageRecords.set(entry.id, {
          url,
          name: entry.title,
          read: storage.getBoolean(readPrefix + entry.id) === true,
        });
    }
    const linked = readMergeSources(
      storage.getString(mergePrefix + id),
      storage.getString('manga.merge.weebcentral.' + id),
    );
    const entry: MangaInit = {
      source: BigInt(row.source),
      url: '/title/' + id,
      title: row.title,
      artist: row.artist ?? undefined,
      author: row.author ?? undefined,
      description: row.description ?? undefined,
      genre:
        row.genre
          ?.split(',')
          .map(genre => genre.trim())
          .filter(Boolean) ?? [],
      status: row.status,
      thumbnailUrl: row.thumbnailUrl ?? undefined,
      dateAdded: BigInt(row.dateAdded ?? 0),
      favorite: true,
      viewerFlags: row.viewerFlags,
      chapterFlags: row.chapterFlags,
      customTitle: row.userTitle ?? undefined,
      alternativeArtwork:
        storage.getString(coverPrefix + id) ?? row.userCover ?? undefined,
      categories: (row.categoryIds ?? []).flatMap(category => {
        const order = categoryOrder.get(category);
        return order === undefined ? [] : [order];
      }),
      chapters: [...pageRecords.values()],
      history: recent.map(item => ({
        url: pageRecords.get(item.id)!.url,
        lastRead: BigInt(item.time),
      })),
      mergeMangaList: linked.map(source => ({
        url: nekoSourcePath(source.type, source.path),
        title: source.title,
        mergeType: source.type,
      })),
      miraMangaDexLink: storage.getString(dexLinkKey(id)),
    };
    (isAniList(id) ? miraCatalogEntries : backupManga).push(entry);
  }
  const backup = create(BackupSchema, {
    backupManga,
    backupCategories: categories.map((category, order) => ({
      name: category.name,
      order,
      flags: category.flags,
    })),
    miraCatalogEntries,
    miraReadChapters: storage.getAllKeys().flatMap(key => {
      if (!key.startsWith(readPrefix) || !storage.getBoolean(key)) return [];
      const id = key.slice(readPrefix.length);
      return validReadId(id) ? [id] : [];
    }),
  });
  const bytes = toBinary(BackupSchema, backup);
  if (bytes.length > MAX_BACKUP_BYTES) throw new Error('Backup is too large');
  const compressed = gzipSync(bytes);
  if (compressed.length > MAX_BACKUP_BYTES)
    throw new Error('Backup is too large');
  return compressed;
}

function safeUrl(value?: string) {
  return value?.startsWith('https://') ? value : undefined;
}

function date(value: bigint) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}

function nekoSourcePath(type: number, path: string) {
  if (type === MergeType.Kagane) return path.replace(/^\/series\//, '');
  if (type === MergeType.Comix) return path.replace(/^\/title(?=\/)/, '');
  if (type === MergeType.MangaBall || type === MergeType.Atsumaru)
    return path.replace(/^\//, '');
  return path;
}

function normalizeSourcePath(type: number, url: string) {
  if (type === MergeType.Comix && /^\/(?!title\/)[\w%-]+$/.test(url))
    return '/title' + url;
  if (url.startsWith('/') || url.startsWith('https://')) return url;
  if (type === MergeType.Kagane) return '/series/' + url;
  if (type === MergeType.ProjectSuki) return '/book/' + url;
  return '/' + url;
}

function restoreReading(
  row: BackupManga,
  id: string,
  storage: LibraryServices['keyValueStore'],
  history: Entry[],
) {
  const titles = new Map<string, string>();
  for (const chapter of row.chapters) {
    const key = chapterId(chapter.url);
    if (!key) continue;
    titles.set(key, chapter.name);
    if (chapter.read) storage.setBoolean(readPrefix + key, true);
  }
  for (const item of row.history) {
    const key = chapterId(item.url);
    const time = date(item.lastRead);
    if (key && time)
      history.push({
        id: key,
        mangaId: id,
        series: row.customTitle || row.title,
        cover: safeUrl(row.thumbnailUrl) ?? '',
        title: titles.get(key) || row.title,
        time,
      });
  }
}

export async function importLibraryBackup(
  services: LibraryServices,
  backup: Backup,
) {
  const {
    mangaRepository,
    categoryRepository,
    keyValueStore: storage,
  } = services;
  const categories = requireResult(await categoryRepository.getAll());
  const byName = new Map(
    categories.map(row => [row.name.trim().toLowerCase(), row.id]),
  );
  const categoryIds = new Map<number, number>();
  let order = categories.reduce((max, row) => Math.max(max, row.order + 1), 0);
  for (const category of backup.backupCategories) {
    const name = category.name.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    let id = byName.get(key);
    if (id === undefined) {
      id = requireResult(
        await categoryRepository.insert(name, order++, category.flags),
      );
      byName.set(key, id);
    }
    categoryIds.set(category.order, id);
  }

  let added = 0;
  let skipped = 0;
  const history: Entry[] = [];
  const entries = [
    ...backup.backupManga.map(row => ({ row, id: mangaDexId(row.url) })),
    ...backup.miraCatalogEntries.map(row => {
      const id = row.url.replace(/^\/title\//, '');
      return { row, id: isAniList(id) ? id : undefined };
    }),
  ];
  for (const { row, id } of entries) {
    if (!id) {
      skipped++;
      continue;
    }
    const url = '/title/' + id;
    const existing = requireResult(await mangaRepository.getByUrl(url));
    if (row.favorite !== false) {
      let libraryId = existing?.id;
      if (libraryId === undefined) {
        libraryId = requireResult(
          await mangaRepository.insert({
            source: 1,
            url,
            title: row.customTitle || row.title || id,
            author: row.author,
            artist: row.artist,
            description: row.description,
            genre: row.genre.join(', '),
            status: row.status,
            thumbnailUrl: safeUrl(row.thumbnailUrl),
            favorite: true,
            dateAdded: date(row.dateAdded),
            chapterFlags: row.chapterFlags,
            viewerFlags: row.viewerFlags,
          }),
        );
      } else if (!existing?.favorite) {
        requireResult(
          await mangaRepository.setFavorite(
            libraryId,
            true,
            date(row.dateAdded),
          ),
        );
      }
      if (!existing?.favorite) added++;
      for (const orderInBackup of new Set(row.categories)) {
        const category = categoryIds.get(orderInBackup);
        if (category !== undefined)
          requireResult(await mangaRepository.addCategory(libraryId, category));
      }
    }
    restoreReading(row, id, storage, history);
    const cover = safeUrl(row.alternativeArtwork);
    if (cover && !storage.getString(coverPrefix + id))
      storage.setString(coverPrefix + id, cover);
    const link = row.miraMangaDexLink && mangaDexId(row.miraMangaDexLink);
    if (isAniList(id) && link && !storage.getString(dexLinkKey(id)))
      storage.setString(dexLinkKey(id), link);
    const imported = readMergeSources(
      JSON.stringify(
        row.mergeMangaList.map(source => ({
          type: source.mergeType,
          title: source.title || row.title,
          path: normalizeSourcePath(source.mergeType, source.url),
        })),
      ),
      undefined,
    );
    if (imported.length) {
      const local = readMergeSources(
        storage.getString(mergePrefix + id),
        storage.getString('manga.merge.weebcentral.' + id),
      );
      const merged = new Map(
        imported.map(source => [sourceKey(source), source]),
      );
      for (const source of local) merged.set(sourceKey(source), source);
      storage.setString(mergePrefix + id, JSON.stringify([...merged.values()]));
    }
  }
  for (const id of backup.miraReadChapters) {
    if (validReadId(id)) storage.setBoolean(readPrefix + id, true);
  }
  return { added, skipped, history };
}
