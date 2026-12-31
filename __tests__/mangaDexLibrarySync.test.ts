import { createServiceContainer } from '../src/core/di';
import { createMangaDexLibrarySync } from '../src/data/network/mangadex/librarySync';
import { requireResult } from '../src/data/backup/libraryBackup';

const remoteId = 'e655b6ec-4480-41a4-b1d8-f83dbe42da1c';
const localId = 'c2dbc3f1-a840-4279-b6fb-b36238063589';

function response(json: unknown): Response {
  return { ok: true, json: async () => json } as Response;
}

test('connects a personal client and syncs titles in both directions without deleting entries', async () => {
  jest.useFakeTimers();
  try {
    const services = createServiceContainer();
    await services.mangaRepository.insert({
      url: '/title/' + localId,
      title: 'Local',
      source: 1,
      favorite: true,
    });
    const request = jest.fn(async (url: string, options?: RequestInit) => {
      if (url.startsWith('https://auth.mangadex.org/')) {
        expect(options?.body).toEqual(
          expect.stringContaining('grant_type=password'),
        );
        return response({
          access_token: 'access',
          refresh_token: 'refresh',
          expires_in: 3600,
        });
      }
      expect(options?.headers).toMatchObject({
        Authorization: 'Bearer access',
      });
      if (url.includes('/user/follows/manga'))
        return response({
          offset: 0,
          total: 1,
          data: [
            {
              id: remoteId,
              relationships: [],
              attributes: { title: { en: 'Remote' }, tags: [] },
            },
          ],
        });
      if (url.endsWith('/manga/status'))
        return response({ statuses: { [remoteId]: 'reading' } });
      if (url.endsWith('/status') || url.endsWith('/follow'))
        return response({ result: 'ok' });
      throw new Error('Unexpected URL');
    }) as jest.MockedFunction<typeof fetch>;
    const sync = createMangaDexLibrarySync(services, request);
    await sync.signIn({
      clientId: 'id',
      clientSecret: 'secret',
      username: 'name',
      password: 'password',
    });
    expect(await sync.connected()).toBe(true);

    const pulled = sync.pull();
    await jest.runAllTimersAsync();
    expect(await pulled).toBe(1);
    expect(
      requireResult(await services.mangaRepository.getFavorites()).map(
        item => item.title,
      ),
    ).toEqual(['Local', 'Remote']);

    const pushed = sync.push();
    await jest.runAllTimersAsync();
    expect(await pushed).toBe(1);
    expect(
      request.mock.calls.some(
        ([url, options]) =>
          String(url).endsWith(localId + '/follow') &&
          options?.method === 'POST',
      ),
    ).toBe(true);
    expect(
      request.mock.calls.some(([, options]) => options?.method === 'DELETE'),
    ).toBe(false);
    await sync.signOut();
    expect(await sync.connected()).toBe(false);
  } finally {
    jest.useRealTimers();
  }
});
