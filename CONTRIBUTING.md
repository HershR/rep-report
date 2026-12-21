# Contributing

Thanks for your interest in Rep Report. This guide covers setting up the project, the checks a change must pass, and the conventions the code follows. For how the code is organised, read [ARCHITECTURE.md](ARCHITECTURE.md).

## Contents

- [Setup](#setup)
- [Running the app](#running-the-app)
- [Demo data and inspecting the database](#demo-data-and-inspecting-the-database)
- [Checks before a pull request](#checks-before-a-pull-request)
- [Tests](#tests)
- [Database changes](#database-changes)
- [Installing packages](#installing-packages)
- [Code conventions](#code-conventions)
- [Pull requests](#pull-requests)
- [Forking the app](#forking-the-app)
- [Files for AI coding assistants](#files-for-ai-coding-assistants)

## Setup

You need:

- [Node.js](https://nodejs.org/) 22.13 or newer. The database tests use Node's built-in `node:sqlite`. CI runs Node 26.
- An Android phone with [Expo Go](https://play.google.com/store/apps/details?id=host.exp.exponent), or an Android emulator.

```bash
git clone https://github.com/HershR/rep-report.git
cd rep-report
npm install
```

There's no `.env` file, API key or backend to set up. The WGER exercise API needs no key.

## Running the app

```bash
npx expo start
```

Scan the QR code with Expo Go, or press `a` to open the Android emulator. This is the normal development loop: Metro serves the JavaScript, and edits reload on the device.

- **The web build doesn't work.** expo-sqlite has no web support, so `npm run web` and browser previews can't run the app. Use a phone or an emulator.
- **`npm run android` / `npm run ios`** do a full native build of a development client. You only need them when native dependencies change.
- **Releases are Android-only.** CI also compiles the iOS JavaScript bundle on every push, but there are no iOS releases.

## Demo data and inspecting the database

**Demo data.** A fresh install has nothing to show on the Progress, Records and History screens. In a development build, open **Settings** (from Home or Profile) and scroll to the **Developer** section:

- **Seed demo data** fills the database with a realistic training history, templates and measurements. It works offline.
- **Clear demo data** removes it again.

Seeded rows have ids starting with `demo-`. The section isn't included in release builds (it's behind `__DEV__`).

**Drizzle Studio.** To see what's actually on disk, open Drizzle Studio while `npx expo start` is running: press `shift+m` in that terminal and choose the Drizzle Studio plugin. This is the quickest way to check a data or unit-conversion bug.

## Checks before a pull request

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs these on every push and pull request. Run them locally first:

```bash
npx tsc --noEmit
npx eslint .
npm test
npx expo export --platform ios --output-dir dist-ci
```

- **`tsc`, `eslint` and the tests must be clean.** ESLint reports React Compiler bail-outs as warnings (`react-hooks/*`). Don't add new warnings: a new one usually means the compiler skipped your component.
- **The export** makes sure the bundle compiles, which catches problems `tsc` can't, such as a native module that doesn't resolve. `dist-ci/` is ignored by git.
- **Typed routes** come from `.expo/types/router.d.ts`, which Metro writes. After adding a route, start `npx expo start` once before trusting `tsc`.
- **Try UI changes on a device.** The checks can't tell you how a screen looks, feels or animates. Say in your pull request what you tried and on which device.

## Tests

- Tests live in `tests/`, mirroring `src/`. They're kept out of `src/` so Expo Router and Metro never see them.
- Jest uses the `jest-expo` preset. The time zone is pinned to America/New_York (`tests/setup/globalSetup.js`), so date tests behave the same everywhere.
- **Pure logic** (rules, maths, parsing) is the easiest to test. Keep new logic in plain modules with no React or Expo imports where you can.
- **Database code runs for real.** `tests/helpers/sqlite.ts` runs the app's migrations on `node:sqlite`. `tests/helpers/expoDrizzle.ts` runs Drizzle's real expo-sqlite driver on top of it, so a repository test can mock `@/db/client` and exercise the actual SQL:

  ```ts
  jest.mock("@/db/client", () =>
    jest
      .requireActual<
        typeof import("../../helpers/expoDrizzle")
      >("../../helpers/expoDrizzle")
      .createTestDrizzle(),
  );
  ```

  See [`tests/features/workouts/activeWorkoutRepository.test.ts`](tests/features/workouts/activeWorkoutRepository.test.ts). Tests that need the same rows share builders such as `tests/helpers/workoutRows.ts`.

- **Components** are tested with `@testing-library/react-native` (`*.test.tsx`, see `tests/features/exercises/components/`). Mock the repository the hooks call, and give the test's `QueryClient` `gcTime: Infinity` so no timer keeps Jest running.
- **If a new import fails to parse** in Jest, the package probably ships untranspiled code. Add it to `transformIgnorePatterns` in [`jest.config.js`](jest.config.js).
- Native Expo modules can't run in Jest.

## Database changes

1. Edit [`src/db/schema.ts`](src/db/schema.ts).
2. Generate a migration:

   ```bash
   npx drizzle-kit generate
   ```

3. **Read the generated SQL.** drizzle-kit gets some SQLite cases wrong; [ARCHITECTURE.md](ARCHITECTURE.md#migrations) lists what to look for.
4. Add a test in `tests/db/` that runs the migration against data in the old shape.
5. Run `npx jest --clearCache`, and start Metro with `npx expo start --clear`. Migration SQL is inlined at build time and both caches miss the change otherwise.
6. For a new table, add it to `APP_TABLE_NAMES` and `deleteEverything` in [`backupRepository.ts`](src/features/backup/repositories/backupRepository.ts).

Migrations run automatically the next time the app starts.

## Installing packages

The repo's [`.npmrc`](.npmrc) sets `legacy-peer-deps=true`. `sonner-native` asks for `react-native-worklets` 0.6.1 or newer, but worklets must stay at the exact version Expo Go ships (0.5.1). Without this setting npm refuses to install anything.

- **Never upgrade `react-native-worklets`** to satisfy a peer range. A version that doesn't match Expo Go's native binary crashes the app at runtime.
- **Use `npx expo install <package>`** for Expo and React Native packages, so you get the version that matches the SDK.
- **After any install, check nothing went missing.** With `legacy-peer-deps`, npm no longer installs peer dependencies for you, and a package that was only there as someone's peer can disappear. Run `npm ls` and diff `package.json`.
- **Prefer what's already in the project** or built into Expo over a new dependency.

## Code conventions

The full list is in [ARCHITECTURE.md](ARCHITECTURE.md). The ones reviews check most often:

**TypeScript**

- Strict mode. No `any`; use discriminated unions for variants.
- Import with the `@/` alias for `src/` (`@/features/workouts/...`), not long relative paths.
- Function components only. Prefer small components and custom hooks over large screens.

**Data**

- Screens in `src/app/` stay thin. SQL goes in a feature's `repositories/`, cache logic in its `hooks/`.
- Query keys come from the feature's `queryKeys.ts`. Every mutation patches or invalidates what it changes.
- Multi-row writes go in one transaction, and on expo-sqlite that transaction must be synchronous.
- Store metric units. Convert only for display and input, through `src/lib/units.ts`. Parse typed numbers with `parseDecimal`.

**UI**

- Use the components in `src/components/common/` and the `Text` variants rather than one-off styles.
- Use `LoadingState`, `EmptyState` and `ErrorState` for every non-content state.
- The app is dark-only: no `dark:` classes.
- Use sentence case for titles and buttons.

**Formatting**

Prettier formats the code. Run `npm run format`.

**Comments**

- Explain why the code is the way it is: an invariant, a platform quirk, a non-obvious decision.
- Don't narrate what the code plainly does.
- Put the history of a fix ("this used to...") in the commit message, not in a comment.

**Scope**

Rep Report is offline-only by design. Don't add cloud sync, accounts, analytics, crash reporting or any other remote service. The WGER exercise API is the only network service. Open an issue first if you want to propose a bigger feature.

## Pull requests

1. Branch from `master`, and open the pull request against `master`.
2. Keep each pull request to one change, and explain what it changes and why.
3. Make sure the [checks](#checks-before-a-pull-request) pass, and say how you tested on a device.
4. Include a migration and a migration test if you changed the schema.

## Forking the app

The code is MIT-licensed (see [LICENSE](LICENSE)). If you're publishing your own build, change the values that identify the original app.

**Required changes**

In [`app.json`](app.json):

- `name`, `slug` and `scheme`: your app's name, project slug and deep-link scheme.
- `owner` and `extra.eas.projectId`: these point at the original author's Expo account. Remove `extra.eas.projectId` and run `eas init` to create your own project.
- `android.package`: your own application id. Two apps with the same id can't be installed side by side.
- `ios.bundleIdentifier`: add one if you build for iOS.

Also replace:

- **Icons and splash images** in `src/assets/images/`.
- **README links** that point at this repository's releases.

**Optional changes**

- **Build profiles.** [`eas.json`](eas.json) has `development`, `preview` and `production` profiles. Build numbers are kept on Expo's servers (`appVersionSource: remote`), so your project starts its own count.
- **The v1 import.** The one-time import of the original v1 app's data (`src/features/backup/v1Import.ts` and `repositories/v1ImportRepository.ts`, called from `_layout.tsx`) does nothing when there's no v1 data. You can leave it or remove it.

**Keep**

- **The database file name** (`rep-report.db` in `src/db/client.ts`). Changing it after release makes existing installs start empty.
- **WGER attribution.** Exercise data and images come from [WGER](https://wger.de) under WGER's own license. Keep the credit.

## Files for AI coding assistants

Some files in the repo are written for AI coding tools rather than people. If you don't use one, you can ignore them:

- **[`AGENTS.md`](AGENTS.md)**: the instructions for AI coding agents. Codex, Cursor, Copilot and most other agents read this file. It's also the most detailed list of the codebase's rules, so it's worth skimming if ARCHITECTURE.md doesn't answer a question. When you change a rule, update AGENTS.md along with ARCHITECTURE.md or CONTRIBUTING.md.
- **[`CLAUDE.md`](CLAUDE.md)**: Claude Code reads this file name, so it only imports AGENTS.md. Don't add rules to it.
- **`.agents/` and `skills-lock.json`**: third-party agent skills, vendored for AI tools.
- **[`DESIGN.MD`](DESIGN.MD)**: the original design brief the app was built from. It's partly out of date: the tabs, folders and "future goals" no longer match the app. Trust the code and ARCHITECTURE.md where they differ.
