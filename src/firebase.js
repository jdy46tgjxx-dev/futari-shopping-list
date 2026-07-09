import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const envFirebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

export const runtimeConfigKey = "futari-shopping-firebase-config";
export const isEnvFirebaseConfigured = Object.values(envFirebaseConfig).every(Boolean);

let firebaseApp = null;
let firestoreDb = null;

export function readStoredFirebaseConfig() {
  try {
    const saved = localStorage.getItem(runtimeConfigKey);
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

export function getInitialFirebaseConfig() {
  if (isEnvFirebaseConfigured) return envFirebaseConfig;
  const storedConfig = readStoredFirebaseConfig();
  return isValidFirebaseConfig(storedConfig) ? storedConfig : null;
}

export function isValidFirebaseConfig(config) {
  if (!config) return false;
  return ["apiKey", "authDomain", "projectId", "storageBucket", "messagingSenderId", "appId"].every((key) =>
    Boolean(config[key])
  );
}

export function saveRuntimeFirebaseConfig(config) {
  localStorage.setItem(runtimeConfigKey, JSON.stringify(config));
}

export function clearRuntimeFirebaseConfig() {
  localStorage.removeItem(runtimeConfigKey);
  window.location.reload();
}

export function getFirebaseServices(config = getInitialFirebaseConfig()) {
  if (!isValidFirebaseConfig(config)) {
    return { app: null, db: null, configured: false };
  }

  if (!firebaseApp) {
    firebaseApp = initializeApp(config);
    firestoreDb = getFirestore(firebaseApp);
  }

  return { app: firebaseApp, db: firestoreDb, configured: true };
}
