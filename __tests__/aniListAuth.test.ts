import {
  createMemoryKeyValueStore,
  createMemorySecureStore,
} from '../src/data/preferences/store';
import {
  startAniListLogin,
  finishAniListLogin,
  getAniListToken,
  getAniListViewer,
  logoutAniList,
} from '../src/data/trackers/aniListAuth';
import { aniListRequest } from '../src/data/trackers/aniList';

jest.mock('../src/data/trackers/aniList', () => ({
  ...jest.requireActual('../src/data/trackers/aniList'),
  aniListRequest: jest.fn(),
}));

function begin() {
  const stores = {
    keyValueStore: createMemoryKeyValueStore(),
    secureStore: createMemorySecureStore(),
  };
  const url = startAniListLogin(stores);
  expect(url).toMatch(
    /^https:\/\/anilist.co\/api\/v2\/oauth\/authorize\?client_id=11558&response_type=token&state=[a-f0-9]{48}$/,
  );
  const state = url.split('state=')[1];
  const callback =
    'mira://anilist-auth#state=' +
    state +
    '&expires_in=3600&access_token=test%3D';
  return { stores, callback };
}

beforeEach(() => {
  jest
    .mocked(aniListRequest)
    .mockReset()
    .mockResolvedValue({
      Viewer: {
        id: 10,
        name: 'Reader',
        mediaListOptions: { scoreFormat: 'POINT_10' },
      },
    });
});
afterEach(() => {
  jest.useRealTimers();
});

test('validates the viewer once and clears credentials on logout', async () => {
  const { stores, callback } = begin();
  expect(await finishAniListLogin(stores, callback)).toBe('connected');
  expect(await finishAniListLogin(stores, callback)).toBeUndefined();
  expect(aniListRequest).toHaveBeenCalledTimes(1);
  expect(aniListRequest).toHaveBeenCalledWith(
    '{Viewer{id name mediaListOptions{scoreFormat}}}',
    {},
    { token: 'test=' },
  );
  expect(await getAniListViewer(stores)).toBe('Reader');
  await logoutAniList(stores);
  expect(await getAniListToken(stores)).toBeNull();
});

test('expires the token using seconds from AniList', async () => {
  jest.useFakeTimers();
  const { stores, callback } = begin();
  await finishAniListLogin(stores, callback);
  expect(await getAniListToken(stores)).toBe('test=');
  jest.advanceTimersByTime(3600000);
  expect(await getAniListToken(stores)).toBeNull();
});

test('ignores other hosts and mismatched state and rejects denied login', async () => {
  const { stores, callback } = begin();
  await finishAniListLogin(stores, callback.replace('anilist-auth', 'other'));
  await finishAniListLogin(stores, callback.replace('state=', 'state=x'));
  expect(
    await finishAniListLogin(
      stores,
      callback.split('&')[0] + '&error=access_denied',
    ),
  ).toBe('failed');
  expect(aniListRequest).not.toHaveBeenCalled();
});

test('does not save an unverified token', async () => {
  const { stores, callback } = begin();
  jest.mocked(aniListRequest).mockRejectedValueOnce(new Error());
  expect(await finishAniListLogin(stores, callback)).toBe('failed');
  expect(await getAniListToken(stores)).toBeNull();
});
