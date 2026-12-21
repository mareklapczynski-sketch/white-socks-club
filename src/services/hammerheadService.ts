/**
 * Hammerhead Karoo przez Hammerhead API.
 * Każdy zawodnik zakłada własną aplikację partnerską (dashboard.hammerhead.io/partner/signup)
 * i wkleja jej Client ID i Client Secret – tak jak w Stravie.
 * API Hammerheada nie przyjmuje zapytań wprost z przeglądarki, więc idą przez mały
 * serwer pośredniczący White Socks Club na Cloudflare (workers/device-proxy), który
 * niczego nie zapisuje – tylko przekazuje zapytania.
 */
import type { CalendarWorkoutEvent, TrainerWorkout } from '../types/training';
import { exportWorkoutToZwo } from '../utils/exporters';
import {
  DeviceActivity,
  DeviceTokens,
  beginOAuth,
  getPushedMap,
  nowIso,
  oauthRedirectUri,
  readOAuthReturn,
  readStored,
  savePushedMap,
  toLocalIso,
  writeStored,
} from './deviceCommon';

const AUTHORIZE_URL = 'https://api.hammerhead.io/v1/auth/oauth/authorize';
const SCOPES = 'activity:read workout:write';

/** Pośrednik na tej samej domenie; z innych adresów (np. podgląd lokalny) – pełny adres. */
export const HAMMERHEAD_PROXY =
  window.location.hostname === 'whitesocksclub.pl' ? '/api/hammerhead' : 'https://whitesocksclub.pl/api/hammerhead';

export interface HammerheadApp {
  clientId: string;
  clientSecret: string;
}

export const getHammerheadApp = (athleteId?: string) => readStored<HammerheadApp>('hammerheadApp', athleteId);
export const getHammerheadTokens = (athleteId?: string) => readStored<DeviceTokens>('hammerheadTokens', athleteId);
export const getCachedHammerheadActivities = (athleteId?: string) =>
  readStored<DeviceActivity[]>('hammerheadActivities', athleteId) ?? [];
export const getHammerheadLastSync = (athleteId?: string) => readStored<string>('hammerheadLastSync', athleteId);

export async function startHammerheadLogin(creds: HammerheadApp): Promise<{ ok: boolean; error?: string }> {
  const app = { clientId: creds.clientId.trim(), clientSecret: creds.clientSecret.trim() };
  if (!app.clientId || !app.clientSecret) return { ok: false, error: 'Wpisz Client ID i Client Secret aplikacji Hammerhead.' };
  writeStored('hammerheadApp', app);
  const state = await beginOAuth('hammerhead', app);
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set('client_id', app.clientId);
  url.searchParams.set('redirect_uri', oauthRedirectUri());
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', SCOPES);
  url.searchParams.set('state', state);
  window.location.assign(url.toString());
  return { ok: true };
}

async function proxyFetch(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(`${HAMMERHEAD_PROXY}${path}`, init);
  } catch {
    throw new Error('Brak połączenia z serwerem pośredniczącym Hammerhead. Spróbuj za chwilę.');
  }
}

async function tokenRequest(params: Record<string, string>): Promise<DeviceTokens> {
  const res = await proxyFetch('/auth/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const msg = data?.error_description || data?.message || data?.error || `HTTP ${res.status}`;
    throw new Error(
      res.status === 400 || res.status === 401
        ? `Hammerhead odrzucił logowanie (${msg}). Sprawdź Client ID, Client Secret i adres powrotu (Redirect URL).`
        : `Nie udało się połączyć z Hammerhead (${msg}).`
    );
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600),
  };
}

export async function completeHammerheadLoginFromUrl() {
  const ret = readOAuthReturn<HammerheadApp>('hammerhead');
  if (!ret.handled) return ret;
  if (ret.error || !ret.code) return ret;
  const app = ret.app ?? getHammerheadApp(ret.athleteId);
  if (!app?.clientId || !app.clientSecret) return { ...ret, error: 'Brak danych aplikacji Hammerhead. Spróbuj ponownie.' };
  if (!getHammerheadApp(ret.athleteId)?.clientId) writeStored('hammerheadApp', app, ret.athleteId);
  try {
    const tokens = await tokenRequest({
      client_id: app.clientId,
      client_secret: app.clientSecret,
      grant_type: 'authorization_code',
      code: ret.code,
      redirect_uri: oauthRedirectUri(),
    });
    writeStored('hammerheadTokens', tokens, ret.athleteId);
    return { handled: true as const, athleteId: ret.athleteId };
  } catch (err) {
    return { handled: true as const, athleteId: ret.athleteId, error: err instanceof Error ? err.message : 'Błąd logowania do Hammerhead.' };
  }
}

async function validAccessToken(): Promise<string | null> {
  const tokens = getHammerheadTokens();
  const app = getHammerheadApp();
  if (!tokens || !app) return null;
  if (tokens.expiresAt - 120 > Date.now() / 1000) return tokens.accessToken;
  const fresh = await tokenRequest({
    client_id: app.clientId,
    client_secret: app.clientSecret,
    grant_type: 'refresh_token',
    refresh_token: tokens.refreshToken,
  });
  writeStored('hammerheadTokens', fresh);
  return fresh.accessToken;
}

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await validAccessToken();
  if (!token) throw new Error('Najpierw połącz Hammerhead.');
  const res = await proxyFetch(`/api${path}`, {
    ...init,
    headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) throw new Error('Hammerhead cofnął dostęp. Połącz konto ponownie.');
  if (res.status === 429) throw new Error('Hammerhead ogranicza liczbę zapytań. Spróbuj za kilka minut.');
  return res;
}

const isoDate = (d: Date) => toLocalIso(d).slice(0, 10);

/** Pobiera jazdy z ostatnich `days` dni i zapisuje je u aktywnego zawodnika. */
export async function syncHammerheadActivities(days = 60): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  try {
    const startDate = isoDate(new Date(Date.now() - days * 86400 * 1000));
    const all: DeviceActivity[] = [];
    for (let page = 1; page <= 5; page++) {
      const res = await api(`/activities?page=${page}&perPage=100&startDate=${startDate}`);
      if (!res.ok) return { ok: false, error: `Hammerhead zwrócił błąd (HTTP ${res.status}).` };
      const data = (await res.json()) as { data?: Array<Record<string, any>>; totalPages?: number };
      for (const a of data.data ?? []) {
        const created = new Date(String(a.createdAt));
        if (Number.isNaN(created.getTime())) continue;
        const rawDuration = Number(a.duration) || 0;
        // API podaje czas jazdy; duże wartości to milisekundy
        const movingSec = Math.round(rawDuration > 86400 ? rawDuration / 1000 : rawDuration);
        const rawDistance = Number(a.distance) || 0;
        all.push({
          id: String(a.id),
          name: String(a.name || 'Jazda Karoo'),
          sportType: 'Ride',
          startLocal: toLocalIso(created),
          movingSec,
          distanceM: rawDistance > 0 ? (rawDistance < 1000 ? rawDistance * 1000 : rawDistance) : undefined,
        });
      }
      if (page >= (data.totalPages ?? 1)) break;
    }
    writeStored('hammerheadActivities', all);
    writeStored('hammerheadLastSync', nowIso());
    return { ok: true, count: all.length };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Błąd synchronizacji z Hammerhead.' };
  }
}

/** Wysyła zaplanowane jazdy na Karoo jako pliki .zwo z datą. Ponowne wysłanie aktualizuje trening. */
export async function pushEventsToHammerhead(
  events: CalendarWorkoutEvent[],
  workouts: TrainerWorkout[]
): Promise<{ ok: true; sent: number; skipped: number } | { ok: false; error: string }> {
  const pushed = getPushedMap('hammerhead');
  let sent = 0;
  let skipped = 0;
  try {
    for (const ev of events) {
      const workout = workouts.find((w) => w.id === ev.workoutId);
      if (!workout || workout.intervals.length === 0) {
        skipped++;
        continue;
      }
      const zwo = exportWorkoutToZwo({ ...workout, title: ev.title, description: ev.notes || workout.description });
      const body = new FormData();
      body.append('file', new Blob([zwo], { type: 'application/xml' }), `${workout.id}.zwo`);
      const prev = pushed[ev.id];
      let res = prev ? await api(`/workouts/${encodeURIComponent(prev)}/file?plannedDate=${ev.date}`, { method: 'PUT', body }) : null;
      if (!res || !res.ok) {
        res = await api(`/workouts/file?plannedDate=${ev.date}`, { method: 'POST', body });
        if (!res.ok) return { ok: false, error: `Hammerhead nie przyjął treningu z ${ev.date} (HTTP ${res.status}).` };
      }
      const saved = (await res.json().catch(() => ({}))) as { id?: string };
      if (saved.id) pushed[ev.id] = saved.id;
      savePushedMap('hammerhead', pushed);
      sent++;
    }
    return { ok: true, sent, skipped };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Błąd wysyłki do Hammerhead.' };
  }
}

/** Cofa dostęp w Hammerhead i usuwa tokeny oraz pobrane jazdy (dane aplikacji zostają). */
export async function disconnectHammerhead(): Promise<void> {
  const app = getHammerheadApp();
  const tokens = getHammerheadTokens();
  if (app && tokens) {
    try {
      await proxyFetch('/auth/oauth/deauthorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: app.clientId, client_secret: app.clientSecret, token: tokens.accessToken }).toString(),
      });
    } catch {
      // i tak czyścimy dane lokalnie
    }
  }
  writeStored('hammerheadTokens', null);
  writeStored('hammerheadActivities', null);
  writeStored('hammerheadLastSync', null);
  savePushedMap('hammerhead', {});
}
