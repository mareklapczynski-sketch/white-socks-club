import { TrainerWorkout, WorkoutCategory, WorkoutInterval } from '../types/training';

export function computeZoneFromFtpPct(pct: number): number {
  if (pct < 56) return 1;
  if (pct < 76) return 2;
  if (pct < 91) return 3;
  if (pct < 106) return 4;
  if (pct < 121) return 5;
  if (pct < 151) return 6;
  return 7;
}

export function recalculateWorkoutMetrics(intervals: WorkoutInterval[]): {
  durationMin: number;
  intensityFactor: number;
  tss: number;
} {
  if (intervals.length === 0) {
    return { durationMin: 0, intensityFactor: 0.5, tss: 0 };
  }
  let totalSec = 0;
  let weightedFourthPower = 0;
  for (const seg of intervals) {
    const sec = Math.max(10, seg.durationSec);
    const ratio = Math.max(0.3, seg.powerPctFtp / 100);
    totalSec += sec;
    weightedFourthPower += sec * Math.pow(ratio, 4);
  }
  const normalizedRatio = Math.pow(weightedFourthPower / totalSec, 0.25);
  const intensityFactor = Number(normalizedRatio.toFixed(2));
  const durationMin = Math.round(totalSec / 60);
  const tss = Math.max(1, Math.round(((totalSec * intensityFactor * intensityFactor) / 3600) * 100));
  return { durationMin, intensityFactor, tss };
}

export const WORKOUT_CATEGORY_LABELS: Record<WorkoutCategory, string> = {
  recovery: 'Regeneracja Z1',
  endurance: 'Wytrzymałość Z2',
  tempo: 'Tempo Z3',
  sweetspot: 'Sweet Spot',
  threshold: 'Próg FTP Z4',
  vo2max: 'VO2max Z5',
  anaerobic: 'Beztlen i Sprint Z6–Z7',
  test: 'Test FTP',
};

export const ZONE_COLORS: Record<number, { bg: string; hex: string; label: string }> = {
  1: { bg: 'bg-slate-400', hex: '#94A3B8', label: 'Z1 Regeneracja (<55%)' },
  2: { bg: 'bg-sky-500', hex: '#0EA5E9', label: 'Z2 Tlenowa (56–75%)' },
  3: { bg: 'bg-emerald-500', hex: '#10B981', label: 'Z3 Tempo (76–90%)' },
  4: { bg: 'bg-amber-500', hex: '#F59E0B', label: 'Z4 Próg FTP (91–105%)' },
  5: { bg: 'bg-orange-600', hex: '#EA580C', label: 'Z5 VO2max (106–120%)' },
  6: { bg: 'bg-rose-600', hex: '#E11D48', label: 'Z6 Beztlenowa (121–150%)' },
  7: { bg: 'bg-violet-600', hex: '#7C3AED', label: 'Z7 Neuromuskularna (>150%)' },
};

function makeSeg(
  id: string,
  label: string,
  durationSec: number,
  powerPctFtp: number,
  cadenceRpm = 90
): WorkoutInterval {
  return {
    id,
    label,
    durationSec,
    powerPctFtp,
    cadenceRpm,
    zone: computeZoneFromFtpPct(powerPctFtp),
  };
}

function buildWorkout(
  id: string,
  title: string,
  category: WorkoutCategory,
  description: string,
  intervals: WorkoutInterval[]
): TrainerWorkout {
  const metrics = recalculateWorkoutMetrics(intervals);
  return {
    id,
    ownerId: 'preset',
    title,
    category,
    durationMin: metrics.durationMin,
    tss: metrics.tss,
    intensityFactor: metrics.intensityFactor,
    description,
    intervals,
    isCustom: false,
  };
}

const CLASSIC_WORKOUTS: TrainerWorkout[] = [
  buildWorkout(
    'preset-z2-base-60',
    'Baza Tlenowa ERG 60 min (Z2)',
    'endurance',
    'Stabilna jazda tlenowa na trenażerze w trybie ERG. Buduje gęstość kapilarną i ekonomikę spalania tłuszczów z trzema krótkimi pobudzeniami kadencji.',
    [
      makeSeg('1', 'Rozgrzewka progresywna', 600, 58, 92),
      makeSeg('2', 'Blok tlenowy I', 900, 68, 90),
      makeSeg('3', 'Wysoka kadencja (105 rpm)', 120, 74, 105),
      makeSeg('4', 'Blok tlenowy II', 900, 70, 88),
      makeSeg('5', 'Wysoka kadencja (105 rpm)', 120, 74, 105),
      makeSeg('6', 'Blok tlenowy III', 660, 68, 90),
      makeSeg('7', 'Schłodzenie', 300, 50, 85),
    ]
  ),
  buildWorkout(
    'preset-sweetspot-3x12',
    'Sweet Spot 3 × 12 min (88–92% FTP)',
    'sweetspot',
    'Klasyczna jednostka podnosząca wytrzymałość siłową na progu mleczanowym przy umiarkowanym koszcie regeneracji. Świetna do planu pod Gran Fondo i poprawę FTP.',
    [
      makeSeg('1', 'Rozgrzewka', 600, 60, 92),
      makeSeg('2', 'Otwarcie 95% FTP', 120, 95, 95),
      makeSeg('3', 'Przerwa', 180, 55, 85),
      makeSeg('4', 'Sweet Spot I', 720, 90, 90),
      makeSeg('5', 'Przerwa aktywna', 240, 55, 85),
      makeSeg('6', 'Sweet Spot II', 720, 91, 90),
      makeSeg('7', 'Przerwa aktywna', 240, 55, 85),
      makeSeg('8', 'Sweet Spot III', 720, 92, 88),
      makeSeg('9', 'Schłodzenie', 360, 50, 85),
    ]
  ),
  buildWorkout(
    'preset-over-under-ftp',
    'Over-Unders FTP 3 × 9 min (95% / 105%)',
    'threshold',
    'Praca nad buforowaniem i utylizacją mleczanu w warunkach wyścigowych. Naprzemienne 2 minuty pod progiem i 1 minuta ponad progiem FTP.',
    [
      makeSeg('1', 'Rozgrzewka', 600, 60, 92),
      makeSeg('2', 'Under 95%', 120, 95, 90),
      makeSeg('3', 'Over 105%', 60, 105, 96),
      makeSeg('4', 'Under 95%', 120, 95, 90),
      makeSeg('5', 'Over 105%', 60, 105, 96),
      makeSeg('6', 'Under 95%', 120, 95, 90),
      makeSeg('7', 'Over 105%', 60, 105, 96),
      makeSeg('8', 'Odpoczynek', 300, 52, 85),
      makeSeg('9', 'Under 95%', 120, 95, 90),
      makeSeg('10', 'Over 105%', 60, 105, 96),
      makeSeg('11', 'Under 95%', 120, 95, 90),
      makeSeg('12', 'Over 105%', 60, 105, 96),
      makeSeg('13', 'Under 95%', 120, 95, 90),
      makeSeg('14', 'Over 105%', 60, 105, 96),
      makeSeg('15', 'Schłodzenie', 420, 50, 85),
    ]
  ),
  buildWorkout(
    'preset-vo2max-5x4',
    'VO2max Kolarskie 5 × 4 min (112% FTP)',
    'vo2max',
    'Budowa maksymalnego poboru tlenu (pułapu tlenowego) pod ataki w górach i przyspieszenia w peletonie. Utrzymuj wysoką kadencję 95–102 rpm.',
    [
      makeSeg('1', 'Rozgrzewka z 2 przyspieszeniami', 720, 62, 92),
      makeSeg('2', 'Interwał VO2max 1', 240, 112, 98),
      makeSeg('3', 'Regeneracja 1', 240, 52, 85),
      makeSeg('4', 'Interwał VO2max 2', 240, 112, 98),
      makeSeg('5', 'Regeneracja 2', 240, 52, 85),
      makeSeg('6', 'Interwał VO2max 3', 240, 112, 98),
      makeSeg('7', 'Regeneracja 3', 240, 52, 85),
      makeSeg('8', 'Interwał VO2max 4', 240, 112, 98),
      makeSeg('9', 'Regeneracja 4', 240, 52, 85),
      makeSeg('10', 'Interwał VO2max 5', 240, 114, 100),
      makeSeg('11', 'Schłodzenie', 480, 50, 85),
    ]
  ),
  buildWorkout(
    'preset-torque-climbing',
    'Siła Podjazdowa: Niska Kadencja 4 × 6 min',
    'tempo',
    'Symulacja długiego podjazdu w niskiej kadencji 55–62 rpm w strefie Tempo/Sub-FTP (85% FTP). Wzmacnia rekrutację włókien mięśniowych i moment obrotowy.',
    [
      makeSeg('1', 'Rozgrzewka', 600, 60, 90),
      makeSeg('2', 'Podjazd siłowy I (60 rpm)', 360, 85, 60),
      makeSeg('3', 'Rozkręcenie nóg (95 rpm)', 240, 58, 95),
      makeSeg('4', 'Podjazd siłowy II (58 rpm)', 360, 86, 58),
      makeSeg('5', 'Rozkręcenie nóg (95 rpm)', 240, 58, 95),
      makeSeg('6', 'Podjazd siłowy III (58 rpm)', 360, 86, 58),
      makeSeg('7', 'Rozkręcenie nóg (95 rpm)', 240, 58, 95),
      makeSeg('8', 'Podjazd siłowy IV (60 rpm)', 360, 88, 60),
      makeSeg('9', 'Schłodzenie', 420, 50, 88),
    ]
  ),
  buildWorkout(
    'preset-30-30-crit',
    'Kryterium 30/30s (2 × 8 powtórzeń 125% FTP)',
    'anaerobic',
    'Mikrointerwały wyścigowe imitujące dynamiczne wyjścia z zakrętów na kryteriach i wyścigach ze startu wspólnego.',
    [
      makeSeg('1', 'Rozgrzewka', 600, 60, 92),
      makeSeg('2', 'Sprint 30s #1', 30, 125, 102),
      makeSeg('3', 'Luz 30s', 30, 55, 85),
      makeSeg('4', 'Sprint 30s #2', 30, 125, 102),
      makeSeg('5', 'Luz 30s', 30, 55, 85),
      makeSeg('6', 'Sprint 30s #3', 30, 125, 102),
      makeSeg('7', 'Luz 30s', 30, 55, 85),
      makeSeg('8', 'Sprint 30s #4', 30, 125, 102),
      makeSeg('9', 'Luz 30s', 30, 55, 85),
      makeSeg('10', 'Sprint 30s #5', 30, 125, 102),
      makeSeg('11', 'Luz 30s', 30, 55, 85),
      makeSeg('12', 'Sprint 30s #6', 30, 125, 102),
      makeSeg('13', 'Przerwa między seriami', 360, 55, 88),
      makeSeg('14', 'Sprint 30s #7', 30, 128, 104),
      makeSeg('15', 'Luz 30s', 30, 55, 85),
      makeSeg('16', 'Sprint 30s #8', 30, 128, 104),
      makeSeg('17', 'Luz 30s', 30, 55, 85),
      makeSeg('18', 'Sprint 30s #9', 30, 128, 104),
      makeSeg('19', 'Luz 30s', 30, 55, 85),
      makeSeg('20', 'Sprint 30s #10', 30, 128, 104),
      makeSeg('21', 'Luz 30s', 30, 55, 85),
      makeSeg('22', 'Sprint 30s #11', 30, 128, 104),
      makeSeg('23', 'Luz 30s', 30, 55, 85),
      makeSeg('24', 'Sprint 30s #12', 30, 130, 105),
      makeSeg('25', 'Schłodzenie', 480, 50, 86),
    ]
  ),
  buildWorkout(
    'preset-tt-2x20',
    'Czasówka Próg FTP 2 × 20 min (98–100% FTP)',
    'threshold',
    'Długie bloki w pozycji aerodynamicznej na trenażerze, uczące równego rozkładania mocy i tolerancji dyskomfortu podczas jazdy indywidualnej na czas.',
    [
      makeSeg('1', 'Rozgrzewka', 600, 62, 92),
      makeSeg('2', 'Blok TT I (Pozycja Aero)', 1200, 98, 92),
      makeSeg('3', 'Aktywne odzyskanie', 300, 55, 85),
      makeSeg('4', 'Blok TT II (Pozycja Aero)', 1200, 100, 92),
      makeSeg('5', 'Schłodzenie', 420, 50, 85),
    ]
  ),
  buildWorkout(
    'preset-recovery-40',
    'Regeneracja Aktywna 40 min (Z1)',
    'recovery',
    'Lekkie kręcenie o wysokim komforcie oddechowym po ciężkich blokach treningowych lub dzień przed testem FTP.',
    [
      makeSeg('1', 'Rozruch', 600, 48, 88),
      makeSeg('2', 'Płynne kręcenie Z1', 1200, 53, 92),
      makeSeg('3', 'Wyciszenie', 600, 45, 85),
    ]
  ),
];

// ---------------------------------------------------------------------------
// Rozszerzona baza: po kilka treningów w każdym rodzaju, z poziomami trudności 1–5,
// żeby generator mógł budować progresję i nie powtarzać co tydzień tej samej jednostki.
// ---------------------------------------------------------------------------

/** [etykieta, czas w sekundach, % FTP, kadencja] */
type Step = [string, number, number, number?];

const min = (m: number) => Math.round(m * 60);
const warm = (m = 10): Step[] => [['Rozgrzewka progresywna', min(m), 60, 90]];
const cool = (m = 8): Step[] => [['Schłodzenie', min(m), 50, 85]];

/** n powtórzeń pracy z przerwą (bez przerwy po ostatnim). */
function reps(n: number, label: string, workSec: number, workPct: number, restSec: number, restPct = 55, cad = 92, restLabel = 'Przerwa'): Step[] {
  const out: Step[] = [];
  for (let i = 1; i <= n; i++) {
    out.push([n > 1 ? `${label} ${i}/${n}` : label, workSec, workPct, cad]);
    if (i < n && restSec > 0) out.push([restLabel, restSec, restPct, 85]);
  }
  return out;
}

/** Serie: każda seria to lista kroków, między seriami dłuższa przerwa. */
function sets(n: number, setSteps: (i: number) => Step[], restSec: number): Step[] {
  const out: Step[] = [];
  for (let i = 1; i <= n; i++) {
    out.push(...setSteps(i));
    if (i < n) out.push([`Przerwa między seriami`, restSec, 52, 85]);
  }
  return out;
}

function w(id: string, title: string, category: WorkoutCategory, level: number, description: string, steps: Step[]): TrainerWorkout {
  const segs = steps.map(([label, sec, pct, cad], i) => makeSeg(String(i + 1), label, sec, pct, cad ?? 90));
  return { ...buildWorkout(id, title, category, description, segs), level };
}

const EXTENDED_WORKOUTS: TrainerWorkout[] = [
  // ---------- regeneracja ----------
  w('preset-recovery-30', 'Regeneracja 30 min (Z1)', 'recovery', 1,
    'Krótkie, bardzo lekkie kręcenie dzień po mocnym treningu. Oddech swobodny, możesz rozmawiać pełnymi zdaniami.',
    [['Rozruch', min(5), 48, 88], ['Lekkie kręcenie', min(20), 52, 92], ['Wyciszenie', min(5), 45, 85]]),
  w('preset-recovery-45-spin', 'Regeneracja z kadencją 45 min', 'recovery', 2,
    'Lekka jazda z krótkimi odcinkami wysokiej kadencji — rozluźnia nogi i uczy płynnego pedałowania bez obciążenia.',
    [['Rozruch', min(10), 50, 88], ...reps(5, 'Wysoka kadencja 110 rpm', 60, 55, 180, 52, 110, 'Spokojnie 90 rpm'), ['Wyciszenie', min(18), 48, 85]]),
  w('preset-openers', 'Openers przed startem 45 min', 'recovery', 2,
    'Dzień przed startem lub testem: krótkie pobudzenia przy niskim zmęczeniu, żeby nogi były „otwarte”.',
    [...warm(18), ...reps(3, 'Pobudzenie progowe', 60, 105, 120), ['Spokojnie', min(5), 55, 88], ...reps(3, 'Sprint 15 s', 15, 150, 105, 55, 105), ...cool(10)]),

  // ---------- wytrzymałość Z2 ----------
  w('preset-z2-45', 'Baza Z2 45 min', 'endurance', 1,
    'Krótka jednostka tlenowa na dni z małą ilością czasu. Równe tempo w strefie 2.',
    [['Rozgrzewka', min(8), 58, 90], ['Blok tlenowy', min(32), 68, 90], ...cool(5)]),
  w('preset-z2-75', 'Baza Z2 75 min z kadencją', 'endurance', 2,
    'Jazda tlenowa przeplatana krótkimi odcinkami wysokiej kadencji — ekonomia pedałowania przy niskim koszcie.',
    [['Rozgrzewka', min(10), 58, 90], ...reps(3, 'Blok tlenowy', min(18), 70, 120, 72, 88, 'Kadencja 105 rpm'), ...cool(5)]),
  w('preset-z2-90', 'Baza Z2 90 min', 'endurance', 3,
    'Ciągła jazda w strefie 2 — fundament wydolności tlenowej. Pij regularnie, jedz co 45 minut.',
    [['Rozgrzewka', min(10), 58, 90], ['Blok tlenowy I', min(40), 70, 90], ['Wysoka kadencja', min(3), 70, 105], ['Blok tlenowy II', min(32), 70, 88], ...cool(5)]),
  w('preset-z2-90-pyramid', 'Z2 90 min – piramida kadencji', 'endurance', 3,
    'Strefa 2 z cyklicznie zmienianą kadencją 85 / 100 / 110 rpm. Uczy płynności i kontroli przy stałej mocy.',
    [['Rozgrzewka', min(10), 58, 90], ...sets(4, () => [['Kadencja 85 rpm', min(10), 68, 85], ['Kadencja 100 rpm', min(5), 70, 100], ['Kadencja 110 rpm', min(3), 68, 110]], 0).filter((st) => st[1] > 0), ...cool(8)]),
  w('preset-long-120', 'Długa jazda 2 h (Z2)', 'endurance', 3,
    'Weekendowa długa jazda tlenowa. Buduje wytrzymałość i odporność na zmęczenie w końcówce.',
    [['Rozgrzewka', min(15), 58, 90], ['Blok tlenowy I', min(45), 70, 90], ['Wysoka kadencja', min(5), 66, 105], ['Blok tlenowy II', min(45), 71, 88], ...cool(10)]),
  w('preset-long-150', 'Długa jazda 2,5 h z blokami tempo', 'endurance', 4,
    'Długa jazda Z2 z dwoma blokami tempo — przygotowanie do mocniejszych fragmentów w drugiej części dystansu.',
    [['Rozgrzewka', min(15), 58, 90], ['Blok tlenowy', min(40), 70, 90], ['Tempo I', min(15), 80, 88], ['Blok tlenowy', min(30), 70, 90], ['Tempo II', min(15), 80, 88], ['Blok tlenowy', min(25), 68, 90], ...cool(10)]),
  w('preset-long-180', 'Długa jazda 3 h (Gran Fondo)', 'endurance', 5,
    'Symulacja dystansu: 3 godziny Z2 z dwoma 20-minutowymi blokami tempo. Ćwicz jedzenie i picie jak na starcie.',
    [['Rozgrzewka', min(15), 58, 90], ['Blok tlenowy', min(60), 70, 90], ['Tempo I', min(20), 82, 88], ['Blok tlenowy', min(40), 70, 90], ['Tempo II', min(20), 82, 88], ['Blok tlenowy', min(15), 68, 90], ...cool(10)]),

  // ---------- tempo ----------
  w('preset-tempo-3x10', 'Tempo 3 × 10 min (80% FTP)', 'tempo', 1,
    'Wprowadzenie do pracy w strefie 3: odczuwalnie mocniej niż Z2, ale nadal pod pełną kontrolą.',
    [...warm(10), ...reps(3, 'Tempo', min(10), 80, min(5)), ...cool(6)]),
  w('preset-tempo-2x20', 'Tempo 2 × 20 min (82–84% FTP)', 'tempo', 2,
    'Dłuższe bloki tempo — „muscular endurance” przy umiarkowanym zmęczeniu.',
    [...warm(10), ['Tempo I', min(20), 82, 90], ['Przerwa', min(5), 55, 85], ['Tempo II', min(20), 84, 90], ...cool(8)]),
  w('preset-tempo-bursts', 'Tempo z przyspieszeniami 2 × 15 min', 'tempo', 3,
    'Tempo przerywane co 3 minuty 15-sekundowym przyspieszeniem — jak jazda w grupie z ciągłymi zmianami.',
    [...warm(10), ...sets(2, () => reps(5, 'Tempo', 165, 82, 0).flatMap((st) => [st, ['Przyspieszenie 15 s', 15, 150, 105] as Step]), min(5)), ...cool(8)]),
  w('preset-tempo-3x20', 'Tempo 3 × 20 min (84% FTP)', 'tempo', 4,
    'Długie tempo dla zawodników z większą objętością. Ostatni blok trzymaj równo do końca.',
    [...warm(12), ...reps(3, 'Tempo', min(20), 84, min(5)), ...cool(8)]),
  w('preset-tempo-60', 'Tempo ciągłe 60 min', 'tempo', 5,
    'Godzina w strefie 3 bez przerwy — test cierpliwości i odżywiania na rowerze.',
    [...warm(12), ['Tempo ciągłe', min(60), 82, 90], ...cool(8)]),

  // ---------- sweet spot ----------
  w('preset-ss-3x10', 'Sweet Spot 3 × 10 min (88% FTP)', 'sweetspot', 1,
    'Pierwszy krok w sweet spocie: krótsze bloki, pełna kontrola oddechu.',
    [...warm(10), ...reps(3, 'Sweet Spot', min(10), 88, min(5)), ...cool(6)]),
  w('preset-ss-2x20', 'Sweet Spot 2 × 20 min (89–90% FTP)', 'sweetspot', 3,
    'Klasyk budowy FTP. Dwa długie bloki tuż pod progiem.',
    [...warm(10), ['Sweet Spot I', min(20), 89, 90], ['Przerwa', min(5), 55, 85], ['Sweet Spot II', min(20), 90, 90], ...cool(8)]),
  w('preset-ss-3x15', 'Sweet Spot 3 × 15 min (90% FTP)', 'sweetspot', 3,
    'Więcej czasu w sweet spocie przy krótszych blokach — dobra progresja po 3 × 12.',
    [...warm(10), ...reps(3, 'Sweet Spot', min(15), 90, min(5)), ...cool(8)]),
  w('preset-ss-bursts', 'Sweet Spot z wyjściami 3 × 12 min', 'sweetspot', 4,
    'Sweet spot z 10-sekundowymi wyjściami co 2 minuty — uczy wracać do równego tempa po zrywie.',
    [...warm(10), ...sets(3, () => reps(6, 'Sweet Spot', 110, 89, 0).flatMap((st) => [st, ['Wyjście 10 s', 10, 130, 105] as Step]), min(5)), ...cool(8)]),
  w('preset-ss-4x15', 'Sweet Spot 4 × 15 min (91% FTP)', 'sweetspot', 4,
    'Godzina pracy w sweet spocie w czterech blokach. Dla zaawansowanych w fazie budowy.',
    [...warm(12), ...reps(4, 'Sweet Spot', min(15), 91, min(5)), ...cool(8)]),
  w('preset-ss-2x30', 'Sweet Spot 2 × 30 min (90% FTP)', 'sweetspot', 5,
    'Najdłuższe bloki sweet spot — wytrzymałość przy wysokiej mocy pod dystans i góry.',
    [...warm(12), ['Sweet Spot I', min(30), 90, 90], ['Przerwa', min(8), 55, 85], ['Sweet Spot II', min(30), 91, 90], ...cool(8)]),

  // ---------- próg ----------
  w('preset-thr-4x8', 'Próg 4 × 8 min (96% FTP)', 'threshold', 1,
    'Wejście w pracę progową: krótsze bloki z pełną przerwą.',
    [...warm(10), ...reps(4, 'Próg', min(8), 96, min(4)), ...cool(8)]),
  w('preset-thr-3x10', 'Próg 3 × 10 min (98% FTP)', 'threshold', 2,
    'Bloki tuż pod FTP. Trzymaj równą moc i kadencję 88–95 rpm.',
    [...warm(10), ...reps(3, 'Próg', min(10), 98, min(5)), ...cool(8)]),
  w('preset-thr-2x15', 'Próg 2 × 15 min (99–100% FTP)', 'threshold', 3,
    'Dłuższe bloki progowe — progresja przed 2 × 20.',
    [...warm(12), ['Próg I', min(15), 99, 92], ['Przerwa', min(5), 55, 85], ['Próg II', min(15), 100, 92], ...cool(8)]),
  w('preset-thr-3x15', 'Próg 3 × 15 min (99% FTP)', 'threshold', 4,
    '45 minut na progu w trzech blokach. Mocna jednostka fazy budowy.',
    [...warm(12), ...reps(3, 'Próg', min(15), 99, min(5)), ...cool(8)]),
  w('preset-thr-1x40', 'Próg 40 min ciągłe (95–97% FTP)', 'threshold', 5,
    'Jeden długi blok tuż pod progiem — przygotowanie do czasówki i długich podjazdów.',
    [...warm(15), ['Blok progowy', min(40), 96, 92], ...cool(10)]),
  w('preset-ou-4x12', 'Over-Unders 4 × 12 min (95% / 106%)', 'threshold', 5,
    'Cztery bloki: 2 min pod progiem i 1 min ponad progiem. Uczy usuwania mleczanu w trakcie jazdy.',
    [...warm(12), ...sets(4, () => reps(4, 'Under 95%', 120, 95, 0).flatMap((st) => [st, ['Over 106%', 60, 106, 96] as Step]), min(4)), ...cool(8)]),

  // ---------- VO2max ----------
  w('preset-vo2-5x3', 'VO2max 5 × 3 min (110% FTP)', 'vo2max', 1,
    'Wprowadzenie do VO2max: krótkie bloki z równą przerwą. Kadencja 95–105 rpm.',
    [...warm(12), ...reps(5, 'VO2max', min(3), 110, min(3), 52, 100), ...cool(8)]),
  w('preset-vo2-4020', 'VO2max 40/20 2 × 8 min', 'vo2max', 2,
    'Mikrointerwały 40 s mocno / 20 s luźno. Dużo czasu przy wysokim tętnie bez bardzo długich bloków.',
    [...warm(12), ...sets(2, () => reps(8, '40 s mocno', 40, 120, 20, 50, 100, '20 s luz'), min(6)), ...cool(8)]),
  w('preset-vo2-6x3', 'VO2max 6 × 3 min (112% FTP)', 'vo2max', 2,
    'Progresja po 5 × 3: jedno powtórzenie więcej i odrobinę wyższa moc.',
    [...warm(12), ...reps(6, 'VO2max', min(3), 112, min(3), 52, 100), ...cool(8)]),
  w('preset-vo2-3015-2x10', 'VO2max 30/15 2 × 10 min', 'vo2max', 3,
    'Interwały 30/15 (metoda Rønnestada): 30 s mocno, 15 s luźno, 13 powtórzeń w serii.',
    [...warm(12), ...sets(2, () => reps(13, '30 s mocno', 30, 120, 15, 50, 102, '15 s luz'), min(5)), ...cool(8)]),
  w('preset-vo2-4x5', 'VO2max 4 × 5 min (108% FTP)', 'vo2max', 4,
    'Dłuższe bloki VO2max — najwięcej czasu blisko pułapu tlenowego. Zacznij równo, nie za mocno.',
    [...warm(12), ...reps(4, 'VO2max', min(5), 108, min(4), 52, 98), ...cool(8)]),
  w('preset-vo2-3015-3x10', 'VO2max 30/15 3 × 10 min', 'vo2max', 4,
    'Trzy serie 30/15 — bardzo skuteczna i bardzo wymagająca jednostka.',
    [...warm(12), ...sets(3, () => reps(13, '30 s mocno', 30, 120, 15, 50, 102, '15 s luz'), min(5)), ...cool(8)]),
  w('preset-vo2-5x5', 'VO2max 5 × 5 min (110% FTP)', 'vo2max', 5,
    'Najtrudniejsza jednostka VO2max w bazie. Tylko przy dobrej świeżości.',
    [...warm(12), ...reps(5, 'VO2max', min(5), 110, min(5), 52, 98), ...cool(8)]),

  // ---------- beztlen i sprint ----------
  w('preset-sprint-8x10', 'Sprinty 8 × 10 s (Z7)', 'anaerobic', 1,
    'Krótkie maksymalne sprinty z pełną regeneracją. Rozwija moc neuromięśniową, mało męczy.',
    [...warm(15), ...reps(8, 'Sprint 10 s', 10, 200, 290, 55, 110, 'Pełny odpoczynek'), ...cool(8)]),
  w('preset-anaer-6x1', 'Beztlen 6 × 1 min (125% FTP)', 'anaerobic', 2,
    'Minutowe wysiłki ponad VO2max — tolerancja mleczanu na ataki i krótkie podjazdy.',
    [...warm(12), ...reps(6, 'Wysiłek 1 min', 60, 125, min(4), 52, 100), ...cool(8)]),
  w('preset-anaer-8x1', 'Beztlen 2 × 4 × 1 min (130% FTP)', 'anaerobic', 4,
    'Dwie serie minutowych wysiłków z krótszą przerwą — mocno obciąża, rób przy pełnej świeżości.',
    [...warm(12), ...sets(2, () => reps(4, 'Wysiłek 1 min', 60, 130, min(2), 52, 102), min(6)), ...cool(8)]),
  w('preset-crit-sim', 'Symulacja kryterium 3 × 8 min', 'anaerobic', 5,
    'Trzy bloki po 8 minut: 45 s w grupie i 15 s mocnego wyjścia, jak na krótkiej pętli z zakrętami.',
    [...warm(12), ...sets(3, () => reps(8, 'Grupa', 45, 85, 0).flatMap((st) => [st, ['Wyjście 15 s', 15, 150, 105] as Step]), min(5)), ...cool(8)]),

  // ---------- testy ----------
  w('preset-test-ramp', 'Test rampowy (FTP)', 'test', 1,
    'Moc rośnie co minutę o 6% FTP aż do odmowy. FTP ≈ 75% najlepszej minuty. Krótki test, dobry dla początkujących. Po teście zaktualizuj FTP w profilu.',
    [['Rozgrzewka', min(5), 50, 90], ...Array.from({ length: 14 }, (_, i): Step => [`Rampa ${50 + i * 6}% FTP`, 60, 50 + i * 6, 95]), ...cool(8)]),
  w('preset-test-20min', 'Test FTP 20 min', 'test', 3,
    'Klasyczny test: 20 minut najmocniej, jak potrafisz równo pojechać. FTP ≈ 95% średniej mocy. W trybie ERG wyłącz sterowanie albo jedź na wyczucie. Po teście zaktualizuj FTP w profilu.',
    [['Rozgrzewka', min(12), 60, 90], ...reps(3, 'Pobudzenie 1 min', 60, 110, 60, 55, 100), ['Spokojnie', min(5), 55, 90], ['Przedtest 5 min', min(5), 110, 95], ['Odpoczynek', min(10), 55, 88], ['Test 20 min', min(20), 103, 92], ...cool(10)]),
];

/** Poziomy dla pierwszych treningów bazy. */
const CLASSIC_LEVELS: Record<string, number> = {
  'preset-z2-base-60': 2,
  'preset-sweetspot-3x12': 2,
  'preset-over-under-ftp': 3,
  'preset-vo2max-5x4': 3,
  'preset-torque-climbing': 3,
  'preset-30-30-crit': 3,
  'preset-tt-2x20': 4,
  'preset-recovery-40': 1,
};

const CATEGORY_ORDER: WorkoutCategory[] = ['recovery', 'endurance', 'tempo', 'sweetspot', 'threshold', 'vo2max', 'anaerobic', 'test'];

export const DEFAULT_TRAINER_WORKOUTS: TrainerWorkout[] = [
  ...CLASSIC_WORKOUTS.map((wk) => ({ ...wk, level: CLASSIC_LEVELS[wk.id] ?? 2 })),
  ...EXTENDED_WORKOUTS,
].sort(
  (a, b) =>
    CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) ||
    (a.level ?? 2) - (b.level ?? 2) ||
    a.durationMin - b.durationMin
);
