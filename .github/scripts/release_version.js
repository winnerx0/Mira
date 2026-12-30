const installedVersion = require('../../package.json').version;

function versionNumber(version) {
  const [major, minor, patch] = version.split('.').map(Number);
  return major * 1000 + minor * 100 + patch;
}

const versionTag = /^v((?:0|[1-9]\d*)\.\d\.(?:0|[1-9]\d?))$/;
const taggedVersion =
  process.env.GITHUB_REF_TYPE === 'tag'
    ? versionTag.exec(process.env.GITHUB_REF_NAME ?? '')?.[1]
    : undefined;
const published = versionTag.exec(process.env.PREVIOUS_RELEASE ?? '')?.[1];
const next = published ? versionNumber(published) + 1 : 1;
const nextVersion = [
  Math.floor(next / 1000),
  Math.floor(next / 100) % 10,
  next % 100,
].join('.');

process.stdout.write(
  taggedVersion ??
    (versionNumber(installedVersion) >= next ? installedVersion : nextVersion),
);
