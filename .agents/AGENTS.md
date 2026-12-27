# Neko Agent Rules

## Project & Build Commands

- **Layout**: React Native app in the repository root, with TypeScript code in `src/`, Android and iOS hosts in `android/` and `ios/`, and documentation in `docs/`.
- **Verify Commands**: Run `npm run typecheck`, `npm run lint`, `npm run format:check`, and `npm test -- --ci`. Build Android with `cd android && ./gradlew assembleDebug`.

## Workflow & Git

- **Supervisor Mode (`as a supervisor` or Any Subagent Delegation)**: When the user asks for supervisor mode or when you need to spawn any subagent, immediately read `.agents/agents/supervisor.md` and follow its workflow (visible sibling Herdr panes when inside Herdr, falling back to `invoke_subagent` only outside Herdr).
- **Never Commit/Push to `main` or Run Destructive Git Actions**: Never run `git commit` or `git push` on `main`. Check `git branch --show-current` first; if on `main`, pull `main` and switch to a non-`main` branch. Never run `git push --force`, `git reset --hard`, `git clean -fd`, or delete archived Android schemas or `docs/adr/*` without explicit user approval.
- **Git Staging & Delivery**: Never run `git commit` or `git push` in standalone sessions or worker subagents. In standalone sessions, stage only task-owned files (`git add <paths>`) without committing, and never stage secrets/keystores (`local.properties`, `*.keystore`, `*.jks`, `.env`) or stray `PR_REVIEW_*.md` files. In delegated worker subagents, leave changes unstaged (`git add` forbidden). Only `supervisor` commits, pushes, and opens PRs (see `.agents/agents/supervisor.md` for the 10-second branch prompt and Phase 6 delivery).
- **Conventional Commits & PR Template**: Use Conventional Commits with `ref:` instead of `refactor:` and no scope in parentheses (use `style: description`, not `style(scope): description`). Always follow `.github/pull_request_template.md` when opening or drafting a GitHub PR.

## Docs & Architecture

- **Simplified Technical English (STE)**: Write all documentation (`docs/`, Markdown) and code comments (KDoc, inline) in Simplified Technical English. Use short, direct, active-voice sentences with one idea per sentence. Avoid idioms and filler words.
- **Architecture Decision Records (`docs/adr/`)**: Check `docs/adr/README.md` before macro architectural changes. Keep ADRs design-specific, named `yyyy-mm-dd-<slug>.md`, with a `Date: yyyy-mm-dd` header. Never delete an ADR; create a new dated ADR to supersede an old one. Newer ADRs override older ADRs on conflict.

## React Native

- **TypeScript**: Keep application logic in TypeScript. Use typed interfaces at service, store, and navigation boundaries.
- **Strings**: Add user-facing strings to `src/i18n/` and use the existing i18n helpers.
- **Dependencies**: Declare JavaScript dependencies in `package.json` and commit the matching `package-lock.json`.
- **Native hosts**: Keep platform-specific code small. Do not add Kotlin application sources; use TypeScript or Java for Android host code unless a required native dependency forces Kotlin.
- **Formatting**: Run `npm run format:check`, `npm run lint`, and `npm run typecheck` after code changes.
