# Neko

Neko is an open-source MangaDex reader built with React Native and TypeScript.
The React Native application is the only maintained application in this repository.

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

See the [React Native setup guide](https://reactnative.dev/docs/set-up-your-environment)
for platform requirements.

## License

Neko is licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE).
