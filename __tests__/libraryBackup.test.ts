import { create, toBinary } from '@bufbuild/protobuf';
import { gzipSync } from 'fflate';
import { createServiceContainer } from '../src/core/di';
import {
  decodeLibraryBackup,
  exportLibraryBackup,
  importLibraryBackup,
  requireResult,
} from '../src/data/backup/libraryBackup';
import { BackupSchema } from '../src/data/backup/proto/backup_pb';

const manga = 'e655b6ec-4480-41a4-b1d8-f83dbe42da1c';
const chapter = '1abbc5af-7aa3-4fc0-85dd-34dba095c266';
const history = {
  id: chapter,
  mangaId: manga,
  cover: '',
  series: 'Example',
  title: 'Chapter one',
  time: 12345,
};

test('exports and restores library categories, read chapters, history, and cover choice', async () => {
  const original = createServiceContainer();
  const shelf = requireResult(
    await original.categoryRepository.insert('Reading', 11),
  );
  const id = requireResult(
    await original.mangaRepository.insert({
      url: '/title/' + manga,
      title: 'Example',
      source: 1,
      favorite: true,
    }),
  );
  requireResult(await original.mangaRepository.addCategory(id, shelf));
  original.keyValueStore.setBoolean('chapter.read.' + chapter, true);
  original.keyValueStore.setString(
    'manga.cover.' + manga,
    'https://example.org/cover.png',
  );
  original.keyValueStore.setString('mangadex_secret', 'do-not-export');

  const bytes = await exportLibraryBackup(original, [history]);
  expect(Array.from(bytes.slice(0, 2))).toEqual([0x1f, 0x8b]);
  const backup = decodeLibraryBackup(bytes);
  expect(backup.backupManga[0]).toMatchObject({
    url: '/title/' + manga,
    favorite: true,
    categories: [0],
    chapters: [
      expect.objectContaining({ url: '/chapter/' + chapter, read: true }),
    ],
  });
  expect(
    JSON.stringify(backup, (_, value) =>
      typeof value === 'bigint' ? String(value) : value,
    ),
  ).not.toContain('do-not-export');

  const restored = createServiceContainer();
  const result = await importLibraryBackup(restored, backup);
  expect(result).toMatchObject({ added: 1, skipped: 0, history: [history] });
  expect(
    requireResult(await restored.mangaRepository.getFavorites())[0].categoryIds,
  ).toEqual([1]);
  expect(restored.keyValueStore.getBoolean('chapter.read.' + chapter)).toBe(
    true,
  );
  expect(restored.keyValueStore.getString('manga.cover.' + manga)).toBe(
    'https://example.org/cover.png',
  );
  expect((await importLibraryBackup(restored, backup)).added).toBe(0);
  expect(
    requireResult(await restored.mangaRepository.getFavorites()),
  ).toHaveLength(1);
  expect(
    requireResult(await restored.categoryRepository.getAll()),
  ).toHaveLength(1);
});

test('imports Neko favorites with omitted favorite flags and preserves existing titles', async () => {
  const services = createServiceContainer();
  const existing = 'c2dbc3f1-a840-4279-b6fb-b36238063589';
  await services.mangaRepository.insert({
    url: '/title/' + existing,
    title: 'Keep',
    source: 1,
    favorite: true,
  });
  const legacy = create(BackupSchema, {
    backupManga: [
      { url: '/manga/' + manga, title: 'Neko title', source: 1n },
      {
        url: '/manga/' + existing,
        title: 'Ignore removal',
        source: 1n,
        favorite: false,
      },
      { url: '/unrecognized/catalog', title: 'Unsupported', source: 1n },
    ],
  });
  const result = await importLibraryBackup(
    services,
    decodeLibraryBackup(gzipSync(toBinary(BackupSchema, legacy))),
  );
  expect(result).toMatchObject({ added: 1, skipped: 1 });
  expect(
    requireResult(await services.mangaRepository.getFavorites()).map(
      item => item.title,
    ),
  ).toEqual(['Keep', 'Neko title']);
  expect(() => decodeLibraryBackup(new Uint8Array([0x1f, 0x8b, 0]))).toThrow();
});
