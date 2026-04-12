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

5. **Firebase** — The app expects a `FirebaseConfig` module at the project root (see imports such as `../../FirebaseConfig`). Add your Firebase web app config there before features that use Auth or Firestore will work.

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
- **Firebase errors at runtime:** Ensure `FirebaseConfig` exists and matches your Firebase project (Auth, Firestore, Storage as used by the app).
