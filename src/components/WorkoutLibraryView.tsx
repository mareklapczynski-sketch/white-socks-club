import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarPlus,
  Copy,
  Download,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  computeZoneFromFtpPct,
  recalculateWorkoutMetrics,
  WORKOUT_CATEGORY_LABELS,
} from '../data/trainerWorkouts';
import { TrainerWorkout, WorkoutCategory, WorkoutInterval } from '../types/training';
import { MAX_WORKOUT_INTERVALS } from '../services/firestoreStore';
import { downloadWorkoutFit, downloadWorkoutZwo } from '../utils/exporters';
import { ZoneProfile } from './charts/ZoneProfile';
import { WorkoutChart } from './WorkoutChart';

interface WorkoutLibraryViewProps {
  workouts: TrainerWorkout[];
  ftpWatts: number;
  onSaveWorkout: (workout: TrainerWorkout, isNew: boolean) => Promise<void>;
  onDeleteWorkout: (workoutId: string) => Promise<void>;
  onScheduleWorkout: (workout: TrainerWorkout, date: string) => Promise<void>;
  /** Wysyła trening do kalendarza Intervals.icu na wybrany dzień. */
  onSendToIntervals: (workout: TrainerWorkout, date: string) => Promise<void>;
}

const CATEGORIES: Array<{ id: 'all' | WorkoutCategory; label: string }> = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'endurance', label: 'Z2 Baza' },
  { id: 'tempo', label: 'Tempo Z3' },
  { id: 'sweetspot', label: 'Sweet Spot' },
  { id: 'threshold', label: 'Próg FTP' },
  { id: 'vo2max', label: 'VO2max' },
  { id: 'anaerobic', label: 'Beztlen / 30-30' },
  { id: 'recovery', label: 'Regeneracja' },
  { id: 'test', label: 'Testy FTP' },
];

const CATEGORY_CHIP: Record<WorkoutCategory, string> = {
  recovery: 'bg-slate-100 text-slate-700',
  endurance: 'bg-blue-50 text-blue-700',
  tempo: 'bg-green-50 text-green-700',
  sweetspot: 'bg-amber-50 text-amber-800',
  threshold: 'bg-orange-50 text-orange-800',
  vo2max: 'bg-red-50 text-red-700',
  anaerobic: 'bg-purple-50 text-purple-700',
  test: 'bg-teal-50 text-teal-800',
};

function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function hm(min: number) {
  return `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`;
}

function segDuration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${m} min`;
}

const fmtIf = (v: number) => v.toFixed(2).replace('.', ',');

const inputCls =
  'h-10 px-3 rounded-[10px] border border-line-strong bg-surface text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand';

export const WorkoutLibraryView: React.FC<WorkoutLibraryViewProps> = ({
  workouts,
  ftpWatts,
  onSaveWorkout,
  onDeleteWorkout,
  onScheduleWorkout,
  onSendToIntervals,
}) => {
  const [filterCat, setFilterCat] = useState<'all' | WorkoutCategory>('all');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<TrainerWorkout | null>(null);
  const [isNewMode, setIsNewMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(todayLocal);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workouts.filter((w) => {
      if (filterCat !== 'all' && w.category !== filterCat) return false;
      if (q && !w.title.toLowerCase().includes(q) && !w.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [workouts, filterCat, search]);

  const activeWorkout = editing || (openId ? workouts.find((w) => w.id === openId) || null : null);

  const goBack = () => {
    setEditing(null);
    setIsNewMode(false);
    setOpenId(null);
    window.scrollTo({ top: 0 });
  };

  const openWorkout = (id: string) => {
    setEditing(null);
    setIsNewMode(false);
    setOpenId(id);
    window.scrollTo({ top: 0 });
  };

  const startEdit = (w: TrainerWorkout) => {
    setEditing({
      ...w,
      intervals: w.intervals.map((seg) => ({ ...seg })),
    });
    setIsNewMode(false);
  };

  const startCreateNew = () => {
    const baseIntervals: WorkoutInterval[] = [
      { id: 'n1', label: 'Rozgrzewka', durationSec: 600, powerPctFtp: 58, cadenceRpm: 90, zone: 2 },
      { id: 'n2', label: 'Blok główny 1', durationSec: 480, powerPctFtp: 92, cadenceRpm: 90, zone: 4 },
      { id: 'n3', label: 'Przerwa', durationSec: 240, powerPctFtp: 55, cadenceRpm: 85, zone: 1 },
      { id: 'n4', label: 'Blok główny 2', durationSec: 480, powerPctFtp: 94, cadenceRpm: 90, zone: 4 },
      { id: 'n5', label: 'Schłodzenie', durationSec: 300, powerPctFtp: 50, cadenceRpm: 85, zone: 1 },
    ];
    const metrics = recalculateWorkoutMetrics(baseIntervals);
    setEditing({
      id: `custom_${Date.now()}`,
      ownerId: '',
      title: 'Nowa jednostka na trenażer',
      category: 'sweetspot',
      description: 'Własny trening na trenażer smart z kontrolą mocy ERG.',
      intervals: baseIntervals,
      isCustom: true,
      ...metrics,
    });
    setIsNewMode(true);
    window.scrollTo({ top: 0 });
  };

  const duplicateWorkout = (w: TrainerWorkout) => {
    setEditing({
      ...w,
      id: `custom_${Date.now()}`,
      title: `${w.title} (Kopia)`,
      isCustom: true,
      intervals: w.intervals.map((seg, i) => ({ ...seg, id: `${seg.id}_c${i}` })),
    });
    setIsNewMode(true);
  };

  const updateEditingInterval = (idx: number, patch: Partial<WorkoutInterval>) => {
    if (!editing) return;
    const nextIntervals = editing.intervals.map((seg, i) => {
      if (i !== idx) return seg;
      const updated = { ...seg, ...patch };
      updated.zone = computeZoneFromFtpPct(updated.powerPctFtp);
      return updated;
    });
    const metrics = recalculateWorkoutMetrics(nextIntervals);
    setEditing({ ...editing, intervals: nextIntervals, ...metrics });
  };

  const addIntervalRow = () => {
    if (!editing || editing.intervals.length >= MAX_WORKOUT_INTERVALS) return;
    const nextIntervals = [
      ...editing.intervals,
      {
        id: `seg_${Date.now()}`,
        label: `Interwał #${editing.intervals.length + 1}`,
        durationSec: 300,
        powerPctFtp: 88,
        cadenceRpm: 90,
        zone: computeZoneFromFtpPct(88),
      },
    ];
    const metrics = recalculateWorkoutMetrics(nextIntervals);
    setEditing({ ...editing, intervals: nextIntervals, ...metrics });
  };

  const removeIntervalRow = (idx: number) => {
    if (!editing || editing.intervals.length <= 1) return;
    const nextIntervals = editing.intervals.filter((_, i) => i !== idx);
    const metrics = recalculateWorkoutMetrics(nextIntervals);
    setEditing({ ...editing, intervals: nextIntervals, ...metrics });
  };

  const handleSave = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await onSaveWorkout(editing, isNewMode);
      setOpenId(editing.id);
      setEditing(null);
      setIsNewMode(false);
    } finally {
      setSaving(false);
    }
  };

  /* =================== SZCZEGÓŁY / EDYTOR =================== */
  if (activeWorkout) {
    const w = activeWorkout;
    const avgW = Math.round(
      (w.intervals.reduce((a, s) => a + s.powerPctFtp * s.durationSec, 0) /
        Math.max(1, w.intervals.reduce((a, s) => a + s.durationSec, 0)) /
        100) *
        ftpWatts
    );
    const isEditing = Boolean(editing);

    return (
      <div className="flex flex-col gap-5 lg:gap-6 pb-24 lg:pb-0">
        <button
          type="button"
          onClick={goBack}
          className="self-start inline-flex items-center gap-1.5 h-9 text-sm font-semibold text-ink-muted hover:text-ink cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Treningi
        </button>

        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center h-6 px-2.5 rounded-full text-xs font-semibold ${CATEGORY_CHIP[w.category]}`}>
                {WORKOUT_CATEGORY_LABELS[w.category]}
              </span>
              <span className="text-xs text-ink-faint">{w.isCustom ? 'Własny trening' : 'Baza WSC'}</span>
              {isEditing && (
                <span className="inline-flex items-center h-6 px-2.5 rounded-full bg-brand-soft text-brand-strong text-xs font-semibold">
                  {isNewMode ? 'Nowy — niezapisany' : 'Edycja'}
                </span>
              )}
            </div>
            {isEditing ? (
              <input
                type="text"
                value={w.title}
                onChange={(e) => setEditing({ ...w, title: e.target.value })}
                aria-label="Nazwa treningu"
                className={`${inputCls} !h-12 font-display !text-xl font-bold w-full sm:w-[480px]`}
              />
            ) : (
              <h1 className="m-0 font-display text-[24px] lg:text-[32px] font-bold tracking-[-0.02em]">{w.title}</h1>
            )}
          </div>

          {!isEditing && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => startEdit(w)} className="btn-vl">
                <Pencil className="w-4 h-4" />
                Edytuj
              </button>
              <button type="button" onClick={() => duplicateWorkout(w)} className="btn-vl">
                <Copy className="w-4 h-4" />
                Klonuj
              </button>
              <button
                type="button"
                onClick={() => downloadWorkoutFit(w, ftpWatts)}
                title="Pobierz plik .fit na licznik (Garmin, Wahoo, Hammerhead)"
                className="btn-vl"
              >
                <Download className="w-4 h-4" />
                .FIT
              </button>
              <button
                type="button"
                onClick={() => downloadWorkoutZwo(w)}
                title="Pobierz plik .zwo do Zwifta"
                className="btn-vl"
              >
                <Download className="w-4 h-4" />
                .ZWO
              </button>
              {w.isCustom && (
                <button
                  type="button"
                  onClick={() => onDeleteWorkout(w.id)}
                  aria-label="Usuń własny trening"
                  title="Usuń własny trening"
                  className="btn-vl !px-0 w-10 justify-center text-red-700"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </header>

        {/* Metryki */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Czas', value: `${hm(w.durationMin)} h` },
            { label: 'TSS', value: String(w.tss) },
            { label: 'IF', value: fmtIf(w.intensityFactor) },
            { label: 'Śr. moc', value: `${avgW} W` },
          ].map((m) => (
            <div key={m.label} className="card-vl !p-4 !gap-1">
              <span className="text-xs text-ink-muted">{m.label}</span>
              <span className="font-mono-tabular text-2xl font-bold">{m.value}</span>
            </div>
          ))}
        </div>

        {/* Profil */}
        <section className="card-vl" aria-labelledby="wk-profile">
          <div className="flex items-center justify-between gap-3">
            <h2 id="wk-profile" className="eyebrow-vl m-0">Profil treningu</h2>
            <span className="font-mono-tabular text-xs text-ink-muted">FTP {ftpWatts} W</span>
          </div>
          <WorkoutChart intervals={w.intervals} ftpWatts={ftpWatts} height={180} />
          {isEditing ? (
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-muted">
              Opis i wskazówki ERG
              <textarea
                rows={2}
                value={w.description}
                onChange={(e) => setEditing({ ...w, description: e.target.value })}
                className="px-3 py-2 rounded-[10px] border border-line-strong bg-surface text-sm font-normal text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
              />
            </label>
          ) : (
            w.description && <p className="m-0 text-sm text-ink-muted leading-relaxed">{w.description}</p>
          )}
          {isEditing && (
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-muted sm:max-w-xs">
              Kategoria
              <select
                value={w.category}
                onChange={(e) => setEditing({ ...w, category: e.target.value as WorkoutCategory })}
                className={`${inputCls} font-normal`}
              >
                {Object.entries(WORKOUT_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </section>

        {/* Interwały */}
        <section className="card-vl" aria-labelledby="wk-intervals">
          <div className="flex items-center justify-between gap-3">
            <h2 id="wk-intervals" className="eyebrow-vl m-0">
              Interwały · {w.intervals.length}
            </h2>
            {isEditing && (
              <button type="button" onClick={addIntervalRow} disabled={w.intervals.length >= MAX_WORKOUT_INTERVALS} className="btn-vl">
                <Plus className="w-4 h-4" />
                Interwał
              </button>
            )}
          </div>

          {isEditing ? (
            <div className="flex flex-col gap-2">
              <div className="hidden sm:grid grid-cols-[1fr_96px_88px_88px_80px_40px] gap-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
                <span>Nazwa</span>
                <span>Czas (s)</span>
                <span>% FTP</span>
                <span>Kadencja</span>
                <span className="text-right">Moc</span>
                <span />
              </div>
              {w.intervals.map((seg, idx) => (
                <div
                  key={seg.id + '_' + idx}
                  className="grid grid-cols-[1fr_1fr_1fr_40px] sm:grid-cols-[1fr_96px_88px_88px_80px_40px] gap-2 items-center p-2 rounded-xl bg-surface-subtle border border-line"
                >
                  <div className="col-span-4 sm:col-span-1 flex items-center gap-2 min-w-0">
                    <span className={`w-1.5 self-stretch rounded-full bg-zone-${Math.min(7, Math.max(1, seg.zone))}`} aria-hidden="true" />
                    <input
                      type="text"
                      value={seg.label}
                      onChange={(e) => updateEditingInterval(idx, { label: e.target.value })}
                      aria-label={`Nazwa interwału ${idx + 1}`}
                      className={`${inputCls} w-full min-w-0`}
                    />
                  </div>
                  <input
                    type="number"
                    min={10}
                    max={7200}
                    step={10}
                    value={seg.durationSec}
                    onChange={(e) => updateEditingInterval(idx, { durationSec: Number(e.target.value) || 60 })}
                    aria-label={`Czas interwału ${idx + 1} w sekundach`}
                    className={`${inputCls} w-full font-mono-tabular`}
                  />
                  <input
                    type="number"
                    min={35}
                    max={220}
                    value={seg.powerPctFtp}
                    onChange={(e) => updateEditingInterval(idx, { powerPctFtp: Number(e.target.value) || 60 })}
                    aria-label={`Moc interwału ${idx + 1} w procentach FTP`}
                    className={`${inputCls} w-full font-mono-tabular`}
                  />
                  <input
                    type="number"
                    min={45}
                    max={130}
                    value={seg.cadenceRpm ?? 90}
                    onChange={(e) => updateEditingInterval(idx, { cadenceRpm: Number(e.target.value) || 90 })}
                    aria-label={`Kadencja interwału ${idx + 1}`}
                    className={`${inputCls} w-full font-mono-tabular hidden sm:block`}
                  />
                  <span className="hidden sm:block text-right font-mono-tabular text-sm font-semibold text-brand-strong">
                    {Math.round((ftpWatts * seg.powerPctFtp) / 100)} W
                  </span>
                  <button
                    type="button"
                    onClick={() => removeIntervalRow(idx)}
                    disabled={w.intervals.length <= 1}
                    aria-label={`Usuń interwał ${idx + 1}`}
                    className="w-10 h-10 rounded-[10px] flex items-center justify-center text-ink-faint hover:text-red-700 hover:bg-red-50 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-ink-faint">
                    <th className="py-2 px-1 font-semibold">Odcinek</th>
                    <th className="py-2 px-1 font-semibold text-right">Czas</th>
                    <th className="py-2 px-1 font-semibold text-right">% FTP</th>
                    <th className="py-2 px-1 font-semibold text-right">Moc</th>
                    <th className="py-2 px-1 font-semibold text-right hidden sm:table-cell">Kadencja</th>
                  </tr>
                </thead>
                <tbody className="font-mono-tabular">
                  {w.intervals.map((seg, i) => (
                    <tr key={seg.id + '_' + i} className="border-t border-line">
                      <td className="py-2.5 px-1 font-sans font-medium">
                        <span className="inline-flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-sm shrink-0 bg-zone-${Math.min(7, Math.max(1, seg.zone))}`} aria-hidden="true" />
                          {seg.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-1 text-right text-ink-muted">{segDuration(seg.durationSec)}</td>
                      <td className="py-2.5 px-1 text-right">{seg.powerPctFtp}%</td>
                      <td className="py-2.5 px-1 text-right font-semibold text-brand-strong">
                        {Math.round((ftpWatts * seg.powerPctFtp) / 100)} W
                      </td>
                      <td className="py-2.5 px-1 text-right text-ink-muted hidden sm:table-cell">{seg.cadenceRpm ?? 90} rpm</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Pasek akcji: zapis lub dodanie do kalendarza — na telefonie przyklejony do dołu */}
        <div className="fixed lg:static inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] lg:bottom-auto z-20 bg-surface lg:bg-transparent border-t border-line lg:border-0 px-4 py-3 lg:p-0">
          {isEditing ? (
            <div className="flex gap-2 lg:justify-end">
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setIsNewMode(false);
                }}
                className="btn-vl flex-1 lg:flex-none justify-center !h-12 lg:!h-10"
              >
                Anuluj
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || !w.title.trim()}
                className="btn-vl-primary flex-1 lg:flex-none justify-center !h-12 lg:!h-10"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Zapisuję…' : isNewMode ? 'Zapisz trening' : 'Zapisz zmiany'}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              <label htmlFor="schedule-date" className="sr-only lg:not-sr-only text-sm font-semibold text-ink-muted">
                Zaplanuj na
              </label>
              <input
                id="schedule-date"
                type="date"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
                className={`${inputCls} !h-12 lg:!h-10 font-mono-tabular`}
              />
              <button
                type="button"
                onClick={() => onScheduleWorkout(w, scheduleDate)}
                disabled={!scheduleDate}
                className="btn-vl-primary flex-1 lg:flex-none justify-center !h-12 lg:!h-10"
              >
                <CalendarPlus className="w-4 h-4" />
                <span>
                  Dodaj<span className="hidden sm:inline"> do kalendarza</span>
                </span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  setSending(true);
                  try {
                    await onSendToIntervals(w, scheduleDate);
                  } finally {
                    setSending(false);
                  }
                }}
                disabled={!scheduleDate || sending}
                className="btn-vl w-full lg:w-auto justify-center !h-12 lg:!h-10"
              >
                <UploadCloud className="w-4 h-4" />
                {sending ? 'Wysyłam…' : 'Wyślij do Intervals.icu'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* =================== LISTA =================== */
  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="sr-only lg:not-sr-only m-0 font-display text-[32px] font-bold tracking-[-0.02em]">Treningi</h1>
          <span className="text-sm text-ink-muted">
            {workouts.length} treningów na trenażer · moc liczona z FTP {ftpWatts} W
          </span>
        </div>
        <button type="button" onClick={startCreateNew} className="btn-vl-primary">
          <Plus className="w-4 h-4" strokeWidth={2.4} />
          Nowy trening
        </button>
      </header>

      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <label className="relative w-full lg:w-72 shrink-0">
          <span className="sr-only">Szukaj treningu</span>
          <Search className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Szukaj treningu…"
            className={`${inputCls} w-full pl-9`}
          />
        </label>
        <div role="group" aria-label="Kategoria" className="flex gap-2 overflow-x-auto -mx-4 px-4 lg:mx-0 lg:px-0 pb-1 lg:pb-0 lg:flex-wrap">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilterCat(cat.id)}
              aria-pressed={filterCat === cat.id}
              className={`shrink-0 h-9 px-3.5 rounded-full text-[13px] font-semibold border cursor-pointer transition-colors ${
                filterCat === cat.id
                  ? 'bg-ink text-surface border-ink'
                  : 'bg-surface text-ink-secondary border-line-strong hover:border-ink-faint'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card-vl items-center text-center py-12">
          <Search className="w-8 h-8 text-ink-faint" aria-hidden="true" />
          <p className="m-0 font-semibold">Brak treningów dla tych filtrów</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFilterCat('all');
            }}
            className="btn-vl"
          >
            Wyczyść filtry
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => openWorkout(w.id)}
              className="card-vl !gap-3 text-left cursor-pointer hover:border-line-strong hover:shadow-md transition-shadow"
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex items-center h-6 px-2.5 rounded-full text-xs font-semibold ${CATEGORY_CHIP[w.category]}`}>
                  {WORKOUT_CATEGORY_LABELS[w.category]}
                </span>
                {w.isCustom && <span className="text-xs font-semibold text-ink-faint">Własny</span>}
              </div>
              <h3 className="m-0 text-base font-bold leading-snug">{w.title}</h3>
              <ZoneProfile intervals={w.intervals} height={56} />
              <span className="font-mono-tabular text-[13px] text-ink-secondary">
                {hm(w.durationMin)} h · TSS {w.tss} · IF {fmtIf(w.intensityFactor)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
