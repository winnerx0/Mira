# React Native Repository Cutover

- **Date**: 2026-12-27
- **Status**: Accepted
- **Supersedes**: 2026-12-25-react-native-platform-migration.md

## Context

The React Native app has replaced the legacy Android app as Neko's maintained application. Keeping both apps and their build systems in the repository root adds duplicate source and CI paths.

## Decision

Make the React Native TypeScript app the repository's only application. Place its JavaScript, TypeScript, Android, and iOS project files at the repository root. Remove the legacy Kotlin application and its Gradle modules.

Keep the Android Room version 46 schema under `docs/legacy/android-room-schemas/` as migration reference data. Keep older ADRs and proposals as historical documentation.

Use TypeScript for application behavior. Keep platform host code small and avoid Neko-owned Kotlin source. Android builds still use Gradle to package the React Native app.

## Consequences

- **Positive**: The root scripts, CI workflows, and documentation describe one application and one JavaScript toolchain.
- **Trade-offs**: The legacy Kotlin app is no longer available as a reference implementation. Android-specific behavior must be implemented in React Native or a focused native module.
