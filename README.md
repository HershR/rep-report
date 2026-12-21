<img src="./src/assets/images/icon.png" alt="Rep Report logo" width="160" height="160">

# Rep Report

A workout tracker for Android, built with Expo and React Native.

I started this project to keep track of my own training and to quickly find what I need before the next workout: what I lifted last time, what I should try today, and whether I'm getting stronger. It's aimed at people who are new to lifting and want something simpler than the big tracking apps.

Everything stays on your phone. There's no account and no cloud sync. The only network call the app makes is to the [WGER](https://wger.de) exercise database when you search for exercises.

**[Download the latest APK](https://github.com/HershR/rep-report/releases/latest)** from the Releases page. If you used v1, install v2 over it without uninstalling first: the first time v2 opens, it copies your v1 workouts, routines, saved exercises and body weight log into the new app.

## Screenshots

<p>
  <img src="./screenshots/home.png" alt="Today screen with weekly goal and templates" width="240">
  <img src="./screenshots/workout.png" alt="Live workout with logged sets and rest timer" width="240">
  <img src="./screenshots/exercise-charts.png" alt="Bench press max weight chart" width="240">
</p>
<p>
  <img src="./screenshots/history.png" alt="Workout history calendar" width="240">
  <img src="./screenshots/trends.png" alt="Weekly training volume" width="240">
  <img src="./screenshots/records.png" alt="Personal records list" width="240">
</p>
<p>
  <img src="./screenshots/search.png" alt="Exercise search" width="240">
  <img src="./screenshots/exercise.png" alt="Exercise detail with instructions" width="240">
  <img src="./screenshots/saved.png" alt="Saved exercises" width="240">
</p>

## Features

**Workouts.** Start an empty workout, start from a template, or repeat a past session. Sets are pre-filled from your template so most of the time you just tick them off. Ticking a set starts the rest timer, which keeps running (and notifies you) if you leave the app. A workout in progress is saved as you go, so closing the app or a crash doesn't lose it.

**Templates.** Build routines like "Upper Body" or "Leg Day" with a set number of sets, reps and weights, and start them from the home screen.

**Exercise search.** Search WGER's library of around 1,000 exercises and filter by muscle and equipment. Exercises you've saved or used show up first and are searchable offline. You can also add your own exercises.

**Progress.** A calendar of past workouts, weekly training volume, and personal records for every exercise (heaviest weight, best estimated 1RM, best set and best session by volume). You get a toast mid-workout when you set a new record. Each exercise has charts for max weight, volume and estimated 1RM.

**Cardio.** Exercises like running or rowing are logged by time and distance instead of reps and weight.

**Body tracking.** Log body weight, height and measurements (waist, arms, and so on) and see how they change over time.

**Units.** Switch between kg and lb, km and miles, cm and inches at any time. Data is stored in metric and converted for display, so switching back and forth doesn't change your numbers.

**Plate calculator.** Type a target weight and it shows which plates go on each side of the bar.

**Backup.** Export all your data to a single file and restore it later or on another phone. Since nothing is synced, this is the only way to keep your data through a reinstall, so do it now and then.

## Tech

- [Expo](https://expo.dev) SDK 54 with React Native 0.81, TypeScript and Expo Router
- [NativeWind](https://www.nativewind.dev) for styling, with components based on [React Native Reusables](https://reactnativereusables.com)
- SQLite on the device through [expo-sqlite](https://docs.expo.dev/versions/latest/sdk/sqlite/) and [Drizzle ORM](https://orm.drizzle.team)
- [TanStack Query](https://tanstack.com/query) for data loading and caching
- [Victory Native](https://nearform.com/open-source/victory-native/) and Skia for charts
- [zod](https://zod.dev) to validate WGER responses and backup files
- Jest and React Native Testing Library for tests

The code is organized by feature (`src/features/workouts`, `src/features/exercises`, and so on). Each feature keeps its database queries in a `repositories/` folder, wraps them in hooks, and the screens in `src/app/` only put those together. All WGER code lives in `src/services/wger/`.

## Running it locally

You'll need [Node.js](https://nodejs.org/) 22.13 or newer and either the [Expo Go](https://play.google.com/store/apps/details?id=host.exp.exponent) app on an Android phone or an Android emulator.

1. Clone the repo and install dependencies:

   ```bash
   git clone https://github.com/HershR/rep-report.git
   cd rep-report
   npm install
   ```

   The repo's `.npmrc` turns on `legacy-peer-deps`. One library asks for a newer `react-native-worklets` than Expo Go supports, and without that setting npm refuses to install. Don't upgrade `react-native-worklets` to get around it.

2. Start the dev server:

   ```bash
   npx expo start
   ```

3. Scan the QR code with Expo Go, or press `a` to open it on the Android emulator.

The web build doesn't work, because expo-sqlite has no web support. Use a phone or an emulator.

### Other commands

```bash
npm test             # run the tests
npx tsc --noEmit     # type-check
npm run lint         # eslint
npm run format       # prettier
```

`npm run android` does a full native build of a development client. You only need it when native dependencies change.

### Database changes

The schema is in `src/db/schema.ts`. After changing it, generate a migration:

```bash
npx drizzle-kit generate
```

Migrations go into `src/db/migrations/` and run automatically the next time the app starts. Read the generated SQL before committing it, since drizzle-kit gets a few SQLite cases wrong.

## Contributing

- [CONTRIBUTING.md](CONTRIBUTING.md) covers setup, demo data, the checks a change must pass, and a checklist for forking the app.
- [ARCHITECTURE.md](ARCHITECTURE.md) explains how the code fits together, with diagrams of startup, data flow and the live workout.

## Credits

Exercise data and images come from [WGER](https://wger.de), an open source fitness database.

## License

The code is released under the [MIT License](LICENSE). Exercise data and images fetched from WGER are covered by WGER's own license, not this one.
