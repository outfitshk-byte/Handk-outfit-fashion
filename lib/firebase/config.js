/** H&K Outfitter Firebase web config. Env vars override these defaults. */
const FIREBASE_DEFAULTS = {
  apiKey: "AIzaSyAGW7juJFuQv71Fn3z5NxjdJyCkS29d7-A",
  authDomain: "hk-outfiter.firebaseapp.com",
  projectId: "hk-outfiter",
  storageBucket: "hk-outfiter.firebasestorage.app",
  messagingSenderId: "692357407484",
  appId: "1:692357407484:web:3df975e80b57e45563ed79",
  measurementId: "G-66P9KZ67DX",
};

export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || FIREBASE_DEFAULTS.apiKey,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || FIREBASE_DEFAULTS.authDomain,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || FIREBASE_DEFAULTS.projectId,
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || FIREBASE_DEFAULTS.storageBucket,
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || FIREBASE_DEFAULTS.messagingSenderId,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || FIREBASE_DEFAULTS.appId,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || FIREBASE_DEFAULTS.measurementId,
};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId
  );
}
