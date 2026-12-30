import { miraRepository, parseMiraRelease } from '../src/data/updates/releases';

const sha256 = 'ab'.repeat(32);

function published(tag = 'v0.0.10') {
  return {
    tag_name: tag,
    draft: false,
    prerelease: false,
    assets: [
      {
        name: 'neko-universal.apk',
        state: 'uploaded',
        browser_download_url:
          miraRepository + '/releases/download/' + tag + '/neko-universal.apk',
        size: 123456,
        digest: 'sha256:' + sha256,
      },
    ],
  };
}

test('offers a newer stable version and the verified universal APK', () => {
  const release = parseMiraRelease(published(), '0.0.9');
  expect(release).toEqual({
    version: '0.0.10',
    newer: true,
    url: miraRepository + '/releases/tag/v0.0.10',
    apk: {
      url: miraRepository + '/releases/download/v0.0.10/neko-universal.apk',
      size: 123456,
      sha256,
    },
  });
  expect(parseMiraRelease(published(), '0.0.10').newer).toBe(false);
  expect(parseMiraRelease(published(), '0.1.0').newer).toBe(false);
});

test('leaves the release page available when an APK is outside the repository or lacks a digest', () => {
  const release = published();
  release.assets[0].browser_download_url =
    'https://example.org/neko-universal.apk';
  expect(parseMiraRelease(release, '0.0.9').apk).toBeUndefined();

  const unsignedMetadata = published();
  unsignedMetadata.assets[0].digest = '';
  expect(parseMiraRelease(unsignedMetadata, '0.0.9').apk).toBeUndefined();
});

test('rejects draft, prerelease, and unversioned release metadata', () => {
  expect(() =>
    parseMiraRelease({ ...published(), draft: true }, '0.0.9'),
  ).toThrow();
  expect(() =>
    parseMiraRelease({ ...published(), prerelease: true }, '0.0.9'),
  ).toThrow();
  expect(() => parseMiraRelease(published('latest'), '0.0.9')).toThrow();
});
