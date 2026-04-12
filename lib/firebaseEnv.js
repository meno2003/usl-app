/**
 * Firebase web SDK config from environment variables.
 *
 * **Expo app:** Set `EXPO_PUBLIC_*` in `.env` at the project root. Expo inlines these at bundle time.
 *
 * **Node scripts** (`scripts/*.mjs`): Import `scripts/loadDotenv.mjs` first, then use the same names in `.env`.
 */

export function getFirebaseWebSdkConfig() {
  const apiKey = process.env.EXPO_PUBLIC_FIREBASE_API_KEY;
  const authDomain = process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN;
  const projectId = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
  const storageBucket = process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET;
  const messagingSenderId = process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID;
  const appId = process.env.EXPO_PUBLIC_FIREBASE_APP_ID;
  const measurementId = process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID || undefined;

  const missing = [];
  if (!apiKey) missing.push('EXPO_PUBLIC_FIREBASE_API_KEY');
  if (!authDomain) missing.push('EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN');
  if (!projectId) missing.push('EXPO_PUBLIC_FIREBASE_PROJECT_ID');
  if (!storageBucket) missing.push('EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET');
  if (!messagingSenderId) missing.push('EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID');
  if (!appId) missing.push('EXPO_PUBLIC_FIREBASE_APP_ID');

  if (missing.length > 0) {
    throw new Error(
      `Missing Firebase environment variables: ${missing.join(', ')}. Copy .env.example to .env and add values from Firebase Console (Project settings → Your apps). See README.`,
    );
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
    ...(measurementId ? { measurementId } : {}),
  };
}

export function getFirebaseProjectId() {
  const id = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
  if (!id) {
    throw new Error('EXPO_PUBLIC_FIREBASE_PROJECT_ID is not set. See README and .env.example.');
  }
  return id;
}
