import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AthleteSummary, avatarTone, initials } from './shell/AthleteSwitcher';
import { AlertCircle, Sparkles } from 'lucide-react';
import {
  AthleteProfile,
  CalendarWorkoutEvent,
  FormLevel,
  TrainerWorkout,
  TrainingGoal,
  TrainingPlan,
} from '../types/training';
import {
  FORM_LABELS,
  generateTrainingPlanFromSurvey,
  GOAL_LABELS,
  PlanSurveyInput,
} from '../utils/planGenerator';

interface PlanSurveyViewProps {
  uid: string;
  profile: AthleteProfile;
  workouts: TrainerWorkout[];
  googleCalendarConnected: boolean;
  athletes: AthleteSummary[];
  activeAthleteId: string;
  onSelectAthlete: (id: string) => void;
  onCreateAthlete: (name: string, ftpWatts: number, weightKg: number) => Promise<void>;
  onGenerateAndSavePlan: (
    survey: PlanSurveyInput,
    plan: TrainingPlan,
    events: CalendarWorkoutEvent[],
    syncGoogleCalendar: boolean
  ) => Promise<void>;
}

const WEEKDAYS = [
  { id: 1, short: 'Pn', full: 'Poniedziałek' },
  { id: 2, short: 'Wt', full: 'Wtorek' },
  { id: 3, short: 'Śr', full: 'Środa' },
  { id: 4, short: 'Cz', full: 'Czwartek' },
  { id: 5, short: 'Pt', full: 'Piątek' },
  { id: 6, short: 'Sb', full: 'Sobota' },
  { id: 7, short: 'Nd', full: 'Niedziela' },
];

export const PlanSurveyView: React.FC<PlanSurveyViewProps> = ({
  uid,
  profile,
  workouts,
  googleCalendarConnected,
  athletes,
  activeAthleteId,
  onSelectAthlete,
  onCreateAthlete,
  onGenerateAndSavePlan,
}) => {
  const [newAthleteOpen, setNewAthleteOpen] = useState(false);
  const [newAthleteName, setNewAthleteName] = useState('');
  const [newAthleteError, setNewAthleteError] = useState<string | null>(null);
  const [creatingAthlete, setCreatingAthlete] = useState(false);
  const dirtyRef = useRef(false);

  const [formLevel, setFormLevel] = useState<FormLevel>(profile.formLevel);
  const [weightText, setWeightText] = useState(String(profile.weightKg));
  const [ftpText, setFtpText] = useState(String(profile.ftpWatts));
  const weightNum = Number(weightText.replace(',', '.'));
  const ftpNum = Number(ftpText);
  const weightOk = Number.isFinite(weightNum) && weightNum >= 35 && weightNum <= 200;
  const ftpOk = Number.isInteger(ftpNum) && ftpNum >= 50 && ftpNum <= 600;
  const weightKg = weightOk ? weightNum : profile.weightKg;
  const ftpWatts = ftpOk ? ftpNum : profile.ftpWatts;
  const [step, setStep] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [goal, setGoal] = useState<TrainingGoal>(profile.primaryGoal);
  const [preferredDays, setPreferredDays] = useState<number[]>(
    profile.preferredDays?.length > 0 ? profile.preferredDays : [2, 4, 6, 7]
  );
  const [weeksCount, setWeeksCount] = useState<number>(8);
  const [includeTrex, setIncludeTrex] = useState<boolean>(true);
  const [startDate, setStartDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [syncGoogleCalendar, setSyncGoogleCalendar] = useState<boolean>(
    profile.autoSyncGoogleCalendar
  );
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (dirtyRef.current) return;
    setFormLevel(profile.formLevel);
    setWeightText(String(profile.weightKg));
    setFtpText(String(profile.ftpWatts));
    setGoal(profile.primaryGoal);
    setPreferredDays(profile.preferredDays?.length > 0 ? profile.preferredDays : [2, 4, 6, 7]);
    setSyncGoogleCalendar(profile.autoSyncGoogleCalendar);
  }, [profile]);

  const wkg = useMemo(() => {
    return (ftpWatts / Math.max(35, weightKg)).toFixed(2);
  }, [ftpWatts, weightKg]);

  const zones = useMemo(() => {
    return [
      { z: 'Z1 Regeneracja', range: `< ${Math.round(ftpWatts * 0.55)} W` },
      { z: 'Z2 Tlenowa (Baza)', range: `${Math.round(ftpWatts * 0.56)}–${Math.round(ftpWatts * 0.75)} W` },
      { z: 'Z3 Tempo', range: `${Math.round(ftpWatts * 0.76)}–${Math.round(ftpWatts * 0.9)} W` },
      { z: 'Z4 Próg FTP', range: `${Math.round(ftpWatts * 0.91)}–${Math.round(ftpWatts * 1.05)} W` },
      { z: 'Z5 VO2max', range: `${Math.round(ftpWatts * 1.06)}–${Math.round(ftpWatts * 1.2)} W` },
      { z: 'Z6 Beztlenowa', range: `> ${Math.round(ftpWatts * 1.21)} W` },
    ];
  }, [ftpWatts]);

  const surveyInput: PlanSurveyInput = {
    formLevel,
    weightKg,
    ftpWatts,
    goal,
    weeklyFrequency: preferredDays.length,
    preferredDays,
    weeksCount,
    includeTrex,
    startDate,
  };

  const preview = useMemo(() => {
    return generateTrainingPlanFromSurvey(uid, surveyInput, workouts);
  }, [uid, formLevel, weightKg, ftpWatts, goal, preferredDays, weeksCount, includeTrex, startDate, workouts]);

  const toggleDay = (dayId: number) => {
    dirtyRef.current = true;
    setPreferredDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId].sort((a, b) => a - b)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSaving(true);
    try {
      const freshPlan = generateTrainingPlanFromSurvey(uid, surveyInput, workouts);
      await onGenerateAndSavePlan(
        surveyInput,
        freshPlan.plan,
        freshPlan.events,
        syncGoogleCalendar
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Nie udało się zapisać planu treningowego. Spróbuj ponownie.';
      setSubmitError(msg);
    } finally {
      setSaving(false);
    }
  };

  const STEPS = ['Zawodnik', 'Dane', 'Cel', 'Dni', 'TREX', 'Podgląd'];
  const activeAthlete = athletes.find((a) => a.id === activeAthleteId);
  const athleteName = profile.displayName || activeAthlete?.name || 'Zawodnik';
  const dayCount = preferredDays.length;

  const stepError = (i: number): string | null => {
    if (i === 1 && (!ftpOk || !weightOk)) return 'Popraw zaznaczone pola.';
    if (i === 3 && dayCount < 2) return 'Wybierz co najmniej 2 dni, żeby ułożyć plan.';
    if (i === 2 && !startDate) return 'Wybierz datę startu planu.';
    return null;
  };
  const goTo = (i: number) => {
    // do przodu tylko przez poprawne kroki
    for (let k = step; k < i; k++) {
      if (stepError(k)) {
        setStep(k);
        setShowErrors(true);
        return;
      }
    }
    setShowErrors(false);
    setStep(i);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const weeklyTss = useMemo(() => {
    const start = new Date(`${startDate}T12:00:00`).getTime();
    const out = Array.from({ length: weeksCount }, () => 0);
    for (const ev of preview.events) {
      const w = Math.floor((new Date(`${ev.date}T12:00:00`).getTime() - start) / (7 * 86400000));
      if (w >= 0 && w < weeksCount) out[w] += ev.targetTss;
    }
    return out;
  }, [preview, startDate, weeksCount]);
  const maxWeekTss = Math.max(1, ...weeklyTss);
  const trexCount = preview.events.filter((e) => e.type === 'trex').length;

  const optionCls = (on: boolean) =>
    `text-left px-4 py-3 rounded-xl border transition-colors cursor-pointer ${
      on ? 'border-brand bg-brand-soft ring-1 ring-brand' : 'border-line bg-surface hover:bg-surface-subtle'
    }`;
  const inputCls = (bad: boolean) =>
    `w-full h-11 px-3 rounded-[10px] border bg-surface text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-brand/30 ${
      bad ? 'border-red-500' : 'border-line-strong'
    }`;
  const err = stepError(step);

  return (
    <div className="flex flex-col gap-5 lg:gap-6 pb-24 lg:pb-0">
      <div className="flex flex-col gap-1">
        <h1 className="sr-only lg:not-sr-only m-0 font-display text-[32px] font-bold tracking-[-0.02em]">Nowy plan</h1>
        <p className="m-0 text-sm text-ink-muted max-w-2xl">
          Plan zapisze się w profilu i kalendarzu wybranego zawodnika. Dane pozostałych zawodników zostają bez zmian.
        </p>
      </div>

      {/* Kroki */}
      <nav aria-label="Kroki kreatora">
        <div className="sm:hidden flex flex-col gap-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-bold">
              {step + 1}. {STEPS[step]}
            </span>
            <span className="font-mono-tabular text-ink-muted">
              {step + 1}/{STEPS.length}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-line overflow-hidden">
            <div className="h-full bg-brand transition-all" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
          </div>
        </div>
        <ol className="hidden sm:flex m-0 p-0 list-none gap-2">
          {STEPS.map((label, i) => (
            <li key={label} className="flex-1 min-w-0">
              <button
                type="button"
                onClick={() => goTo(i)}
                aria-current={i === step ? 'step' : undefined}
                className={`w-full flex items-center gap-2 h-11 px-3 rounded-xl border text-left text-[13px] font-semibold cursor-pointer ${
                  i === step
                    ? 'border-brand bg-brand-soft text-brand-strong'
                    : i < step
                      ? 'border-line bg-surface text-ink'
                      : 'border-line bg-surface-subtle text-ink-muted'
                }`}
              >
                <span
                  className={`w-6 h-6 shrink-0 rounded-full text-xs font-bold flex items-center justify-center ${
                    i < step ? 'bg-green-600 text-white' : i === step ? 'bg-brand text-on-brand' : 'bg-line text-ink-muted'
                  }`}
                >
                  {i < step ? '✓' : i + 1}
                </span>
                <span className="truncate">{label}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <form
        onSubmit={(e) => {
          if (step < STEPS.length - 1) {
            e.preventDefault();
            goTo(step + 1);
            return;
          }
          void handleSubmit(e);
        }}
        noValidate
        className="card-vl !gap-5"
      >
        {step === 0 && (
          <section aria-labelledby="who" className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 id="who" className="m-0 font-display text-xl font-bold">
                Dla kogo jest plan?
              </h2>
              <p className="m-0 text-[13px] text-ink-muted">Wybierz zawodnika albo dodaj nowego.</p>
            </div>
        <div role="radiogroup" aria-labelledby="who" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
          {athletes.map((a) => {
            const on = a.id === activeAthleteId;
            const n = on ? profile.displayName || a.name : a.name;
            return (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => !on && onSelectAthlete(a.id)}
                className={`flex items-center gap-3 p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                  on ? 'border-brand bg-brand-soft ring-1 ring-brand' : 'border-line bg-surface hover:bg-surface-subtle'
                }`}
              >
                <span className={`w-10 h-10 shrink-0 rounded-full text-sm font-bold flex items-center justify-center ${avatarTone(a.id, athletes)}`}>
                  {initials(n)}
                </span>
                <span className="min-w-0 flex flex-col">
                  <span className="text-sm font-bold truncate">
                    {n}
                    {a.isDefault && <span className="ml-1.5 text-[11px] font-medium text-ink-faint">ty</span>}
                  </span>
                  <span className="font-mono-tabular text-xs text-ink-muted">
                    FTP {on ? profile.ftpWatts : a.ftpWatts ?? '—'} W
                  </span>
                </span>
              </button>
            );
          })}
          {!newAthleteOpen ? (
            <button
              type="button"
              onClick={() => setNewAthleteOpen(true)}
              className="flex items-center gap-3 p-3 rounded-xl border border-dashed border-line-strong text-left text-sm font-semibold text-ink-secondary hover:bg-surface-subtle cursor-pointer"
            >
              <span className="w-10 h-10 shrink-0 rounded-full bg-surface-subtle flex items-center justify-center text-lg">+</span>
              Nowy zawodnik
            </button>
          ) : (
            <div className="flex flex-col gap-2 p-3 rounded-xl border border-brand bg-surface sm:col-span-2">
              <label htmlFor="new-athlete-name" className="text-xs font-semibold text-ink-muted">
                Imię nowego zawodnika
              </label>
              <div className="flex gap-2">
                <input
                  id="new-athlete-name"
                  autoFocus
                  value={newAthleteName}
                  onChange={(e) => setNewAthleteName(e.target.value)}
                  aria-invalid={Boolean(newAthleteError)}
                  placeholder="np. Ania"
                  className={`flex-1 min-w-0 h-11 px-3 rounded-[10px] border bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-brand/30 ${
                    newAthleteError ? 'border-red-500' : 'border-line-strong'
                  }`}
                />
                <button
                  type="button"
                  disabled={creatingAthlete}
                  onClick={async () => {
                    if (!newAthleteName.trim()) {
                      setNewAthleteError('Wpisz imię.');
                      return;
                    }
                    setCreatingAthlete(true);
                    try {
                      await onCreateAthlete(newAthleteName.trim(), ftpWatts, weightKg);
                    } finally {
                      setCreatingAthlete(false);
                    }
                  }}
                  className="btn-vl-primary !h-11"
                >
                  {creatingAthlete ? 'Dodaję…' : 'Dodaj'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewAthleteOpen(false);
                    setNewAthleteName('');
                    setNewAthleteError(null);
                  }}
                  className="btn-vl !h-11"
                >
                  Anuluj
                </button>
              </div>
              {newAthleteError && <span className="text-xs font-medium text-red-700">{newAthleteError}</span>}
              <span className="text-xs text-ink-faint">FTP i wagę ustawisz w następnych krokach ankiety.</span>
            </div>
          )}
        </div>
            {activeAthlete?.planTitle && (
              <p className="m-0 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-[13px] text-amber-900">
                {athleteName} ma już plan „{activeAthlete.planTitle}”. Nowe sesje dojdą do kalendarza obok obecnych;
                niepotrzebne usuniesz w kalendarzu.
              </p>
            )}
          </section>
        )}

        {step === 1 && (
          <section aria-labelledby="s-data" className="flex flex-col gap-5">
            <h2 id="s-data" className="m-0 font-display text-xl font-bold">
              Dane zawodnika · {athleteName}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-muted">
                FTP (W)
                <input
                  type="number"
                  inputMode="numeric"
                  value={ftpText}
                  aria-invalid={showErrors && !ftpOk}
                  onChange={(e) => {
                    dirtyRef.current = true;
                    setFtpText(e.target.value);
                  }}
                  className={inputCls(showErrors && !ftpOk)}
                />
                {showErrors && !ftpOk && <span className="font-medium text-red-700">Podaj FTP między 50 a 600 W.</span>}
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-muted">
                Waga (kg)
                <input
                  type="number"
                  inputMode="decimal"
                  step={0.5}
                  value={weightText}
                  aria-invalid={showErrors && !weightOk}
                  onChange={(e) => {
                    dirtyRef.current = true;
                    setWeightText(e.target.value);
                  }}
                  className={inputCls(showErrors && !weightOk)}
                />
                {showErrors && !weightOk && <span className="font-medium text-red-700">Podaj wagę między 35 a 200 kg.</span>}
              </label>
              <div className="rounded-xl bg-surface-subtle px-4 py-2.5 flex flex-col justify-center">
                <span className="text-xs text-ink-muted">Wskaźnik mocy</span>
                <span className="font-mono-tabular text-xl font-bold text-brand-strong">
                  {ftpOk && weightOk ? wkg.replace('.', ',') : '—'} W/kg
                </span>
              </div>
            </div>
            <fieldset className="m-0 p-0 border-0 flex flex-col gap-2">
              <legend className="mb-2 text-xs font-semibold text-ink-muted">Poziom zaawansowania</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(Object.keys(FORM_LABELS) as FormLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    aria-pressed={formLevel === lvl}
                    onClick={() => {
                      dirtyRef.current = true;
                      setFormLevel(lvl);
                    }}
                    className={`${optionCls(formLevel === lvl)} text-sm font-medium`}
                  >
                    {FORM_LABELS[lvl].label}
                  </button>
                ))}
              </div>
            </fieldset>
            {ftpOk && (
              <details className="rounded-xl border border-line px-4 py-3">
                <summary className="cursor-pointer text-sm font-semibold">Strefy mocy dla {ftpWatts} W</summary>
                <div className="mt-2 divide-y divide-line text-xs">
                  {zones.map((z) => (
                    <div key={z.z} className="py-2 flex items-center justify-between">
                      <span className="text-ink-secondary font-medium">{z.z}</span>
                      <span className="font-mono-tabular font-semibold">{z.range}</span>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </section>
        )}

        {step === 2 && (
          <section aria-labelledby="s-goal" className="flex flex-col gap-5">
            <h2 id="s-goal" className="m-0 font-display text-xl font-bold">
              Cel i długość planu
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(Object.keys(GOAL_LABELS) as TrainingGoal[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={goal === g}
                  onClick={() => {
                    dirtyRef.current = true;
                    setGoal(g);
                  }}
                  className={optionCls(goal === g)}
                >
                  <span className="block text-sm font-semibold">{GOAL_LABELS[g].title}</span>
                  <span className="block mt-0.5 text-xs text-ink-muted">{GOAL_LABELS[g].subtitle}</span>
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-ink-muted">Długość planu</span>
                <div role="radiogroup" aria-label="Długość planu" className="flex p-1 rounded-xl bg-line">
                  {[4, 8, 12].map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={weeksCount === n}
                      onClick={() => setWeeksCount(n)}
                      className={`flex-1 h-9 rounded-lg text-[13px] font-semibold cursor-pointer ${
                        weeksCount === n ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'
                      }`}
                    >
                      {n} tyg.
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-muted">
                Start planu
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputCls(false)} />
              </label>
            </div>
          </section>
        )}

        {step === 3 && (
          <section aria-labelledby="s-days" className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 id="s-days" className="m-0 font-display text-xl font-bold">
                W które dni jeździsz?
              </h2>
              <p className="m-0 text-[13px] text-ink-muted">Plan rozłoży treningi na wybrane dni.</p>
            </div>
            <div className="grid grid-cols-7 gap-1.5 sm:flex sm:gap-2">
              {WEEKDAYS.map((day) => {
                const on = preferredDays.includes(day.id);
                return (
                  <button
                    key={day.id}
                    type="button"
                    aria-pressed={on}
                    aria-label={day.full}
                    onClick={() => toggleDay(day.id)}
                    className={`h-12 sm:w-14 rounded-xl border text-sm font-bold cursor-pointer transition-colors ${
                      on ? 'bg-brand border-brand text-on-brand' : 'bg-surface border-line-strong text-ink-secondary hover:bg-surface-subtle'
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
            <span className={`text-sm font-semibold ${showErrors && dayCount < 2 ? 'text-red-700' : 'text-ink-secondary'}`}>
              {dayCount < 2 && showErrors
                ? 'Wybierz co najmniej 2 dni, żeby ułożyć plan.'
                : `${dayCount} ${dayCount === 1 ? 'dzień' : 'dni'} w tygodniu`}
            </span>
          </section>
        )}

        {step === 4 && (
          <section aria-labelledby="s-trex" className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 id="s-trex" className="m-0 font-display text-xl font-bold">
                Trening siłowy TREX
              </h2>
              <p className="m-0 text-[13px] text-ink-muted">Sesje z taśmami: core, pośladki i plecy.</p>
            </div>
            <div role="radiogroup" aria-labelledby="s-trex" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                { v: true, t: 'Tak, z taśmami TREX', d: 'Sesje siłowe dojdą do planu.' },
                { v: false, t: 'Nie, tylko rower', d: 'Plan wyłącznie na trenażer.' },
              ].map((o) => (
                <button
                  key={String(o.v)}
                  type="button"
                  role="radio"
                  aria-checked={includeTrex === o.v}
                  onClick={() => setIncludeTrex(o.v)}
                  className={optionCls(includeTrex === o.v)}
                >
                  <span className="block text-sm font-semibold">{o.t}</span>
                  <span className="block mt-0.5 text-xs text-ink-muted">{o.d}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {step === 5 && (
          <section aria-labelledby="s-prev" className="flex flex-col gap-5">
            <h2 id="s-prev" className="m-0 font-display text-xl font-bold">
              Podgląd planu
            </h2>
            <dl className="m-0 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                ['Zawodnik', athleteName],
                ['Cel', GOAL_LABELS[goal].title],
                ['Długość', `${weeksCount} tygodni`],
                ['Sesje', `${preview.events.length}${trexCount ? ` (${trexCount} TREX)` : ''}`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-surface-subtle px-3 py-2.5 min-w-0">
                  <dt className="text-xs text-ink-muted">{k}</dt>
                  <dd className="m-0 text-sm font-bold truncate">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-col gap-2">
              <span className="eyebrow-vl">Obciążenie tygodniowe (TSS)</span>
              <div className="flex items-end gap-1.5 h-28">
                {weeklyTss.map((t, i) => (
                  <div key={i} className="flex-1 min-w-0 flex flex-col items-center gap-1 h-full justify-end">
                    <span className="font-mono-tabular text-[10px] text-ink-muted">{t}</span>
                    <div
                      className={`w-full rounded-t-md ${(i + 1) % 4 === 0 ? 'bg-brand-line' : 'bg-brand'}`}
                      style={{ height: `${Math.max(4, (t / maxWeekTss) * 80)}%` }}
                      title={`Tydzień ${i + 1}: ${t} TSS`}
                    />
                    <span className="font-mono-tabular text-[10px] text-ink-faint">{i + 1}</span>
                  </div>
                ))}
              </div>
              <span className="text-xs text-ink-muted">Co 4. tydzień jest lżejszy (regeneracja).</span>
            </div>
            <details className="rounded-xl border border-line px-4 py-3">
              <summary className="cursor-pointer text-sm font-semibold">Pierwsze sesje ({Math.min(12, preview.events.length)})</summary>
              <ul className="m-0 mt-2 p-0 list-none divide-y divide-line">
                {preview.events.slice(0, 12).map((ev) => (
                  <li key={ev.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                    <span className="min-w-0">
                      <span className="block font-mono-tabular text-ink-muted">
                        {ev.date.slice(8, 10)}.{ev.date.slice(5, 7)} · {ev.type === 'trex' ? 'TREX' : 'Trenażer'}
                      </span>
                      <span className="block font-semibold truncate">{ev.title}</span>
                    </span>
                    <span className="font-mono-tabular text-ink-secondary shrink-0">
                      {ev.durationMin} min · {ev.targetTss} TSS
                    </span>
                  </li>
                ))}
              </ul>
            </details>
            {submitError && (
              <div role="alert" className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-900">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}
          </section>
        )}

        {showErrors && err && step !== 3 && (
          <p role="alert" className="m-0 text-sm font-medium text-red-700">
            {err}
          </p>
        )}

        <div className="fixed lg:static left-0 right-0 bottom-[calc(68px+env(safe-area-inset-bottom))] z-30 flex gap-3 justify-between border-t border-line lg:border-0 bg-surface/95 backdrop-blur lg:bg-transparent px-4 py-3 lg:p-0 lg:pt-4 lg:border-t">
          <button type="button" className="btn-vl" disabled={step === 0} onClick={() => goTo(step - 1)}>
            ← Wstecz
          </button>
          {step < STEPS.length - 1 ? (
            <button type="submit" className="btn-vl-primary" disabled={step === 0 && newAthleteOpen}>
              Dalej →
            </button>
          ) : (
            <button type="submit" disabled={saving} className="btn-vl-primary">
              <Sparkles className="w-4 h-4" />
              {saving ? 'Zapisuję plan…' : 'Zapisz plan i dodaj do kalendarza'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
