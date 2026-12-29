export function createNativeDownloadFiles() {
  const { default: blob } =
    require('react-native-blob-util') as typeof import('react-native-blob-util');
  const root = blob.fs.dirs.DocumentDir + '/mira-downloads';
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
      const response = await blob
        .config({ path, timeout: 30000 })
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
    },
  };
}
