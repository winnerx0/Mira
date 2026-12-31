import { err, ok } from 'neverthrow';
import type { ServiceContainer } from '../../../core/di';
import { createAppError } from '../../../core/result';
import { mangaDexId, requireResult } from '../../backup/libraryBackup';
import { dexLinkKey, isAniList } from '../../trackers/aniListCatalog';
import {
  followStatusFromDex,
  followStatusToDex,
  FollowStatus,
} from '../../../domain/models/enums';
import { buildUrl } from '../httpClient';
import { createTokenBucketRateLimiter } from '../rateLimiter';
import {
  createMangaDexAuthManager,
  MANGADEX_TOKEN_KEYS,
  type TokenResponse,
} from './auth';
import { MdConstants } from './constants';
import type { MangaListDto } from './dto';
import { mapMangaDtoToSummary } from './mappers';

const clientIdKey = 'mangadex_personal_client_id';
const clientSecretKey = 'mangadex_personal_client_secret';
type SyncServices = Pick<
  ServiceContainer,
  'secureStore' | 'mangaRepository' | 'keyValueStore'
>;
export interface PersonalLogin {
  clientId: string;
  clientSecret: string;
  username: string;
  password: string;
}

async function timedFetch(
  fetcher: typeof fetch,
  url: string,
  options: RequestInit,
) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const request = {
      ...options,
      signal: controller.signal,
      redirect: 'error' as const,
    };
    return await fetcher(url, request);
  } finally {
    clearTimeout(timeout);
  }
}

export function createMangaDexLibrarySync(
  services: SyncServices,
  fetcher = fetch,
) {
  const { secureStore, mangaRepository, keyValueStore } = services;
  const limiter = createTokenBucketRateLimiter({
    capacity: 2,
    refillPeriodMs: 1000,
  });

  async function tokenRequest(fields: Record<string, string>) {
    try {
      const body = Object.entries(fields)
        .map(
          ([key, value]) =>
            encodeURIComponent(key) + '=' + encodeURIComponent(value),
        )
        .join('&');
      const response = await timedFetch(
        fetcher,
        MdConstants.api.baseAuthUrl + MdConstants.api.token,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
          },
          body,
        },
      );
      if (!response.ok) {
        return err(
          createAppError(
            [400, 401, 403].includes(response.status) ? 'auth' : 'network',
            'MangaDex did not accept the sign-in request',
          ),
        );
      }
      const value = (await response.json()) as Partial<TokenResponse>;
      if (
        !value.access_token ||
        !value.refresh_token ||
        typeof value.expires_in !== 'number' ||
        !Number.isFinite(value.expires_in)
      ) {
        return err(createAppError('parse', 'Invalid MangaDex token response'));
      }
      return ok(value as TokenResponse);
    } catch {
      return err(createAppError('network', 'Could not reach MangaDex'));
    }
  }

  const auth = createMangaDexAuthManager(secureStore, {
    clientId: '',
    redirectUri: '',
    async onRefreshToken(refreshToken) {
      try {
        const clientId = requireResult(
          await secureStore.getSecret(clientIdKey),
        );
        const secret = requireResult(
          await secureStore.getSecret(clientSecretKey),
        );
        if (!clientId || !secret)
          return err(createAppError('auth', 'Personal API client missing'));
        return tokenRequest({
          grant_type: 'refresh_token',
          client_id: clientId,
          client_secret: secret,
          refresh_token: refreshToken,
        });
      } catch {
        return err(
          createAppError('database', 'Could not load MangaDex credentials'),
        );
      }
    },
  });

  async function authorized(url: string, method = 'GET', data?: object) {
    await limiter.acquire();
    const token = requireResult(await auth.refreshIfNeeded());
    if (!token) throw new Error('Connect a MangaDex account first');
    const request = (access: string) =>
      timedFetch(fetcher, url, {
        method,
        headers: {
          Authorization: 'Bearer ' + access,
          Accept: 'application/json',
          ...(data ? { 'Content-Type': 'application/json' } : {}),
        },
        body: data ? JSON.stringify(data) : undefined,
      });
    let response = await request(token);
    if (response.status === 401) {
      const refreshed = requireResult(await auth.refreshIfNeeded(true));
      if (refreshed) {
        await limiter.acquire();
        response = await request(refreshed);
      }
    }
    if (!response.ok) throw new Error('MangaDex sync failed');
    return response;
  }

  async function follows() {
    const all = new Map<string, MangaListDto['data'][number]>();
    let offset = 0;
    while (offset < 10000) {
      const url = buildUrl(
        MdConstants.api.baseUrl,
        MdConstants.api.userFollows,
        {
          limit: 100,
          offset,
          'includes[]': [MdConstants.types.coverArt],
        },
      );
      const result = (await (await authorized(url)).json()) as MangaListDto;
      if (
        !Array.isArray(result.data) ||
        result.offset !== offset ||
        !Number.isInteger(result.total)
      )
        throw new Error('Invalid MangaDex follows list');
      for (const item of result.data) {
        const id = mangaDexId(item.id);
        if (id) all.set(id, item);
      }
      offset += result.data.length;
      if (offset >= result.total) return all;
      if (!result.data.length)
        throw new Error('Incomplete MangaDex follows list');
    }
    throw new Error('MangaDex follows list exceeds its pagination limit');
  }

  async function readingStatuses(): Promise<Record<string, string>> {
    const result = await authorized(
      MdConstants.api.baseUrl + MdConstants.api.readingStatusForAllManga,
    );
    const payload = (await result.json()) as { statuses?: unknown };
    if (
      !payload.statuses ||
      typeof payload.statuses !== 'object' ||
      Array.isArray(payload.statuses)
    ) {
      throw new Error('Invalid MangaDex reading statuses');
    }
    return payload.statuses as Record<string, string>;
  }

  let busy = false;
  async function run<T>(action: () => Promise<T>) {
    if (busy) throw new Error('MangaDex sync is already running');
    busy = true;
    try {
      return await action();
    } finally {
      busy = false;
    }
  }

  return {
    async connected() {
      return !!requireResult(
        await secureStore.getSecret(MANGADEX_TOKEN_KEYS.refreshToken),
      );
    },
    signIn(login: PersonalLogin) {
      return run(async () => {
        const clientId = login.clientId.trim();
        const secret = login.clientSecret.trim();
        const tokens = requireResult(
          await tokenRequest({
            grant_type: 'password',
            client_id: clientId,
            client_secret: secret,
            username: login.username.trim(),
            password: login.password,
          }),
        );
        requireResult(await secureStore.setSecret(clientIdKey, clientId));
        requireResult(await secureStore.setSecret(clientSecretKey, secret));
        requireResult(await auth.saveSession(tokens));
      });
    },
    signOut() {
      return run(async () => {
        requireResult(await auth.clearSession());
        requireResult(await secureStore.deleteSecret(clientIdKey));
        requireResult(await secureStore.deleteSecret(clientSecretKey));
      });
    },
    pull() {
      return run(async () => {
        const remote = await follows();
        const statuses = await readingStatuses();
        let added = 0;
        for (const [id, dto] of remote) {
          const url = '/title/' + id;
          const existing = requireResult(await mangaRepository.getByUrl(url));
          if (existing?.favorite) continue;
          if (existing)
            requireResult(
              await mangaRepository.setFavorite(existing.id, true, Date.now()),
            );
          else {
            const manga = mapMangaDtoToSummary(dto);
            requireResult(
              await mangaRepository.insert({
                source: 1,
                url,
                title: manga.title,
                description: manga.description,
                thumbnailUrl: manga.coverUrl,
                genre: manga.genres?.join(', '),
                favorite: true,
                dateAdded: Date.now(),
                followStatus: followStatusFromDex(
                  typeof statuses[id] === 'string' ? statuses[id] : undefined,
                ),
              }),
            );
          }
          added++;
        }
        return added;
      });
    },
    push() {
      return run(async () => {
        const remote = new Set((await follows()).keys());
        const statuses = await readingStatuses();
        const local = requireResult(await mangaRepository.getFavorites());
        let added = 0;
        for (const row of local) {
          const catalogId = row.url.replace(/^\/title\//, '');
          const link = isAniList(catalogId)
            ? keyValueStore.getString(dexLinkKey(catalogId))
            : undefined;
          const id = mangaDexId(link ?? row.url);
          if (!id) continue;
          const url =
            MdConstants.api.baseUrl + MdConstants.api.manga + '/' + id;
          if (!remote.has(id) && !statuses[id]) {
            const status =
              row.followStatus === FollowStatus.UNFOLLOWED
                ? FollowStatus.PLAN_TO_READ
                : row.followStatus;
            await authorized(url + '/status', 'POST', {
              status: followStatusToDex(status),
            });
          }
          if (!remote.has(id)) {
            await authorized(url + '/follow', 'POST');
            remote.add(id);
            added++;
          }
        }
        return added;
      });
    },
  };
}
