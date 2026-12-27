import type { ServiceContainer } from '../../core/di';
import { ANI_LIST_TOKEN, aniListRequest } from './aniList';

type Stores = Pick<ServiceContainer, 'keyValueStore' | 'secureStore'>;
const pending = 'anilist.state';
const deadline = 'anilist.deadline';
const expiry = 'anilist.expires';
const viewer = 'anilist.viewer';

export function startAniListLogin({ keyValueStore: store }: Stores) {
  const { crypto } = globalThis as typeof globalThis & {
    crypto: { getRandomValues(bytes: Uint8Array): Uint8Array };
  };
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const state = Array.from(bytes, byte =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  store.setString(pending, state);
  store.setNumber(deadline, Date.now() + 10 * 60_000);
  return (
    'https://anilist.co/api/v2/oauth/authorize?client_id=11558&response_type=token&state=' +
    state
  );
}

export function cancelAniListLogin({ keyValueStore: store }: Stores) {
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
  if (params.get('state') !== store.getString(pending)) return;
  const validUntil = store.getNumber(deadline) ?? 0;
  cancelAniListLogin(services);
  const token = params.get('access_token');
  const seconds = Number(params.get('expires_in'));
  const expires = Date.now() + seconds * 1000;
  if (
    Date.now() >= validUntil ||
    params.has('error') ||
    match[1] !== '#' ||
    !token ||
    !Number.isSafeInteger(expires) ||
    seconds <= 0
  )
    return 'failed';
  try {
    const { Viewer } = await aniListRequest<{ Viewer: { name: string } }>(
      '{Viewer{name}}',
      {},
      { token },
    );
    if (!Viewer?.name) return 'failed';
    const saved = await secureStore.setSecret(ANI_LIST_TOKEN, token);
    if (saved.isErr()) return 'failed';
    store.setString(viewer, Viewer.name);
    store.setNumber(expiry, expires);
    return 'connected';
  } catch {
    return 'failed';
  }
}

export async function logoutAniList(services: Stores) {
  cancelAniListLogin(services);
  const result = await services.secureStore.deleteSecret(ANI_LIST_TOKEN);
  if (result.isErr()) throw result.error;
  services.keyValueStore.delete(viewer);
  services.keyValueStore.delete(expiry);
}

export async function getAniListToken(services: Stores) {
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
