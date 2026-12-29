import { NativeModules, Platform } from 'react-native';
import type { DownloadFolder } from './offlineDownloads';

interface AndroidDownloadFolder {
  choose(): Promise<DownloadFolder | null>;
  mkdir(tree: string, name: string): Promise<string>;
  copyPage(
    folder: string,
    name: string,
    temporaryFile: string,
    mime: string,
  ): Promise<string>;
  exists(uri: string): Promise<boolean>;
  remove(uri: string): Promise<void>;
}

export function createNativeDownloadFiles() {
  const { default: blob } =
    require('react-native-blob-util') as typeof import('react-native-blob-util');
  const root = blob.fs.dirs.DocumentDir + '/mira-downloads';
  const android: AndroidDownloadFolder | undefined =
    Platform.OS === 'android' ? NativeModules.MiraDownloadFolder : undefined;

  async function download(url: string, path: string, referer?: string) {
    const response = await blob
      .config({ path, timeout: 30000, overwrite: true })
      .fetch('GET', url, referer ? { Referer: referer } : {});
    const { status, headers } = response.info();
    const contentType = Object.entries(headers).find(
      ([name]) => name.toLowerCase() === 'content-type',
    )?.[1];
    const file = await blob.fs.stat(path);
    if (
      status !== 200 ||
      !Number(file.size) ||
      (contentType &&
        !/^(image\/|application\/octet-stream\b)/i.test(String(contentType)))
    ) {
      throw new Error('Invalid chapter image');
    }
    return String(contentType ?? 'application/octet-stream').split(';', 1)[0];
  }

  return {
    root,
    exists: blob.fs.exists,
    list: blob.fs.ls,
    remove: blob.fs.unlink,
    async mkdir(path: string) {
      if (!(await blob.fs.exists(root))) await blob.fs.mkdir(root);
      await blob.fs.mkdir(path);
    },
    async download(url: string, path: string, referer?: string) {
      await download(url, path, referer);
    },
    external: android
      ? {
          choose: () => android.choose(),
          mkdir: (tree: string, name: string) => android.mkdir(tree, name),
          exists: (uri: string) => android.exists(uri),
          remove: (uri: string) => android.remove(uri),
          async download(
            url: string,
            folder: string,
            index: number,
            referer?: string,
          ) {
            const path =
              blob.fs.dirs.CacheDir +
              '/mira-download-' +
              Date.now() +
              '-' +
              index;
            try {
              const mime = await download(url, path, referer);
              return await android.copyPage(
                folder,
                String(index + 1),
                path,
                mime,
              );
            } finally {
              await blob.fs.unlink(path).catch(() => {});
            }
          },
        }
      : undefined,
  };
}
