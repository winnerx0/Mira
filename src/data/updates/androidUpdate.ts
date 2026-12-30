import { NativeModules, Platform } from 'react-native';
import type { MiraRelease } from './releases';

interface Installer {
  open(version: string): Promise<'installer' | 'permission'>;
}

function installer(): Installer | undefined {
  return Platform.OS === 'android'
    ? NativeModules.MiraUpdateInstaller
    : undefined;
}

export function canInstallMiraUpdate() {
  return installer() !== undefined;
}

export async function installMiraUpdate(
  release: MiraRelease,
  onProgress: (percentage: number) => void,
) {
  const native = installer();
  const { apk, version, newer } = release;
  if (!native || !apk || !newer) throw new Error('Update unavailable');

  const { default: blob } =
    require('react-native-blob-util') as typeof import('react-native-blob-util');
  const directory = blob.fs.dirs.CacheDir;
  const name = 'mira-update-' + version + '.apk';
  const path = directory + '/' + name;

  async function isVerified() {
    try {
      if (Number((await blob.fs.stat(path)).size) !== apk?.size) return false;
      return (await blob.fs.hash(path, 'sha256')).toLowerCase() === apk.sha256;
    } catch {
      return false;
    }
  }

  if (!(await isVerified())) {
    try {
      const response = await blob
        .config({ path, overwrite: true, timeout: 120000 })
        .fetch('GET', apk.url)
        .progress({ interval: 250 }, received => {
          onProgress(
            Math.min(100, Math.round((Number(received) / apk.size) * 100)),
          );
        });
      if (response.info().status !== 200 || !(await isVerified()))
        throw new Error('Update file did not match the release');
    } catch (error) {
      await blob.fs.unlink(path).catch(() => {});
      throw error;
    }
  }
  const old = await blob.fs.ls(directory).catch(() => []);
  await Promise.all(
    old
      .filter(
        file => file !== name && /^mira-update-\d+\.\d+\.\d+\.apk$/.test(file),
      )
      .map(file => blob.fs.unlink(directory + '/' + file).catch(() => {})),
  );
  return native.open(version);
}
