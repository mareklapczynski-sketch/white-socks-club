/**
 * Połączenie z projektem Firebase „white-socks-club”.
 *
 * Konfiguracja aplikacji webowej jest publiczna z założenia (trafia do kodu strony);
 * dostęp do danych chronią reguły w firestore.rules, nie ten klucz.
 */
import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { Auth, browserLocalPersistence, connectAuthEmulator, getAuth, setPersistence } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  doc,
  Firestore,
  getDocFromServer,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: 'AIzaSyDtTwtxHOZ0L9C-IzyV45pSh4aAL2fyDfE',
  authDomain: 'white-socks-club.firebaseapp.com',
  projectId: 'white-socks-club',
  storageBucket: 'white-socks-club.firebasestorage.app',
  messagingSenderId: '678026283733',
  appId: '1:678026283733:web:89cb13c0fc2b7191ad705c',
};

/**
 * Tryb testowy: `VITE_USE_EMULATORS=1 npx vite` łączy aplikację z lokalnymi emulatorami
 * (npx firebase emulators:start --only auth,firestore --project white-socks-club) zamiast prawdziwej bazy.
 */
const USE_EMULATORS = import.meta.env.VITE_USE_EMULATORS === '1';

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

export function firebaseApp(): FirebaseApp {
  if (!app) app = getApps()[0] ?? initializeApp(firebaseConfig);
  return app;
}

/** Logowanie zapamiętane w przeglądarce — bez logowania przy każdym wejściu. */
export function firebaseAuth(): Auth {
  if (!auth) {
    auth = getAuth(firebaseApp());
    auth.languageCode = 'pl';
    if (USE_EMULATORS) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    void setPersistence(auth, browserLocalPersistence);
  }
  return auth;
}

/**
 * Firestore z pamięcią podręczną w przeglądarce: aplikacja działa bez sieci
 * (np. w trakcie ćwiczeń TREX) i synchronizuje zmiany po powrocie zasięgu.
 */
export function firestore(): Firestore {
  if (!db) {
    db = initializeFirestore(firebaseApp(), {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      ignoreUndefinedProperties: true,
    });
    if (USE_EMULATORS) connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  return db;
}

/**
 * Sprawdza, czy baza odpowiada. Bez zalogowania reguły odrzucają odczyt
 * („permission-denied”) — to oznacza, że baza istnieje i działa.
 */
export async function checkFirestoreConnection(): Promise<'ok' | 'denied' | string> {
  try {
    await getDocFromServer(doc(firestore(), 'users/connection-check'));
    return 'ok';
  } catch (err) {
    const code = (err as { code?: string }).code ?? 'unknown';
    return code === 'permission-denied' ? 'denied' : `${code}: ${(err as Error).message}`;
  }
}
