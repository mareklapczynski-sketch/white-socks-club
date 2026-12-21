/**
 * Strava bez serwera: każdy zawodnik zakłada własną aplikację API na strava.com/settings/api
 * i wkleja jej Client ID oraz Client Secret. Logowanie odbywa się przez stronę Stravy (OAuth),
 * a wymiana kodu na tokeny i pobieranie aktywności idą prosto z przeglądarki.
 * Dane (aplikacja, tokeny, pobrane aktywności) są zapisywane osobno dla każdego zawodnika.
 */
import { getActiveAthleteId, scopedKey } from './athletes';
import { flushAccountPrivate, privateChanged } from './accountPrivate';

const STRAVA_AUTH = 'https://www.strava.com/oauth/authorize';
const STRAVA_TOKEN = 'https://www.strava.com/oauth/token';
const STRAVA_DEAUTH = 'https://www.strava.com/oauth/deauthorize';
const STRAVA_API = 'https://www.strava.com/api/v3';
const STATE_PREFIX = 'vl-strava';
const PENDING_STATE_KEY = 'velolab.stravaPendingState';
/** Kopia danych aplikacji na czas logowania – na wypadek, gdyby nie zdążyły trafić na konto. */
const PENDING_APP_KEY = 'velolab.stravaPendingApp';

export interface StravaAppCredentials {
  clientId: string;
  clientSecret: string;
}

export interface StravaTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // sekundy epoch
  athleteName?: string;
}

export interface StravaActivity {
  id: string;
  name: string;
  sportType: string;
  startLocal: string; // YYYY-MM-DDTHH:MM:SS (czas lokalny)
  movingSec: number;
  distanceM?: number;
  avgWatts?: number;
  npWatts?: number;
  avgHr?: number;
  trainer?: boolean;
}

function read<T>(base: string, athleteId?: string): T | null {
  try {
    const raw = window.localStorage.getItem(scopedKey(base, athleteId));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(base: string, value: unknown, athleteId?: string) {
  try {
    if (value === null) window.localStorage.removeItem(scopedKey(base, athleteId));
    else window.localStorage.setItem(scopedKey(base, athleteId), JSON.stringify(value));
    privateChanged(base, athleteId);
  } catch {
    // localStorage niedostępny
  }
}

export const getStravaApp = (athleteId?: string) => read<StravaAppCredentials>('stravaApp', athleteId);
export const saveStravaApp = (creds: StravaAppCredentials) =>
  write('stravaApp', { clientId: creds.clientId.trim(), clientSecret: creds.clientSecret.trim() });
export const getStravaTokens = (athleteId?: string) => read<StravaTokens>('stravaTokens', athleteId);
export const getCachedStravaActivities = (athleteId?: string) =>
  read<StravaActivity[]>('stravaActivities', athleteId) || [];
export const getStravaLastSync = (athleteId?: string) => read<string>('stravaLastSync', athleteId);

/** Adres powrotu po logowaniu – bieżąca strona aplikacji (np. https://<domena>/ albo …github.io/VeloLab/). */
export function stravaRedirectUri() {
  return `${window.location.origin}${window.location.pathname}`;
}

/**
 * Przekierowuje do Stravy po zgodę na odczyt aktywności.
 * Najpierw zapisuje na koncie dane aplikacji (zapis normalnie czeka 0,6 s, a przekierowanie
 * by go przerwało), a ich kopię odkłada w sessionStorage na czas logowania.
 */
export async function startStravaLogin(): Promise<{ ok: boolean; error?: string }> {
  const app = getStravaApp();
  if (!app?.clientId || !app.clientSecret) return { ok: false, error: 'Wpisz Client ID i Client Secret aplikacji Strava.' };
  const nonce = Math.random().toString(36).slice(2, 10);
  const state = `${STATE_PREFIX}.${getActiveAthleteId()}.${nonce}`;
  try {
    window.sessionStorage.setItem(PENDING_STATE_KEY, state);
    window.sessionStorage.setItem(PENDING_APP_KEY, JSON.stringify(app));
  } catch {
    // sessionStorage niedostępny – weryfikacja state będzie niemożliwa
  }
  await flushAccountPrivate();
  const url = new URL(STRAVA_AUTH);
  url.searchParams.set('client_id', app.clientId);
  url.searchParams.set('redirect_uri', stravaRedirectUri());
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('approval_prompt', 'auto');
  url.searchParams.set('scope', 'read,activity:read_all');
  url.searchParams.set('state', state);
  window.location.assign(url.toString());
  return { ok: true };
}

async function tokenRequest(params: Record<string, string>): Promise<StravaTokens> {
  const res = await fetch(STRAVA_TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const msg = data?.message || `HTTP ${res.status}`;
    throw new Error(
      res.status === 400 || res.status === 401
        ? `Strava odrzuciła dane aplikacji (${msg}). Sprawdź Client ID, Client Secret i domenę zwrotną.`
        : `Nie udało się połączyć ze Stravą (${msg}).`
    );
  }
  const name = data.athlete ? [data.athlete.firstname, data.athlete.lastname].filter(Boolean).join(' ') : undefined;
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Number(data.expires_at) || 0,
    athleteName: name,
  };
}

/**
 * Po powrocie ze Stravy (…?code=…&state=vl-strava.<zawodnik>.<nonce>) wymienia kod na tokeny,
 * zapisuje je u zawodnika z parametru state i czyści adres. Zwraca id zawodnika albo błąd.
 */
export async function completeStravaLoginFromUrl(): Promise<
  { handled: false } | { handled: true; athleteId: string; error?: string }
> {
  const params = new URLSearchParams(window.location.search);
  const state = params.get('state');
  if (!state || !state.startsWith(`${STATE_PREFIX}.`)) return { handled: false };
  const [, athleteId] = state.split('.');
  const code = params.get('code');
  const denied = params.get('error');
  const scope = params.get('scope') || '';
  window.history.replaceState(null, '', stravaRedirectUri());

  let expected: string | null = null;
  let pendingApp: StravaAppCredentials | null = null;
  try {
    expected = window.sessionStorage.getItem(PENDING_STATE_KEY);
    const rawApp = window.sessionStorage.getItem(PENDING_APP_KEY);
    pendingApp = rawApp ? (JSON.parse(rawApp) as StravaAppCredentials) : null;
    window.sessionStorage.removeItem(PENDING_STATE_KEY);
    window.sessionStorage.removeItem(PENDING_APP_KEY);
  } catch {
    expected = null;
  }
  // dane aplikacji mogły nie zdążyć trafić na konto przed przekierowaniem – przywracamy je
  if (pendingApp?.clientId && !getStravaApp(athleteId)?.clientId) write('stravaApp', pendingApp, athleteId);
  if (expected !== state) return { handled: true, athleteId, error: 'Logowanie do Stravy wygasło. Spróbuj ponownie.' };
  if (denied || !code) return { handled: true, athleteId, error: 'Nie udzielono zgody w Stravie.' };
  if (!scope.includes('activity:read')) {
    return { handled: true, athleteId, error: 'Zaznacz w Stravie zgodę na odczyt aktywności, inaczej jazdy się nie pobiorą.' };
  }
  const app = getStravaApp(athleteId);
  if (!app) return { handled: true, athleteId, error: 'Brak danych aplikacji Strava dla tego zawodnika.' };
  try {
    const tokens = await tokenRequest({
      client_id: app.clientId,
      client_secret: app.clientSecret,
      code,
      grant_type: 'authorization_code',
    });
    write('stravaTokens', tokens, athleteId);
    return { handled: true, athleteId };
  } catch (err) {
    return { handled: true, athleteId, error: err instanceof Error ? err.message : 'Błąd logowania do Stravy.' };
  }
}

async function validAccessToken(): Promise<string | null> {
  const tokens = getStravaTokens();
  if (!tokens) return null;
  if (tokens.expiresAt - 120 > Date.now() / 1000) return tokens.accessToken;
  const app = getStravaApp();
  if (!app) return null;
  const fresh = await tokenRequest({
    client_id: app.clientId,
    client_secret: app.clientSecret,
    refresh_token: tokens.refreshToken,
    grant_type: 'refresh_token',
  });
  write('stravaTokens', { ...fresh, athleteName: fresh.athleteName || tokens.athleteName });
  return fresh.accessToken;
}

/** Pobiera aktywności z ostatnich `days` dni i zapisuje je u aktywnego zawodnika. */
export async function syncStravaActivities(days = 60): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  try {
    const athleteId = getActiveAthleteId();
    const token = await validAccessToken();
    if (!token) return { ok: false, error: 'Najpierw połącz Stravę.' };
    const after = Math.floor(Date.now() / 1000) - days * 86400;
    const all: StravaActivity[] = [];
    for (let page = 1; page <= 4; page++) {
      const res = await fetch(`${STRAVA_API}/athlete/activities?after=${after}&per_page=100&page=${page}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) return { ok: false, error: 'Strava cofnęła dostęp. Połącz konto ponownie.' };
      if (res.status === 429) return { ok: false, error: 'Strava ogranicza liczbę zapytań. Spróbuj za kilkanaście minut.' };
      if (!res.ok) return { ok: false, error: `Strava zwróciła błąd (HTTP ${res.status}).` };
      const batch = (await res.json()) as Array<Record<string, unknown>>;
      for (const a of batch) {
        all.push({
          id: String(a.id),
          name: String(a.name || 'Aktywność'),
          sportType: String(a.sport_type || a.type || ''),
          startLocal: String(a.start_date_local || '').replace('Z', '').slice(0, 19),
          movingSec: Number(a.moving_time) || 0,
          distanceM: typeof a.distance === 'number' ? a.distance : undefined,
          avgWatts: typeof a.average_watts === 'number' ? a.average_watts : undefined,
          npWatts: typeof a.weighted_average_watts === 'number' ? a.weighted_average_watts : undefined,
          avgHr: typeof a.average_heartrate === 'number' ? a.average_heartrate : undefined,
          trainer: Boolean(a.trainer),
        });
      }
      if (batch.length < 100) break;
    }
    if (getActiveAthleteId() !== athleteId) return { ok: true, count: all.length };
    write('stravaActivities', all, athleteId);
    write('stravaLastSync', new Date().toISOString(), athleteId);
    return { ok: true, count: all.length };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof TypeError
          ? 'Brak połączenia ze Stravą (sieć lub blokada przeglądarki).'
          : err instanceof Error
            ? err.message
            : 'Błąd pobierania aktywności ze Stravy.',
    };
  }
}

/** Odłącza Stravę: cofa zgodę po stronie Stravy (jeśli się da) i usuwa tokeny oraz pobrane jazdy. */
export async function disconnectStrava(): Promise<void> {
  const tokens = getStravaTokens();
  if (tokens) {
    try {
      await fetch(STRAVA_DEAUTH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ access_token: tokens.accessToken }).toString(),
      });
    } catch {
      // brak sieci – usuwamy lokalnie
    }
  }
  write('stravaTokens', null);
  write('stravaActivities', null);
  write('stravaLastSync', null);
}

export function forgetStravaApp() {
  write('stravaApp', null);
}
