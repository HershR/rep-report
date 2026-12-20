# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Rep Report — a local-first Expo/React Native workout tracking app for beginners (think Strong, but simpler). All persistent data lives in on-device SQLite via Drizzle ORM; there is no backend and no cloud sync. See `DESIGN.MD` for the full product spec.

## Commands

```bash
npx expo start          # JS/Metro dev server — the normal day-to-day loop (press i/a/w, or scan the QR with Expo Go / a dev client)
npm run ios             # `expo run:ios` — full NATIVE build + install of a dev client (needs Xcode); NOT just a dev server
npm run android         # `expo run:android` — full NATIVE build + install of a dev client (needs Android SDK/emulator)
npm run web             # `expo start --web` — NOTE: web is broken, see below
npx tsc --noEmit        # type-check the whole project
npm test                # jest (jest-expo preset); tests live in tests/, not src/
npx expo lint           # eslint (eslint-config-expo flat config); also `npm run lint`
npm run format          # prettier --write .
npx drizzle-kit generate   # generate a migration after editing src/db/schema.ts (uses drizzle.config.ts)
```

`npx expo start` is what you normally want — it serves JS over Metro to whatever's already installed (Expo Go or a dev client). Reserve `npm run ios`/`android` for when native code/deps changed and the client binary must be rebuilt; they compile the native project, which is slow. (There's also a `reset-project` script — it scaffolds a blank app and is not part of normal work.)

**Tests**: jest with the `jest-expo` preset (`jest.config.js`), tests under `tests/` (outside `src/` so Expo Router/Metro never see them), `TZ` pinned to America/New_York by `tests/setup/globalSetup.js`. DB tests run the real migrations on Node's built-in `node:sqlite` via `tests/helpers/sqlite.ts` (needs Node ≥ 22.13). Expo/RN modules can't run here, so keep logic you want tested in pure modules (like `src/db/migrate.ts`). Repositories are the exception: `tests/helpers/expoDrizzle.ts` runs drizzle's real expo-sqlite driver on `node:sqlite` with every migration applied, so a test can `jest.mock("@/db/client")` with it and exercise the repository's actual SQL (it also counts statements). Known bugs are pinned as `test.failing` with the code-review id — when you fix one, flip it to `test`. Migration `.sql` files are inlined into `migrations.js` at transform time and jest's cache keys on `migrations.js` alone, so after editing a `.sql` file run `npx jest --clearCache` (and start Metro with `--clear`) or tests run the old SQL.

**CI**: `.github/workflows/ci.yml` runs `npm ci --legacy-peer-deps`, tsc, eslint, `npm test -- --ci` and an iOS `expo export`. ESLint uses `eslint-plugin-react-hooks` v7 (forced to one copy via `overrides` in package.json) with the React Compiler rules as warnings — a new `react-hooks/*` warning usually means the compiler bailed out on that component.

**Inspecting the DB**: the on-device SQLite database can be browsed live in dev via Drizzle Studio (the `expo-drizzle-studio-plugin` dependency) — open it from the Expo CLI dev-tools menu (`shift+m` in the `expo start` terminal). This is the fastest way to confirm what actually got written to disk (invaluable for data/unit-conversion bugs).

### Verifying changes — read this before testing anything

**`expo-sqlite` does not work on web**, so `npm run web` / the web preview tools cannot be used to test this app — Expo Go on a physical device or simulator is the only way to actually run it. When you can't launch the app yourself, verify changes with:

1. `npx tsc --noEmit`, `npx eslint .` and `npm test` — must be clean (no new lint warnings).
2. A static `npx expo export --platform ios --output-dir <tmp-dir>` (delete the temp dir after) — confirms the bundle actually compiles, catching issues `tsc` alone won't (e.g. native module resolution).

Be upfront that anything requiring an actual device — animation feel, haptics, gesture behavior, layout on a real screen — is unverified until the user checks it.

**A hard-won gotcha on installing packages**: this project has a peer-dependency conflict between `sonner-native` (wants `react-native-worklets >= 0.6.1`) and the exact worklets version Expo Go's native binary actually ships for this SDK (`0.5.1`, pinned exactly, required by `react-native-reanimated`). Installs of _anything_ will trip this ERESOLVE error even when unrelated to worklets. Two consequences:

- You'll need `--legacy-peer-deps` (e.g. `npx expo install <pkg> -- --legacy-peer-deps`) to get past it.
- `--legacy-peer-deps` disables npm's peer-dependency auto-install for the _whole_ tree, which can silently drop packages that were only ever present as an auto-installed peer (this happened to `react-native-svg`, an undeclared peer of `lucide-react-native`). After any install that needed `--legacy-peer-deps`, diff `package.json`/run `npm ls` for missing/invalid entries before moving on — don't just assume the tree is still intact.
- Never bump `react-native-worklets` itself to satisfy a peer range — it must stay at the exact version Expo Go's native binary was built against, or the app crashes at runtime with a TurboModule argument-count mismatch. If a new package's peer range conflicts with it, bypass with `--legacy-peer-deps` instead of upgrading worklets.

## Architecture

Imports use the `@/` path alias for `src/` (e.g. `@/features/workouts/...`, `@/lib/units`) — configured in `tsconfig.json`; prefer it over long relative paths.

### Feature-based structure, not layer-based

```
src/features/<feature>/
  components/       # feature-specific UI
  hooks/            # TanStack Query wrappers around repository functions
  repositories/      # all DB access for this feature — the only place raw Drizzle queries live
  types.ts          # domain types (not raw DB row types, not raw WGER response shapes)
```

Features today: `exercises`, `workouts`, `templates`, `profile`, `measurements`, `personal-records`, `charts`, `backup`. Personal-record rules (which sets qualify, e1RM, ties) live only in `src/features/personal-records/prRules.ts`, shared by live PR detection and the records screens; the Records list's SQL (`recordCandidates.ts`) only narrows the candidate sets and leaves the decision to those rules.

**Screens (`src/app/**`) stay thin**: they compose components, call hooks, and trigger repository actions via those hooks — no raw SQL, no business logic, no data transformations in a screen file. Route files use Expo Router's file-based conventions (`(tabs)/`group for the bottom nav,`[param]` dynamic routes for detail screens).

**Repository pattern**: DB access is exclusively through named functions in `src/features/*/repositories/*.ts` (e.g. `startWorkout`, `completeWorkout`, `getWorkoutHistory`), each translating between Drizzle row shapes (`src/db/schema.ts`) and the feature's domain types. Hooks (`src/features/*/hooks/*.ts`) wrap these with `useQuery`/`useMutation`, own the query keys, and patch the query cache on mutation success — that's where caching/invalidation logic lives, not in screens or repositories.

**Query client** (`src/lib/queryClient.ts`): a global `MutationCache.onError` shows a generic error toast for any failed mutation, so a failed write is never silent. A mutation whose caller reports its own errors sets `meta: { handlesErrors: true }` to opt out. Defaults are `staleTime: Infinity` and `retry: false`: local reads only change through the app's own writes, so **every mutation must patch or invalidate the keys it affects** — nothing refetches on mount to cover for a missed one. Anything that follows the clock carries the day or week in its query key (`useToday`). WGER queries opt back in to retries (`shouldRetryWgerRequest`) and get a long `staleTime`; `focusManager` follows `AppState` so those refetch on return to the app. Settings (`appSettingsQueryOptions`) load before the navigator mounts and are refetched in place, never reset, after a restore or wipe, so screens never convert units with the fallback defaults.

**WGER API isolation**: all wger.de API code lives in `src/services/wger/` (`client.ts` does the fetches, `mappers.ts` normalizes raw WGER shapes into the app's own `ExerciseFilterOption`/`ExerciseSearchPage` types, `wgerApiTypes.ts`/`wgerSchema.ts` type the raw responses). UI and repositories never touch raw WGER response shapes directly — only the mapped domain types from `mappers.ts`.

**Active workout persistence**: an in-progress workout (`workoutSessions` status `"active"`) is the source of truth in SQLite the moment it's created — never held only in memory. Live and past workouts share one editor body, `WorkoutEditor` (`src/features/workouts/components/`), fed by two hooks with the same shape: `useActiveWorkoutEditor` writes straight through to SQLite (built on `useActiveWorkout`; `useActiveWorkoutBootstrap` starts or repeats the session and owns its error state), while `useCompletedWorkoutEditor` edits a draft that `saveCompletedWorkout` writes in one transaction. Fix editor behavior there, not in either screen. Live-workout writes take the session id from the caller, only touch a session that is still `active` (a stale screen's write throws, and the hook re-reads the workout), and return just the row they wrote, which the hook patches into the cached session (`utils/activeWorkoutCache.ts`). In the live workout, set-field edits are debounced (`SET_UPDATE_DEBOUNCE_MS`, 400ms, in `useActiveWorkoutEditor.ts`) through a `SetUpdateQueue` that drops pending edits for deleted sets; completion toggles commit immediately. `SetEntrySheet` has a `log` mode (ticks the set, starts rest, checks PRs) and an `edit` mode (writes values only); closing it (X, the backdrop or Android back) discards what was typed. Numeric set fields go through `useUnitTextInput`, which resolves against the value at focus. The rest timer's end time is persisted in `expo-sqlite/kv-store`, and its notification always uses the identifier `"rest-timer"`, so a restart can replace or cancel it. **Only one workout can be in progress**, and that's enforced by the database (a partial unique index on `workout_sessions.status WHERE status = 'active'`), not by UI checks: `startWorkout`/`repeatWorkout` return the existing active session instead of creating one, and `finishWorkout` is the single atomic way to end one. Zustand isn't used for workout data — only for genuinely ephemeral UI/session state if introduced.

### Database (Drizzle + expo-sqlite)

- Schema: `src/db/schema.ts`. Tables: `exercises`, `workoutTemplates` → `workoutTemplateExercises` → `workoutTemplateSets`, `workoutSessions` → `workoutSessionExercises` → `workoutSets`, `profile`, `measurements`, `appSettings`. All mutable tables carry `id` (UUID text), `createdAt`/`updatedAt` (UTC ISO text); `profile` and `appSettings` hold one row each with the fixed id `SINGLETON_ID` (write them with `ON CONFLICT`, never select-then-insert). Enums (`ExerciseSource`, `SetType`, `WorkoutSessionStatus`, `WeightUnit`/`DistanceUnit`/`HeightUnit`, `TrackingType`, `MeasurementType`) are `as const` arrays alongside the tables that use them, and the database enforces them with CHECK constraints, as it does booleans and `source = 'custom'` ⇔ no `wger_exercise_id`. Flags use `integer({ mode: "boolean" })` and the exercise muscle/equipment lists `text({ mode: "json" })`, so rows come out as `boolean`/`string[]` — never compare with `1`/`0` or `JSON.parse` by hand. Feature `types.ts` declare their own domain types; repositories map rows onto them (`mapRowToExercise` is the one exercise mapping) rather than re-exporting `$inferSelect` types.
- **How an exercise is logged is data, not a guess**: `exercises.tracking_type` is `weight_reps` or `duration_distance`. New exercises default it from the category (`trackingTypeForCategory` in `src/features/exercises/tracking.ts`: WGER's "Cardio" → duration); set inputs, PR detection, records and charts all read it through `isDurationTracked`. Never infer it from the exercise name — that heuristic turned barbell rows into cardio. Users can switch it per exercise on the exercise screen ("Track as"); logged sets keep whatever they hold.
- `src/db/client.ts` opens the sqlite connection and wraps it with `drizzle()` — it does **not** enable `foreign_keys`. `src/db/init.ts`'s `initializeDatabase()` runs migrations + seeds default `appSettings` and **memoizes its in-flight promise**; the root layout (`src/app/_layout.tsx`) holds the splash and doesn't mount the navigator until it resolves, so no screen (deep links included) touches the DB before migrations finish.
- **Migrations run through our own runner, never drizzle's `migrate()`**: `src/db/migrate.ts` (pure, testable) turns `foreign_keys` OFF *before* opening the transaction (SQLite ignores that pragma inside one, so drizzle-kit's table-rebuild `DROP TABLE` would otherwise cascade-delete child rows), applies pending migrations, runs `PRAGMA foreign_key_check` before COMMIT (dangling rows → rollback + `MigrationError`), then turns `foreign_keys` back ON. Bookkeeping is drizzle's `__drizzle_migrations` format. Call `runAppMigrations()` (sync, not memoized — restore uses it) rather than the runner directly; `createExpoExecutor` (`src/db/expoExecutor.ts`) adapts any expo-sqlite connection to it.
- **Routing is gated at the root**: `_layout.tsx` splits the stack with `Stack.Protected` on whether a profile exists (onboarding vs. everything else). Every route must be declared there inside the right guard — an undeclared route is mounted unprotected. Finishing onboarding, restoring and deleting all data don't navigate; they update the `["profile"]` query and the guard rebuilds the stack.
- **Multi-row writes run in one transaction**, and on expo-sqlite `db.transaction` is **synchronous**: it commits the moment the callback returns, so an `async` callback commits early with no error. Do the async reads first, then `db.transaction((tx) => { … tx.insert(t).values(rows).run() … })` with only `.get()`/`.all()`/`.run()` inside — see `insertActiveSession`, `finishWorkout`, `saveCompletedWorkout` and `saveWorkoutTemplate`. Editors save by replacing children wholesale inside that transaction rather than diffing in the screen; nothing references session-exercise/set or template-exercise/set ids, so this is safe. `order_index` may have gaps (deletes don't renumber): always `ORDER BY` it, append at `MAX + 1` inside the write's transaction, and number rows in the UI by array position.
- After editing `schema.ts`, generate a migration with `npx drizzle-kit generate` (writes to `src/db/migrations/`, registered in `migrations.js`) — migrations are applied automatically on app start via `initializeDatabase()`. Then **read the generated SQL**, because drizzle-kit 0.31 gets a few things wrong for SQLite: write CHECKs and expression indexes with `sql.raw` on bare column names (it table-qualifies column references, which a `__new_x` table rebuild can't resolve), and fix its backtick-quoting of expression indexes by hand (see 0005's `exercises_name_idx`). A table rebuild copies rows with `INSERT … SELECT`: when the new table adds a constraint, make that SELECT normalize old rows (0005 shows how) — a copy that violates a CHECK fails the migration and the app can't start. Test each migration against old data on `node:sqlite` (`tests/db/`).
- **Backup**: `src/features/backup/` exports a SQLite snapshot of the live DB (expo-sqlite `backupDatabaseSync`, journal mode DELETE so it's one self-contained `.db` file), saved to a folder the user picks or handed to the share sheet. Restore validates the picked file in a private temp copy (integrity + FK check, no triggers/views, migration lineage via `assessBackupVersion`), migrates it forward with the same runner, then snapshots the live DB and copies the backup over it — on any failure the snapshot is copied back, so a bad file changes nothing. Older backups restore; only backups from a newer app version are refused. Legacy v1 JSON backups are restore-only: `src/features/backup/legacyBackup.ts` (pure, tested) validates them with zod schemas frozen at migration 0003 and writes the rows into a temp DB migrated only to 0003; `legacyBackupRepository.ts` then hands that file to the SQLite restore path, which migrates it forward. Leave those schemas alone when the live schema changes. When you add a table, add it to `APP_TABLE_NAMES` and `deleteEverything` in `backupRepository.ts`. This is the only way a user's data survives a reinstall.
- Units are stored canonically (km for distance, kg for weight, cm for lengths — measurements included: kg for weight, cm for the rest, so they store no unit) and converted only at the display/input boundary based on `appSettings`'s `distanceUnit`/`weightUnit`/`heightUnit` — don't add a second unit-conversion path; extend `src/lib/units.ts`. Parse typed numbers with its `parseDecimal` (accepts a comma decimal separator, rejects negatives, exponents and hex), never bare `Number()`/`parseFloat`. When committing an input that was pre-filled from a stored value, use `resolveWeightText`/`resolveDistanceText`/`resolveLengthText` with that stored value: display text is rounded, so re-parsing it drifts the stored number (60 kg → "132.28" lb → 60.0012 kg), which used to fire false PRs.

### UI system

Built on **React Native Reusables (RNR)** — a shadcn/ui-style component set for RN — plus **NativeWind v4** (`className` styling). Primitives live in `src/components/ui/` (`button`, `input`, `label`, `text`, `tabs`, `dialog`, `alert-dialog`, `accordion`, `sheet`, `skeleton`, `textarea`, `separator`, `icon`), each thinly wrapping a matching `@rn-primitives/*` headless package with `cva` variants and `cn()` (`src/lib/utils.ts`) for class merging. `src/components/ConfirmDialog.tsx` is an app-level wrapper over `AlertDialog` used for essentially every destructive-action confirmation.

- **Design language** (mockups in `design/*.dc.html`): hairline-separated full-bleed rows and bordered panels, not shadcn cards (`card` was removed). Reuse `src/components/common/`: `ListRow` (settings/navigation/history rows), `ChoiceChip` (option pills), and `LoadingState` / `EmptyState` / `ErrorState` for every non-content state — don't hand-roll spinners, "Loading..." text or retry cards.
- **Type scale**: `Text` variants are `screenTitle`, `hero`, `itemTitle`, `cardTitle`, `body`, `meta`, `sectionLabel`, `microLabel`, `numeral`. The old shadcn variants (`h1`–`h4`, `muted`, ...) are gone. Mono labels (`meta`, `sectionLabel`, `microLabel`) take uppercased strings at the call site.
- **Copy conventions**: sentence case for every title and button. In-screen destructive actions are a full-width ghost button with `text-destructive` at the bottom of the screen; the `ConfirmDialog` carries the destructive-variant button.

- **Theme**: the app is **dark-only**. `src/lib/theme.ts` exports a flat `THEME` token object (HSL strings, mirrored as CSS variables in `global.css` for NativeWind) and `NAV_THEME` for `@react-navigation/native`; `_layout.tsx` pins NativeWind's scheme to dark. Use tokens directly in JS (`THEME.primary`) — there is no `THEME[scheme]`. Don't add `dark:` classes: with the scheme pinned they always apply and silently override `className`s passed in, which is why they were folded out of the primitives. `chart1`–`chart5` aren't Tailwind utilities; read `THEME.chartN` in JS. Skia (charts) can't parse the space-separated HSL form — convert with `hslStringToRgb` (`src/features/charts/color.ts`).
- **`Sheet` (`src/components/ui/sheet.tsx`) is hand-built**, not upstream RNR — RNR has no bottom-sheet component. It's built on `@rn-primitives/dialog`, pinned to the bottom edge, and renders in `FullWindowOverlay` on iOS like `Dialog`/`AlertDialog`. There is no drag-to-dismiss gesture: it closes through the X, the backdrop, Android back, or the consumer's own buttons.
- **`src/components/common/CustomScreen.tsx`** is the one legacy component that was kept permanently (no RNR equivalent) — every screen wraps its content in `<CustomScreen>`. Everything else that used to live in `src/components/common/` (`CustomButton`/`CustomCard`/`CustomText`, the old `src/theme/*` hex-token system) was migrated away and deleted; see `UIMigration.md`'s Changelog for the full phase-by-phase history if you need archaeology on why something looks the way it does.
- **Animation**: `react-native-reanimated` throughout (`withTiming`/`withSpring`/`FadeIn`/`FadeOut`/etc.), always chained with `.reduceMotion(ReduceMotion.System)`. **NativeWind's `className` interop is not registered for `Animated.View`** — animated components either use inline `style`/`useAnimatedStyle` (not `className`) or go through `src/components/ui/native-only-animated-view.tsx` (`NativeOnlyAnimatedView`), a wrapper that only animates on native and just renders children on web. `src/components/ui/fade-in-view.tsx` is a ready-made fade-in wrapper for list/card entrances. Toasts use `sonner-native` (`<Toaster/>` mounted once in `_layout.tsx`), not a custom overlay. `AnimationOpportunities.md` and `plans/*.md` document specific animation decisions/rationale if you need the reasoning behind a particular value.

### Non-goals (don't add unless explicitly asked)

Cloud sync, user accounts, social features, subscriptions, AI coaching, nutrition tracking, wearable integrations. Charts and personal records *are* in scope (v2). The v2 beta is **offline-only**: user data never leaves the device, and the WGER exercise API is the only network service — don't add analytics, crash reporting or other remote services. This is an MVP-scoped local workout tracker — check `DESIGN.MD` section 2.2 before assuming a "future goal" should be built now.

### Code style conventions carried over from this project's original ruleset

- Strict TypeScript: explicit types/interfaces, discriminated unions for variants, no `any`.
- Function components only; prefer small components + custom hooks over large screens or deep prop chains.
- Prefer built-in Expo/RN solutions over new dependencies; don't add a library casually (see the peer-dependency gotcha above for why this matters concretely here).
- `FlashList` (not `FlatList`) for any sizable list — see `saved.tsx`'s discriminated-union-rows + `getItemType` pattern for a mixed-content-type list.

## agent-device

Use agent-device only for app/device automation tasks.
Before planning device work, run `agent-device --version` and read `agent-device help workflow`.
For TV, Fire TV, or Vega OS tasks, read `agent-device help tv`.
For exploratory QA, read `agent-device help dogfood`.
For logs, network, audio, traces, or runtime failures, read `agent-device help debugging`.
For React Native component trees, props/state/hooks, slow renders, or rerenders, read `agent-device help react-devtools`.
For React Native JavaScript heap growth, heap snapshots, or retained-object leaks, read `agent-device help cdp`.
For React Native apps, overlays, Metro/Fast Refresh blockers, and routing to React DevTools or debugging evidence, read `agent-device help react-native`.

Use the CLI in the integrated terminal.
If `agent-device` is not on PATH but the user installed it globally in another shell, resolve the absolute binary path instead of using `npx -y agent-device@latest`.
Prefer `open -> snapshot -i -> act -> re-snapshot -> verify -> close` where supported; otherwise follow target-specific help.
Keep mutating commands against one session serial.
