<div align="center">
  <img src="src/assets/mira-logo.png" alt="Mira app logo (ミラ)" width="144">

  <h1>Mira</h1>

  <p>An open-source manga reader for MangaDex, built with React Native and TypeScript.</p>

  <a href="https://github.com/winnerx0/Mira/releases"><img alt="GitHub downloads" src="https://img.shields.io/github/downloads/winnerx0/Mira/total"></a>
  <a href="https://github.com/winnerx0/Mira/actions/workflows/ci-draft-release.yml"><img alt="Rolling draft CI status" src="https://img.shields.io/github/actions/workflow/status/winnerx0/Mira/ci-draft-release.yml?branch=main"></a>
  <a href="https://github.com/winnerx0/Mira/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/winnerx0/Mira"></a>
</div>

## Download

[![Latest stable release](https://img.shields.io/github/v/release/winnerx0/Mira?label=Stable&style=for-the-badge)](https://github.com/winnerx0/Mira/releases/latest)

Mira supports Android 8.0 and later. If you are unsure which APK to choose, download `neko-universal.apk` from the latest release.

## Features

- Search [MangaDex](https://mangadex.org/) and browse the [AniList](https://anilist.co/) catalog.
- Organize manga into library categories and resume chapters from your reading history.
- Filter chapters and adjust the reader to suit how you read.
- Download supported chapters and open them offline from **Settings → Downloads**. On Android, choose a storage location in **Settings → Download folder**.
- Track reading progress with AniList from **Settings → Tracking**.
- Select a cover from the artwork gallery and personalize the app with light or dark themes.
- Link an AniList title to its MangaDex edition with **Merge MangaDex**.
- Use **Add merge source** on manga details to link chapters from multiple supported sources.

## Backup and sync

Open **Settings → Backup and sync** to export a `.tachibk` file or import one from Mira or Neko. Mira restores supported titles, categories, read marks, reading history, and supported source links. Downloaded chapter files and account credentials stay on the original device.

Connect a [MangaDex personal API client](https://api.mangadex.org/docs/02-authentication/personal-clients/) to import follows or send your Mira library to MangaDex. Both actions add titles and preserve existing entries.

## AniList sign-in

Mira uses the AniList client ID in `app.json`. Register `mira://anilist-auth` as the redirect URI for that client. Public catalog searches work without signing in.

## Development

Use Node.js 22.11 or later. Install dependencies from the repository root:

```sh
npm ci
```

Start Metro:

```sh
npm start
```

Run the app on Android or iOS:

```sh
npm run android
npm run ios
```

Build Android directly with Gradle:

```sh
cd android
./gradlew assembleDebug
```

Run the JavaScript checks:

```sh
npm run typecheck
npm run lint
npm run format:check
npm test -- --ci
```

See the [React Native setup guide](https://reactnative.dev/docs/set-up-your-environment) for platform requirements.

### Release CI

The [rolling draft workflow](.github/workflows/ci-draft-release.yml) runs on pushes to `main` and when a new Git tag is pushed. Both runs build signed Android APKs. A push to `main` updates the rolling draft. Publish it with the APK version listed in the draft notes so the in-app updater can verify it. Tagged builds upload their APKs to the workflow run.

In **Settings → About**, select **Check for updates**. On Android, **Download and install** opens the Android installer after the download completes.

## Contributors

Thanks to everyone who has contributed to Mira and to the [Neko](https://github.com/nekomangaorg/Neko) project.

[View Mira contributors](https://github.com/winnerx0/Mira/graphs/contributors) · [Report an issue](https://github.com/winnerx0/Mira/issues)

## Disclaimer

Mira is an unofficial reader. It does not host manga and is not affiliated with the content providers it connects to.

## License

Mira is licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE).
