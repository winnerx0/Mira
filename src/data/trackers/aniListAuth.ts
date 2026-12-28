import type { ServiceContainer } from '../../core/di';
import { aniListClientId } from '../../../app.json';
import { ANI_LIST_TOKEN, aniListRequest } from './aniList';

type Stores = Pick<ServiceContainer, 'keyValueStore' | 'secureStore'>;
const pending = 'anilist.state';
const deadline = 'anilist.deadline';
const expiry = 'anilist.expires';
const viewer = 'anilist.viewer';
const viewerId = 'anilist.viewerId';
const scoreFormat = 'anilist.scoreFormat';
const activeLogin = new WeakMap<Stores['keyValueStore'], string>();

// Keep Keychain writes in order when login and logout overlap.
const accountWrites = new WeakMap<Stores['keyValueStore'], Promise<void>>();

function writeAccount<T>(
  store: Stores['keyValueStore'],
  write: () => Promise<T>,
) {
  const previous = accountWrites.get(store) ?? Promise.resolve();
  const result = previous.then(write);
  accountWrites.set(
    store,
    result.then(
      () => undefined,
      () => undefined,
    ),
  );
  return result;
}

interface AniListViewer {
  id: number;
  name: string;
  mediaListOptions?: { scoreFormat?: string | null } | null;
}

export function getAniListScoreScale({ keyValueStore: store }: Stores) {
  switch (store.getString(scoreFormat)) {
    case 'POINT_100':
      return 100;
    case 'POINT_10_DECIMAL':
    case 'POINT_10':
      return 10;
    case 'POINT_3':
      return 3;
    default:
      return 5;
  }
}

export function startAniListLogin({ keyValueStore: store }: Stores) {
  const { crypto } = globalThis as typeof globalThis & {
    crypto: { getRandomValues(bytes: Uint8Array): Uint8Array };
  };
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const state = Array.from(bytes, byte =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  activeLogin.delete(store);
  store.setString(pending, state);
  store.setNumber(deadline, Date.now() + 10 * 60_000);
  return (
    'https://anilist.co/api/v2/oauth/authorize?client_id=' +
    encodeURIComponent(aniListClientId) +
    '&response_type=token&state=' +
    state
  );
}

export function cancelAniListLogin({ keyValueStore: store }: Stores) {
  activeLogin.delete(store);
  store.delete(pending);
  store.delete(deadline);
}

export async function finishAniListLogin(services: Stores, url: string) {
  const match = /^mira:\/\/anilist-auth\/?([#?])(.*)$/i.exec(url);
  const { keyValueStore: store, secureStore } = services;
  if (!match || !store.getString(pending)) return;
  const params = new Map<string, string>();
  try {
    for (const part of match[2].split('&')) {
      const index = part.indexOf('=');
      if (index > 0)
        params.set(
          part.slice(0, index),
          decodeURIComponent(part.slice(index + 1)),
        );
    }
  } catch {
    return;
  }
  const state = params.get('state');
  if (!state || state !== store.getString(pending)) return;
  const validUntil = store.getNumber(deadline) ?? 0;
  cancelAniListLogin(services);
  const token = params.get('access_token');
  // Neko uses one year when AniList omits the lifetime.
  const seconds = Number(params.get('expires_in') ?? 365 * 86400);
  const expires = Date.now() + seconds * 1000;
  if (
    Date.now() >= validUntil ||
    params.has('error') ||
    match[1] !== '#' ||
    (params.has('token_type') &&
      params.get('token_type')?.toLowerCase() !== 'bearer') ||
    !token ||
    !Number.isSafeInteger(seconds) ||
    !Number.isSafeInteger(expires) ||
    seconds <= 0
  )
    return 'failed';
  activeLogin.set(store, state);
  try {
    const { Viewer } = await aniListRequest<{ Viewer: AniListViewer }>(
      '{Viewer{id name mediaListOptions{scoreFormat}}}',
      {},
      { token },
    );
    if (activeLogin.get(store) !== state) return;
    if (
      !Viewer?.name ||
      !Number.isSafeInteger(Viewer.id) ||
      Viewer.id <= 0 ||
      Date.now() >= expires
    )
      return 'failed';
    return await writeAccount(store, async () => {
      if (activeLogin.get(store) !== state) return;
      const saved = await secureStore.setSecret(ANI_LIST_TOKEN, token);
      if (saved.isErr()) return 'failed' as const;
      if (activeLogin.get(store) !== state) {
        await secureStore.deleteSecret(ANI_LIST_TOKEN);
        return;
      }
      store.setString(viewer, Viewer.name);
      store.setNumber(viewerId, Viewer.id);
      const format = Viewer.mediaListOptions?.scoreFormat;
      if (format) store.setString(scoreFormat, format);
      else store.delete(scoreFormat);
      store.setNumber(expiry, expires);
      return 'connected' as const;
    });
  } catch {
    if (activeLogin.get(store) === state) return 'failed';
  } finally {
    if (activeLogin.get(store) === state) activeLogin.delete(store);
  }
}

export async function logoutAniList(services: Stores) {
  cancelAniListLogin(services);
  await writeAccount(services.keyValueStore, async () => {
    const result = await services.secureStore.deleteSecret(ANI_LIST_TOKEN);
    if (result.isErr()) throw result.error;
    services.keyValueStore.delete(viewer);
    services.keyValueStore.delete(viewerId);
    services.keyValueStore.delete(scoreFormat);
    services.keyValueStore.delete(expiry);
  });
}

export async function getAniListToken(services: Stores) {
  await accountWrites.get(services.keyValueStore);
  const expires = services.keyValueStore.getNumber(expiry);
  if (expires !== undefined && expires <= Date.now()) {
    await logoutAniList(services);
    return null;
  }
  const result = await services.secureStore.getSecret(ANI_LIST_TOKEN);
  if (result.isErr()) throw result.error;
  return result.value;
}

export async function getAniListViewer(services: Stores) {
  return (await getAniListToken(services))
    ? services.keyValueStore.getString(viewer) ?? 'AniList'
    : '';
}
