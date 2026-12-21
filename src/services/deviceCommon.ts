/**
 * Wspólne elementy integracji z licznikami (Wahoo, Hammerhead Karoo):
 * zapis danych osobno dla każdego zawodnika, logowanie OAuth z powrotem na tę samą stronę
 * i lista pobranych aktywności w jednym formacie.
 */
import { getActiveAthleteId, scopedKey } from './athletes';
import { flushAccountPrivate, privateChanged } from './accountPrivate';

export interface DeviceTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // sekundy epoch
  /** Wahoo (PKCE): odświeżanie tokenu wymaga tego samego code_verifier. */
  codeVerifier?: string;
}

export interface DeviceActivity {
  id: string;
  name: string;
  sportType: string;
  startLocal: string; // YYYY-MM-DDTHH:MM:SS (czas lokalny)
  movingSec: number;
  distanceM?: number;
  avgWatts?: number;
  npWatts?: number;
  avgHr?: number;
  load?: number;
}

export function readStored<T>(base: string, athleteId?: string): T | null {
  try {
    const raw = window.localStorage.getItem(scopedKey(base, athleteId));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeStored(base: string, value: unknown, athleteId?: string) {
  try {
    if (value === null || value === undefined) window.localStorage.removeItem(scopedKey(base, athleteId));
    else window.localStorage.setItem(scopedKey(base, athleteId), JSON.stringify(value));
    privateChanged(base, athleteId);
  } catch {
    // localStorage niedostępny
  }
}

/** Adres powrotu po logowaniu – bieżąca strona aplikacji (np. https://whitesocksclub.pl/). */
export function oauthRedirectUri() {
  return `${window.location.origin}${window.location.pathname}`;
}

const randomString = (len: number) => {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~'[b % 66]).join('');
};

export async function pkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomString(64);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return { verifier, challenge };
}

interface PendingLogin {
  state: string;
  app: unknown;
  verifier?: string;
}

/**
 * Zapamiętuje logowanie na czas przekierowania i wymusza zapis ustawień na koncie
 * (inaczej przekierowanie przerwałoby zapis z opóźnieniem).
 */
export async function beginOAuth(provider: string, app: unknown, verifier?: string): Promise<string> {
  const state = `wsc-${provider}.${getActiveAthleteId()}.${randomString(8)}`;
  try {
    window.sessionStorage.setItem(`velolab.${provider}Pending`, JSON.stringify({ state, app, verifier } satisfies PendingLogin));
  } catch {
    // sessionStorage niedostępny – weryfikacja state będzie niemożliwa
  }
  await flushAccountPrivate();
  return state;
}

export type OAuthReturn<A> =
  | { handled: false }
  | { handled: true; athleteId: string; error?: string; code?: string; app?: A; verifier?: string };

/** Odczytuje powrót z logowania danego dostawcy (…?code=…&state=wsc-<provider>.<zawodnik>.<nonce>). */
export function readOAuthReturn<A>(provider: string): OAuthReturn<A> {
  const params = new URLSearchParams(window.location.search);
  const state = params.get('state');
  if (!state || !state.startsWith(`wsc-${provider}.`)) return { handled: false };
  const [, athleteId] = state.split('.');
  const code = params.get('code');
  const denied = params.get('error');
  window.history.replaceState(null, '', oauthRedirectUri());

  let pending: PendingLogin | null = null;
  try {
    const raw = window.sessionStorage.getItem(`velolab.${provider}Pending`);
    pending = raw ? (JSON.parse(raw) as PendingLogin) : null;
    window.sessionStorage.removeItem(`velolab.${provider}Pending`);
  } catch {
    pending = null;
  }
  if (!pending || pending.state !== state) return { handled: true, athleteId, error: 'Logowanie wygasło. Spróbuj ponownie.' };
  if (denied || !code) return { handled: true, athleteId, error: 'Nie udzielono zgody.' };
  return { handled: true, athleteId, code, app: pending.app as A, verifier: pending.verifier };
}

/** Mapa: id wydarzenia w kalendarzu → id treningu wysłanego na licznik (żeby nie dublować). */
export const getPushedMap = (provider: string) => readStored<Record<string, string>>(`${provider}Pushed`) ?? {};
export const savePushedMap = (provider: string, map: Record<string, string>) => {
  try {
    window.localStorage.setItem(scopedKey(`${provider}Pushed`), JSON.stringify(map));
  } catch {
    // localStorage niedostępny
  }
};

/** Czas lokalny ISO bez strefy, np. 2026-12-20T07:30:00. */
export function toLocalIso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export const nowIso = () => new Date().toISOString();
