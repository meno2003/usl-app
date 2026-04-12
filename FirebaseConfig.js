// Import the functions you need from the SDKs you need
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { initializeApp } from "firebase/app";
import { initializeAuth, getReactNativePersistence } from "firebase/auth";
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getFirebaseWebSdkConfig } from "./lib/firebaseEnv";

// https://firebase.google.com/docs/web/setup#available-libraries

const firebaseConfig = getFirebaseWebSdkConfig();

// Initialize Firebase
export const firebaseProjectId = firebaseConfig.projectId;
export const firebaseStorageBucket = firebaseConfig.storageBucket;
export const firebaseAppId = firebaseConfig.appId;
export const app = initializeApp(firebaseConfig);
export const auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage) 
});
export const db = getFirestore(app);
export const storage = getStorage(app);

/**
 * Separate Auth instance for creating email/password users (e.g. admin in-person signup)
 * without signing out the currently logged-in admin on the default `auth` instance.
 */
export const signupHelperApp = initializeApp(firebaseConfig, "SignupHelper");
export const signupHelperAuth = initializeAuth(signupHelperApp, {
  persistence: getReactNativePersistence(AsyncStorage),
});
