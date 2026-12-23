import { privateChanged } from './accountPrivate';
import { scopedKey } from './athletes';
import {
  CalendarWorkoutEvent,
  IntervalsActivity,
  IntervalsEventItem,
  IntervalsWellnessPoint,
  TrainerWorkout,
} from '../types/training';
import { exportWorkoutToIntervalsDescription } from '../utils/exporters';
import { parseIntervalsWorkout } from '../utils/intervalsWorkoutParser';

export interface IntervalsDashboardResponse {
  configured: boolean;
  error?: string;
  athlete?: {
    id?: string;
    name?: string;
    icu_resting_hr?: number;
    icu_weight?: number;
    sportSettings?: Array<{
      types?: string[];
      ftp?: number;
    }>;
  } | null;
  wellness: IntervalsWellnessPoint[];
  activities: IntervalsActivity[];
  events: IntervalsEventItem[];
}

const INTERVALS_BASE = 'https://intervals.icu/api/v1';
/** Każdy zawodnik ma własne połączenie (dla zawodnika domyślnego: velolab.intervalsCredentials). */
const credentialsKey = () => scopedKey('intervalsCredentials');

export interface IntervalsCredentials {
  apiKey: string;
  athleteId: string;
}

/** Klucz API: w tej przeglądarce, a po zalogowaniu także na koncie (users/{uid}/private/integrations). */
export function getIntervalsCredentials(): IntervalsCredentials | null {
  try {
    const raw = window.localStorage.getItem(credentialsKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<IntervalsCredentials>;
    if (!parsed.apiKey) return null;
    return { apiKey: parsed.apiKey, athleteId: parsed.athleteId?.trim() || '0' };
  } catch {
    return null;
  }
}

export function saveIntervalsCredentials(creds: IntervalsCredentials): void {
  try {
    window.localStorage.setItem(
      credentialsKey(),
      JSON.stringify({ apiKey: creds.apiKey.trim(), athleteId: creds.athleteId.trim() || '0' })
    );
    privateChanged('intervalsCredentials');
  } catch {
    // localStorage niedostępny (np. tryb prywatny) – ignorujemy
  }
}

export function clearIntervalsCredentials(): void {
  try {
    window.localStorage.removeItem(credentialsKey());
    privateChanged('intervalsCredentials');
  } catch {
    // ignore
  }
}

function authHeaders(creds: IntervalsCredentials): Record<string, string> {
  return {
    Authorization: `Basic ${btoa(`API_KEY:${creds.apiKey}`)}`,
    Accept: 'application/json',
  };
}

function athleteUrl(creds: IntervalsCredentials, suffix = ''): string {
  return `${INTERVALS_BASE}/athlete/${encodeURIComponent(creds.athleteId)}${suffix}`;
}

/** Sprawdza klucz i zwraca nazwę zawodnika albo komunikat błędu. */
export async function testIntervalsCredentials(
  creds: IntervalsCredentials
): Promise<{ ok: boolean; name?: string; error?: string }> {
  try {
    const res = await fetch(athleteUrl(creds), { headers: authHeaders(creds) });
    if (res.status === 401 || res.status === 403) {
      return { ok: false, error: 'Nieprawidłowy klucz API lub ID zawodnika.' };
    }
    if (!res.ok) return { ok: false, error: `Intervals.icu zwrócił błąd HTTP ${res.status}.` };
    const athlete = (await res.json()) as { name?: string };
    return { ok: true, name: athlete.name };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Brak połączenia z Intervals.icu: ${err.message}` : 'Brak połączenia z Intervals.icu.',
    };
  }
}

export async function fetchIntervalsDashboard(
  oldest: string,
  newest: string
): Promise<IntervalsDashboardResponse> {
  const creds = getIntervalsCredentials();
  if (!creds) {
    return { configured: false, athlete: null, wellness: [], activities: [], events: [] };
  }

  const today = new Date().toISOString().slice(0, 10);
  const headers = authHeaders(creds);
  try {
    const [athleteRes, wellnessRes, activitiesRes, eventsRes] = await Promise.all([
      fetch(athleteUrl(creds), { headers }),
      fetch(athleteUrl(creds, `/wellness?oldest=${oldest}&newest=${today}`), { headers }),
      fetch(athleteUrl(creds, `/activities?oldest=${oldest}&newest=${today}`), { headers }),
      fetch(athleteUrl(creds, `/events?oldest=${oldest}&newest=${newest}`), { headers }),
    ]);

    if (!athleteRes.ok) {
      return {
        configured: true,
        error:
          athleteRes.status === 401 || athleteRes.status === 403
            ? 'Intervals.icu odrzucił klucz API. Sprawdź klucz i ID zawodnika.'
            : `Błąd Intervals.icu (HTTP ${athleteRes.status}).`,
        wellness: [],
        activities: [],
        events: [],
      };
    }

    const [athlete, wellness, activities, events] = await Promise.all([
      athleteRes.json(),
      wellnessRes.ok ? wellnessRes.json() : [],
      activitiesRes.ok ? activitiesRes.json() : [],
      eventsRes.ok ? eventsRes.json() : [],
    ]);

    return {
      configured: true,
      athlete,
      wellness: Array.isArray(wellness) ? wellness : [],
      activities: Array.isArray(activities) ? activities : [],
      events: Array.isArray(events) ? events : [],
    };
  } catch (err) {
    return {
      configured: true,
      error: err instanceof Error ? err.message : 'Nie udało się połączyć z Intervals.icu.',
      wellness: [],
      activities: [],
      events: [],
    };
  }
}

/** Pobiera zaplanowane treningi i wykonane aktywności z kalendarza Intervals.icu. */
export async function fetchIntervalsCalendar(
  oldest: string,
  newest: string
): Promise<
  | { ok: true; events: IntervalsEventItem[]; activities: IntervalsActivity[] }
  | { ok: false; error: string }
> {
  const creds = getIntervalsCredentials();
  if (!creds) return { ok: false, error: 'Najpierw połącz Intervals.icu kluczem API.' };
  const headers = authHeaders(creds);
  try {
    const today = new Date().toISOString().slice(0, 10);
    const [evRes, actRes] = await Promise.all([
      fetch(athleteUrl(creds, `/events?oldest=${oldest}&newest=${newest}`), { headers }),
      fetch(athleteUrl(creds, `/activities?oldest=${oldest}&newest=${today}`), { headers }),
    ]);
    if (!evRes.ok) return { ok: false, error: `Intervals.icu: HTTP ${evRes.status} przy pobieraniu kalendarza.` };
    const events = (await evRes.json()) as IntervalsEventItem[];
    const activities = actRes.ok ? ((await actRes.json()) as IntervalsActivity[]) : [];
    return {
      ok: true,
      events: Array.isArray(events) ? events : [],
      activities: Array.isArray(activities) ? activities : [],
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Brak połączenia z Intervals.icu.' };
  }
}

const STRENGTH_TYPES = ['WeightTraining', 'Workout', 'Yoga', 'Pilates'];

/**
 * Zamienia treningi z Intervals.icu na wydarzenia kalendarza White Socks Club.
 * Trening jest „wykonany”, gdy Intervals.icu sparował go z aktywnością
 * albo tego dnia jest aktywność tego samego rodzaju.
 */
export function mapIntervalsWorkouts(
  uid: string,
  events: IntervalsEventItem[],
  activities: IntervalsActivity[],
  ftpWatts: number
): CalendarWorkoutEvent[] {
  const usedActivities = new Set<string>();
  const isRide = (t?: string) => !t || /ride/i.test(t);
  const out: CalendarWorkoutEvent[] = [];

  for (const e of events) {
    if (e.category !== 'WORKOUT') continue;
    const date = e.start_date_local.slice(0, 10);
    const strength = Boolean(e.type && STRENGTH_TYPES.includes(e.type));

    let act: IntervalsActivity | undefined;
    if (e.paired_activity_id) act = activities.find((a) => String(a.id) === String(e.paired_activity_id));
    if (!act) {
      act = activities.find(
        (a) =>
          !usedActivities.has(String(a.id)) &&
          a.start_date_local.slice(0, 10) === date &&
          (strength ? !isRide(a.type) : isRide(a.type))
      );
    }
    if (act) usedActivities.add(String(act.id));

    const movingMin = e.moving_time ? Math.round(e.moving_time / 60) : act ? Math.round(act.moving_time / 60) : 60;
    out.push({
      id: `icu_${e.id}`,
      ownerId: uid,
      source: 'intervals',
      intervalsEventId: String(e.id),
      date,
      title: e.name || (strength ? 'Trening siłowy' : 'Trening'),
      type: strength ? 'trex' : 'cycling',
      category: 'intervals',
      durationMin: Math.min(480, Math.max(5, movingMin)),
      targetTss: Math.round(e.icu_training_load ?? 0),
      status: act ? 'completed' : 'planned',
      intervalsDescription: e.description ? e.description.slice(0, 4000) : undefined,
      workoutSteps: strength ? undefined : parseIntervalsWorkout(e.workout_doc, e.description, ftpWatts),
      completedActivity: act
        ? {
            id: String(act.id),
            name: act.name,
            movingMin: Math.round(act.moving_time / 60),
            load: act.icu_training_load ? Math.round(act.icu_training_load) : undefined,
            np: act.icu_weighted_avg_watts ? Math.round(act.icu_weighted_avg_watts) : undefined,
            avgHr: act.average_heartrate ? Math.round(act.average_heartrate) : undefined,
          }
        : undefined,
    });
  }
  return out;
}

export async function pushEventsToIntervalsIcu(
  events: CalendarWorkoutEvent[],
  workouts: TrainerWorkout[]
): Promise<{ ok: boolean; count: number; error?: string; eventIds?: string[] }> {
  const payload = events
    .filter((ev) => ev.type === 'cycling' && ev.source !== 'intervals')
    .map((ev) => {
      const matched = workouts.find((w) => w.id === ev.workoutId);
      const description = matched
        ? exportWorkoutToIntervalsDescription(matched)
        : ev.notes || `Trening kolarski ${ev.durationMin} min`;
      return {
        // external_id pozwala Intervals.icu zaktualizować ten sam trening zamiast tworzyć kopię
        external_id: `velolab_${ev.id}`,
        start_date_local: `${ev.date}T18:00:00`,
        category: 'WORKOUT',
        type: 'VirtualRide',
        name: ev.title,
        description,
        moving_time: ev.durationMin * 60,
        icu_training_load: ev.targetTss,
      };
    });

  if (payload.length === 0) {
    return { ok: false, count: 0, error: 'Brak treningów kolarskich do wysłania.' };
  }

  const creds = getIntervalsCredentials();
  if (!creds) {
    return { ok: false, count: 0, error: 'Najpierw połącz Intervals.icu (klucz API w zakładce Intervals.icu).' };
  }
  if (payload.length > 60) {
    return { ok: false, count: 0, error: 'Można wysłać maksymalnie 60 treningów naraz.' };
  }

  let res: Response;
  try {
    res = await fetch(athleteUrl(creds, '/events/bulk?upsert=true'), {
      method: 'POST',
      headers: { ...authHeaders(creds), 'Content-Type': 'application/json' },
      body: JSON.stringify(
        payload.map((ev) => ({
          ...ev,
          name: String(ev.name).slice(0, 140),
          description: String(ev.description || '').slice(0, 10000),
        }))
      ),
    });
  } catch (err) {
    return { ok: false, count: 0, error: err instanceof Error ? err.message : 'Brak połączenia z Intervals.icu.' };
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    return { ok: false, count: 0, error: `Intervals.icu: HTTP ${res.status} ${errText.slice(0, 200)}` };
  }

  const created = (await res.json().catch(() => [])) as Array<{ id?: number | string }>;
  const eventIds = Array.isArray(created) ? created.filter((e) => e?.id != null).map((e) => String(e.id)) : [];
  return { ok: true, count: payload.length, eventIds };
}

export function parseIntervalsCsv(csvText: string): IntervalsActivity[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (names: string[]) => names.map((n) => headers.indexOf(n)).find((i) => i >= 0) ?? -1;

  const iId = idx(['id', 'activity_id']);
  const iName = idx(['name', 'title']);
  const iDate = idx(['start_date_local', 'start_date', 'date']);
  const iType = idx(['type', 'sport']);
  const iTime = idx(['moving_time', 'elapsed_time', 'duration']);
  const iLoad = idx(['icu_training_load', 'training_load', 'tss']);
  const iNp = idx(['icu_weighted_avg_watts', 'normalized_power', 'np']);
  const iWatts = idx(['average_watts', 'avg_watts', 'power']);
  const iHr = idx(['average_heartrate', 'avg_hr']);
  const iTrainer = idx(['trainer']);

  const parsed: IntervalsActivity[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = splitCsvLine(lines[r]);
    if (cols.length < 2) continue;
    const rawDate = iDate >= 0 ? cols[iDate] : new Date().toISOString().slice(0, 10);
    parsed.push({
      id: (iId >= 0 && cols[iId]) || `csv_${r}`,
      name: (iName >= 0 && cols[iName]) || 'Trening z pliku Intervals.icu',
      start_date_local: rawDate,
      type: (iType >= 0 && cols[iType]) || 'VirtualRide',
      moving_time: iTime >= 0 ? Number(cols[iTime]) || 3600 : 3600,
      icu_training_load: iLoad >= 0 ? Number(cols[iLoad]) || undefined : undefined,
      icu_weighted_avg_watts: iNp >= 0 ? Number(cols[iNp]) || undefined : undefined,
      average_watts: iWatts >= 0 ? Number(cols[iWatts]) || undefined : undefined,
      average_heartrate: iHr >= 0 ? Number(cols[iHr]) || undefined : undefined,
      trainer: iTrainer >= 0 ? cols[iTrainer] === 'true' || cols[iTrainer] === '1' : true,
    });
  }
  return parsed;
}
