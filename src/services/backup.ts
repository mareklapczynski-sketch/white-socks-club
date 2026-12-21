/**
 * Kopia danych aplikacji (wszystkie wpisy `velolab.*` z localStorage tej przeglądarki).
 * Służy do przeniesienia danych na inny adres strony (np. z github.io na własną domenę)
 * albo na inne urządzenie. Przeglądarka trzyma dane osobno dla każdej domeny.
 */

import { ACCOUNT_KEY_PREFIX } from './athletes';
const PREFIX = 'velolab.';
const FORMAT = 'white-socks-club-backup';
const VERSION = 1;

/** Wpisy, które nie są danymi użytkownika i nie powinny być przenoszone. */
const SKIP_KEYS = new Set(['velolab.stravaPendingState', 'velolab.guestMode']);

/** Końcówki kluczy z sekretami integracji (klucz API Intervals.icu, aplikacja i tokeny Stravy). */
const SECRET_BASES = ['intervalsCredentials', 'stravaApp', 'stravaTokens', 'wahooTokens', 'hammerheadApp', 'hammerheadTokens'];

export interface BackupFile {
  format: typeof FORMAT;
  version: number;
  exportedAt: string;
  source: string;
  includesSecrets: boolean;
  data: Record<string, string>;
}

export interface BackupSummary {
  entries: number;
  athletes: number;
  calendarEvents: number;
  includesSecrets: boolean;
  exportedAt: string;
  source: string;
}

const isSecretKey = (key: string) => SECRET_BASES.some((base) => key.endsWith(`.${base}`));

function appKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k && k.startsWith(PREFIX) && !k.startsWith(ACCOUNT_KEY_PREFIX) && !SKIP_KEYS.has(k)) keys.push(k);
  }
  return keys.sort();
}

/** Liczba wpisów aplikacji zapisanych w tej przeglądarce. */
export function countLocalEntries(): number {
  return appKeys().length;
}

/**
 * @param overrides wpisy zastępujące dane z przeglądarki (np. dane z konta zalogowanego użytkownika).
 */
export function createBackup(includeSecrets: boolean, overrides: Record<string, string> = {}): BackupFile {
  const data: Record<string, string> = {};
  for (const key of appKeys()) {
    if (!includeSecrets && isSecretKey(key)) continue;
    const value = window.localStorage.getItem(key);
    if (value !== null) data[key] = value;
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (!includeSecrets && isSecretKey(key)) continue;
    data[key] = value;
  }
  return {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    source: `${window.location.origin}${window.location.pathname}`,
    includesSecrets: includeSecrets,
    data,
  };
}

/** Pobiera kopię jako plik JSON. */
export function downloadBackup(includeSecrets: boolean, overrides: Record<string, string> = {}) {
  const backup = createBackup(includeSecrets, overrides);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = backup.exportedAt.slice(0, 10);
  a.href = url;
  a.download = `white-socks-club-kopia-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return Object.keys(backup.data).length;
}

/** Sprawdza plik kopii; rzuca błąd z opisem po polsku, gdy plik się nie nadaje. */
export function parseBackup(text: string): BackupFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('To nie jest plik kopii White Socks Club (nieprawidłowy JSON).');
  }
  const b = parsed as Partial<BackupFile>;
  if (!b || b.format !== FORMAT || typeof b.data !== 'object' || b.data === null) {
    throw new Error('To nie jest plik kopii White Socks Club.');
  }
  if (typeof b.version !== 'number' || b.version > VERSION) {
    throw new Error('Ten plik pochodzi z nowszej wersji aplikacji. Odśwież stronę i spróbuj ponownie.');
  }
  const data: Record<string, string> = {};
  for (const [key, value] of Object.entries(b.data)) {
    if (key.startsWith(PREFIX) && !SKIP_KEYS.has(key) && typeof value === 'string') data[key] = value;
  }
  if (Object.keys(data).length === 0) throw new Error('Plik kopii jest pusty.');
  return {
    format: FORMAT,
    version: b.version,
    exportedAt: typeof b.exportedAt === 'string' ? b.exportedAt : '',
    source: typeof b.source === 'string' ? b.source : '',
    includesSecrets: Boolean(b.includesSecrets),
    data,
  };
}

export function summarizeBackup(backup: BackupFile): BackupSummary {
  let athletes = 1;
  try {
    const reg = backup.data['velolab.athletes'];
    const list = reg ? JSON.parse(reg) : [];
    if (Array.isArray(list)) athletes = Math.max(1, list.filter((a) => a && a.id !== 'local').length + 1);
  } catch {
    // zostaje 1
  }
  let calendarEvents = 0;
  for (const [key, value] of Object.entries(backup.data)) {
    if (!key.endsWith('.calendarEvents')) continue;
    try {
      const arr = JSON.parse(value);
      if (Array.isArray(arr)) calendarEvents += arr.length;
    } catch {
      // pomijamy uszkodzony wpis
    }
  }
  return {
    entries: Object.keys(backup.data).length,
    athletes,
    calendarEvents,
    includesSecrets: backup.includesSecrets,
    exportedAt: backup.exportedAt,
    source: backup.source,
  };
}

/**
 * Wczytuje kopię: wpisy z pliku zastępują wpisy o tych samych nazwach,
 * a dane, których nie ma w pliku, zostają nietknięte (nic nie jest kasowane).
 */
export function restoreBackup(backup: BackupFile): number {
  let written = 0;
  for (const [key, value] of Object.entries(backup.data)) {
    window.localStorage.setItem(key, value);
    written++;
  }
  return written;
}
