/**
 * Priorytet źródeł i deduplikacja wykonanych aktywności (jazdy, trening siłowy, inne sporty).
 * Ta sama jazda może przyjść z Intervals.icu i ze Stravy (np. Garmin → Strava → Intervals).
 * Grupujemy je po dacie, godzinie startu i czasie jazdy, a w kalendarzu pokazujemy jedną –
 * z najwyżej ustawionego źródła albo z tego, które zawodnik wybrał ręcznie dla tej jazdy.
 */
import type { IntervalsActivity } from '../types/training';
import type { StravaActivity } from './stravaService';
import type { DeviceActivity } from './deviceCommon';
import { scopedKey } from './athletes';
import { privateChanged } from './accountPrivate';

export type RideSource = 'intervals' | 'strava' | 'wahoo' | 'hammerhead';

export const SOURCE_LABELS: Record<RideSource, string> = {
  intervals: 'Intervals.icu',
  strava: 'Strava',
  wahoo: 'Wahoo',
  hammerhead: 'Hammerhead Karoo',
};

export const DEFAULT_PRIORITY: RideSource[] = ['intervals', 'strava', 'wahoo', 'hammerhead'];

/** Rodzaj aktywności — duplikaty szukamy tylko w obrębie tego samego rodzaju. */
export type SportKind = 'ride' | 'strength' | 'other';

export interface RideRecord {
  source: RideSource;
  id: string;
  name: string;
  /** Typ aktywności ze źródła (np. Ride, WeightTraining, Basketball). */
  sport: string;
  kind: SportKind;
  date: string; // YYYY-MM-DD
  startLocal: string; // YYYY-MM-DDTHH:MM:SS
  movingSec: number;
  load?: number;
  np?: number;
  avgHr?: number;
  /** false, gdy źródło nie podaje dokładnej godziny startu (Hammerhead) – wtedy jej nie porównujemy. */
  startExact?: boolean;
}

export interface MergedRide {
  /** Stały klucz grupy – służy do zapamiętania ręcznego wyboru źródła. */
  key: string;
  date: string;
  primary: RideRecord;
  all: RideRecord[];
  /** true, gdy źródło wybrano ręcznie dla tej jazdy. */
  manual: boolean;
}

function readJson<T>(base: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(scopedKey(base));
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(base: string, value: unknown) {
  try {
    window.localStorage.setItem(scopedKey(base), JSON.stringify(value));
    privateChanged(base);
  } catch {
    // localStorage niedostępny
  }
}

export function getSourcePriority(): RideSource[] {
  const saved = readJson<RideSource[]>('sourcePriority', DEFAULT_PRIORITY).filter((s) => s in SOURCE_LABELS);
  // uzupełnij o źródła dodane w nowszej wersji aplikacji
  return [...saved, ...DEFAULT_PRIORITY.filter((s) => !saved.includes(s))];
}

export const saveSourcePriority = (order: RideSource[]) => writeJson('sourcePriority', order);

export const getSourceOverrides = () => readJson<Record<string, RideSource>>('sourceOverrides', {});
export const saveSourceOverrides = (map: Record<string, RideSource>) => writeJson('sourceOverrides', map);

const isRide = (type?: string) => !type || /ride|cycl|bike/i.test(type);
const isStrength = (type?: string) => Boolean(type && /weight|strength|crossfit|workout|hiit|pilates|yoga/i.test(type));

export function sportKind(type?: string): SportKind {
  if (isRide(type)) return 'ride';
  if (isStrength(type)) return 'strength';
  return 'other';
}

/** Polskie nazwy typów aktywności (Intervals.icu i Strava używają tych samych nazw). */
const SPORT_LABELS: Record<string, string> = {
  Ride: 'Jazda',
  VirtualRide: 'Jazda wirtualna',
  GravelRide: 'Gravel',
  MountainBikeRide: 'MTB',
  EBikeRide: 'Rower elektryczny',
  EMountainBikeRide: 'Rower elektryczny MTB',
  TrackRide: 'Tor',
  Velomobile: 'Welomobil',
  Handcycle: 'Handbike',
  WeightTraining: 'Trening siłowy',
  Workout: 'Trening',
  Crossfit: 'CrossFit',
  HighIntensityIntervalTraining: 'HIIT',
  Pilates: 'Pilates',
  Yoga: 'Joga',
  Run: 'Bieg',
  TrailRun: 'Bieg terenowy',
  VirtualRun: 'Bieg wirtualny',
  Walk: 'Spacer',
  Hike: 'Wędrówka',
  Swim: 'Pływanie',
  OpenWaterSwim: 'Pływanie (wody otwarte)',
  Basketball: 'Koszykówka',
  Soccer: 'Piłka nożna',
  Volleyball: 'Siatkówka',
  Tennis: 'Tenis',
  Squash: 'Squash',
  Badminton: 'Badminton',
  Padel: 'Padel',
  Pickleball: 'Pickleball',
  TableTennis: 'Tenis stołowy',
  Rowing: 'Wioślarstwo',
  VirtualRow: 'Wiosłowanie wirtualne',
  Elliptical: 'Orbitrek',
  StairStepper: 'Stepper',
  NordicSki: 'Narciarstwo biegowe',
  AlpineSki: 'Narciarstwo zjazdowe',
  BackcountrySki: 'Skituring',
  Snowboard: 'Snowboard',
  IceSkate: 'Łyżwy',
  InlineSkate: 'Rolki',
  RockClimbing: 'Wspinaczka',
  Golf: 'Golf',
  Other: 'Inna aktywność',
};

export function sportLabel(type?: string): string {
  if (!type) return 'Aktywność';
  return SPORT_LABELS[type] ?? type.replace(/([a-z])([A-Z])/g, '$1 $2');
}

export function fromIntervals(list: IntervalsActivity[]): RideRecord[] {
  return list
    .filter((a) => a.start_date_local)
    .map((a) => ({
      source: 'intervals' as const,
      id: String(a.id),
      name: a.name || sportLabel(a.type),
      sport: a.type || '',
      kind: sportKind(a.type),
      date: a.start_date_local.slice(0, 10),
      startLocal: a.start_date_local.slice(0, 19),
      movingSec: a.moving_time,
      load: a.icu_training_load ? Math.round(a.icu_training_load) : undefined,
      np: a.icu_weighted_avg_watts ? Math.round(a.icu_weighted_avg_watts) : undefined,
      avgHr: a.average_heartrate ? Math.round(a.average_heartrate) : undefined,
    }));
}

export function fromStrava(list: StravaActivity[]): RideRecord[] {
  return list
    .filter((a) => a.startLocal)
    .map((a) => ({
      source: 'strava' as const,
      id: a.id,
      name: a.name || sportLabel(a.sportType),
      sport: a.sportType,
      kind: sportKind(a.sportType),
      date: a.startLocal.slice(0, 10),
      startLocal: a.startLocal,
      movingSec: a.movingSec,
      np: a.npWatts ? Math.round(a.npWatts) : undefined,
      avgHr: a.avgHr ? Math.round(a.avgHr) : undefined,
    }));
}

export function fromDevice(list: DeviceActivity[], source: 'wahoo' | 'hammerhead'): RideRecord[] {
  return list
    .filter((a) => a.startLocal)
    .map((a) => ({
      source,
      id: a.id,
      name: a.name || sportLabel(a.sportType),
      sport: a.sportType,
      kind: sportKind(a.sportType),
      date: a.startLocal.slice(0, 10),
      startLocal: a.startLocal,
      movingSec: a.movingSec,
      load: a.load,
      np: a.npWatts ? Math.round(a.npWatts) : undefined,
      avgHr: a.avgHr ? Math.round(a.avgHr) : undefined,
      startExact: source !== 'hammerhead',
    }));
}

const minutesOfDay = (s: string) => {
  const t = s.slice(11, 16);
  const [h, m] = t.split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};

/** Ta sama jazda: ten sam dzień, start ±10 min (jeśli znany) i czas jazdy różny o mniej niż 15%. */
function sameRide(a: RideRecord, b: RideRecord) {
  if (a.date !== b.date || a.source === b.source || a.kind !== b.kind) return false;
  const ma = minutesOfDay(a.startLocal);
  const mb = minutesOfDay(b.startLocal);
  const timesKnown = a.startExact !== false && b.startExact !== false;
  if (timesKnown && ma !== null && mb !== null && Math.abs(ma - mb) > 10) return false;
  const longer = Math.max(a.movingSec, b.movingSec, 1);
  return Math.abs(a.movingSec - b.movingSec) / longer < 0.15;
}

export function mergeRides(
  records: RideRecord[],
  priority: RideSource[],
  overrides: Record<string, RideSource>
): MergedRide[] {
  const rank = (s: RideSource) => {
    const i = priority.indexOf(s);
    return i === -1 ? 99 : i;
  };
  const groups: RideRecord[][] = [];
  const sorted = [...records].sort((a, b) => a.startLocal.localeCompare(b.startLocal));
  for (const r of sorted) {
    // jazda musi pasować do każdej w grupie – inaczej źródło bez dokładnej godziny (Karoo) skleiłoby dwie różne jazdy
    const g = groups.find((grp) => grp.every((x) => sameRide(x, r)));
    if (g) g.push(r);
    else groups.push([r]);
  }
  return groups.map((all) => {
    const ordered = [...all].sort((a, b) => rank(a.source) - rank(b.source));
    const key = all
      .map((r) => `${r.source}:${r.id}`)
      .sort()
      .join('|');
    const forced = overrides[key];
    const pick = forced ? ordered.find((r) => r.source === forced) : undefined;
    return { key, date: all[0].date, primary: pick ?? ordered[0], all: ordered, manual: Boolean(pick) };
  });
}

export const getMarkDuplicates = () => readJson<boolean>('markDuplicates', true);
export const saveMarkDuplicates = (on: boolean) => writeJson('markDuplicates', on);
