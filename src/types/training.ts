export type WorkoutCategory =
  | 'recovery'
  | 'endurance'
  | 'tempo'
  | 'sweetspot'
  | 'threshold'
  | 'vo2max'
  | 'anaerobic'
  | 'test';

export type FormLevel =
  | 'poczatkujacy'
  | 'sredniozaawansowany'
  | 'zaawansowany'
  | 'wyczynowy';

export type TrainingGoal =
  | 'ftp'
  | 'gran_fondo'
  | 'wyscig'
  | 'gory'
  | 'czasowka'
  | 'baza';

export type AthleteGender = 'mezczyzna' | 'kobieta' | 'inne';

export interface WorkoutInterval {
  id: string;
  label: string;
  durationSec: number;
  powerPctFtp: number;
  cadenceRpm?: number;
  zone: number; // 1..7
}

export interface TrainerWorkout {
  id: string;
  ownerId: string;
  title: string;
  category: WorkoutCategory;
  durationMin: number;
  tss: number;
  intensityFactor: number;
  description: string;
  intervals: WorkoutInterval[];
  isCustom: boolean;
  /** Poziom trudności w obrębie rodzaju (1 – wprowadzenie … 5 – najtrudniejszy); używany przez generator planów. */
  level?: number;
}

export interface AthleteProfile {
  uid: string;
  email?: string;
  displayName?: string;
  gender?: AthleteGender;
  heightCm?: number;
  weightKg: number;
  birthYear?: number;
  ftpWatts: number;
  maxHr?: number;
  restingHr?: number;
  vo2max?: number;
  formLevel: FormLevel;
  primaryGoal: TrainingGoal;
  weeklyFrequency: number;
  preferredDays: number[]; // 1 (Pon) .. 7 (Nd)
  autoSyncGoogleCalendar: boolean;
}

export interface GarminDailyHealth {
  id: string; // YYYY-MM-DD
  ownerId?: string;
  date: string; // YYYY-MM-DD
  sleepHours?: number;
  deepSleepMin?: number;
  remSleepMin?: number;
  lightSleepMin?: number;
  sleepScore?: number;
  restingHr?: number;
  hrvMs?: number;
  bodyBatteryHigh?: number;
  bodyBatteryLow?: number;
  bodyBatteryCharged?: number;
  stressAvg?: number;
  steps?: number;
  activeMinutes?: number;
  weightKg?: number;
  vo2max?: number;
  source: 'garmin_api' | 'garmin_file' | 'intervals_garmin';
}

export interface TrainingPlan {
  id: string;
  ownerId: string;
  title: string;
  goal: TrainingGoal;
  weeksCount: number;
  frequencyPerWeek: number;
  startDate: string; // YYYY-MM-DD
  ftpAtCreation: number;
  weightAtCreation: number;
  formLevel: FormLevel;
  includeTrex: boolean;
  status: 'active' | 'archived';
}

export interface CalendarWorkoutEvent {
  id: string;
  ownerId: string;
  planId?: string;
  date: string; // YYYY-MM-DD
  title: string;
  type: 'cycling' | 'trex';
  category: string;
  workoutId?: string;
  durationMin: number;
  targetTss: number;
  status: 'planned' | 'completed' | 'skipped';
  googleCalendarEventId?: string;
  intervalsEventId?: string;
  notes?: string;
  /** Powiązanie z dniem planu Studio260 (src/data/studio260Plan.ts). */
  planDayId?: string;
  /** Sesja siłowa A/B – pokazuje listę ćwiczeń w szczegółach treningu. */
  strengthSession?: 'A' | 'B';
  /** Ćwiczenia z planera siłowego (id z src/data/strengthLibrary.ts + dawkowanie). */
  strengthExercises?: Array<{ exerciseId: string; prescription: string }>;
  /** 'intervals' = trening pobrany z kalendarza Intervals.icu (źródło prawdy). */
  source?: 'intervals';
  /** Pełny opis/kroki treningu z Intervals.icu. */
  intervalsDescription?: string;
  /** Kroki treningu z Intervals.icu przeliczone na % FTP (do wykresu). */
  workoutSteps?: WorkoutInterval[];
  /** Wykonana aktywność sparowana z treningiem (Intervals.icu). */
  completedActivity?: {
    id: string;
    name: string;
    movingMin: number;
    load?: number;
    np?: number;
    avgHr?: number;
  };
}

export interface IntervalsActivity {
  id: string;
  name: string;
  start_date_local: string;
  type: string;
  moving_time: number; // seconds
  distance?: number; // meters
  icu_training_load?: number;
  icu_intensity?: number; // IF * 100 or decimal
  icu_weighted_avg_watts?: number;
  average_watts?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  trainer?: boolean;
  icu_ftp?: number;
}

export interface IntervalsWellnessPoint {
  id: string; // YYYY-MM-DD
  ctl?: number;
  atl?: number;
  rampRate?: number;
  restingHR?: number | null;
  hrv?: number | null;
  weight?: number | null;
  sleepSecs?: number | null;
  sleepScore?: number | null;
  stress?: number | null;
  steps?: number | null;
  vo2max?: number | null;
  readiness?: number | null;
}

export interface IntervalsEventItem {
  id: string | number;
  start_date_local: string;
  name: string;
  category: string;
  type?: string;
  description?: string;
  icu_training_load?: number;
  moving_time?: number;
  paired_activity_id?: string | null;
  /** Strukturalne kroki treningu (Intervals.icu). */
  workout_doc?: unknown;
  external_id?: string | null;
}

/** Zestaw taśm: zielona 4,6 · żółta 9 · czerwona 13,5 · pomarańczowa 18,2 · czarna 22,8 kg. */
export type TrexBandColor = 'green' | 'yellow' | 'red' | 'orange' | 'black';

export interface TrexBandSpec {
  id: TrexBandColor;
  namePl: string;
  resistanceKg: number;
  hex: string;
  levelLabel: string;
}

export type TrexAnchorHeight = 'top' | 'chest' | 'low' | 'underfoot';
export type TrexAttachmentType = 'handles' | 'ankle_straps';

export interface TrexExercise {
  id: string;
  title: string;
  cyclingBenefit: string;
  targetMuscles: string;
  anchorHeight: TrexAnchorHeight;
  anchorLabel: string;
  attachment: TrexAttachmentType;
  attachmentLabel: string;
  recommendedBands: TrexBandColor[];
  sets: number;
  reps: number;
  tempo: string; // e.g. "2-1-2"
  restSec: number;
  mountingSteps: string[];
  executionCues: string[];
  breathingCue: string;
  animationType:
    | 'row'
    | 'pallof'
    | 'hip_abduction'
    | 'hip_flexor'
    | 'face_pull'
    | 'rdl'
    | 'chest_press'
    | 'kickback';
}

export interface TrexSessionLog {
  id: string;
  ownerId: string;
  exerciseId: string;
  exerciseName: string;
  bandColors: TrexBandColor[];
  totalResistanceKg: number;
  sets: number;
  reps: number;
  completedDate: string;
}
