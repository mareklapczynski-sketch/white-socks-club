import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Check, ChevronRight, Minus, PlayCircle, Plus, X } from 'lucide-react';
import { TREX_BANDS } from '../../data/trexExercises';
import { TrexBandColor, TrexExercise, TrexSessionLog } from '../../types/training';
import { TrexScene3D } from '../TrexScene3D';
import { TrexVideoPlayer } from '../TrexVideoPlayer';

type Phase = 'prep' | 'set' | 'rest' | 'done';

interface DoneEntry {
  exercise: TrexExercise;
  sets: number;
  reps: number;
  kg: number;
}

interface TrexWorkoutModeProps {
  exercises: TrexExercise[];
  startIndex?: number;
  onLog: (log: Omit<TrexSessionLog, 'id' | 'ownerId'>) => Promise<void>;
  onClose: () => void;
}

const bandKg = (bands: TrexBandColor[]) =>
  Number(bands.reduce((sum, c) => sum + (TREX_BANDS.find((b) => b.id === c)?.resistanceKg ?? 0), 0).toFixed(1));

const fmtKg = (kg: number) => `${String(kg).replace('.', ',')} kg`;

function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Krótki sygnał końca przerwy (Web Audio) + wibracja na telefonie. */
function signalEndOfRest() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.22].forEach((t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.2);
    });
    window.setTimeout(() => void ctx.close(), 800);
  } catch {
    // brak audio – zostaje sygnał wizualny
  }
  navigator.vibrate?.([200, 100, 200]);
}

export const TrexWorkoutMode: React.FC<TrexWorkoutModeProps> = ({ exercises, startIndex = 0, onLog, onClose }) => {
  const [idx, setIdx] = useState(startIndex);
  const [phase, setPhase] = useState<Phase>('prep');
  const [setNo, setSetNo] = useState(1);
  const [viz, setViz] = useState<'3d' | 'video'>('video');
  const ex = exercises[idx];
  const [bands, setBands] = useState<TrexBandColor[]>(ex.recommendedBands);
  const [sets, setSets] = useState(ex.sets);
  const [reps, setReps] = useState(ex.reps);
  const [restLeft, setRestLeft] = useState(0);
  const [restTotal, setRestTotal] = useState(0);
  const [done, setDone] = useState<DoneEntry[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const signalled = useRef(false);

  const kg = useMemo(() => bandKg(bands), [bands]);
  const next = exercises[idx + 1];
  const lastSetOfExercise = setNo >= sets;

  // Blokada przewijania strony pod spodem + ekran nie gaśnie w trakcie sesji
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => undefined);
    return () => {
      document.body.style.overflow = prev;
      void lock?.release().catch(() => undefined);
    };
  }, []);

  // Licznik przerwy – rusza sam, po zerze sygnał; dalej użytkownik przechodzi ręcznie
  useEffect(() => {
    if (phase !== 'rest') return;
    const t = window.setInterval(() => setRestLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [phase]);

  useEffect(() => {
    if (phase === 'rest' && restLeft === 0 && !signalled.current) {
      signalled.current = true;
      signalEndOfRest();
    }
  }, [phase, restLeft]);

  const startRest = (seconds: number) => {
    signalled.current = false;
    setRestTotal(seconds);
    setRestLeft(seconds);
    setPhase('rest');
  };

  const openExercise = (i: number) => {
    const e = exercises[i];
    setIdx(i);
    setBands(e.recommendedBands);
    setSets(e.sets);
    setReps(e.reps);
    setSetNo(1);
    setViz('video');
    setPhase('prep');
  };

  const finishExercise = async () => {
    setSaveError(null);
    try {
      await onLog({
        exerciseId: ex.id,
        exerciseName: ex.title,
        bandColors: bands,
        totalResistanceKg: kg,
        sets,
        reps,
        completedDate: todayLocal(),
      });
    } catch {
      setSaveError('Nie udało się zapisać ćwiczenia. Wynik zostanie pokazany w podsumowaniu.');
    }
    setDone((prev) => [...prev, { exercise: ex, sets, reps, kg }]);
    if (next) startRest(ex.restSec);
    else setPhase('done');
  };

  const handleSetDone = () => {
    if (!lastSetOfExercise) startRest(ex.restSec);
    else void finishExercise();
  };

  const afterRest = () => {
    if (setNo < sets) {
      setSetNo((n) => n + 1);
      setPhase('set');
    } else if (next) {
      openExercise(idx + 1);
    } else {
      setPhase('done');
    }
  };

  const handleExit = () => {
    if (phase === 'done' || done.length === 0) onClose();
    else setPhase('done');
  };

  const toggleBand = (c: TrexBandColor) =>
    setBands((prev) => (prev.includes(c) ? (prev.length > 1 ? prev.filter((x) => x !== c) : prev) : [...prev, c]));

  const restingBeforeNextExercise = phase === 'rest' && setNo >= sets;

  const vizBlock = (heightClass: string) => (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Wizualizacja" className="flex p-1 rounded-xl bg-surface-subtle self-start">
        {(
          [
            { id: 'video', label: 'Wideo', icon: PlayCircle },
            { id: '3d', label: 'Model 3D', icon: Box },
          ] as const
        ).map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={viz === v.id}
            onClick={() => setViz(v.id)}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-semibold cursor-pointer ${
              viz === v.id ? 'bg-surface text-ink' : 'text-ink-muted'
            }`}
          >
            <v.icon className="w-4 h-4" />
            {v.label}
          </button>
        ))}
      </div>
      {viz === '3d' ? (
        <TrexScene3D key={`3d-${ex.id}`} exercise={ex} selectedBands={bands} heightClass={heightClass} compact />
      ) : (
        <TrexVideoPlayer key={`v-${ex.id}`} exercise={ex} selectedBands={bands} />
      )}
    </div>
  );

  return (
    <div
      data-theme="dark"
      role="dialog"
      aria-modal="true"
      aria-label={`Sesja TREX: ${ex.title}`}
      className="fixed inset-0 z-[70] bg-canvas text-ink overflow-y-auto"
    >
      <div className="min-h-full max-w-[720px] mx-auto px-4 pt-4 pb-[calc(24px+env(safe-area-inset-bottom))] sm:px-6 flex flex-col gap-5">
        {/* Pasek górny */}
        <div className="flex items-center justify-between gap-3">
          <span className="eyebrow-vl">
            {phase === 'done'
              ? 'Podsumowanie'
              : `Ćwiczenie ${idx + 1} z ${exercises.length}${phase === 'prep' ? ' · przygotowanie' : ''}`}
          </span>
          <button
            type="button"
            onClick={handleExit}
            aria-label={phase === 'done' ? 'Zamknij' : 'Zakończ sesję'}
            className="w-11 h-11 rounded-full bg-surface border border-line inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {phase !== 'done' && (
          <div className="flex gap-1" aria-hidden="true">
            {exercises.map((e, i) => (
              <span
                key={e.id}
                className={`h-1 flex-1 rounded-full ${i < idx || (i === idx && restingBeforeNextExercise) ? 'bg-brand' : i === idx ? 'bg-brand/50' : 'bg-line'}`}
              />
            ))}
          </div>
        )}

        {/* PRZYGOTOWANIE */}
        {phase === 'prep' && (
          <>
            <h1 className="m-0 font-display text-[28px] leading-tight font-bold">{ex.title}</h1>

            <section className="card-vl !gap-3" aria-labelledby="w-band">
              <h2 id="w-band" className="eyebrow-vl m-0">Rekomendowana taśma</h2>
              <div className="flex flex-wrap gap-2">
                {TREX_BANDS.map((b) => {
                  const on = bands.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleBand(b.id)}
                      className={`inline-flex items-center gap-2 h-11 px-3.5 rounded-xl border text-sm font-semibold cursor-pointer ${
                        on ? 'border-brand bg-brand-soft text-ink' : 'border-line text-ink-muted'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full border border-white/20" style={{ background: b.hex }} />
                      <span className="font-mono-tabular">{fmtKg(b.resistanceKg)}</span>
                      {ex.recommendedBands.includes(b.id) && <span className="text-[11px] font-medium text-brand-strong">zalecana</span>}
                    </button>
                  );
                })}
              </div>
              <p className="m-0 text-sm text-ink-muted">
                Łączny opór: <strong className="font-mono-tabular text-ink">{fmtKg(kg)}</strong>
              </p>
            </section>

            <section className="card-vl !gap-3" aria-labelledby="w-mount">
              <h2 id="w-mount" className="eyebrow-vl m-0">Montaż kotwicy</h2>
              <p className="m-0 text-sm font-semibold text-brand-strong">
                {ex.anchorLabel} · {ex.attachmentLabel}
              </p>
              <ol className="m-0 pl-5 flex flex-col gap-1.5 text-[15px] leading-relaxed text-ink-secondary">
                {ex.mountingSteps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </section>

            {vizBlock('h-[300px] sm:h-[380px]')}

            <section className="card-vl !gap-3" aria-label="Serie i powtórzenia">
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    { label: 'Serie', value: sets, set: setSets, min: 1, max: 10 },
                    { label: 'Powtórzenia', value: reps, set: setReps, min: 1, max: 50 },
                  ] as const
                ).map((f) => (
                  <div key={f.label} className="flex flex-col gap-1.5">
                    <span className="text-xs text-ink-muted">{f.label}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`${f.label}: mniej`}
                        onClick={() => f.set(Math.max(f.min, f.value - 1))}
                        className="w-11 h-11 rounded-xl border border-line inline-flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="flex-1 text-center font-mono-tabular text-2xl font-bold">{f.value}</span>
                      <button
                        type="button"
                        aria-label={`${f.label}: więcej`}
                        onClick={() => f.set(Math.min(f.max, f.value + 1))}
                        className="w-11 h-11 rounded-xl border border-line inline-flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <p className="m-0 text-sm text-ink-muted">
                Tempo <span className="font-mono-tabular text-ink">{ex.tempo}</span> · przerwa{' '}
                <span className="font-mono-tabular text-ink">{ex.restSec} s</span>
              </p>
            </section>

            <button
              type="button"
              onClick={() => {
                setSetNo(1);
                setViz('3d');
                setPhase('set');
              }}
              className="btn-vl-primary !h-14 !text-base justify-center sticky bottom-[calc(12px+env(safe-area-inset-bottom))] shadow-[0_-12px_24px_8px_var(--vl-canvas)]"
            >
              Gotowe — zaczynam
            </button>
          </>
        )}

        {/* SERIA */}
        {phase === 'set' && (
          <>
            <div className="flex flex-col gap-1">
              <h1 className="m-0 font-display text-2xl font-bold">{ex.title}</h1>
              <span className="text-sm text-ink-muted">
                Taśma {fmtKg(kg)} · {ex.attachmentLabel}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3" aria-live="polite">
              <div className="card-vl !p-4 !gap-0.5 items-center text-center">
                <span className="text-xs text-ink-muted">Seria</span>
                <span className="font-mono-tabular text-[40px] leading-none font-bold">
                  {setNo}
                  <span className="text-xl text-ink-faint">/{sets}</span>
                </span>
              </div>
              <div className="card-vl !p-4 !gap-0.5 items-center text-center border-brand-line">
                <span className="text-xs text-ink-muted">Powtórzenia</span>
                <span className="font-mono-tabular text-[40px] leading-none font-bold text-brand-strong">{reps}</span>
              </div>
              <div className="card-vl !p-4 !gap-0.5 items-center text-center">
                <span className="text-xs text-ink-muted">Tempo</span>
                <span className="font-mono-tabular text-[22px] sm:text-[28px] leading-[40px] font-bold whitespace-nowrap">{ex.tempo}</span>
              </div>
            </div>

            {vizBlock('h-[38vh] min-h-[260px]')}

            <details className="card-vl !gap-2">
              <summary className="eyebrow-vl cursor-pointer list-none">Wskazówki techniczne</summary>
              <ul className="m-0 pl-5 flex flex-col gap-1 text-[15px] text-ink-secondary">
                {ex.executionCues.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <p className="m-0 text-sm text-ink-muted">Oddech: {ex.breathingCue}</p>
            </details>

            <button
              type="button"
              onClick={handleSetDone}
              className="btn-vl-primary !h-16 !text-lg justify-center sticky bottom-[calc(12px+env(safe-area-inset-bottom))] shadow-[0_-12px_24px_8px_var(--vl-canvas)]"
            >
              <Check className="w-6 h-6" />
              {lastSetOfExercise ? 'Ostatnia seria zrobiona' : 'Seria zrobiona'}
            </button>
          </>
        )}

        {/* PRZERWA */}
        {phase === 'rest' && (
          <div className="flex-1 flex flex-col items-center justify-center gap-6 py-6 text-center">
            <span className="eyebrow-vl">{restLeft > 0 ? 'Przerwa · ruszyła automatycznie' : 'Przerwa zakończona'}</span>
            <div
              role="timer"
              aria-label={restLeft > 0 ? `Pozostało ${restLeft} sekund przerwy` : 'Przerwa zakończona'}
              className="relative w-56 h-56 rounded-full grid place-items-center"
              style={{
                background: `conic-gradient(var(--vl-brand) ${restTotal ? (restLeft / restTotal) * 360 : 0}deg, var(--vl-line) 0)`,
              }}
            >
              <div className="absolute inset-3 rounded-full bg-canvas" />
              <span className={`relative font-mono-tabular text-6xl font-bold ${restLeft === 0 ? 'text-brand-strong' : ''}`}>
                {Math.floor(restLeft / 60)}:{String(restLeft % 60).padStart(2, '0')}
              </span>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setRestLeft((s) => Math.max(0, s - 15));
                }}
                className="btn-vl !h-12 !px-5"
              >
                −15 s
              </button>
              <button
                type="button"
                onClick={() => {
                  signalled.current = false;
                  setRestLeft((s) => s + 15);
                  setRestTotal((t) => Math.max(t, restLeft + 15));
                }}
                className="btn-vl !h-12 !px-5"
              >
                +15 s
              </button>
            </div>
            <p className="m-0 max-w-sm text-sm text-ink-muted">
              {restingBeforeNextExercise && next
                ? `Następne ćwiczenie: ${next.title}. Po przerwie usłyszysz sygnał.`
                : `Następna seria: ${setNo + 1} z ${sets}. Po przerwie usłyszysz sygnał.`}{' '}
              Przejdź dalej, kiedy będziesz gotowy.
            </p>
            {saveError && <p role="alert" className="m-0 text-sm text-red-400">{saveError}</p>}
            <button type="button" onClick={afterRest} className="btn-vl-primary !h-14 !text-base w-full justify-center">
              {restingBeforeNextExercise && next ? `Dalej: ${next.title}` : `Seria ${setNo + 1}`}
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* KONIEC */}
        {phase === 'done' && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col items-center gap-3 pt-6 text-center">
              <span className="w-16 h-16 rounded-full bg-brand text-on-brand grid place-items-center">
                <Check className="w-8 h-8" />
              </span>
              <h1 className="m-0 font-display text-[28px] font-bold">
                {done.length === exercises.length ? 'Sesja ukończona' : 'Sesja przerwana'}
              </h1>
              <p className="m-0 text-sm text-ink-muted">
                Zapisane ćwiczenia: {done.length} z {exercises.length}
              </p>
            </div>
            {saveError && <p role="alert" className="m-0 text-sm text-red-400">{saveError}</p>}
            {done.length > 0 && (
              <ul className="card-vl !p-0 !gap-0 m-0 list-none divide-y divide-line">
                {done.map((d) => (
                  <li key={d.exercise.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <span className="text-[15px] font-semibold">{d.exercise.title}</span>
                    <span className="shrink-0 font-mono-tabular text-sm text-ink-muted">
                      {d.sets}×{d.reps} · {fmtKg(d.kg)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" onClick={onClose} className="btn-vl-primary !h-14 !text-base justify-center">
              Zamknij
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
