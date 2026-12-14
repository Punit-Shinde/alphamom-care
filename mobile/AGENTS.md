This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Project layout (follow for every page)

This app does not use Expo Router yet: `App.tsx` switches between screens by hand.

Logic that the backend also needs (dates, medicine schedules, pregnancy, vaccines, disclaimer) lives in the repo's `shared/src/` and is imported as `@shared/<file>`. Never copy it into the app.

Every screen is a folder under `src/screens/`, named after the screen, with the same shape:

```
src/screens/MedicineScreen/
  index.ts              export { MedicineScreen } from './MedicineScreen';
  MedicineScreen.tsx    the screen: state, data loading, and the order of its sections
  styles.ts             export const styles = StyleSheet.create({...}) for the screen file
  components/           sections, cards and dialogs only this screen uses, one per file
  hooks/                useXxx.ts hooks for data loading and actions, when the screen needs them
  utils.ts              pure helpers and constants for this screen, when it has any
```

Shared or feature components follow the same shape once they outgrow one file: a folder under `src/components/` with an `index.ts`, one component per file and its styles at the bottom of that file (or `styles.ts` when several files in the folder share them). A component that fits in one file under about 400 lines stays a single file.

Other code imports a screen or component folder only through its `index.ts` (`'../screens/MedicineScreen'`). Keep files under about 400 lines; when one grows past that, move a section into `components/` or logic into `hooks/`.
