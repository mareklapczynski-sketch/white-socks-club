/**
 * Zawodnicy zapisani w tej przeglądarce.
 * „local” to zawodnik domyślny (właściciel aplikacji) – jego dane zostają pod dotychczasowymi
 * kluczami `velolab.<kolekcja>`, więc istniejące dane nie wymagają migracji.
 * Pozostali zawodnicy mają klucze `velolab.ath.<id>.<kolekcja>`.
 */
export const DEFAULT_ATHLETE_ID = 'local';

const REGISTRY_KEY = 'velolab.athletes';
const ACTIVE_KEY = 'velolab.activeAthlete';

export interface AthleteEntry {
  id: string;
  /** Imię zapisane przy dodaniu; aktualne imię jest w profilu zawodnika. */
  name: string;
  createdAt: string;
  /** Zawodnik, który udostępnił dane zalogowanemu trenerowi (dane na jego koncie, nie w przeglądarce). */
  shared?: 'view' | 'edit';
}

/** Zawodnicy udostępnieni zalogowanemu trenerowi — ustawiane po pobraniu z konta. */
let sharedEntries: AthleteEntry[] = [];

export function setSharedAthletes(list: AthleteEntry[]): void {
  sharedEntries = list;
}

export function sharedRole(id: string): 'view' | 'edit' | undefined {
  return sharedEntries.find((a) => a.id === id)?.shared;
}

/**
 * Po zalogowaniu ustawienia zawodnika domyślnego (klucz Intervals.icu, Strava, priorytet źródeł)
 * są trzymane w osobnej przestrzeni `velolab.acct.<uid>.…` — kopii tego, co jest na koncie.
 * Dzięki temu nie mieszają się z ustawieniami zapisanymi w przeglądarce bez logowania
 * i można je usunąć przy wylogowaniu, nie ruszając danych przeglądarki.
 */
let accountNamespace: string | null = null;

export function setAccountNamespace(uid: string | null): void {
  accountNamespace = uid;
}

export const ACCOUNT_KEY_PREFIX = 'velolab.acct.';

export function accountKey(uid: string, base: string): string {
  return `${ACCOUNT_KEY_PREFIX}${uid}.${base}`;
}

/** Klucz danych zapisanych w tej przeglądarce (bez logowania) — niezależnie od zalogowanego konta. */
export function browserKey(base: string, athleteId: string = getActiveAthleteId()): string {
  return athleteId === DEFAULT_ATHLETE_ID ? `velolab.${base}` : `velolab.ath.${athleteId}.${base}`;
}

/** Klucz ustawień bieżącego zawodnika: po zalogowaniu (zawodnik domyślny) — kopia z konta. */
export function scopedKey(base: string, athleteId: string = getActiveAthleteId()): string {
  if (athleteId === DEFAULT_ATHLETE_ID && accountNamespace) return accountKey(accountNamespace, base);
  return browserKey(base, athleteId);
}

export function listAthleteEntries(): AthleteEntry[] {
  let list: AthleteEntry[] = [];
  try {
    const raw = window.localStorage.getItem(REGISTRY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) list = parsed.filter((a) => a && typeof a.id === 'string');
  } catch {
    list = [];
  }
  if (!list.some((a) => a.id === DEFAULT_ATHLETE_ID)) {
    list.unshift({ id: DEFAULT_ATHLETE_ID, name: 'Ja', createdAt: '' });
  }
  return [...list, ...sharedEntries.filter((e) => !list.some((a) => a.id === e.id))];
}

function writeRegistry(list: AthleteEntry[]) {
  window.localStorage.setItem(REGISTRY_KEY, JSON.stringify(list.filter((a) => !a.shared)));
}

export function getActiveAthleteId(): string {
  try {
    const id = window.localStorage.getItem(ACTIVE_KEY);
    if (id && listAthleteEntries().some((a) => a.id === id)) return id;
  } catch {
    // localStorage niedostępny
  }
  return DEFAULT_ATHLETE_ID;
}

export function setActiveAthleteId(id: string): void {
  try {
    window.localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    // localStorage niedostępny
  }
}

export function addAthleteEntry(name: string): AthleteEntry {
  const entry: AthleteEntry = {
    id: `a${Date.now().toString(36)}`,
    name: name.trim().slice(0, 60) || 'Zawodnik',
    createdAt: new Date().toISOString(),
  };
  writeRegistry([...listAthleteEntries(), entry]);
  return entry;
}

/** Usuwa zawodnika i wszystkie jego dane z tej przeglądarki. Zawodnika domyślnego nie da się usunąć. */
export function removeAthlete(id: string): void {
  if (id === DEFAULT_ATHLETE_ID) return;
  const prefix = `velolab.ath.${id}.`;
  const toRemove: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k && k.startsWith(prefix)) toRemove.push(k);
  }
  toRemove.forEach((k) => window.localStorage.removeItem(k));
  writeRegistry(listAthleteEntries().filter((a) => a.id !== id));
  if (getActiveAthleteId() === id) setActiveAthleteId(DEFAULT_ATHLETE_ID);
}
