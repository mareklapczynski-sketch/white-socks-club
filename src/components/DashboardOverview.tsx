import React from 'react';
import { ArrowRight, Check, Download, Dumbbell, Plus, RefreshCw } from 'lucide-react';
import {
  AthleteProfile,
  CalendarWorkoutEvent,
  GarminDailyHealth,
  IntervalsWellnessPoint,
  TrainerWorkout,
  TrainingPlan,
} from '../types/training';
import { downloadWorkoutFit, downloadWorkoutZwo } from '../utils/exporters';
import { ZoneProfile } from './charts/ZoneProfile';

export type AppTabId =
  | 'kokpit'
  | 'zawodnicy'
  | 'treningi'
  | 'ankieta'
  | 'kalendarz'
  | 'dane'
  | 'trex'
  | 'integracje'
  | 'profil';

interface DashboardOverviewProps {
  profile: AthleteProfile;
  activePlan: TrainingPlan | null;
  calendarEvents: CalendarWorkoutEvent[];
  workouts: TrainerWorkout[];
  latestHealth: GarminDailyHealth | null;
  intervalsWellness: IntervalsWellnessPoint[];
  intervalsConfigured: boolean;
  lastIntervalsSync: string | null;
  pullingIntervals: boolean;
  onSyncIntervals: () => void;
  onNavigate: (tab: AppTabId, subTab?: 'garmin' | 'intervals') => void;
  onCompleteEvent: (eventId: string) => Promise<void>;
}

/* ---------- daty (czas lokalny) ---------- */

function isoLocal(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIso(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const DAY_SHORT = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So'];
const MONTH_GEN = [
  'stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
  'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia',
];
const WEEKDAY_LONG = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];

function formatDuration(min: number) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${h}:${String(m).padStart(2, '0')}`;
}

function formatTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = isoLocal(new Date()) === isoLocal(d);
  const hm = d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  return today ? hm : `${d.getDate()} ${MONTH_GEN[d.getMonth()].slice(0, 3)}. ${hm}`;
}

/* ---------- interpretacje ---------- */

function readinessVerdict(value: number) {
  if (value >= 60) return { text: 'Gotowy na jakość', cls: 'text-green-700', ring: '#16A34A' };
  if (value >= 35) return { text: 'Trzymaj się planu', cls: 'text-amber-700', ring: '#D97706' };
  return { text: 'Postaw na regenerację', cls: 'text-red-700', ring: '#DC2626' };
}

function formVerdict(tsb: number) {
  if (tsb > 5) return 'Świeżość — dobry moment na mocny trening.';
  if (tsb >= -10) return 'Zrównoważona forma.';
  if (tsb >= -30) return 'Lekkie przemęczenie — typowe w tygodniu budującym.';
  return 'Duże zmęczenie — rozważ dzień odpoczynku.';
}

const fmtSigned = (n: number) => (n < 0 ? `−${Math.abs(n)}` : String(n));

/* ---------- komponent ---------- */

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  profile,
  activePlan,
  calendarEvents,
  workouts,
  latestHealth,
  intervalsWellness,
  intervalsConfigured,
  lastIntervalsSync,
  pullingIntervals,
  onSyncIntervals,
  onNavigate,
  onCompleteEvent,
}) => {
  const now = new Date();
  const todayIso = isoLocal(now);

  // Bieżący tydzień: poniedziałek–niedziela
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return isoLocal(d);
  });
  const weekEvents = calendarEvents.filter((e) => e.date >= weekDays[0] && e.date <= weekDays[6]);
  const weekPlannedTss = weekEvents.filter((e) => e.status !== 'skipped').reduce((a, e) => a + e.targetTss, 0);
  const weekDoneTss = weekEvents.filter((e) => e.status === 'completed').reduce((a, e) => a + e.targetTss, 0);
  const weekDone = weekEvents.filter((e) => e.status === 'completed').length;
  const weekCount = weekEvents.filter((e) => e.status !== 'skipped').length;

  // Dzisiejszy lub najbliższy zaplanowany trening
  const nextEvent =
    calendarEvents.find((e) => e.date === todayIso && e.status === 'planned') ||
    calendarEvents.find((e) => e.date >= todayIso && e.status === 'planned') ||
    null;
  const nextWorkout = nextEvent?.workoutId ? workouts.find((w) => w.id === nextEvent.workoutId) : undefined;
  // Wykres tylko z kroków tej konkretnej jednostki – nigdy z przypadkowego treningu z bazy.
  const nextIntervals =
    nextEvent?.workoutSteps && nextEvent.workoutSteps.length > 0
      ? nextEvent.workoutSteps
      : nextWorkout?.intervals;

  // Plan: numer tygodnia
  let planLine = 'Brak aktywnego planu';
  if (activePlan) {
    const days = Math.floor((parseIso(todayIso).getTime() - parseIso(activePlan.startDate).getTime()) / 86400000);
    const week = Math.min(activePlan.weeksCount, Math.max(1, Math.floor(days / 7) + 1));
    planLine =
      days < 0
        ? `${activePlan.title.replace(/^["„“]|["”“]$/g, '')} · start ${activePlan.startDate}`
        : `${activePlan.title.replace(/^["„“]|["”“]$/g, '')} · tydzień ${week} z ${activePlan.weeksCount}`;
  }

  // Gotowość: Garmin (lokalnie) lub wellness z Intervals.icu
  const sortedWellness = [...intervalsWellness].sort((a, b) => a.id.localeCompare(b.id));
  const lastWellness = [...sortedWellness].reverse().find((w) => w.ctl != null || w.hrv != null || w.sleepSecs != null);
  const battery = latestHealth?.bodyBatteryHigh ?? null;
  const readinessScore = battery ?? lastWellness?.readiness ?? null;
  const sleepH = latestHealth?.sleepHours ?? (lastWellness?.sleepSecs ? lastWellness.sleepSecs / 3600 : null);
  const hrv = latestHealth?.hrvMs ?? lastWellness?.hrv ?? null;
  const restingHr = latestHealth?.restingHr ?? lastWellness?.restingHR ?? null;
  const stress = latestHealth?.stressAvg ?? lastWellness?.stress ?? null;
  const hasReadiness = [readinessScore, sleepH, hrv, restingHr].some((v) => v != null);

  // Forma: CTL/ATL/TSB z Intervals.icu
  const formPoints = sortedWellness.filter((w) => w.ctl != null && w.atl != null).slice(-42);
  const lastForm = formPoints[formPoints.length - 1];
  const ctl = lastForm ? Math.round(lastForm.ctl!) : null;
  const atl = lastForm ? Math.round(lastForm.atl!) : null;
  const tsb = ctl != null && atl != null ? ctl - atl : null;

  const name = (profile.displayName || 'Kolarz').split(' ')[0];

  const handleDownload = (format: 'fit' | 'zwo') => {
    if (!nextEvent || !nextIntervals) return;
    const workout = {
      ...(nextWorkout || {}),
      title: nextEvent.title,
      description: nextWorkout?.description || nextEvent.notes || '',
      intervals: nextIntervals,
    } as TrainerWorkout;
    if (format === 'fit') downloadWorkoutFit(workout, profile.ftpWatts);
    else downloadWorkoutZwo(workout);
  };

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      {/* ===== Nagłówek ===== */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5 min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-faint">
            {WEEKDAY_LONG[now.getDay()]}, {now.getDate()} {MONTH_GEN[now.getMonth()]}
          </span>
          <h1 className="m-0 font-display text-[26px] lg:text-[32px] font-bold tracking-[-0.02em]">Cześć, {name}</h1>
          <span className="text-sm text-ink-muted">
            {planLine}
            {weekCount > 0 && ` · ${weekDone} z ${weekCount} sesji w tym tygodniu`}
          </span>
        </div>
        {intervalsConfigured ? (
          <div className="flex items-center gap-3 flex-wrap">
            {lastIntervalsSync && (
              <span className="text-[13px] text-ink-muted inline-flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-600" aria-hidden="true" />
                Intervals.icu · {formatTime(lastIntervalsSync)}
              </span>
            )}
            <button
              type="button"
              onClick={onSyncIntervals}
              disabled={pullingIntervals}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-[10px] border border-line-strong bg-surface text-sm font-semibold cursor-pointer hover:bg-surface-subtle disabled:opacity-60 disabled:cursor-wait"
            >
              <RefreshCw className={`w-4 h-4 ${pullingIntervals ? 'animate-spin' : ''}`} />
              {pullingIntervals ? 'Synchronizuję…' : 'Synchronizuj'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('dane', 'intervals')}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-[10px] border border-line-strong bg-surface text-sm font-semibold cursor-pointer hover:bg-surface-subtle"
          >
            Połącz Intervals.icu
          </button>
        )}
      </header>

      {/* ===== Rząd 1: trening + gotowość ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 lg:gap-6">
        <section aria-labelledby="kokpit-trening" className="lg:col-span-2 card-vl">
          {nextEvent ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="eyebrow-vl">
                  {nextEvent.date === todayIso
                    ? 'Dzisiejszy trening'
                    : `Najbliższy trening · ${DAY_SHORT[parseIso(nextEvent.date).getDay()]} ${parseIso(nextEvent.date).getDate()} ${MONTH_GEN[parseIso(nextEvent.date).getMonth()]}`}
                </span>
                <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600" aria-hidden="true" />
                  Zaplanowany
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <h2 id="kokpit-trening" className="m-0 font-display text-[22px] lg:text-[28px] font-bold tracking-[-0.01em]">
                  {nextEvent.title}
                </h2>
                <div className="font-mono-tabular flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-secondary">
                  <span>{formatDuration(nextEvent.durationMin)} h</span>
                  {nextEvent.targetTss > 0 && <span>TSS {nextEvent.targetTss}</span>}
                  {nextWorkout?.intensityFactor ? (
                    <span>IF {nextWorkout.intensityFactor.toFixed(2).replace('.', ',')}</span>
                  ) : null}
                  {nextEvent.source === 'intervals' && <span className="text-source-intervals">Intervals.icu</span>}
                </div>
              </div>

              {nextEvent.type === 'cycling' && nextIntervals && nextIntervals.length > 0 ? (
                <ZoneProfile intervals={nextIntervals} height={112} />
              ) : nextEvent.type === 'trex' ? (
                <div className="flex items-center gap-3 p-4 rounded-[10px] bg-surface-subtle text-sm text-ink-muted">
                  <Dumbbell className="w-5 h-5 text-brand shrink-0" />
                  <span>
                    Sesja siłowa z taśmami TREX
                    {nextEvent.strengthExercises?.length ? ` · ${nextEvent.strengthExercises.length} ćwiczeń` : ''}.
                    Instrukcje i model 3D znajdziesz w module TREX.
                  </span>
                </div>
              ) : nextEvent.notes ? (
                <p className="m-0 text-sm text-ink-muted">{nextEvent.notes}</p>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onCompleteEvent(nextEvent.id)}
                    className="inline-flex items-center gap-2 h-10 px-4 rounded-[10px] bg-brand text-on-brand text-sm font-semibold cursor-pointer hover:bg-brand-hover"
                  >
                    <Check className="w-4 h-4" strokeWidth={2.4} />
                    Oznacz ukończony
                  </button>
                  {nextEvent.type === 'cycling' && nextIntervals && nextIntervals.length > 0 && (
                    <>
                      {(['fit', 'zwo'] as const).map((format) => (
                        <button
                          key={format}
                          type="button"
                          onClick={() => handleDownload(format)}
                          className="inline-flex items-center gap-2 h-10 px-4 rounded-[10px] border border-line-strong bg-surface text-sm font-semibold cursor-pointer hover:bg-surface-subtle"
                        >
                          <Download className="w-4 h-4" />
                          Pobierz .{format.toUpperCase()}
                        </button>
                      ))}
                    </>
                  )}
                  {nextEvent.type === 'trex' && (
                    <button
                      type="button"
                      onClick={() => onNavigate('trex')}
                      className="inline-flex items-center gap-2 h-10 px-4 rounded-[10px] border border-line-strong bg-surface text-sm font-semibold cursor-pointer hover:bg-surface-subtle"
                    >
                      <Dumbbell className="w-4 h-4" />
                      Otwórz TREX
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('kalendarz')}
                  className="text-sm font-bold text-brand-strong hover:underline cursor-pointer"
                >
                  Zobacz w kalendarzu →
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-start gap-3 py-4">
              <span className="eyebrow-vl">Dzisiejszy trening</span>
              <h2 id="kokpit-trening" className="m-0 font-display text-[22px] font-bold">
                Brak zaplanowanych treningów
              </h2>
              <p className="m-0 text-sm text-ink-muted max-w-lg">
                Ułóż plan z kreatora albo dodaj trening z bazy do kalendarza.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('ankieta')}
                  className="inline-flex items-center gap-2 h-10 px-4 rounded-[10px] bg-brand text-on-brand text-sm font-semibold cursor-pointer hover:bg-brand-hover"
                >
                  <Plus className="w-4 h-4" strokeWidth={2.4} />
                  Nowy plan
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('treningi')}
                  className="inline-flex items-center gap-2 h-10 px-4 rounded-[10px] border border-line-strong bg-surface text-sm font-semibold cursor-pointer hover:bg-surface-subtle"
                >
                  Przeglądaj treningi
                </button>
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="kokpit-gotowosc" className="card-vl">
          <div className="flex items-center justify-between">
            <h2 id="kokpit-gotowosc" className="eyebrow-vl m-0">Gotowość</h2>
            <span className="inline-flex items-center h-6 px-2.5 rounded-full bg-sky-100 text-sky-800 text-xs font-semibold whitespace-nowrap">
              Garmin
            </span>
          </div>
          {hasReadiness ? (
            <>
              {readinessScore != null && (
                <div className="flex items-center gap-4">
                  <div
                    className="w-[84px] h-[84px] shrink-0 rounded-full flex items-center justify-center"
                    style={{
                      background: `conic-gradient(${readinessVerdict(readinessScore).ring} 0 ${readinessScore}%, var(--vl-line) ${readinessScore}% 100%)`,
                    }}
                    aria-hidden="true"
                  >
                    <div className="w-[66px] h-[66px] rounded-full bg-surface flex items-center justify-center">
                      <span className="font-mono-tabular text-[22px] font-bold">{Math.round(readinessScore)}</span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[13px] text-ink-muted">{battery != null ? 'Body Battery' : 'Gotowość'}</span>
                    <span className={`text-base font-bold ${readinessVerdict(readinessScore).cls}`}>
                      {readinessVerdict(readinessScore).text}
                    </span>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Sen" value={sleepH != null ? `${formatDuration(sleepH * 60)} h` : '—'} />
                <Stat label="HRV (noc)" value={hrv != null ? `${Math.round(hrv)} ms` : '—'} />
                <Stat label="Tętno spocz." value={restingHr != null ? `${Math.round(restingHr)} bpm` : '—'} />
                <Stat label="Stres" value={stress != null ? String(Math.round(stress)) : '—'} />
              </div>
              <button
                type="button"
                onClick={() => onNavigate('dane', 'garmin')}
                className="self-start text-sm font-bold text-brand-strong hover:underline cursor-pointer"
              >
                Zobacz trendy →
              </button>
            </>
          ) : (
            <EmptyCard
              text="Brak danych o śnie, HRV i Body Battery. Połącz Garmin przez Intervals.icu albo zaimportuj plik."
              action="Połącz dane zdrowotne"
              onClick={() => onNavigate('dane', 'garmin')}
            />
          )}
        </section>
      </div>

      {/* ===== Rząd 2: forma + tydzień ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 lg:gap-6">
        <section aria-labelledby="kokpit-forma" className="card-vl">
          <div className="flex items-center justify-between gap-3">
            <h2 id="kokpit-forma" className="eyebrow-vl m-0">Forma i zmęczenie</h2>
            <span className="inline-flex items-center h-6 px-2.5 rounded-full bg-blue-100 text-blue-800 text-xs font-semibold whitespace-nowrap">
              Intervals.icu
            </span>
          </div>
          {ctl != null && atl != null && tsb != null ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                <FormStat label="Fitness (CTL)" value={String(ctl)} cls="text-blue-700" />
                <FormStat label="Zmęczenie (ATL)" value={String(atl)} cls="text-pink-700" />
                <FormStat label="Forma (TSB)" value={fmtSigned(tsb)} cls="text-amber-700" />
              </div>
              <FormSparkline points={formPoints} />
              <span className="text-[13px] text-ink-muted">{formVerdict(tsb)}</span>
              <button
                type="button"
                onClick={() => onNavigate('dane', 'intervals')}
                className="self-start text-sm font-bold text-brand-strong hover:underline cursor-pointer"
              >
                Analiza formy →
              </button>
            </>
          ) : (
            <EmptyCard
              text={
                intervalsConfigured
                  ? 'Intervals.icu nie zwróciło jeszcze danych o formie.'
                  : 'Połącz Intervals.icu kluczem API, aby widzieć fitness, zmęczenie i formę.'
              }
              action={intervalsConfigured ? 'Otwórz analizę' : 'Połącz Intervals.icu'}
              onClick={() => onNavigate('dane', 'intervals')}
            />
          )}
        </section>

        <section aria-labelledby="kokpit-tydzien" className="lg:col-span-2 card-vl">
          <div className="flex items-center justify-between gap-3">
            <h2 id="kokpit-tydzien" className="eyebrow-vl m-0">
              Ten tydzień · {parseIso(weekDays[0]).getDate()}–{parseIso(weekDays[6]).getDate()}{' '}
              {MONTH_GEN[parseIso(weekDays[6]).getMonth()]}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('kalendarz')}
              className="text-sm font-bold text-brand-strong hover:underline cursor-pointer whitespace-nowrap"
            >
              Otwórz kalendarz →
            </button>
          </div>
          {weekPlannedTss > 0 && (
            <div className="flex items-center gap-3">
              <div
                className="flex-1 h-2 rounded-full bg-line overflow-hidden"
                role="progressbar"
                aria-label="Wykonane TSS w tym tygodniu"
                aria-valuemin={0}
                aria-valuemax={weekPlannedTss}
                aria-valuenow={weekDoneTss}
              >
                <div
                  className="h-full bg-brand"
                  style={{ width: `${Math.min(100, (weekDoneTss / weekPlannedTss) * 100)}%` }}
                />
              </div>
              <span className="font-mono-tabular text-[13px] text-ink-secondary whitespace-nowrap">
                {weekDoneTss} / {weekPlannedTss} TSS
              </span>
            </div>
          )}
          <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1 sm:grid sm:grid-cols-7 sm:overflow-visible">
            {weekDays.map((iso) => {
              const d = parseIso(iso);
              const isToday = iso === todayIso;
              const dayEvents = weekEvents.filter((e) => e.date === iso);
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => onNavigate('kalendarz')}
                  className="flex flex-col gap-1.5 min-w-[96px] sm:min-w-0 text-left cursor-pointer"
                >
                  <span className={`text-xs ${isToday ? 'font-bold text-brand-strong' : 'font-semibold text-ink-muted'}`}>
                    {DAY_SHORT[d.getDay()]} {d.getDate()}
                    {isToday && ' · dziś'}
                  </span>
                  {dayEvents.length === 0 ? (
                    <div className="rounded-lg p-2 border border-dashed border-line-strong bg-surface-subtle text-xs font-semibold text-ink-faint">
                      Wolne
                    </div>
                  ) : (
                    dayEvents.map((ev) => <WeekTile key={ev.id} ev={ev} isToday={isToday} />)
                  )}
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};

/* ---------- małe elementy ---------- */

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[10px] bg-surface-subtle p-3 flex flex-col gap-1">
      <span className="text-xs text-ink-muted">{label}</span>
      <span className="font-mono-tabular text-lg font-bold">{value}</span>
    </div>
  );
}

function FormStat({ label, value, cls }: { label: string; value: string; cls: string }) {
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <span className="text-xs text-ink-muted">{label}</span>
      <span className={`font-mono-tabular text-2xl font-bold ${cls}`}>{value}</span>
    </div>
  );
}

function EmptyCard({ text, action, onClick }: { text: string; action: string; onClick: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 py-2">
      <p className="m-0 text-sm text-ink-muted">{text}</p>
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-2 h-10 px-4 rounded-[10px] border border-line-strong bg-surface text-sm font-semibold cursor-pointer hover:bg-surface-subtle"
      >
        {action}
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}

function WeekTile({ ev, isToday }: { ev: CalendarWorkoutEvent; isToday: boolean }) {
  const meta = `${formatDuration(ev.durationMin)}${ev.targetTss > 0 && ev.type === 'cycling' ? ` · ${ev.targetTss}` : ''}`;
  let cls = 'bg-surface border border-line text-ink-secondary';
  if (ev.status === 'completed') cls = 'bg-green-50 border border-green-200 text-green-800';
  else if (ev.status === 'skipped') cls = 'bg-surface-subtle border border-dashed border-line-strong text-ink-faint line-through';
  else if (isToday) cls = 'bg-brand-soft border-2 border-brand text-orange-800';
  return (
    <div className={`rounded-lg p-2 text-xs font-semibold overflow-hidden ${cls}`}>
      <span className="line-clamp-2 overflow-hidden" title={ev.title}>
        {ev.title}
      </span>
      <span className="font-mono-tabular font-medium">{meta}</span>
    </div>
  );
}

function FormSparkline({ points }: { points: IntervalsWellnessPoint[] }) {
  if (points.length < 2) return null;
  const ctl = points.map((p) => p.ctl!);
  const atl = points.map((p) => p.atl!);
  const tsb = points.map((p, i) => ctl[i] - atl[i]);
  const all = [...ctl, ...atl, ...tsb, 0];
  const max = Math.max(...all);
  const min = Math.min(...all);
  const span = Math.max(1, max - min);
  const W = 300;
  const H = 90;
  const x = (i: number) => (i / (points.length - 1)) * W;
  const y = (v: number) => 6 + (1 - (v - min) / span) * (H - 12);
  const line = (vals: number[]) => vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const first = Math.round(ctl[0]);
  const last = Math.round(ctl[ctl.length - 1]);
  return (
    <svg
      role="img"
      aria-label={`Trend ${points.length} dni: fitness z ${first} do ${last}`}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="w-full h-[90px]"
    >
      <line x1="0" y1={y(0)} x2={W} y2={y(0)} stroke="var(--vl-line)" strokeDasharray="3 4" />
      <polyline points={line(atl)} fill="none" stroke="var(--color-chart-atl)" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <polyline points={line(tsb)} fill="none" stroke="var(--color-chart-tsb)" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <polyline points={line(ctl)} fill="none" stroke="var(--color-chart-ctl)" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
