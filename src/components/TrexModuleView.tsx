import React, { useMemo, useState } from 'react';
import { Box, CheckCircle2, Play, PlayCircle } from 'lucide-react';
import { normalizeBandId, TREX_BANDS, TREX_EXERCISES } from '../data/trexExercises';
import { getPlanDay, PLAN_DAYS, StrengthSessionKey } from '../data/studio260Plan';
import { AthleteProfile, CalendarWorkoutEvent, TrexBandColor, TrexSessionLog } from '../types/training';
import { StrengthPlannerView } from './StrengthPlannerView';
import { BandExerciseBrowser } from './BandExerciseBrowser';
import { StrengthSessionGuide } from './StrengthSessionGuide';
import { TrexScene3D } from './TrexScene3D';
import { TrexVideoPlayer } from './TrexVideoPlayer';
import { TrexWorkoutMode } from './trex/TrexWorkoutMode';

interface TrexModuleViewProps {
  logs: TrexSessionLog[];
  onLogSession: (log: Omit<TrexSessionLog, 'id' | 'ownerId'>) => Promise<void>;
  calendarEvents?: CalendarWorkoutEvent[];
  profile: AthleteProfile;
  onAddPlannerSessions: (
    events: Array<Omit<CalendarWorkoutEvent, 'id' | 'ownerId'>>,
    replaceEventIds: string[]
  ) => Promise<void>;
}

export const TrexModuleView: React.FC<TrexModuleViewProps> = ({
  logs,
  onLogSession,
  calendarEvents = [],
  profile,
  onAddPlannerSessions,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  // Najbliższa zaplanowana sesja siłowa z kalendarza (A lub B)
  const nextStrength = useMemo(
    () =>
      calendarEvents
        .filter((e) => e.strengthSession && e.date >= todayIso && e.status === 'planned')
        .sort((a, b) => a.date.localeCompare(b.date))[0],
    [calendarEvents, todayIso]
  );
  const [sessionTab, setSessionTab] = useState<StrengthSessionKey>(
    nextStrength?.strengthSession || 'A'
  );
  const nextStrengthWeek =
    getPlanDay(nextStrength?.planDayId)?.week ??
    PLAN_DAYS.find((d) => d.date >= todayIso)?.week;

  const [selectedExId, setSelectedExId] = useState<string>(TREX_EXERCISES[0].id);
  const [viewTab, setViewTab] = useState<'3d' | 'video'>('3d');
  const [selectedBands, setSelectedBands] = useState<TrexBandColor[]>(
    TREX_EXERCISES[0].recommendedBands
  );
  const [sets, setSets] = useState<number>(TREX_EXERCISES[0].sets);
  const [reps, setReps] = useState<number>(TREX_EXERCISES[0].reps);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [workout, setWorkout] = useState<{ start: number; single: boolean } | null>(null);

  const exercise = useMemo(
    () => TREX_EXERCISES.find((e) => e.id === selectedExId) || TREX_EXERCISES[0],
    [selectedExId]
  );

  const totalResistanceKg = useMemo(() => {
    return Number(
      selectedBands
        .reduce((sum, color) => {
          const spec = TREX_BANDS.find((b) => b.id === normalizeBandId(color));
          return sum + (spec?.resistanceKg ?? 0);
        }, 0)
        .toFixed(1)
    );
  }, [selectedBands]);

  const handleSelectExercise = (id: string) => {
    const found = TREX_EXERCISES.find((e) => e.id === id);
    setSelectedExId(id);
    if (found) {
      setSelectedBands(found.recommendedBands);
      setSets(found.sets);
      setReps(found.reps);
    }
    setSavedNotice(null);
  };

  const toggleBand = (color: TrexBandColor) => {
    setSelectedBands((prev) => {
      if (prev.includes(color)) {
        if (prev.length <= 1) return prev;
        return prev.filter((c) => c !== color);
      }
      return [...prev, color];
    });
  };

  const handleSaveLog = async () => {
    setSaving(true);
    try {
      await onLogSession({
        exerciseId: exercise.id,
        exerciseName: exercise.title,
        bandColors: selectedBands,
        totalResistanceKg,
        sets,
        reps,
        completedDate: new Date().toISOString().slice(0, 10),
      });
      setSavedNotice(
        `Zapisano serię: ${exercise.title} (${sets}×${reps}, opór ${totalResistanceKg} kg).`
      );
    } finally {
      setSaving(false);
    }
  };

  const fmtKg = (kg: number) => `${String(kg).replace('.', ',')} kg`;
  const exIndex = TREX_EXERCISES.findIndex((e) => e.id === exercise.id);
  const fmtDay = (iso: string) => {
    const [y, m, d] = iso.split('-');
    return `${d}.${m}.${y}`;
  };

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      {/* Nagłówek */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="eyebrow-vl">Taśmy Neon Trex Sport · 4,6–22,8 kg</span>
          <h1 className="sr-only lg:not-sr-only m-0 font-display text-[32px] font-bold tracking-[-0.02em]">
            TREX
          </h1>
          <p className="m-0 text-sm text-ink-muted max-w-2xl">
            {nextStrength
              ? `Najbliższa sesja z planu: ${nextStrength.title} · ${new Date(`${nextStrength.date}T12:00:00`).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })} (szczegóły niżej). `
              : ''}
            Biblioteka {TREX_EXERCISES.length} ćwiczeń z modelem 3D i wideo: przed ćwiczeniem montaż i taśma, w trakcie serie,
            powtórzenia i tempo.
          </p>
        </div>
        <button type="button" onClick={() => setWorkout({ start: 0, single: false })} className="btn-vl-primary !h-12 !px-5 self-start lg:self-auto">
          <Play className="w-4 h-4" />
          Wszystkie ćwiczenia po kolei
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        {/* Lista ćwiczeń */}
        <section className="lg:col-span-4 lg:sticky lg:top-6" aria-labelledby="ex-list">
          <h2 id="ex-list" className="eyebrow-vl m-0 mb-2">Biblioteka ćwiczeń</h2>
          <ol className="m-0 p-0 list-none flex lg:flex-col gap-2 overflow-x-auto -mx-4 px-4 lg:mx-0 lg:px-0 pb-1 snap-x">
            {TREX_EXERCISES.map((ex, idx) => {
              const on = ex.id === exercise.id;
              return (
                <li key={ex.id} className="shrink-0 w-[240px] lg:w-auto snap-start">
                  <button
                    type="button"
                    onClick={() => handleSelectExercise(ex.id)}
                    aria-current={on ? 'true' : undefined}
                    className={`w-full h-full text-left rounded-[14px] border px-4 py-3 flex gap-3 cursor-pointer transition-colors ${
                      on ? 'border-brand bg-brand-soft' : 'border-line bg-surface hover:bg-surface-subtle'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 shrink-0 rounded-full grid place-items-center font-mono-tabular text-xs font-bold ${
                        on ? 'bg-brand text-on-brand' : 'bg-surface-subtle text-ink-muted'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="min-w-0 flex flex-col gap-0.5">
                      <span className="text-sm font-semibold leading-snug line-clamp-2">{ex.title}</span>
                      <span className="flex items-center gap-1.5 font-mono-tabular text-xs text-ink-muted">
                        {ex.sets}×{ex.reps}
                        <span className="inline-flex gap-0.5" aria-hidden="true">
                          {ex.recommendedBands.map((c) => (
                            <span key={c} className="w-2.5 h-2.5 rounded-full border border-black/10" style={{ background: TREX_BANDS.find((b) => b.id === normalizeBandId(c))?.hex }} />
                          ))}
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Szczegóły ćwiczenia */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          <section className="card-vl" aria-labelledby="ex-name">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-col gap-1 min-w-0">
                <span className="eyebrow-vl">Ćwiczenie {exIndex + 1} z {TREX_EXERCISES.length}</span>
                <h2 id="ex-name" className="m-0 font-display text-2xl font-bold leading-tight">{exercise.title}</h2>
                <span className="text-sm text-ink-muted">{exercise.targetMuscles}</span>
              </div>
              <div role="group" aria-label="Wizualizacja" className="flex p-1 rounded-xl bg-surface-subtle">
                {(
                  [
                    { id: '3d', label: 'Model 3D', icon: Box },
                    { id: 'video', label: 'Wideo', icon: PlayCircle },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={viewTab === v.id}
                    onClick={() => setViewTab(v.id)}
                    className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-semibold cursor-pointer ${
                      viewTab === v.id ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <v.icon className="w-4 h-4" />
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
            {viewTab === '3d' ? (
              <TrexScene3D exercise={exercise} selectedBands={selectedBands} heightClass="h-[340px] lg:h-[460px]" />
            ) : (
              <TrexVideoPlayer exercise={exercise} selectedBands={selectedBands} />
            )}
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <section className="card-vl !gap-3" aria-labelledby="mount">
              <h2 id="mount" className="eyebrow-vl m-0">Przed ćwiczeniem · montaż</h2>
              <p className="m-0 text-sm font-semibold text-brand-strong">
                {exercise.anchorLabel} · {exercise.attachmentLabel}
              </p>
              <ol className="m-0 pl-5 flex flex-col gap-1.5 text-sm leading-relaxed text-ink-secondary">
                {exercise.mountingSteps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </section>

            <section className="card-vl !gap-3" aria-labelledby="band">
              <h2 id="band" className="eyebrow-vl m-0">Rekomendowana taśma</h2>
              <div className="flex flex-wrap gap-2">
                {TREX_BANDS.map((band) => {
                  const active = selectedBands.includes(band.id);
                  const recommended = exercise.recommendedBands.includes(band.id);
                  return (
                    <button
                      key={band.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleBand(band.id)}
                      title={band.levelLabel}
                      className={`inline-flex items-center gap-2 h-10 px-3 rounded-[10px] border text-sm font-semibold cursor-pointer transition-colors ${
                        active ? 'border-brand bg-brand-soft text-ink' : 'border-line bg-surface text-ink-muted hover:bg-surface-subtle'
                      }`}
                    >
                      <span className="w-3 h-3 rounded-full border border-black/15 shrink-0" style={{ backgroundColor: band.hex }} />
                      <span className="font-mono-tabular">{fmtKg(band.resistanceKg)}</span>
                      {recommended && <span className="text-[11px] font-medium text-brand-strong">zalecana</span>}
                    </button>
                  );
                })}
              </div>
              <p className="m-0 text-sm text-ink-muted">
                Łączny opór: <strong className="font-mono-tabular text-ink">{fmtKg(totalResistanceKg)}</strong> · kilka taśm
                spinasz równolegle karabińczykami.
              </p>
            </section>
          </div>

          <section className="card-vl !gap-3" aria-labelledby="tech">
            <h2 id="tech" className="eyebrow-vl m-0">Technika i korzyść kolarska</h2>
            <p className="m-0 text-sm text-ink-secondary leading-relaxed">{exercise.cyclingBenefit}</p>
            <ul className="m-0 pl-5 flex flex-col gap-1.5 text-sm leading-relaxed text-ink-secondary">
              {exercise.executionCues.map((cue, i) => (
                <li key={i}>{cue}</li>
              ))}
            </ul>
            <p className="m-0 text-sm text-ink-muted">Oddech: {exercise.breathingCue}</p>
          </section>

          {/* Pasek akcji */}
          <section className="card-vl !gap-4 lg:!flex-row lg:items-end lg:justify-between" aria-label="Wykonanie ćwiczenia">
            <div className="flex flex-wrap items-end gap-4">
              <label className="flex flex-col gap-1 text-xs text-ink-muted">
                Serie
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={sets}
                  onChange={(e) => setSets(Number(e.target.value) || 3)}
                  className="w-20 h-10 px-3 rounded-[10px] border border-line-strong bg-surface font-mono-tabular text-sm text-ink"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-ink-muted">
                Powtórzenia
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={reps}
                  onChange={(e) => setReps(Number(e.target.value) || 12)}
                  className="w-20 h-10 px-3 rounded-[10px] border border-line-strong bg-surface font-mono-tabular text-sm text-ink"
                />
              </label>
              <span className="flex flex-col gap-1 text-xs text-ink-muted">
                Tempo · przerwa
                <span className="h-10 inline-flex items-center font-mono-tabular text-sm font-semibold text-ink">
                  {exercise.tempo} · {exercise.restSec} s
                </span>
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleSaveLog} disabled={saving} className="btn-vl">
                <CheckCircle2 className="w-4 h-4" />
                {saving ? 'Zapisuję…' : 'Zapisz jako wykonane'}
              </button>
              <button type="button" onClick={() => setWorkout({ start: exIndex, single: true })} className="btn-vl-primary">
                <Play className="w-4 h-4" />
                Rozpocznij ćwiczenie
              </button>
            </div>
          </section>

          {savedNotice && (
            <div role="status" className="p-3.5 rounded-xl border border-green-200 bg-green-50 text-sm text-green-800">
              {savedNotice}
            </div>
          )}

          {logs.length > 0 && (
            <section className="card-vl !p-0 !gap-0 overflow-hidden" aria-labelledby="trex-logs">
              <h2 id="trex-logs" className="eyebrow-vl m-0 px-5 py-4 lg:px-6 border-b border-line">
                Ostatnie wykonania · {logs.length}
              </h2>
              <ul className="m-0 p-0 list-none divide-y divide-line">
                {logs.slice(0, 6).map((l) => (
                  <li key={l.id} className="px-5 lg:px-6 py-3 flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold truncate">{l.exerciseName}</span>
                    <span className="shrink-0 font-mono-tabular text-xs text-ink-muted">
                      {fmtDay(l.completedDate)} · {l.sets}×{l.reps} · {fmtKg(l.totalResistanceKg)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {/* Plan siłowy A/B */}
      <section className="card-vl" aria-labelledby="plan-ab">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="plan-ab" className="eyebrow-vl m-0">Plan siłowy · sesje A i B</h2>
            <p className="m-0 text-sm text-ink-muted">
              Dwie sesje obwodowe wykonywane naprzemiennie (A w poniedziałek, B w piątek). Zalecana guma zależy od tygodnia
              planu.
            </p>
          </div>
          <div role="tablist" aria-label="Sesja" className="flex p-1 rounded-xl bg-surface-subtle self-start">
            {(['A', 'B'] as StrengthSessionKey[]).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={sessionTab === k}
                onClick={() => setSessionTab(k)}
                className={`h-9 px-4 rounded-lg text-sm font-semibold cursor-pointer ${
                  sessionTab === k ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Sesja {k}
              </button>
            ))}
          </div>
        </div>
        <StrengthSessionGuide key={sessionTab} sessionKey={sessionTab} week={nextStrengthWeek} />
      </section>

      <StrengthPlannerView profile={profile} calendarEvents={calendarEvents} onAddToCalendar={onAddPlannerSessions} />

      <BandExerciseBrowser />

      {workout && (
        <TrexWorkoutMode
          exercises={workout.single ? TREX_EXERCISES.slice(workout.start, workout.start + 1) : TREX_EXERCISES}
          onLog={onLogSession}
          onClose={() => setWorkout(null)}
        />
      )}
    </div>
  );
};
