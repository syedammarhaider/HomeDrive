// Firebase connection (Auth + Firestore). Free Spark plan compatible.
import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeAuth, getAuth, getReactNativePersistence } from 'firebase/auth';
import { initializeFirestore, getFirestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FIREBASE_CONFIG } from './config';

// True until real keys are pasted into src/config.js
export const FIREBASE_NOT_CONFIGURED =
  !FIREBASE_CONFIG.apiKey || String(FIREBASE_CONFIG.apiKey).startsWith('FILL');

const app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);

let authInstance;
try {
  authInstance = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
} catch (e) {
  // Already initialised (fast refresh during development)
  authInstance = getAuth(app);
}

let dbInstance;
try {
  dbInstance = initializeFirestore(app, {
    ignoreUndefinedProperties: true,
    experimentalAutoDetectLongPolling: true,
  });
} catch (e) {
  dbInstance = getFirestore(app);
}

export const auth = authInstance;
export const db = dbInstance;
export default app;