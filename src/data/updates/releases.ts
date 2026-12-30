export const miraRepository = 'https://github.com/winnerx0/Mira';
const releasesApi =
  'https://api.github.com/repos/winnerx0/Mira/releases/latest';

interface UpdateAsset {
  readonly url: string;
  readonly sha256: string;
  readonly size: number;
}

export interface MiraRelease {
  readonly version: string;
  readonly url: string;
  readonly newer: boolean;
  readonly apk?: UpdateAsset;
}

const stableVersion = /^v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/;

export function parseMiraRelease(
  payload: unknown,
  installed: string,
): MiraRelease {
  const release = payload as {
    tag_name?: unknown;
    draft?: unknown;
    prerelease?: unknown;
    assets?: {
      name?: unknown;
      browser_download_url?: unknown;
      digest?: unknown;
      size?: unknown;
      state?: unknown;
    }[];
  } | null;
  const match =
    typeof release?.tag_name === 'string'
      ? stableVersion.exec(release.tag_name)
      : null;
  const current = stableVersion.exec('v' + installed);
  if (
    !match ||
    !current ||
    !release ||
    release.draft !== false ||
    release.prerelease !== false
  )
    throw new Error('Invalid release');
  const [tag, version] = match;
  const latestParts = version.split('.').map(Number);
  const currentParts = current[1].split('.').map(Number);
  const firstDifference = latestParts.findIndex(
    (part, index) => part !== currentParts[index],
  );
  const newer =
    firstDifference >= 0 &&
    latestParts[firstDifference] > currentParts[firstDifference];
  const url = miraRepository + '/releases/tag/' + tag;
  const apkUrl =
    miraRepository + '/releases/download/' + tag + '/neko-universal.apk';
  const asset = Array.isArray(release.assets)
    ? release.assets.find(
        item =>
          item?.name === 'neko-universal.apk' &&
          item.state === 'uploaded' &&
          item.browser_download_url === apkUrl,
      )
    : undefined;
  const hash =
    typeof asset?.digest === 'string'
      ? /^sha256:([a-f0-9]{64})$/i.exec(asset.digest)
      : null;
  const apk =
    hash &&
    typeof asset?.size === 'number' &&
    Number.isSafeInteger(asset.size) &&
    asset.size > 0
      ? { url: apkUrl, sha256: hash[1].toLowerCase(), size: asset.size }
      : undefined;
  return { version, url, newer, apk };
}

export async function checkMiraRelease(installed: string, signal: AbortSignal) {
  const response = await fetch(releasesApi, {
    signal,
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!response.ok) throw new Error('Release check failed');
  return parseMiraRelease(await response.json(), installed);
}
