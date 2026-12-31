import { base64Decode, base64Encode } from '@bufbuild/protobuf/wire';
import { MAX_BACKUP_BYTES } from './libraryBackup';

function nativeFiles() {
  const { default: blob } =
    require('react-native-blob-util') as typeof import('react-native-blob-util');
  const picker =
    require('@react-native-documents/picker') as typeof import('@react-native-documents/picker');
  return { fs: blob.fs, picker };
}

export async function saveBackupFile(bytes: Uint8Array) {
  const { fs, picker } = nativeFiles();
  const name =
    'Mira-' + new Date().toISOString().replace(/[:.]/g, '-') + '.tachibk';
  const path = fs.dirs.CacheDir + '/' + name;
  try {
    await fs.writeFile(path, base64Encode(bytes), 'base64');
    const [result] = await picker.saveDocuments({
      sourceUris: ['file://' + encodeURI(path)],
      mimeType: 'application/octet-stream',
      fileName: name,
      copy: true,
    });
    if (result.error) throw new Error('Could not save backup');
    return true;
  } catch (error) {
    if (
      picker.isErrorWithCode(error) &&
      error.code === picker.errorCodes.OPERATION_CANCELED
    )
      return false;
    throw error;
  } finally {
    await fs.unlink(path).catch(() => {});
  }
}

export async function pickBackupFile() {
  const { fs, picker } = nativeFiles();
  let path: string | undefined;
  try {
    const [file] = await picker.pick({
      type: picker.types.allFiles,
      mode: 'import',
    });
    if (file.size !== null && file.size > MAX_BACKUP_BYTES)
      throw new Error('Backup is too large');
    const [copy] = await picker.keepLocalCopy({
      files: [
        { uri: file.uri, fileName: 'mira-restore-' + Date.now() + '.tachibk' },
      ],
      destination: 'cachesDirectory',
    });
    if (copy.status !== 'success') throw new Error('Could not read backup');
    path = decodeURI(copy.localUri.replace(/^file:\/\//, ''));
    if (Number((await fs.stat(path)).size) > MAX_BACKUP_BYTES)
      throw new Error('Backup is too large');
    return base64Decode(await fs.readFile(path, 'base64'));
  } catch (error) {
    if (
      picker.isErrorWithCode(error) &&
      error.code === picker.errorCodes.OPERATION_CANCELED
    )
      return;
    throw error;
  } finally {
    if (path) await fs.unlink(path).catch(() => {});
  }
}
