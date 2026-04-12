# USL App

React Native app built with **Expo** (SDK 54), **expo-router**, and Firebase.

## Prerequisites

1. **Node.js** — Use an LTS release compatible with Expo SDK 54 (for example **Node.js 20.19+** or the current **22.x** LTS).  
   - Check your version: `node -v`  
   - Download: [https://nodejs.org/](https://nodejs.org/)

2. **npm** — Comes with Node.js. Check with: `npm -v`

3. **Git** (to clone the repo if needed): [https://git-scm.com/](https://git-scm.com/)

4. **For running on a physical device**  
   - Install **Expo Go** from the App Store or Google Play, *or*  
   - Build and install a **development client** (this project includes `expo-dev-client`). Native builds require Android Studio (Android) and/or Xcode on macOS (iOS).

5. **Firebase** — The app reads credentials from a **`.env`** file at the project root (see [Firebase configuration](#firebase-configuration)). For coursework / tutor testing, **copy the ready-made block below** into `.env` so Auth and Firestore work without opening Firebase Console.

---

## Firebase configuration

The app does **not** embed API keys in source code. It loads them from **`EXPO_PUBLIC_*` variables** in a file named **`.env`** next to `package.json`.



1. A **`.env`** file exists in the project root with all variables below filled in (copy the block from this README).
2. run **`npm install`**, then **`npm start`**, and open the app (restart Expo after creating or editing `.env`).

If `.env` is missing or incomplete, the app will show an error about missing Firebase environment variables—creating `.env` fixes that.

---

### Shared project credentials (course / tutor testing)

Use this **exact** content for the **University Super League** Firebase project so you and your tutor hit the **same** Auth, Firestore, and Storage. Create a new file in the project root called **`.env`** (leading dot, no extension) and paste:

```env
EXPO_PUBLIC_FIREBASE_API_KEY=AIzaSyAD2NU9wPbTX2fAFCVrjmkRgLrD5MOMsZY
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=university-super-league-d1ea7.firebaseapp.com
EXPO_PUBLIC_FIREBASE_PROJECT_ID=university-super-league-d1ea7
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=university-super-league-d1ea7.firebasestorage.app
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=942965626311
EXPO_PUBLIC_FIREBASE_APP_ID=1:942965626311:web:224826c0d6e81e0f66f5e2
EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID=G-JXJ2WH1VH4
```

**Windows (PowerShell or CMD), from the project folder:**

```bash
copy .env.example .env
```

Then open `.env` in an editor and replace its contents with the block above (or paste the block into a new `.env` file).

**macOS / Linux:**

```bash
cp .env.example .env
```

Edit `.env` and paste the same block.

---

### Variable reference (if you use a different Firebase project later)

| Variable | Firebase Console field |
|----------|-------------------------|
| `EXPO_PUBLIC_FIREBASE_API_KEY` | `apiKey` |
| `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | `projectId` |
| `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET` | `storageBucket` |
| `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `EXPO_PUBLIC_FIREBASE_APP_ID` | `appId` |
| `EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID` | `measurementId` (optional) |

Location in Firebase: **Project settings** → **General** → **Your apps** → Web app → **Config**.

---

### Notes for assessors / security

- **`.env` is gitignored** so it is not committed by default; each machine needs its own `.env` (copy from  README once).
- Putting keys in this README is for ease of review only. For a public repository or production, prefer private sharing of `.env` and rotate keys if they are ever exposed.
- Node scripts (`npm run seed`, `db:clear`, etc.) use the same `.env` via `scripts/loadDotenv.mjs`.
- After changing `.env`, restart the Expo dev server (`Ctrl+C`, then `npm start`).

---

## Run the app with Expo (step by step)

Open a terminal **in the project folder** (the directory that contains `package.json`).

### 1. Install dependencies

```bash
npm install
```

### 2. Start the Expo development server

```bash
npm start
```

This runs `expo start` and opens the Expo CLI in your terminal.

### 3. Open the app

From the Expo CLI:

- Press **`w`** — open in the **web** browser (`expo start --web` is also available via `npm run web`).
- Press **`a`** — open in an **Android** emulator or connected device (requires Android tooling / USB debugging as usual).
- Press **`i`** — open in the **iOS** simulator (macOS + Xcode only).

Or scan the **QR code** with:

- **Expo Go** on iOS/Android (quick way to try the app on a phone on the same network).

If you use a **development build** instead of Expo Go, start the bundler with the dev-client entry:

```bash
npx expo start --dev-client
```

Then open the installed dev client on your device; it will connect to this server.

---

## Other npm scripts

| Command | Description |
|--------|-------------|
| `npm start` | Start Expo (`expo start`) |
| `npm run android` | Build/run native Android (`expo run:android`) |
| `npm run ios` | Build/run native iOS (`expo run:ios`, macOS only) |
| `npm run web` | Start for web (`expo start --web`) |
| `npm run seed` | Seed Firestore (requires `.env`; see [Firebase configuration](#firebase-configuration)) |
| `npm run db:clear` | Clear configured Firestore collections (destructive) |
| `npm run db:sanitize` | Sanitize data in place |

---

## Native builds (optional)

- **Android:** Install [Android Studio](https://developer.android.com/studio), set up an emulator or plug in a device with USB debugging, then run `npm run android` (or `npx expo run:android`).
- **iOS:** Requires a Mac with Xcode. Run `npm run ios` (or `npx expo run:ios`).

---

## EAS Build (optional)

This repo includes `eas.json`. For cloud builds with [EAS](https://docs.expo.dev/build/introduction/), install the CLI and log in:

```bash
npm install -g eas-cli
eas login
```

Use `eas build` as documented in the Expo docs when you are ready to produce store or internal builds.

---

## Troubleshooting

- **Wrong Node version:** Upgrade Node to an LTS version that satisfies Expo SDK 54, then delete `node_modules` and run `npm install` again.
- **Metro cache issues:** Try `npx expo start --clear`.
- **Firebase errors at runtime:** Create **`.env`** in the project root and paste the **Shared project credentials** block from [Firebase configuration](#firebase-configuration) above (or copy from `.env.example` and fill every variable). Restart Expo after saving `.env`.  
- **Scripts fail with “Missing Firebase environment variables”:** Same `.env` as the app; run commands from the project root; run `npm install` so `dotenv` is installed.
