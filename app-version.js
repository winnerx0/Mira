const { readFileSync, writeFileSync } = require('node:fs');
const { version } = require('./package.json');

// Neko reserves one digit for the minor version and two for the patch.
if (!/^(0|[1-9]\d*)\.\d\.(0|[1-9]\d?)$/.test(version)) {
  throw new Error('Use major.minor.patch with minor 0–9 and patch 0–99.');
}
const [major, minor, patch] = version.split('.').map(Number);
const build = major * 1000 + minor * 100 + patch;
if (build === 0) {
  throw new Error('The minimum app version is 0.0.1.');
}

function updateSettings(path, settings) {
  let content = readFileSync(path, 'utf8');
  for (const [pattern, replacement] of settings) {
    if (!pattern.test(content)) {
      throw new Error(`Missing version setting ${pattern} in ${path}`);
    }
    content = content.replace(pattern, replacement);
  }
  return content;
}

const android = 'android/app/build.gradle';
const ios = 'ios/Neko.xcodeproj/project.pbxproj';
const files = {
  [android]: updateSettings(android, [
    [/\bversionCode \d+/g, `versionCode ${build}`],
    [/\bversionName "[^"]*"/g, `versionName "${version}"`],
  ]),
  [ios]: updateSettings(ios, [
    [
      /CURRENT_PROJECT_VERSION = [^;]+;/g,
      `CURRENT_PROJECT_VERSION = ${build};`,
    ],
    [/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`],
  ]),
};

const lock = require('./package-lock.json');
if (lock.version !== version || lock.packages[''].version !== version) {
  lock.version = version;
  lock.packages[''].version = version;
  files['package-lock.json'] = JSON.stringify(lock, null, 2) + '\n';
}

for (const [path, content] of Object.entries(files)) {
  if (readFileSync(path, 'utf8') === content) {
    continue;
  }
  if (process.argv.includes('--write')) {
    writeFileSync(path, content);
  } else {
    console.error(
      `${path} must match ${version} (${build}). Run npm run version:sync.`,
    );
    process.exitCode = 1;
  }
}
