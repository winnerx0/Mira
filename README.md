# Mira

Mira is an open-source manga reader built with React Native and TypeScript. It uses MangaDex for manga and chapter data. The React Native application in the repository root is the maintained application.

## Features

- Search MangaDex or select **Browse → AniList** to search the AniList catalog.
- Save manga to a library. Mira stores manga details and covers in its local cache.
- Read chapters with reader controls, chapter filters, and reading progress.
- Track manga with AniList. Link an account from Settings → Tracking.
- Choose manga covers and use themes based on the selected cover.
- View recent reading activity and manga details, including available AniList information.
- Open an AniList title and select **Merge MangaDex** to choose a matching edition.
- Use **Add merge source** on either catalog’s detail screen to link chapters from another source.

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

## License

Mira is licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE).
