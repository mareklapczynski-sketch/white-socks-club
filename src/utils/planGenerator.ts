import { DEFAULT_TRAINER_WORKOUTS } from '../data/trainerWorkouts';
import {
  CalendarWorkoutEvent,
  FormLevel,
  TrainerWorkout,
  TrainingGoal,
  TrainingPlan,
} from '../types/training';

export interface PlanSurveyInput {
  formLevel: FormLevel;
  weightKg: number;
  ftpWatts: number;
  goal: TrainingGoal;
  weeklyFrequency: number;
  preferredDays: number[]; // 1..7 (Mon..Sun)
  weeksCount: number;
  includeTrex: boolean;
  startDate: string; // YYYY-MM-DD
}

export const GOAL_LABELS: Record<TrainingGoal, { title: string; subtitle: string }> = {
  ftp: {
    title: 'Wzrost FTP (Moc progowa)',
    subtitle: 'Sweet Spot, Over-Unders i bloki progowe na podniesienie mocy godzinowej',
  },
  gran_fondo: {
    title: 'Gran Fondo / Dystans 150+ km',
    subtitle: 'Długa baza tlenowa Z2, kadencja oraz wytrzymałość Sweet Spot',
  },
  wyscig: {
    title: 'Wyścig ze startu wspólnego / Kryterium',
    subtitle: 'Mikrointerwały 30/30s, VO2max oraz powtarzalne przyspieszenia',
  },
  gory: {
    title: 'Górskie podjazdy i etapówki',
    subtitle: 'Praca w niskiej kadencji, długie bloki FTP oraz poprawa stosunku W/kg',
  },
  czasowka: {
    title: 'Jazda indywidualna na czas (TT)',
    subtitle: 'Równe tempo w pozycji aero 2×20 min i precyzyjna kontrola mocy',
  },
  baza: {
    title: 'Baza zimowa i redukcja masy',
    subtitle: 'Regularne jednostki tlenowe na trenażerze wsparte stabilizacją TREX',
  },
};

export const FORM_LABELS: Record<FormLevel, { label: string; tssMultiplier: number }> = {
  poczatkujacy: { label: 'Początkujący (1–3h/tyg)', tssMultiplier: 0.72 },
  sredniozaawansowany: { label: 'Średniozaawansowany (4–7h/tyg)', tssMultiplier: 0.9 },
  zaawansowany: { label: 'Zaawansowany (8–12h/tyg)', tssMultiplier: 1.05 },
  wyczynowy: { label: 'Wyczynowy (12+ h/tyg)', tssMultiplier: 1.2 },
};

function sanitizeStartDate(rawDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return rawDate;
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(startIso: string, addDays: number): string {
  const [y, m, d] = startIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + addDays);
  return dt.toISOString().slice(0, 10);
}

function getIsoDayOfWeek(dateIso: string): number {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  return day === 0 ? 7 : day;
}

/** Poziom startowy treningów zależny od formy zawodnika (1–5). */
const FORM_BASE_LEVEL: Record<FormLevel, number> = {
  poczatkujacy: 1,
  sredniozaawansowany: 2,
  zaawansowany: 3,
  wyczynowy: 3,
};

/**
 * Wybiera trening z danej listy rodzajów, najbliższy docelowemu poziomowi,
 * unikając powtórzenia ostatnio użytych treningów w tym rodzaju.
 */
function pickWorkout(
  workouts: TrainerWorkout[],
  preferredCategories: string[],
  targetLevel: number,
  recentlyUsed: string[]
): TrainerWorkout {
  const safePool = workouts.length > 0 ? workouts : DEFAULT_TRAINER_WORKOUTS;
  for (const cat of preferredCategories) {
    // „Openers” wstawiamy tylko celowo, przed startem — nie jako zwykłą regenerację.
    const candidates = safePool.filter((w) => w.category === cat && w.id !== 'preset-openers');
    if (candidates.length === 0) continue;
    const scored = candidates
      .map((w) => {
        const level = w.level ?? 2;
        const recentIdx = recentlyUsed.indexOf(w.id);
        // kara za niedawne użycie maleje z czasem; kara za odległość od poziomu
        const recentPenalty = recentIdx === -1 ? 0 : 3 - Math.min(2, recentIdx) * 0.8;
        const levelPenalty = Math.abs(level - targetLevel) * 1.2 + (level > targetLevel ? 0.4 : 0);
        return { w, score: levelPenalty + recentPenalty };
      })
      .sort((a, b) => a.score - b.score);
    return scored[0].w;
  }
  return safePool[0];
}

export function generateTrainingPlanFromSurvey(
  ownerId: string,
  survey: PlanSurveyInput,
  workoutLibrary: TrainerWorkout[]
): {
  plan: TrainingPlan;
  events: CalendarWorkoutEvent[];
} {
  const safeLibrary = workoutLibrary.length > 0 ? workoutLibrary : DEFAULT_TRAINER_WORKOUTS;
  const safeStartDate = sanitizeStartDate(survey.startDate);
  const safeFrequency = Math.min(7, Math.max(1, Math.round(survey.weeklyFrequency || 4)));
  const safeWeeks = Math.min(24, Math.max(1, Math.round(survey.weeksCount || 8)));
  const safeWeight = Math.min(250, Math.max(35, Number(survey.weightKg) || 74));
  const safeFtp = Math.min(800, Math.max(60, Number(survey.ftpWatts) || 240));

  const planId = `plan_${Date.now()}`;
  const wkg = (safeFtp / safeWeight).toFixed(2);
  const goalInfo = GOAL_LABELS[survey.goal] || GOAL_LABELS.ftp;
  const planTitle = `${goalInfo.title} · ${safeWeeks} tyg. (${wkg} W/kg)`;

  const plan: TrainingPlan = {
    id: planId,
    ownerId,
    title: planTitle.slice(0, 140),
    goal: survey.goal,
    weeksCount: safeWeeks,
    frequencyPerWeek: safeFrequency,
    startDate: safeStartDate,
    ftpAtCreation: safeFtp,
    weightAtCreation: safeWeight,
    formLevel: survey.formLevel,
    includeTrex: survey.includeTrex,
    status: 'active',
  };

  // Ensure preferredDays count matches weeklyFrequency cleanly
  const validDays = (survey.preferredDays || []).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7);
  const sortedDays = [...new Set(validDays)].sort((a, b) => a - b);
  const fallbackOrder = [2, 4, 6, 3, 5, 7, 1];
  while (sortedDays.length < safeFrequency) {
    const next = fallbackOrder.find((d) => !sortedDays.includes(d));
    if (!next) break;
    sortedDays.push(next);
  }
  const activeDays = sortedDays.slice(0, safeFrequency).sort((a, b) => a - b);

  const goalTemplates: Record<TrainingGoal, string[][]> = {
    ftp: [['sweetspot', 'threshold'], ['vo2max', 'threshold'], ['endurance'], ['threshold', 'sweetspot'], ['endurance'], ['tempo', 'endurance'], ['recovery']],
    gran_fondo: [['endurance'], ['sweetspot', 'tempo'], ['endurance'], ['tempo', 'threshold'], ['endurance'], ['vo2max', 'sweetspot'], ['recovery']],
    wyscig: [['anaerobic', 'vo2max'], ['sweetspot'], ['vo2max', 'threshold'], ['endurance'], ['anaerobic'], ['tempo'], ['recovery']],
    gory: [['tempo', 'sweetspot'], ['vo2max'], ['endurance'], ['threshold', 'tempo'], ['endurance'], ['sweetspot'], ['recovery']],
    czasowka: [['threshold'], ['sweetspot'], ['endurance'], ['threshold', 'vo2max'], ['endurance'], ['tempo'], ['recovery']],
    baza: [['endurance'], ['sweetspot', 'tempo'], ['endurance'], ['endurance'], ['tempo'], ['endurance'], ['recovery']],
  };
  /** Cele, w których weekendowa sesja to długa jazda tlenowa. */
  const longRideGoals: TrainingGoal[] = ['gran_fondo', 'gory', 'baza', 'ftp'];
  /** Pierwsze tygodnie planu: więcej tlenu i tempa zamiast najmocniejszych interwałów. */
  const baseSwap: Record<string, string[]> = {
    vo2max: ['sweetspot', 'tempo'],
    anaerobic: ['tempo', 'sweetspot'],
    threshold: ['sweetspot', 'threshold'],
  };

  const formScale = (FORM_LABELS[survey.formLevel] || FORM_LABELS.sredniozaawansowany).tssMultiplier;
  const baseLevel = FORM_BASE_LEVEL[survey.formLevel] ?? 2;
  const events: CalendarWorkoutEvent[] = [];
  const recentByCategory: Record<string, string[]> = {};
  const testWorkout = (): TrainerWorkout | undefined => {
    const tests = safeLibrary.filter((w) => w.category === 'test');
    if (tests.length === 0) return undefined;
    const wantRamp = survey.formLevel === 'poczatkujacy';
    return tests.find((w) => (wantRamp ? w.id === 'preset-test-ramp' : w.id === 'preset-test-20min')) ?? tests[0];
  };
  const baseWeeks = safeWeeks >= 6 ? Math.max(1, Math.round(safeWeeks * 0.25)) : 0;

  const totalDays = safeWeeks * 7;
  let sessionCounter = 0;

  for (let offset = 0; offset < totalDays; offset++) {
    const dateStr = addDaysIso(safeStartDate, offset);
    const weekIndex = Math.floor(offset / 7); // 0-based
    const isRecoveryWeek = safeWeeks >= 4 && (weekIndex + 1) % 4 === 0 && weekIndex !== safeWeeks - 1;
    const isTaperWeek = safeWeeks >= 4 && weekIndex === safeWeeks - 1 && survey.goal !== 'baza';
    const isBaseWeek = weekIndex < baseWeeks;
    const dayOfWeek = getIsoDayOfWeek(dateStr);

    if (!activeDays.includes(dayOfWeek)) {
      continue;
    }

    const slotInWeek = activeDays.indexOf(dayOfWeek);
    const isLastSlot = slotInWeek === activeDays.length - 1;
    const isWeekend = dayOfWeek >= 6;
    const templateRow = goalTemplates[survey.goal] || goalTemplates.ftp;

    // Poziom trudności: start zależny od formy, +1 co 3 tygodnie budowy, niżej w tygodniach lżejszych.
    const buildWeeksDone = Math.max(0, weekIndex - baseWeeks - Math.floor(weekIndex / 4));
    let targetLevel = baseLevel + (isBaseWeek ? 0 : 1 + Math.floor(buildWeeksDone / 3));
    if (isRecoveryWeek) targetLevel = Math.max(1, baseLevel - 1);
    if (isTaperWeek) targetLevel = Math.max(1, baseLevel);
    targetLevel = Math.min(5, Math.max(1, targetLevel));

    let preferredCats: string[];
    let isTest = false;
    if (safeWeeks >= 6 && ((weekIndex === 0 && slotInWeek === 0) || (isRecoveryWeek && isLastSlot && weekIndex >= 3))) {
      // Test FTP na początku planu i na koniec tygodnia regeneracyjnego
      preferredCats = ['test', 'threshold'];
      isTest = true;
    } else if (isRecoveryWeek) {
      preferredCats = slotInWeek % 2 === 0 ? ['endurance', 'recovery'] : ['recovery', 'endurance'];
    } else if (isTaperWeek) {
      preferredCats = slotInWeek === 0 ? ['threshold', 'sweetspot'] : isLastSlot ? ['recovery'] : ['endurance', 'recovery'];
      if (isLastSlot) {
        const openers = safeLibrary.find((w) => w.id === 'preset-openers');
        if (openers) preferredCats = ['recovery'];
      }
    } else if (
      isLastSlot &&
      ((isWeekend && activeDays.length >= 3 && longRideGoals.includes(survey.goal)) || activeDays.length <= 3)
    ) {
      // Długa jazda tlenowa na koniec tygodnia; przy 2–3 dniach treningowych zawsze, żeby nie zabrakło bazy.
      preferredCats = ['endurance'];
      targetLevel = Math.min(5, targetLevel + 1); // długa jazda rośnie razem z planem
    } else {
      preferredCats = templateRow[slotInWeek % templateRow.length];
      if (isBaseWeek) {
        preferredCats = preferredCats.flatMap((c) => baseSwap[c] ?? [c]);
      }
    }

    const recent = recentByCategory[preferredCats[0]] ?? [];
    let chosenWorkout = isTest ? testWorkout() ?? pickWorkout(safeLibrary, preferredCats, targetLevel, recent) : pickWorkout(safeLibrary, preferredCats, targetLevel, recent);
    if (isTaperWeek && isLastSlot) {
      chosenWorkout = safeLibrary.find((w) => w.id === 'preset-openers') ?? chosenWorkout;
    }
    const usedList = (recentByCategory[chosenWorkout.category] ??= []);
    recentByCategory[chosenWorkout.category] = [chosenWorkout.id, ...usedList.filter((id) => id !== chosenWorkout.id)].slice(0, 4);

    const scaledTss = Math.max(
      15,
      Math.min(600, Math.round(chosenWorkout.tss * (isTest ? 1 : formScale) * (isRecoveryWeek && !isTest ? 0.85 : 1)))
    );

    sessionCounter++;
    const phaseLabel = isTest
      ? 'Test FTP – po teście zaktualizuj FTP w profilu'
      : isRecoveryWeek
        ? 'Tydzień regeneracyjny'
        : isTaperWeek
          ? 'Szczyt formy (Taper)'
          : isBaseWeek
            ? `Tydzień ${weekIndex + 1} · Baza`
            : `Tydzień ${weekIndex + 1} · Budowa`;

    events.push({
      id: `ev_${planId}_${sessionCounter}`,
      ownerId,
      planId,
      date: dateStr,
      title: chosenWorkout.title,
      type: 'cycling',
      category: chosenWorkout.category,
      workoutId: chosenWorkout.id,
      durationMin: chosenWorkout.durationMin,
      targetTss: scaledTss,
      status: 'planned',
      notes: `${phaseLabel} · Cel FTP: ${safeFtp} W (${wkg} W/kg)`,
    });

    // Add complementary TREX resistance band strength session if enabled
    if (survey.includeTrex && !isTaperWeek && (slotInWeek === 0 || (safeFrequency >= 4 && slotInWeek === 2))) {
      sessionCounter++;
      const isCoreDay = slotInWeek === 0;
      events.push({
        id: `ev_${planId}_trex_${sessionCounter}`,
        ownerId,
        planId,
        date: dateStr,
        title: isCoreDay
          ? 'Taśmy TREX: Core & Plecy (Wiosłowanie + Pallof + Face Pull)'
          : 'Taśmy TREX: Moc Nóg & Stabilizacja Biodra (RDL + Odwodzenie)',
        type: 'trex',
        category: 'trex',
        durationMin: isRecoveryWeek ? 20 : 25,
        targetTss: 15,
        status: 'planned',
        notes: isCoreDay
          ? 'Zestaw Neon Trex Sport: taśmy Żółta (9 kg) / Czerwona (13,5 kg), kotwica drzwiowa.'
          : 'Zestaw Neon Trex Sport: opaska na kostkę + spięte taśmy pod stopy (do 68,1 kg).',
      });
    }
  }

  return { plan, events };
}
