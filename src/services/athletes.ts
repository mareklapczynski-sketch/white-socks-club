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
}

export function scopedKey(base: string, athleteId: string = getActiveAthleteId()): string {
  return athleteId === DEFAULT_ATHLETE_ID ? `velolab.${base}` : `velolab.ath.${athleteId}.${base}`;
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
  return list;
}

function writeRegistry(list: AthleteEntry[]) {
  window.localStorage.setItem(REGISTRY_KEY, JSON.stringify(list));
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
