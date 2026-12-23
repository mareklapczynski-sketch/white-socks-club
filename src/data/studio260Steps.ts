import { CalendarWorkoutEvent, TrainerWorkout, WorkoutInterval } from '../types/training';
import { computeZoneFromFtpPct } from './trainerWorkouts';

/**
 * Jazdy z planu FTP 225 → 260 W rozpisane na kroki według opisów w studio260Plan.ts.
 * Moc w % FTP; „110 W” z opisów planu to 49% z wyjściowego FTP 225 W.
 * Testy FTP nie mają kroków – prowadzi je aplikacja (MyWhoosh).
 */

type Step = Omit<WorkoutInterval, 'id' | 'zone'>;

const EASY = 49; // ok. 110 W
const step = (label: string, durationSec: number, powerPctFtp: number, cadenceRpm: number): Step => ({
  label,
  durationSec,
  powerPctFtp,
  cadenceRpm,
});
const min = (m: number) => m * 60;

/** 5 min narastająco 110–135 W. */
const ramp = [step('Rozgrzewka', 150, 51, 90), step('Rozgrzewka', 150, 58, 90)];
const cooldown = (pct = 47) => step('Schłodzenie', min(5), pct, 85);

/** Krótkie pobudzenia w rozgrzewce, po każdym luźne kręcenie. */
const openers = (count: number, onSec: number, offSec: number, pct: number, cadence: number): Step[] =>
  Array.from({ length: count }, () => [
    step('Rozgrzewka: pobudzenie', onSec, pct, cadence),
    step('Rozgrzewka: luźno', offSec, EASY, 90),
  ]).flat();

/** Powtórzenia z przerwą między nimi (bez przerwy po ostatnim). */
const repeats = (count: number, name: string, workMin: number, pct: number, restMin: number, cadence: number): Step[] =>
  Array.from({ length: count }, (_, i) => {
    const work = step(`${name} ${i + 1}/${count}`, min(workMin), pct, cadence);
    return i < count - 1 ? [work, step('Przerwa', min(restMin), EASY, 85)] : [work];
  }).flat();

const vo2 = (pct: number, openerPct: number): Step[] => [
  ...ramp,
  step('Rozgrzewka', min(3), 78, 90),
  ...openers(2, 30, 30, openerPct, 102),
  step('Rozgrzewka: luźno', min(2), EASY, 90),
  ...repeats(5, 'VO2max', 4, pct, 4, 100),
  cooldown(),
];
const sweetSpot = (pct: number): Step[] => [
  ...ramp,
  step('Rozgrzewka', min(3), 73, 90),
  ...openers(3, 15, 25, 95, 95),
  ...repeats(2, 'Sweet Spot', 20, pct, 5, 90),
  cooldown(),
];
const threshold = (workMin: number): Step[] => [
  ...ramp,
  step('Rozgrzewka', min(3), 73, 90),
  ...openers(3, 20, 20, 102, 95),
  ...repeats(3, 'Próg', workMin, 100, 5, 90),
  cooldown(),
];
const endurance = (workMin: number, pct: number): Step[] => [
  step('Rozgrzewka', 200, 52, 90),
  step('Rozgrzewka', 200, 59, 90),
  step('Rozgrzewka', 200, 66, 90),
  step('Baza Z2', min(workMin), pct, 90),
  cooldown(),
];

const STEPS: Record<string, Step[]> = {
  'w9-tue': vo2(110, 109),
  'w9-thu': sweetSpot(90),
  'w9-sat': endurance(110, 71),
  'w10-tue': vo2(110, 109),
  'w10-thu': sweetSpot(90),
  'w10-sat': endurance(110, 71),
  'w11-tue': vo2(111, 109),
  'w11-thu': sweetSpot(91),
  'w11-sat': endurance(110, 71),
  'w12-tue': [step('Rozgrzewka', min(5), EASY, 90), step('Regeneracja Z1', min(40), 53, 92), cooldown(44)],
  'w12-thu': [
    step('Rozgrzewka', min(5), EASY, 90),
    step('Luźna jazda', min(10), 57, 90),
    step('Pobudzenie 1/2', 30, 100, 95),
    step('Luźna jazda', min(4), 57, 90),
    step('Pobudzenie 2/2', 30, 100, 95),
    step('Luźna jazda', min(10), 57, 90),
    cooldown(44),
  ],
  'w13-tue': vo2(113, 111),
  'w13-thu': threshold(13),
  'w13-sat': endurance(120, 73),
  'w14-tue': vo2(113, 111),
  'w14-thu': threshold(14),
  'w14-sat': endurance(130, 73),
  'w15-tue': vo2(114, 111),
  'w15-thu': threshold(15),
  'w15-sat': endurance(140, 73),
  'w16-tue': [
    step('Rozgrzewka', min(5), 51, 90),
    step('Rozgrzewka', min(5), 58, 90),
    step('Lekkie Z2', min(15), 67, 92),
    ...[1, 2, 3].flatMap((i) => [step(`Otwarcie ${i}/3`, 60, 102, 100), step('Lekkie Z2', min(2), 67, 92)]),
    step('Lekkie Z2', min(11), 67, 92),
    cooldown(44),
  ],
};

export function getPlanDaySteps(planDayId: string | undefined): WorkoutInterval[] | undefined {
  const steps = planDayId ? STEPS[planDayId] : undefined;
  return steps?.map((s, i) => ({ ...s, id: `${planDayId}-${i + 1}`, zone: computeZoneFromFtpPct(s.powerPctFtp) }));
}

/** Kroki jazdy z kalendarza: własne kroki → trening z bazy → plan FTP 225 → 260 W. */
export function getEventIntervals(
  ev: CalendarWorkoutEvent,
  workouts: TrainerWorkout[]
): WorkoutInterval[] | undefined {
  if (ev.type !== 'cycling') return undefined;
  if (ev.workoutSteps?.length) return ev.workoutSteps;
  if (ev.workoutId) return workouts.find((w) => w.id === ev.workoutId)?.intervals;
  return getPlanDaySteps(ev.planDayId);
}
