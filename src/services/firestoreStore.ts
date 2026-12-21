/**
 * Magazyn danych White Socks Club.
 *
 * Dwa miejsca zapisu za tym samym API:
 * - przeglądarka (localStorage) — bez logowania oraz dla zawodników prowadzonych lokalnie,
 * - konto w chmurze (Firestore, users/{uid}/…) — zawodnik domyślny po zalogowaniu
 *   (patrz setCloudAccount i src/services/cloudBackend.ts).
 */
import { DEFAULT_TRAINER_WORKOUTS } from '../data/trainerWorkouts';
import {
  AthleteProfile,
  CalendarWorkoutEvent,
  GarminDailyHealth,
  TrainerWorkout,
  TrainingPlan,
  TrexSessionLog,
} from '../types/training';
import { browserKey, DEFAULT_ATHLETE_ID, setAccountNamespace } from './athletes';
import { accountUidOfShared, isSharedAthleteId } from './sharing';
import { cloudBackend } from './cloudBackend';

export const LOCAL_USER_ID = DEFAULT_ATHLETE_ID;

const PREFIX = 'velolab.';

export type Collection = 'profile' | 'healthLogs' | 'workouts' | 'plans' | 'calendarEvents' | 'trexLogs';
export type ListCollection = Exclude<Collection, 'profile'>;

export interface StoreBackend {
  readProfile(uid: string): Promise<AthleteProfile | null>;
  writeProfile(uid: string, profile: AthleteProfile): Promise<void>;
  readList<T extends { id: string }>(key: ListCollection, uid: string): Promise<T[]>;
  /** Zastępuje całą kolekcję podaną listą. */
  writeAll<T extends { id: string }>(key: ListCollection, list: T[], uid: string): Promise<void>;
  upsert<T extends { id: string }>(key: ListCollection, item: T, uid: string): Promise<void>;
  patch<T extends { id: string }>(key: ListCollection, id: string, fields: Partial<T>, uid: string): Promise<void>;
  remove(key: ListCollection, id: string, uid: string): Promise<void>;
}

// ---------- przeglądarka ----------

/** Treningi to wspólna biblioteka; pozostałe kolekcje są osobne dla każdego zawodnika. */
function storageKey(key: Collection, uid: string): string {
  return key === 'workouts' ? PREFIX + key : browserKey(key, uid);
}

function readJson<T>(key: Collection, fallback: T, uid: string): T {
  try {
    const raw = window.localStorage.getItem(storageKey(key, uid));
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: Collection, value: unknown, uid: string): void {
  try {
    window.localStorage.setItem(storageKey(key, uid), JSON.stringify(value));
  } catch (err) {
    throw new Error(
      `Nie udało się zapisać danych w przeglądarce (${err instanceof Error ? err.message : 'brak miejsca'}).`
    );
  }
}

function readLocalList<T extends { id: string }>(key: ListCollection, uid: string): T[] {
  const list = readJson<T[]>(key, [], uid);
  return Array.isArray(list) ? list : [];
}

export const localBackend: StoreBackend = {
  async readProfile(uid) {
    return readJson<AthleteProfile | null>('profile', null, uid);
  },
  async writeProfile(uid, profile) {
    writeJson('profile', profile, uid);
  },
  async readList(key, uid) {
    return readLocalList(key, uid);
  },
  async writeAll(key, list, uid) {
    writeJson(key, list, uid);
  },
  async upsert(key, item, uid) {
    const list = readLocalList<typeof item>(key, uid);
    const idx = list.findIndex((x) => x.id === item.id);
    if (idx >= 0) list[idx] = item;
    else list.push(item);
    writeJson(key, list, uid);
  },
  async patch(key, id, fields, uid) {
    const list = readLocalList<{ id: string }>(key, uid);
    const idx = list.findIndex((x) => x.id === id);
    if (idx < 0) return;
    list[idx] = { ...list[idx], ...fields };
    writeJson(key, list, uid);
  },
  async remove(key, id, uid) {
    writeJson(
      key,
      readLocalList<{ id: string }>(key, uid).filter((x) => x.id !== id),
      uid
    );
  },
};

// ---------- wybór miejsca zapisu ----------

let cloudAccountUid: string | null = null;

/** Ustawia zalogowane konto: jego dane trafiają do chmury zamiast przeglądarki (null = bez konta). */
export function setCloudAccount(uid: string | null): void {
  cloudAccountUid = uid;
  setAccountNamespace(uid);
}

export function isCloudActive(): boolean {
  return cloudAccountUid !== null;
}

/** uid zalogowanego konta, na którym zapisują się dane (null = bez konta). */
export function cloudAccountId(): string | null {
  return cloudAccountUid;
}

/** Zawodnik domyślny po zalogowaniu → konto w chmurze; udostępniony → konto zawodnika; pozostali → przeglądarka. */
function backendFor(uid: string): StoreBackend {
  if (cloudAccountUid && uid === LOCAL_USER_ID) return cloudBackend(cloudAccountUid);
  // zawodnik udostępniony trenerowi — dane z konta zawodnika (zgodnie z regułami udostępnienia)
  if (cloudAccountUid && isSharedAthleteId(uid)) return cloudBackend(accountUidOfShared(uid));
  return localBackend;
}

const readList = <T extends { id: string }>(key: ListCollection, uid: string) => backendFor(uid).readList<T>(key, uid);
const writeAll = <T extends { id: string }>(key: ListCollection, list: T[], uid: string) =>
  backendFor(uid).writeAll<T>(key, list, uid);
const upsert = <T extends { id: string }>(key: ListCollection, item: T, uid: string) =>
  backendFor(uid).upsert<T>(key, item, uid);
const patch = <T extends { id: string }>(key: ListCollection, id: string, fields: Partial<T>, uid: string) =>
  backendFor(uid).patch<T>(key, id, fields, uid);
const remove = (key: ListCollection, id: string, uid: string) => backendFor(uid).remove(key, id, uid);

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function clampNum(val: unknown, min: number, max: number, decimals = 0): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  const c = Math.min(max, Math.max(min, val));
  return decimals > 0 ? Number(c.toFixed(decimals)) : Math.round(c);
}

// ---------- Profil ----------

function cleanProfile(uid: string, profile: Omit<AthleteProfile, 'uid'>): AthleteProfile {
  const cleanDays = (profile.preferredDays || [])
    .map((d) => Number(d))
    .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
    .slice(0, 7);

  return {
    ...profile,
    uid,
    weightKg: Math.min(250, Math.max(30, Number(profile.weightKg) || 74)),
    ftpWatts: Math.min(800, Math.max(50, Number(profile.ftpWatts) || 250)),
    weeklyFrequency: Math.min(7, Math.max(1, Math.round(profile.weeklyFrequency || 4))),
    preferredDays: cleanDays.length > 0 ? cleanDays : [2, 4, 6, 7],
    autoSyncGoogleCalendar: false,
    heightCm: clampNum(profile.heightCm, 100, 250),
    birthYear: clampNum(profile.birthYear, 1930, 2015),
    maxHr: clampNum(profile.maxHr, 100, 240),
    restingHr: clampNum(profile.restingHr, 25, 130),
    vo2max: clampNum(profile.vo2max, 15, 100, 1),
  };
}


export async function fetchAthleteProfile(uid: string): Promise<AthleteProfile | null> {
  return backendFor(uid).readProfile(uid);
}

export async function saveAthleteProfile(
  uid: string,
  profile: Omit<AthleteProfile, 'uid'>,
  _isNew: boolean
): Promise<void> {
  const saved = cleanProfile(uid, profile);
  await backendFor(uid).writeProfile(uid, saved);
}

// ---------- Dane zdrowotne (Garmin / Intervals wellness) ----------

export async function fetchHealthLogs(uid: string): Promise<GarminDailyHealth[]> {
  return (await readList<GarminDailyHealth>('healthLogs', uid)).sort((a, b) => b.date.localeCompare(a.date));
}

export async function saveHealthLogs(
  uid: string,
  logs: GarminDailyHealth[]
): Promise<GarminDailyHealth[]> {
  if (logs.length === 0) return [];
  const byId = new Map((await readList<GarminDailyHealth>('healthLogs', uid)).map((l) => [l.id, l]));
  const saved: GarminDailyHealth[] = [];

  for (const raw of logs.slice(0, 90)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) continue;
    const lid = sanitizeId(raw.date);
    const entry: GarminDailyHealth = {
      id: lid,
      ownerId: uid,
      date: raw.date,
      source: raw.source,
      sleepHours: clampNum(raw.sleepHours, 0, 24, 2),
      deepSleepMin: clampNum(raw.deepSleepMin, 0, 1440),
      remSleepMin: clampNum(raw.remSleepMin, 0, 1440),
      lightSleepMin: clampNum(raw.lightSleepMin, 0, 1440),
      sleepScore: clampNum(raw.sleepScore, 0, 100),
      restingHr: clampNum(raw.restingHr, 25, 150),
      hrvMs: clampNum(raw.hrvMs, 1, 300),
      bodyBatteryHigh: clampNum(raw.bodyBatteryHigh, 0, 100),
      bodyBatteryLow: clampNum(raw.bodyBatteryLow, 0, 100),
      bodyBatteryCharged: clampNum(raw.bodyBatteryCharged, 0, 100),
      stressAvg: clampNum(raw.stressAvg, 0, 100),
      steps: clampNum(raw.steps, 0, 150000),
      activeMinutes: clampNum(raw.activeMinutes, 0, 1440),
      weightKg: clampNum(raw.weightKg, 30, 250, 1),
      vo2max: clampNum(raw.vo2max, 15, 100, 1),
    };
    const prev = byId.get(lid);
    const merged = { ...(prev || {}), ...Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined)) } as GarminDailyHealth;
    byId.set(lid, merged);
    saved.push(merged);
  }

  const all = [...byId.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 365);
  await writeAll('healthLogs', all, uid);
  return saved;
}

// ---------- Treningi na trenażer ----------

export async function fetchUserWorkouts(uid: string): Promise<TrainerWorkout[]> {
  return readList<TrainerWorkout>('workouts', uid);
}

/** Domyślna baza treningów bez zapisu (np. dla zawodnika udostępnionego trenerowi). */
export function defaultWorkoutsFor(uid: string): TrainerWorkout[] {
  return DEFAULT_TRAINER_WORKOUTS.map((w) => ({
    ...w,
    id: sanitizeId(w.id),
    ownerId: uid,
    isCustom: false,
  }));
}

export async function seedDefaultWorkoutsForUser(uid: string): Promise<TrainerWorkout[]> {
  const seeded = defaultWorkoutsFor(uid);
  const existing = await readList<TrainerWorkout>('workouts', uid);
  const ids = new Set(seeded.map((w) => w.id));
  await writeAll('workouts', [...seeded, ...existing.filter((w) => !ids.has(w.id))], uid);
  return seeded;
}

/** Najwięcej odcinków w jednym treningu (reguły Firestore dopuszczają 200). */
export const MAX_WORKOUT_INTERVALS = 120;

/**
 * Uzupełnia zapisaną bazę o treningi WSC dodane w nowszych wersjach aplikacji
 * i o poziomy trudności starszych treningów WSC. Własnych treningów nie zmienia.
 * Zwraca listę po uzupełnieniu i informację, czy coś się zmieniło.
 */
export function withMissingDefaultWorkouts(uid: string, existing: TrainerWorkout[]): { list: TrainerWorkout[]; changed: boolean } {
  const defaults = defaultWorkoutsFor(uid);
  const byId = new Map(defaults.map((w) => [w.id, w]));
  let changed = false;
  const updated = existing.map((w) => {
    const def = byId.get(w.id);
    if (!w.isCustom && def && w.level === undefined && def.level !== undefined) {
      changed = true;
      return { ...w, level: def.level };
    }
    return w;
  });
  const have = new Set(existing.map((w) => w.id));
  const missing = defaults.filter((w) => !have.has(w.id));
  if (missing.length > 0) changed = true;
  return { list: [...updated, ...missing], changed };
}

/** Dopisuje brakujące treningi WSC do zapisanej bazy (bez usuwania czegokolwiek). */
export async function addMissingDefaultWorkouts(uid: string, existing: TrainerWorkout[]): Promise<TrainerWorkout[]> {
  const { list, changed } = withMissingDefaultWorkouts(uid, existing);
  if (changed) await writeAll('workouts', list, uid);
  return list;
}

function normalizeWorkout(uid: string, workout: TrainerWorkout): TrainerWorkout {
  return {
    ...workout,
    id: sanitizeId(workout.id),
    ownerId: uid,
    title: (workout.title || 'Trening').trim().slice(0, 140) || 'Trening',
    durationMin: Math.min(480, Math.max(5, Math.round(workout.durationMin || 60))),
    tss: Math.min(600, Math.max(1, Math.round(workout.tss || 1))),
    intensityFactor: Math.min(2.0, Math.max(0.3, Number((workout.intensityFactor || 0.7).toFixed(2)))),
    description: (workout.description || '').slice(0, 800),
    intervals: (workout.intervals || []).slice(0, MAX_WORKOUT_INTERVALS),
  };
}

export async function saveUserWorkout(
  uid: string,
  workout: TrainerWorkout,
  _isNew: boolean
): Promise<void> {
  await upsert<TrainerWorkout>('workouts', normalizeWorkout(uid, workout), uid);
}

export async function deleteUserWorkout(uid: string, workoutId: string): Promise<void> {
  await remove('workouts', sanitizeId(workoutId), uid);
}

// ---------- Plany ----------

export async function fetchUserPlans(uid: string): Promise<TrainingPlan[]> {
  return (await readList<TrainingPlan>('plans', uid)).sort((a, b) => b.id.localeCompare(a.id));
}

// ---------- Kalendarz treningów ----------

export async function fetchCalendarEvents(uid: string): Promise<CalendarWorkoutEvent[]> {
  return (await readList<CalendarWorkoutEvent>('calendarEvents', uid)).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
}

function normalizeEvent(uid: string, ev: CalendarWorkoutEvent): CalendarWorkoutEvent {
  return {
    ...ev,
    id: sanitizeId(ev.id),
    ownerId: uid,
    planId: ev.planId ? sanitizeId(ev.planId) : undefined,
    workoutId: ev.workoutId ? sanitizeId(ev.workoutId) : undefined,
    title: ev.title.slice(0, 140),
    category: ev.category.slice(0, 40),
    durationMin: Math.min(480, Math.max(5, Math.round(ev.durationMin))),
    targetTss: Math.min(600, Math.max(0, Math.round(ev.targetTss))),
    notes: ev.notes ? ev.notes.slice(0, 600) : undefined,
    intervalsDescription: ev.intervalsDescription ? ev.intervalsDescription.slice(0, 20000) : undefined,
    workoutSteps: ev.workoutSteps ? ev.workoutSteps.slice(0, 300) : undefined,
    strengthExercises: ev.strengthExercises ? ev.strengthExercises.slice(0, 40) : undefined,
  };
}

export async function saveGeneratedPlanAndEvents(
  uid: string,
  plan: TrainingPlan,
  events: CalendarWorkoutEvent[]
): Promise<void> {
  const pid = sanitizeId(plan.id);
  await upsert<TrainingPlan>('plans', {
    ...plan,
    id: pid,
    ownerId: uid,
    title: plan.title.slice(0, 140),
    status: 'active',
  }, uid);
  const list = await readList<CalendarWorkoutEvent>('calendarEvents', uid);
  const byId = new Map(list.map((e) => [e.id, e]));
  for (const ev of events.slice(0, 120)) {
    const n = normalizeEvent(uid, { ...ev, planId: pid });
    byId.set(n.id, n);
  }
  await writeAll('calendarEvents', [...byId.values()], uid);
}

/** Zbiorczy zapis: dodaje/aktualizuje wydarzenia i usuwa wskazane – jednym zapisem. */
export async function applyCalendarChanges(
  uid: string,
  upserts: CalendarWorkoutEvent[],
  deleteIds: string[]
): Promise<CalendarWorkoutEvent[]> {
  const del = new Set(deleteIds.map(sanitizeId));
  const byId = new Map(
    (await readList<CalendarWorkoutEvent>('calendarEvents', uid))
      .filter((e) => !del.has(e.id))
      .map((e) => [e.id, e])
  );
  for (const ev of upserts) {
    const n = normalizeEvent(uid, ev);
    byId.set(n.id, n);
  }
  const all = [...byId.values()].sort((a, b) => a.date.localeCompare(b.date));
  await writeAll('calendarEvents', all, uid);
  return all;
}

export async function createCalendarEvent(uid: string, ev: CalendarWorkoutEvent): Promise<void> {
  await upsert<CalendarWorkoutEvent>('calendarEvents', normalizeEvent(uid, ev), uid);
}

export async function updateCalendarEventStatus(
  uid: string,
  eventId: string,
  status: 'planned' | 'completed' | 'skipped',
  notes?: string
): Promise<void> {
  const fields: Partial<CalendarWorkoutEvent> = { status };
  if (typeof notes === 'string') fields.notes = notes.slice(0, 600);
  await patch<CalendarWorkoutEvent>('calendarEvents', sanitizeId(eventId), fields, uid);
}

export async function updateCalendarEventDetails(
  uid: string,
  eventId: string,
  fields: {
    date: string;
    title: string;
    category: string;
    durationMin: number;
    targetTss: number;
    workoutId?: string;
    notes?: string;
  }
): Promise<void> {
  const p: Partial<CalendarWorkoutEvent> = {
    date: fields.date,
    title: fields.title.slice(0, 140),
    category: fields.category.slice(0, 40),
    durationMin: Math.min(480, Math.max(5, Math.round(fields.durationMin))),
    targetTss: Math.min(600, Math.max(0, Math.round(fields.targetTss))),
  };
  if (fields.workoutId) p.workoutId = sanitizeId(fields.workoutId);
  if (typeof fields.notes === 'string') p.notes = fields.notes.slice(0, 600);
  await patch<CalendarWorkoutEvent>('calendarEvents', sanitizeId(eventId), p, uid);
}

export async function updateCalendarEventSyncIds(
  uid: string,
  eventId: string,
  syncIds: { googleCalendarEventId?: string; intervalsEventId?: string }
): Promise<void> {
  const p: Partial<CalendarWorkoutEvent> = {};
  if (syncIds.googleCalendarEventId) p.googleCalendarEventId = syncIds.googleCalendarEventId.slice(0, 200);
  if (syncIds.intervalsEventId) p.intervalsEventId = syncIds.intervalsEventId.slice(0, 128);
  await patch<CalendarWorkoutEvent>('calendarEvents', sanitizeId(eventId), p, uid);
}

export async function deleteCalendarEvent(uid: string, eventId: string): Promise<void> {
  await remove('calendarEvents', sanitizeId(eventId), uid);
}

// ---------- Sesje TREX ----------

export async function fetchTrexLogs(uid: string): Promise<TrexSessionLog[]> {
  return (await readList<TrexSessionLog>('trexLogs', uid)).sort((a, b) =>
    b.completedDate.localeCompare(a.completedDate)
  );
}

function normalizeTrexLog(uid: string, log: TrexSessionLog): TrexSessionLog {
  return {
    ...log,
    id: sanitizeId(log.id),
    ownerId: uid,
    exerciseId: log.exerciseId.slice(0, 80),
    exerciseName: log.exerciseName.slice(0, 140),
    bandColors: log.bandColors.slice(0, 5),
    totalResistanceKg: Math.min(70, Math.max(4, Number(log.totalResistanceKg))),
    sets: Math.min(12, Math.max(1, Math.round(log.sets))),
    reps: Math.min(100, Math.max(1, Math.round(log.reps))),
  };
}

export async function createTrexLog(uid: string, log: TrexSessionLog): Promise<void> {
  await upsert<TrexSessionLog>('trexLogs', normalizeTrexLog(uid, log), uid);
}

// ---------- Przeniesienie danych z przeglądarki na konto ----------

/** Czy w tej przeglądarce są dane zawodnika domyślnego (profil). */
export function hasLocalDefaultData(): boolean {
  try {
    return Boolean(window.localStorage.getItem(storageKey('profile', LOCAL_USER_ID)));
  } catch {
    return false;
  }
}

export interface CopySummary {
  calendarEvents: number;
  plans: number;
  workouts: number;
  trexLogs: number;
  healthLogs: number;
}

/** Łączy listy po id: wpisy z `incoming` zastępują te o tym samym id, pozostałe zostają. */
function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const byId = new Map(existing.map((x) => [x.id, x]));
  for (const item of incoming) byId.set(item.id, item);
  return [...byId.values()];
}

/**
 * Dopisuje dane zawodnika domyślnego z przeglądarki do konta. Niczego nie usuwa —
 * ani z przeglądarki, ani z konta: wpisy o tym samym id są nadpisywane, pozostałe zostają.
 * Profil zapisuje się na końcu — dopiero on oznacza, że konto ma dane (przerwane kopiowanie można powtórzyć).
 */
export async function copyLocalDataToAccount(accountUid: string): Promise<CopySummary> {
  const uid = LOCAL_USER_ID;
  const cloud = cloudBackend(accountUid);
  const local = localBackend;

  const events = (await local.readList<CalendarWorkoutEvent>('calendarEvents', uid))
    .filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.title)
    .map((e) => normalizeEvent(uid, e));
  const plans = (await local.readList<TrainingPlan>('plans', uid)).map((p) => ({
    ...p,
    id: sanitizeId(p.id),
    ownerId: uid,
    title: (p.title || 'Plan').slice(0, 140),
  }));
  const workouts = (await local.readList<TrainerWorkout>('workouts', uid)).map((w) => normalizeWorkout(uid, w));
  const trexLogs = (await local.readList<TrexSessionLog>('trexLogs', uid)).map((l) => normalizeTrexLog(uid, l));
  const healthLogs = (await local.readList<GarminDailyHealth>('healthLogs', uid))
    .filter((h) => /^\d{4}-\d{2}-\d{2}$/.test(h.date))
    .map((h) => ({ ...h, id: h.date, ownerId: uid }));

  await cloud.writeAll('plans', mergeById(await cloud.readList<TrainingPlan>('plans', uid), plans), uid);
  await cloud.writeAll('calendarEvents', mergeById(await cloud.readList<CalendarWorkoutEvent>('calendarEvents', uid), events), uid);
  await cloud.writeAll('workouts', mergeById(await cloud.readList<TrainerWorkout>('workouts', uid), workouts), uid);
  await cloud.writeAll('trexLogs', mergeById(await cloud.readList<TrexSessionLog>('trexLogs', uid), trexLogs), uid);
  await cloud.writeAll('healthLogs', mergeById(await cloud.readList<GarminDailyHealth>('healthLogs', uid), healthLogs), uid);

  const profile = await local.readProfile(uid);
  if (profile) {
    const { uid: _uid, ...rest } = profile;
    await cloud.writeProfile(uid, cleanProfile(uid, rest));
  }

  return {
    calendarEvents: events.length,
    plans: plans.length,
    workouts: workouts.length,
    trexLogs: trexLogs.length,
    healthLogs: healthLogs.length,
  };
}

/**
 * Dane zawodnika domyślnego z konta w postaci wpisów kopii (`velolab.*`),
 * żeby plik kopii zalogowanego użytkownika zawierał dane z konta, a nie z przeglądarki.
 */
export async function accountDataAsBackupEntries(accountUid: string): Promise<Record<string, string>> {
  const uid = LOCAL_USER_ID;
  const cloud = cloudBackend(accountUid);
  const out: Record<string, string> = {};
  const profile = await cloud.readProfile(uid);
  if (profile) out[storageKey('profile', uid)] = JSON.stringify(profile);
  const keys: ListCollection[] = ['calendarEvents', 'plans', 'workouts', 'trexLogs', 'healthLogs'];
  for (const key of keys) {
    out[storageKey(key, uid)] = JSON.stringify(await cloud.readList(key, uid));
  }
  return out;
}
