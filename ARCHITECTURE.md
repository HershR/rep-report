# Architecture

How Rep Report's code fits together. Read this after the [README](README.md) and before your first change. [CONTRIBUTING.md](CONTRIBUTING.md) covers setup, checks and the pull-request process.

Rep Report is a local-first app. Everything the user records lives in one SQLite database on the device. There is no backend and no account. The only network service is the [WGER](https://wger.de) exercise API, used for exercise search and details.

## Contents

- [The layers](#the-layers)
- [Where things live](#where-things-live)
- [Startup and routing](#startup-and-routing)
- [Data loading and caching](#data-loading-and-caching)
- [The database](#the-database)
- [The live workout](#the-live-workout)
- [Exercises and WGER](#exercises-and-wger)
- [Personal records and charts](#personal-records-and-charts)
- [Backup and restore](#backup-and-restore)
- [UI system](#ui-system)
- [Making common changes](#making-common-changes)

## The layers

Every feature follows the same path from screen to disk:

```mermaid
flowchart TD
    Screen["Screen<br/>src/app/**"] --> Component["Feature components<br/>src/features/*/components"]
    Screen --> Hook["Hooks (TanStack Query)<br/>src/features/*/hooks"]
    Component --> Hook
    Hook --> Repo["Repositories<br/>src/features/*/repositories"]
    Repo --> DB[("SQLite via Drizzle<br/>src/db")]
    Hook -.-> Wger["WGER client<br/>src/services/wger"]
    Wger -.-> API(["wger.de"])
```

- **Screens** (`src/app/`) are thin. They compose components and call hooks. They hold no SQL, business rules or data transformations. [`workout/active.tsx`](src/app/workout/active.tsx) is a good example.
- **Hooks** wrap repository functions in `useQuery` / `useMutation`. Caching and cache updates live here. Read hooks and write hooks are separate (for example `useActiveWorkoutQuery` and `useActiveWorkoutActions`), so a screen that only reads doesn't create mutation observers.
- **Repositories** are the only code that queries the database. Each exported function (`startWorkout`, `finishWorkout`, `getCompletedWorkoutsByDate`...) maps Drizzle rows to the feature's own types in `types.ts`.
- **The WGER client** is the only code that talks to the network. Everything outside `src/services/wger/` sees the app's mapped types, never raw API responses.
- **Pure logic** (rules, maths, parsing) sits in plain modules with no React or database imports, so it can be unit-tested. Examples: `prRules.ts`, `setMetrics.ts`, `plateMath.ts`, `units.ts`.

## Where things live

```
src/
  app/                 Expo Router routes (screens). (tabs)/ is the bottom bar.
  features/<feature>/  One folder per feature: components/, hooks/,
                       repositories/, types.ts, queryKeys.ts, plus pure modules
  components/ui/       Primitives (button, sheet, dialog, text...), based on React Native Reusables
  components/common/   App-level building blocks (ListRow, ConfirmDialog, state views...)
  db/                  Drizzle schema, migrations, migration runner, dev demo data
  services/wger/       WGER API client, zod schemas, mappers
  lib/                 Shared helpers: units, number and duration input, theme, colours, query client
  hooks/               Shared hooks (useToday, useUnitTextInput)
tests/                 Jest tests, mirroring src/
design/                HTML design mockups
```

| Feature            | Owns                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------- |
| `workouts`         | Live and past workouts, the shared workout editor, the rest timer, history and weekly stats |
| `exercises`        | Exercise search, exercise details, custom exercises, the Saved tab                          |
| `templates`        | Workout templates and the template editor                                                   |
| `personal-records` | Record rules, the Records list and live PR detection                                        |
| `charts`           | Chart components and hooks. Presentation only: the data comes from other features           |
| `measurements`     | Body weight, height and body measurements                                                   |
| `profile`          | The user profile and onboarding form                                                        |
| `settings`         | App settings and the unit system                                                            |
| `backup`           | Export, restore, CSV export, wipe, and the one-time import from the v1 app                  |
| `plate-calculator` | Plate maths and its screen                                                                  |
| `developer`        | The dev-only Settings section (demo data)                                                   |

Features import from each other where they need to. Code that several features use lives outside them, in `src/lib/` or `src/hooks/`. One exception: the Saved tab's logic lives in `exercises` but also lists templates.

The `workouts` repositories are split by job:

| File                            | Holds                                                                    |
| ------------------------------- | ------------------------------------------------------------------------ |
| `activeWorkoutRepository.ts`    | The workout in progress: start, repeat, every live edit, finish, discard |
| `workoutHistoryRepository.ts`   | A day's finished workouts and the history stats (daily, weekly, volume)  |
| `completedWorkoutRepository.ts` | One finished workout: load, save the history editor's changes, delete    |
| `hydrateSessions.ts`            | Loads sessions with their exercises and sets; shared by the three above  |

## Startup and routing

[`src/app/_layout.tsx`](src/app/_layout.tsx) holds the splash screen until the first screen is ready:

```mermaid
flowchart TD
    Launch(["App launch"]) --> Splash["Splash screen held"]
    Splash --> Fonts["Load fonts"]
    Splash --> Init["initializeDatabase()<br/>run migrations, seed default settings"]
    Init -->|fails| InitError["'Couldn't open your data' screen<br/>with Try again"]
    Init --> V1["importV1DatabaseOnStartup()<br/>copies v1 data once, if present"]
    Fonts --> Nav["AppNavigator mounts"]
    V1 --> Nav
    Nav --> Wait["Wait for the profile and settings queries"]
    Wait --> Hide["Hide the splash"]
    Hide --> Guard{"Profile exists?"}
    Guard -->|no| Onboarding["onboarding"]
    Guard -->|yes| Tabs["(tabs): home, search,<br/>progress, saved, profile<br/>plus every other screen"]
```

- **No screen touches the database before migrations finish.** Migrations run with foreign keys off (see [The database](#the-database)), so the navigator isn't mounted until `initializeDatabase()` resolves. Gating at the root also covers deep links.
- **Settings load before any screen.** Screens convert units on their first render, so they must never see the fallback defaults.
- **Routing is decided by data, not by navigation calls.** The stack is split with `Stack.Protected` on whether a profile exists. Finishing onboarding, restoring a backup and deleting all data never navigate: they update the profile query and the stack rebuilds around the new state.
- **Every route must be declared in `_layout.tsx`** inside the right guard. A route that isn't declared there is mounted without protection.
- The live workout (`workout/active`) is a modal. Hiding it leaves the workout running, shown as a mini bar above the tab bar (`MiniWorkoutBar`).

## Data loading and caching

The query client ([`src/lib/queryClient.ts`](src/lib/queryClient.ts)) is set up for local data:

- **`staleTime: Infinity` and `retry: false`.** The database only changes through the app's own writes, so nothing refetches on mount or focus. The flip side: **every mutation must patch or invalidate the queries it affects.** A missed one shows old data until restart.
- **Query keys come only from each feature's `queryKeys.ts`** (`workoutKeys`, `exerciseKeys`, `templateKeys`...). Other features invalidate through these factories, never with hand-written keys.
- **`invalidateWorkoutDerivedQueries`** refreshes everything computed from workout history: history, sessions, weekly activity, records, charts and the exercise library. Any write that changes completed workouts calls it. If you add a new view of workout history, add its key there.
- **Anything that depends on the date** carries the day or week in its query key (`useToday`), so it updates at midnight.
- **A failed write is never silent.** A global `MutationCache.onError` shows "Couldn't save that change". A mutation that reports its own errors opts out with `meta: { handlesErrors: true }`.
- **WGER queries are the exception:** they retry server errors and rate limits, stay fresh for a day, and refetch when the app returns to the foreground.

## The database

Schema: [`src/db/schema.ts`](src/db/schema.ts).

```mermaid
erDiagram
    exercises ||--o{ workout_template_exercises : "used in"
    exercises ||--o{ workout_session_exercises : "logged in"
    workout_templates ||--o{ workout_template_exercises : has
    workout_template_exercises ||--o{ workout_template_sets : has
    workout_templates |o--o{ workout_sessions : "started from"
    workout_sessions ||--o{ workout_session_exercises : has
    workout_session_exercises ||--o{ workout_sets : has
    profile {
        text id PK
    }
    measurements {
        text id PK
    }
    app_settings {
        text id PK
    }
```

- **Ids** are UUID text. Rows carry `created_at` / `updated_at` as UTC ISO strings. `profile` and `app_settings` hold one row each, with a fixed id. Write them with `ON CONFLICT`.
- **Enums and booleans are enforced by the database** with CHECK constraints. Booleans come out of Drizzle as `boolean` and JSON lists as `string[]`; don't compare with `1`/`0` or parse by hand.
- **Deleting** a template or session cascades to its children. An exercise that's still used can't be deleted (`restrict`). A custom exercise that has been logged is archived instead (`archived_at`).
- **Units are stored in metric** (kg, km, cm, seconds) and converted only for display and input, through [`src/lib/units.ts`](src/lib/units.ts). Parse typed numbers with `parseDecimal`. When saving an input that was pre-filled from a stored value, use `resolveWeightText` (and its distance and length versions), so re-parsing rounded display text doesn't drift the stored number.
- **How an exercise is logged is data:** `exercises.tracking_type` is `weight_reps` or `duration_distance`. Read it with `isDurationTracked`; never guess from the name.
- **Order** uses an `order_index` column that may have gaps (deletes don't renumber). Always `ORDER BY` it, and append at `MAX + 1` inside the write's transaction.

### Transactions are synchronous

On expo-sqlite, `db.transaction` commits as soon as its callback returns. An `async` callback commits early, with no error. So: do the async reads first, then run a synchronous transaction that uses only `.get()`, `.all()` and `.run()`. See `finishWorkout` in [`activeWorkoutRepository.ts`](src/features/workouts/repositories/activeWorkoutRepository.ts) and `saveCompletedWorkout` in [`completedWorkoutRepository.ts`](src/features/workouts/repositories/completedWorkoutRepository.ts).

### Migrations

- After editing `schema.ts`, run `npx drizzle-kit generate`. It writes a `.sql` file to `src/db/migrations/` and registers it in `migrations.js`. Migrations run on the next app start.
- **Read the generated SQL.** drizzle-kit 0.31 gets some SQLite cases wrong: it table-qualifies column names in CHECKs and expression indexes (write those with `sql.raw` on bare column names) and backtick-quotes expression indexes (fix by hand, as in migration 0005).
- A table rebuild copies rows with `INSERT … SELECT`. If the new table adds a constraint, make that `SELECT` clean up old rows, or the migration fails and the app can't start.
- The app runs migrations with **its own runner** ([`src/db/migrate.ts`](src/db/migrate.ts)), not Drizzle's `migrate()`. It turns `foreign_keys` off before the transaction (SQLite ignores that pragma inside one, and a table rebuild would otherwise cascade-delete child rows), runs `PRAGMA foreign_key_check` before committing, and turns foreign keys back on.
- Test each migration against old data in `tests/db/`.

## The live workout

The workout in progress is the most involved part of the app.

- **It's in SQLite from the moment it starts** (`workout_sessions.status = 'active'`). Nothing is held only in memory, so a crash loses nothing.
- **Only one workout can be in progress.** A partial unique index enforces this, not the UI. `startWorkout` and `repeatWorkout` return the existing workout instead of creating a second one.
- **Live and past workouts share one editor,** `WorkoutEditor`, driven by two hooks with the same shape:
  - `useActiveWorkoutEditor` writes every change straight to SQLite.
  - `useCompletedWorkoutEditor` edits a draft that `saveCompletedWorkout` writes in one transaction.

  Fix editor behaviour in these, not in either screen.

- **Live writes name their session** and only touch it while it's still active. A write from a stale screen throws, the global toast reports it, and the hook re-reads the workout.

### Logging a set

Tapping reps or weight opens the keypad sheet. Tapping **Log** goes through these steps:

```mermaid
sequenceDiagram
    actor User
    participant Editor as WorkoutEditor + SetEntrySheet
    participant Hook as useActiveWorkoutEditor
    participant Queue as SetUpdateQueue
    participant Mutation as updateSet mutation
    participant Repo as activeWorkoutRepository
    participant Timer as restTimerStore
    User->>Editor: enters reps and weight, taps Log
    Editor->>Hook: actions.setCompleted(setId, true, values)
    Hook->>Queue: take(setId)
    Note over Queue: any pending typed edit for this set<br/>joins the same write
    Hook->>Mutation: updateSet(session, set, values, completed)
    Mutation->>Mutation: onMutate patches the cached workout
    Mutation->>Repo: updateSet(...)
    Repo-->>Mutation: the written row (RETURNING)
    Mutation->>Mutation: onSuccess puts that row in the cache
    Hook->>Timer: startRest(default seconds), if enabled
    Hook->>Hook: checkSetPersonalRecord, toast on a new PR
```

- **Fields typed inline** (duration and distance) go through `actions.editSet`. `SetUpdateQueue` waits 400 ms (`SET_UPDATE_DEBOUNCE_MS`) for more typing, then writes. Leaving the screen or the app flushes the queue, and deleting a set drops its pending edit.
- **The keypad sheet's Save** writes values without ticking the set, starting rest or checking records. Closing the sheet discards what was typed.
- **Deleting logged data asks first.** Other deletes that lose values offer an undo toast that restores the rows with their ids and order (`restoreSet`, `restoreWorkoutExercise`).
- **`finishWorkout`** is the one way to end a workout. It runs in one transaction and can first drop unticked sets and empty exercises.

### The rest timer

[`restTimerStore.ts`](src/features/workouts/restTimer/restTimerStore.ts) is a small zustand store, the only one in the app. Workout data is never kept in zustand.

- The store holds a wall-clock end time, so the countdown stays right through JS stalls and backgrounding. The end time is saved in `expo-sqlite/kv-store`, so a running rest survives the app being killed.
- An OS notification is scheduled for the end, always with the identifier `"rest-timer"`, so a restart can replace or cancel it.
- If the app is open when the rest ends, the in-app toast and haptic are the alert. The store imports no UI: `_layout.tsx` registers the alert with `onRestComplete`.
- The 1-second clocks live in small leaf components (`ElapsedClock`, `RestTimerBar`), so a tick never re-renders the whole workout screen. Keep it that way.

## Exercises and WGER

```mermaid
flowchart LR
    Search["useExerciseSearch"] --> Client["client.ts<br/>fetch with timeout"]
    Client --> Schemas["schemas.ts<br/>zod parse"]
    Schemas --> Mappers["mappers.ts<br/>English only, canonical names"]
    Mappers --> Remote["RemoteExercise<br/>(no local row)"]
    Remote -->|"bookmark"| Save["saveFavoriteExercise"]
    Remote -->|"add to workout"| Ensure["ensureLocalExercise"]
    Save --> Row[("exercises row,<br/>upserted on WGER id")]
    Ensure --> Row
```

- **A WGER exercise has no local row until it's needed.** Bookmarking it (`saveFavoriteExercise`) or adding it to a workout from its detail screen (`ensureLocalExercise`) upserts one row keyed on its WGER id. Being saved and being logged are separate things.
- **The user's own exercises** are `listLibraryExercises`: saved, custom, or used in a workout or template, archived ones excluded. The workout and template pickers and Search's offline "Your exercises" section all filter that one cached list in memory.
- **Every response is parsed with zod.** `schemas.ts` describes only the fields the app reads. The client throws typed errors (`WgerHttpError`, `WgerSchemaError`, `WgerOfflineError`, `WgerTimeoutError`), so screens can show the right message.
- **Muscle and equipment names** go through one set of resolvers in `constants.ts` (`muscleDisplayName`, `canonicalMuscleName`, `canonicalEquipmentName`). Store names through them, never WGER's raw `name`.
- **The app is English-only.** An exercise with no English translation is dropped in `mappers.ts`.

## Personal records and charts

- **All record rules** (which sets count, estimated 1RM, ties) live in [`prRules.ts`](src/features/personal-records/prRules.ts). Live PR detection, the Records list and the exercise screen all use them.
- **`recordCandidates.ts`** uses SQL only to narrow down the sets that could hold a record. The final decision is always made by `prRules.ts`, so the three views agree.
- **`charts` holds no data of its own.** Its hooks read the `personal-records` and `workouts` repositories, and an exercise's chart uses the same qualifying-set rules as its records.
- **Charts are drawn with Victory Native on Skia.** Skia can't parse the theme's HSL strings; convert them with `hslStringToRgb` from `src/lib/color.ts`.

## Backup and restore

A backup is a SQLite snapshot of the whole database, made with expo-sqlite's `backupDatabaseSync`. It's the only way a user's data survives a reinstall.

```mermaid
flowchart TD
    Pick["User picks a backup file"] --> Kind{"Format?"}
    Kind -->|"SQLite"| Copy["Copy to a private temp file"]
    Kind -->|"v1 JSON (legacy)"| Legacy["Validate with frozen zod schemas,<br/>write into a temp DB at migration 0003"]
    Copy --> Check["Check integrity and foreign keys,<br/>no triggers or views, known migrations"]
    Legacy --> Check
    Check --> Migrate["Migrate the copy forward<br/>with the app's runner"]
    Migrate --> Snapshot["Snapshot the live database"]
    Snapshot --> Replace["Copy the backup over the live database"]
    Replace -->|"fails"| Rollback["Copy the snapshot back"]
    Replace --> Refresh["Refetch settings, reset all other queries"]
```

- Older backups are migrated forward. Backups from a newer app version are refused.
- The v1 JSON schemas in `legacyBackup.ts` are frozen at migration 0003. Leave them alone when the live schema changes.
- **When you add a table,** add it to `APP_TABLE_NAMES` and `deleteEverything` in [`backupRepository.ts`](src/features/backup/repositories/backupRepository.ts).
- On first launch, data from the original v1 app is imported once (`v1Import.ts` plans the rows, `v1ImportRepository.ts` writes them). The v1 file is never modified.

## UI system

- **Components** are [React Native Reusables](https://reactnativereusables.com) (shadcn/ui-style) in `src/components/ui/`, styled with [NativeWind](https://www.nativewind.dev) `className`s. Merge classes with `cn()` from `src/lib/utils.ts`.
- **Reuse `src/components/common/`:** `CustomScreen` wraps every screen. `ListRow`, `ChoiceChip`, `Segmented`, `ConfirmDialog` and `DeltaPill` cover most layouts. `LoadingState`, `EmptyState` and `ErrorState` cover every non-content state, so don't hand-roll spinners or retry cards.
- **Text** uses `Text` variants: `screenTitle`, `hero`, `itemTitle`, `cardTitle`, `body`, `meta`, `sectionLabel`, `microLabel`, `numeral`. The mono label variants (`meta`, `sectionLabel`, `microLabel`) take uppercase strings.
- **The app is dark-only.** Colour tokens are in `src/lib/theme.ts` (`THEME.primary`...) and mirrored as CSS variables in `src/global.css`. Don't add `dark:` classes.
- **`Sheet`** is a project-built bottom sheet on `@rn-primitives/dialog`. It has no drag-to-dismiss; it closes with its X, the backdrop, Android back, or the consumer's own buttons.
- **Animation** uses `react-native-reanimated`, always with `.reduceMotion(ReduceMotion.System)`. NativeWind `className`s don't work on `Animated.View`: use `style` / `useAnimatedStyle`, or `NativeOnlyAnimatedView`.
- **Lists** of any size use `FlashList`. `saved.tsx` shows the pattern for mixed row types.
- **Toasts** use `sonner-native`, mounted once in `_layout.tsx`.
- **Copy** is sentence case. A destructive action inside a screen is a full-width ghost button with `text-destructive` at the bottom, confirmed with `ConfirmDialog`.

## Making common changes

**Add a screen**

1. Add the route file under `src/app/`.
2. Declare it in `src/app/_layout.tsx` inside the right `Stack.Protected` guard.
3. Start Metro once (`npx expo start`), so typed routes in `.expo/types/router.d.ts` include it before you trust `tsc`.

**Add a column or table**

1. Edit `src/db/schema.ts`, then run `npx drizzle-kit generate`.
2. Read the generated SQL (see [Migrations](#migrations)), and add a migration test in `tests/db/`.
3. Run `npx jest --clearCache`, since jest caches the inlined SQL.
4. Map the new field in the repository and the feature's `types.ts`.
5. For a new table, update `APP_TABLE_NAMES` and `deleteEverything` in `backupRepository.ts`.

**Add a query or a write**

1. Add the key to the feature's `queryKeys.ts`.
2. Add the repository function. Put multi-row writes in one synchronous transaction.
3. Wrap it in a hook. A mutation's `onSuccess` must patch or invalidate every query it affects. Writes that change completed workouts call `invalidateWorkoutDerivedQueries`.

**Add a setting**

Add the column to `appSettings` in `schema.ts` and its default to `DEFAULT_APP_SETTINGS` (the one source of defaults), generate the migration, then expose it from `useAppSettings`.

**Read a new WGER field**

Add it to the zod schema in `schemas.ts`, map it in `mappers.ts`, and add it to the app's own type. Nothing outside `src/services/wger/` should see the raw field.
