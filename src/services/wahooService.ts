/**
 * Wahoo (ELEMNT, KICKR, aplikacja Wahoo) przez Wahoo Cloud API.
 * Logowanie PKCE – bez sekretu aplikacji, więc wszystko idzie prosto z przeglądarki
 * (API Wahoo zezwala na zapytania z innych domen).
 * Aplikacja Wahoo musi być zatwierdzona przez Wahoo i mieć wyłączone „Confidential”.
 * Pobieramy wykonane treningi i wysyłamy zaplanowane jazdy jako plany na licznik.
 */
import type { CalendarWorkoutEvent, TrainerWorkout } from '../types/training';
import {
  DeviceActivity,
  DeviceTokens,
  beginOAuth,
  getPushedMap,
  nowIso,
  oauthRedirectUri,
  pkcePair,
  readOAuthReturn,
  readStored,
  savePushedMap,
  toLocalIso,
  writeStored,
} from './deviceCommon';

const WAHOO_BASE = 'https://api.wahooligan.com';
const SCOPES = 'user_read workouts_read workouts_write plans_read plans_write offline_data';

/**
 * Client ID klubowej aplikacji Wahoo (publiczny – przy PKCE nie jest sekretem).
 * Uzupełnij po zatwierdzeniu aplikacji przez Wahoo; do tego czasu każdy może wpisać własny.
 */
export const WAHOO_CLUB_CLIENT_ID = '';

export interface WahooApp {
  clientId: string;
}

export const getWahooApp = (athleteId?: string) => readStored<WahooApp>('wahooApp', athleteId);
export const getWahooTokens = (athleteId?: string) => readStored<DeviceTokens>('wahooTokens', athleteId);
export const getCachedWahooActivities = (athleteId?: string) => readStored<DeviceActivity[]>('wahooActivities', athleteId) ?? [];
export const getWahooLastSync = (athleteId?: string) => readStored<string>('wahooLastSync', athleteId);

export async function startWahooLogin(clientId: string): Promise<{ ok: boolean; error?: string }> {
  const id = clientId.trim();
  if (!id) return { ok: false, error: 'Wpisz Client ID aplikacji Wahoo.' };
  writeStored('wahooApp', { clientId: id });
  const { verifier, challenge } = await pkcePair();
  const state = await beginOAuth('wahoo', { clientId: id }, verifier);
  const url = new URL(`${WAHOO_BASE}/oauth/authorize`);
  url.searchParams.set('client_id', id);
  url.searchParams.set('redirect_uri', oauthRedirectUri());
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', SCOPES);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  window.location.assign(url.toString());
  return { ok: true };
}

async function tokenRequest(params: Record<string, string>, verifier: string): Promise<DeviceTokens> {
  const res = await fetch(`${WAHOO_BASE}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const msg = data?.error_description || data?.error || `HTTP ${res.status}`;
    throw new Error(
      res.status === 400 || res.status === 401
        ? `Wahoo odrzuciło logowanie (${msg}). Sprawdź Client ID, adres powrotu i to, czy aplikacja ma wyłączone „Confidential”.`
        : `Nie udało się połączyć z Wahoo (${msg}).`
    );
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 7200),
    codeVerifier: verifier,
  };
}

export async function completeWahooLoginFromUrl() {
  const ret = readOAuthReturn<WahooApp>('wahoo');
  if (!ret.handled) return ret;
  if (ret.error || !ret.code) return ret;
  const app = ret.app ?? getWahooApp(ret.athleteId);
  if (!app?.clientId || !ret.verifier) return { ...ret, error: 'Brak danych logowania Wahoo. Spróbuj ponownie.' };
  if (!getWahooApp(ret.athleteId)?.clientId) writeStored('wahooApp', app, ret.athleteId);
  try {
    const tokens = await tokenRequest(
      {
        client_id: app.clientId,
        code: ret.code,
        redirect_uri: oauthRedirectUri(),
        grant_type: 'authorization_code',
        code_verifier: ret.verifier,
      },
      ret.verifier
    );
    writeStored('wahooTokens', tokens, ret.athleteId);
    return { handled: true as const, athleteId: ret.athleteId };
  } catch (err) {
    return { handled: true as const, athleteId: ret.athleteId, error: err instanceof Error ? err.message : 'Błąd logowania do Wahoo.' };
  }
}

async function validAccessToken(): Promise<string | null> {
  const tokens = getWahooTokens();
  const app = getWahooApp();
  if (!tokens || !app) return null;
  if (tokens.expiresAt - 120 > Date.now() / 1000) return tokens.accessToken;
  const verifier = tokens.codeVerifier ?? '';
  const fresh = await tokenRequest(
    { client_id: app.clientId, grant_type: 'refresh_token', refresh_token: tokens.refreshToken, code_verifier: verifier },
    verifier
  );
  writeStored('wahooTokens', fresh);
  return fresh.accessToken;
}

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await validAccessToken();
  if (!token) throw new Error('Najpierw połącz Wahoo.');
  const res = await fetch(`${WAHOO_BASE}${path}`, {
    ...init,
    headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) throw new Error('Wahoo cofnęło dostęp. Połącz konto ponownie.');
  if (res.status === 429) throw new Error('Wahoo ogranicza liczbę zapytań. Spróbuj za kilka minut.');
  return res;
}

/** Typy treningów Wahoo → nazwy typów jak w Stravie/Intervals (do rozpoznania sportu). */
function wahooSport(typeId: number): string {
  if (typeId === 12 || typeId === 61) return 'VirtualRide';
  if ([0, 11, 13, 14, 15, 16].includes(typeId)) return 'Ride';
  if ([1, 3, 4, 5].includes(typeId)) return 'Run';
  if ([6, 7, 8].includes(typeId)) return 'Walk';
  if ([9, 10].includes(typeId)) return 'Hike';
  if (typeId === 25 || typeId === 26) return 'Swim';
  return 'Other';
}

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** Pobiera wykonane treningi z ostatnich `days` dni i zapisuje je u aktywnego zawodnika. */
export async function syncWahooActivities(days = 60): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  try {
    const since = Date.now() - days * 86400 * 1000;
    const all: DeviceActivity[] = [];
    for (let page = 1; page <= 5; page++) {
      const res = await api(`/v1/workouts?page=${page}&per_page=50`);
      if (!res.ok) return { ok: false, error: `Wahoo zwróciło błąd (HTTP ${res.status}).` };
      const data = (await res.json()) as { workouts?: Array<Record<string, any>> };
      const list = data.workouts ?? [];
      let reachedOld = false;
      for (const w of list) {
        const starts = new Date(String(w.starts));
        if (Number.isNaN(starts.getTime())) continue;
        if (starts.getTime() < since) {
          reachedOld = true;
          continue;
        }
        const s = w.workout_summary as Record<string, any> | null;
        if (!s) continue; // trening zaplanowany, jeszcze niewykonany
        all.push({
          id: String(w.id),
          name: String(w.name || s.name || 'Trening Wahoo'),
          sportType: wahooSport(Number(w.workout_type_id)),
          startLocal: toLocalIso(starts),
          movingSec: Math.round(num(s.duration_active_accum) ?? (Number(w.minutes) || 0) * 60),
          distanceM: num(s.distance_accum),
          avgWatts: num(s.power_avg),
          npWatts: num(s.power_bike_np_last),
          avgHr: num(s.heart_rate_avg),
          load: num(s.power_bike_tss_last) ? Math.round(Number(s.power_bike_tss_last)) : undefined,
        });
      }
      if (reachedOld || list.length < 50) break;
    }
    writeStored('wahooActivities', all);
    writeStored('wahooLastSync', nowIso());
    return { ok: true, count: all.length };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Błąd synchronizacji z Wahoo.' };
  }
}

const INTENSITY: Array<[number, string]> = [
  [56, 'recover'],
  [76, 'active'],
  [91, 'tempo'],
  [106, 'lt'],
  [121, 'map'],
  [151, 'ac'],
];

/** Trening WSC → plik plan.json Wahoo (cele mocy jako % FTP). */
export function workoutToWahooPlan(workout: TrainerWorkout, ftp: number, description?: string) {
  const last = workout.intervals.length - 1;
  return {
    header: {
      name: workout.title.slice(0, 100),
      version: '1.0.0',
      description: (description || workout.description || '').slice(0, 4900),
      workout_type_family: 0,
      workout_type_location: 0,
      ftp: Math.round(ftp),
    },
    intervals: workout.intervals.map((seg, i) => {
      const pct = seg.powerPctFtp;
      const intensity =
        i === 0 && /rozgrzew|rozruch/i.test(seg.label)
          ? 'wu'
          : i === last && /schłodz|wycisz/i.test(seg.label)
            ? 'cd'
            : (INTENSITY.find(([lim]) => pct < lim)?.[1] ?? 'nm');
      const targets: Array<{ type: string; low: number; high: number }> = [
        { type: 'ftp', low: Number(((pct - 2.5) / 100).toFixed(3)), high: Number(((pct + 2.5) / 100).toFixed(3)) },
      ];
      if (seg.cadenceRpm) targets.push({ type: 'rpm', low: seg.cadenceRpm - 5, high: seg.cadenceRpm + 5 });
      return {
        name: seg.label.slice(0, 60),
        exit_trigger_type: 'time',
        exit_trigger_value: Math.max(5, Math.round(seg.durationSec)),
        intensity_type: intensity,
        targets,
      };
    }),
  };
}

const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const form = (o: Record<string, string>) => new URLSearchParams(o).toString();
const FORM = { 'Content-Type': 'application/x-www-form-urlencoded' };

/**
 * Wysyła zaplanowane jazdy na Wahoo: każda jazda to plan (struktura interwałów) i trening
 * w kalendarzu Wahoo z tą datą. Ponowne wysłanie aktualizuje to, co już tam jest.
 */
export async function pushEventsToWahoo(
  events: CalendarWorkoutEvent[],
  workouts: TrainerWorkout[],
  ftp: number
): Promise<{ ok: true; sent: number; skipped: number } | { ok: false; error: string }> {
  const pushed = getPushedMap('wahoo');
  let sent = 0;
  let skipped = 0;
  try {
    for (const ev of events) {
      const workout = workouts.find((w) => w.id === ev.workoutId);
      if (!workout || workout.intervals.length === 0) {
        skipped++;
        continue;
      }
      const plan = workoutToWahooPlan(workout, ftp, ev.notes);
      const [prevWorkoutId, prevPlanId] = (pushed[ev.id] || '').split('|');
      const planFields = {
        'plan[file]': `data:application/json;base64,${b64(JSON.stringify(plan))}`,
        'plan[filename]': 'plan.json',
        'plan[external_id]': `wsc-${ev.id}`,
        'plan[provider_updated_at]': nowIso(),
      };
      let planId = prevPlanId;
      let res = planId
        ? await api(`/v1/plans/${planId}`, { method: 'PUT', headers: FORM, body: form(planFields) })
        : null;
      if (!res || !res.ok) {
        res = await api('/v1/plans', { method: 'POST', headers: FORM, body: form(planFields) });
        if (!res.ok) return { ok: false, error: `Wahoo nie przyjęło planu „${workout.title}” (HTTP ${res.status}).` };
        planId = String((await res.json()).id);
      }
      const workoutFields = {
        'workout[name]': ev.title.slice(0, 100),
        'workout[workout_token]': ev.id,
        'workout[workout_type_id]': '12',
        'workout[starts]': new Date(`${ev.date}T07:00:00`).toISOString(),
        'workout[minutes]': String(Math.round(ev.durationMin || workout.durationMin)),
        'workout[plan_id]': planId,
      };
      let wres = prevWorkoutId
        ? await api(`/v1/workouts/${prevWorkoutId}`, { method: 'PUT', headers: FORM, body: form(workoutFields) })
        : null;
      let workoutId = prevWorkoutId;
      if (!wres || !wres.ok) {
        wres = await api('/v1/workouts', { method: 'POST', headers: FORM, body: form(workoutFields) });
        if (!wres.ok) return { ok: false, error: `Wahoo nie przyjęło treningu z ${ev.date} (HTTP ${wres.status}).` };
        workoutId = String((await wres.json()).id);
      }
      pushed[ev.id] = `${workoutId}|${planId}`;
      savePushedMap('wahoo', pushed);
      sent++;
    }
    return { ok: true, sent, skipped };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Błąd wysyłki do Wahoo.' };
  }
}

/** Cofa dostęp w Wahoo i usuwa tokeny oraz pobrane treningi (Client ID zostaje). */
export async function disconnectWahoo(): Promise<void> {
  try {
    await api('/v1/permissions', { method: 'DELETE' });
  } catch {
    // brak internetu albo dostęp już cofnięty – i tak czyścimy dane lokalnie
  }
  writeStored('wahooTokens', null);
  writeStored('wahooActivities', null);
  writeStored('wahooLastSync', null);
  savePushedMap('wahoo', {});
}
