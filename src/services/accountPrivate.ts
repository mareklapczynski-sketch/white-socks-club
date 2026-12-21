/**
 * Ustawienia i połączenia zawodnika na koncie: users/{uid}/private/{integrations|settings}.
 * Widzi je wyłącznie właściciel konta (trener nie ma do nich dostępu).
 *
 * Aplikacja czyta te ustawienia synchronicznie z localStorage, więc po zalogowaniu
 * trzymamy ich kopię pod kluczami `velolab.acct.<uid>.…` (patrz athletes.ts):
 * - przy starcie aplikacji kopia jest odświeżana z konta (pullAccountPrivate),
 * - każda zmiana jest odsyłana na konto (privateChanged → zapis z opóźnieniem),
 * - przy wylogowaniu kopia jest usuwana z przeglądarki (clearAccountCaches).
 */
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ACCOUNT_KEY_PREFIX, accountKey, browserKey, DEFAULT_ATHLETE_ID, getActiveAthleteId } from './athletes';
import { firestore } from './firebase';

export const PRIVATE_DOCS = {
  integrations: ['intervalsCredentials', 'stravaApp', 'stravaTokens', 'wahooApp', 'wahooTokens', 'hammerheadApp', 'hammerheadTokens'],
  settings: ['sourcePriority', 'sourceOverrides', 'markDuplicates'],
} as const;

type PrivateDocId = keyof typeof PRIVATE_DOCS;
const DOC_IDS = Object.keys(PRIVATE_DOCS) as PrivateDocId[];
const ALL_KEYS: string[] = DOC_IDS.flatMap((d) => [...PRIVATE_DOCS[d]]);

let accountUid: string | null = null;
let pushTimer: ReturnType<typeof setTimeout> | null = null;

const privateDoc = (uid: string, id: PrivateDocId) => doc(firestore(), 'users', uid, 'private', id);

function readLocal(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

function writeLocal(key: string, value: unknown) {
  try {
    if (value === undefined || value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // localStorage niedostępny
  }
}

function collectValues(id: PrivateDocId, keyOf: (base: string) => string): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const base of PRIVATE_DOCS[id]) {
    const v = readLocal(keyOf(base));
    if (v !== undefined && v !== null) values[base] = v;
  }
  return values;
}

async function writeDoc(uid: string, id: PrivateDocId, values: Record<string, unknown>) {
  await setDoc(privateDoc(uid, id), { values, ownerId: uid, updatedAt: serverTimestamp() });
}

/**
 * Pobiera ustawienia z konta do kopii w przeglądarce. Wywoływane przed startem aplikacji.
 * Bez internetu zostaje poprzednia kopia.
 */
export async function pullAccountPrivate(uid: string): Promise<void> {
  accountUid = uid;
  try {
    for (const id of DOC_IDS) {
      const snap = await getDoc(privateDoc(uid, id));
      const values = (snap.exists() ? snap.data().values : null) as Record<string, unknown> | null;
      for (const base of PRIVATE_DOCS[id]) writeLocal(accountKey(uid, base), values?.[base]);
    }
  } catch (err) {
    console.warn('Nie udało się pobrać ustawień z konta — używam zapisanej kopii.', err);
  }
}

/** Wysyła na konto zmianę, która czeka jeszcze w kolejce (np. tuż przed wylogowaniem). */
export async function flushAccountPrivate(): Promise<void> {
  const uid = accountUid;
  if (!uid || !pushTimer) return;
  clearTimeout(pushTimer);
  pushTimer = null;
  try {
    await pushNow(uid);
  } catch (err) {
    console.error('Nie udało się zapisać ustawień na koncie.', err);
  }
}

export function stopAccountPrivate(): void {
  accountUid = null;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
}

async function pushNow(uid: string) {
  for (const id of DOC_IDS) {
    await writeDoc(uid, id, collectValues(id, (base) => accountKey(uid, base)));
  }
}

/**
 * Sygnał od modułów, które zapisują ustawienia. Jeśli dotyczy zalogowanego zawodnika domyślnego,
 * zmiana trafia na konto (z krótkim opóźnieniem, żeby kilka zmian poszło jednym zapisem).
 */
export function privateChanged(base: string, athleteId: string = getActiveAthleteId()): void {
  const uid = accountUid;
  if (!uid || athleteId !== DEFAULT_ATHLETE_ID || !ALL_KEYS.includes(base)) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    pushNow(uid).catch((err) => console.error('Nie udało się zapisać ustawień na koncie.', err));
  }, 600);
}

/** Połączenia zapisane w tej przeglądarce przed zalogowaniem (zawodnik domyślny). */
export function browserIntegrations(): { intervals: boolean; strava: boolean } {
  return {
    intervals: Boolean(readLocal(browserKey('intervalsCredentials', DEFAULT_ATHLETE_ID))),
    strava: Boolean(readLocal(browserKey('stravaApp', DEFAULT_ATHLETE_ID))),
  };
}

export function accountIntegrations(uid: string): { intervals: boolean; strava: boolean } {
  return {
    intervals: Boolean(readLocal(accountKey(uid, 'intervalsCredentials'))),
    strava: Boolean(readLocal(accountKey(uid, 'stravaApp'))),
  };
}

/**
 * Kopiuje połączenia i ustawienia z tej przeglądarki na konto — tylko te, których konto jeszcze nie ma
 * (nic, co jest już na koncie, nie zostaje nadpisane). W przeglądarce nic nie jest usuwane.
 */
export async function copyBrowserPrivateToAccount(uid: string): Promise<number> {
  let copied = 0;
  for (const id of DOC_IDS) {
    const snap = await getDoc(privateDoc(uid, id));
    const current = ((snap.exists() ? snap.data().values : null) ?? {}) as Record<string, unknown>;
    const local = collectValues(id, (base) => browserKey(base, DEFAULT_ATHLETE_ID));
    const merged = { ...current };
    for (const [k, v] of Object.entries(local)) {
      if (merged[k] === undefined) {
        merged[k] = v;
        copied++;
      }
    }
    await writeDoc(uid, id, merged);
    for (const base of PRIVATE_DOCS[id]) writeLocal(accountKey(uid, base), merged[base]);
  }
  return copied;
}

/** Ustawienia z konta w formacie kopii danych (klucze `velolab.…`). */
export function accountPrivateAsBackupEntries(uid: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const base of ALL_KEYS) {
    const v = readLocal(accountKey(uid, base));
    if (v !== undefined && v !== null) out[browserKey(base, DEFAULT_ATHLETE_ID)] = JSON.stringify(v);
  }
  return out;
}

/** Usuwa z przeglądarki kopie danych kont (przy wylogowaniu i po usunięciu konta). */
export function clearAccountCaches(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(ACCOUNT_KEY_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore
  }
}
