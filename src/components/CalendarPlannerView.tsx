import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Dumbbell,
  Edit3,
  MoveHorizontal,
  Plus,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useDayDrag } from '../hooks/useDayDrag';
import { MergedRide, RideSource, SOURCE_LABELS, sportLabel } from '../services/sources';
import { ZoneProfile } from './charts/ZoneProfile';
import { GoogleCalendarEventSummary } from '../services/googleCalendar';
import { getPlanDay } from '../data/studio260Plan';
import {
  CalendarWorkoutEvent,
  IntervalsActivity,
  IntervalsEventItem,
  TrainerWorkout,
  TrexSessionLog,
} from '../types/training';
import { LibraryExerciseList } from './LibraryExerciseList';
import { WorkoutChart } from './WorkoutChart';
import { StrengthSessionGuide } from './StrengthSessionGuide';
import { downloadWorkoutFit, downloadWorkoutZwo, exportEventsToIcs, triggerFileDownload } from '../utils/exporters';

interface CalendarPlannerViewProps {
  events: CalendarWorkoutEvent[];
  workouts: TrainerWorkout[];
  googleEvents: GoogleCalendarEventSummary[];
  googleConnected: boolean;
  intervalsConfigured: boolean;
  syncingGoogle: boolean;
  syncingIntervals: boolean;
  onUpdateStatus: (eventId: string, status: 'planned' | 'completed' | 'skipped') => Promise<void>;
  onUpdateEvent: (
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
  ) => Promise<void>;
  onDeleteEvent: (ev: CalendarWorkoutEvent) => void;
  onCreateEvent: (ev: Omit<CalendarWorkoutEvent, 'id' | 'ownerId'>) => Promise<void>;
  onRequestGoogleSync: (eventsToSync: CalendarWorkoutEvent[]) => void;
  onRequestGoogleFetch: () => Promise<void>;
  onPushToIntervals: (eventsToSync: CalendarWorkoutEvent[]) => Promise<void>;
  ftpWatts: number;
  onPullFromIntervals: () => Promise<void>;
  pullingIntervals: boolean;
  lastIntervalsSync: string | null;
  /** Wykonane jazdy z Intervals.icu i Stravy, już scalone wg priorytetu źródeł. */
  rides?: MergedRide[];
  markDuplicates?: boolean;
  onChooseRideSource?: (rideKey: string, source: RideSource) => void;
  intervalsEvents?: IntervalsEventItem[];
  /** Dziennik ćwiczeń z modułu TREX – wykonane sesje pokazujemy w kalendarzu. */
  trexLogs?: TrexSessionLog[];
  /** Planer siłowy (okno „Trening siłowy”); `close` zamyka okno. */
  renderStrengthPlanner?: (close: () => void) => React.ReactNode;
}

function formatDuration(sec?: number): string {
  if (!sec) return '';
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m}m`;
}

const DAY_HEADERS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];

/* ---------- daty (czas lokalny) ---------- */

function isoLocal(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function parseIso(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function addDays(iso: string, n: number) {
  const d = parseIso(iso);
  d.setDate(d.getDate() + n);
  return isoLocal(d);
}
function mondayOf(iso: string) {
  const d = parseIso(iso);
  return addDays(iso, -((d.getDay() + 6) % 7));
}
function getMonthGrid(year: number, monthIndex: number): string[] {
  const first = isoLocal(new Date(year, monthIndex, 1));
  const start = mondayOf(first);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

const MONTH_NOM = [
  'Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec',
  'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień',
];
const MONTH_GEN = [
  'stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
  'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia',
];
const WEEKDAY_LONG = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];

function hm(min: number) {
  return `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`;
}

type ExternalItem = {
  key: string;
  label: string;
  meta: string;
  kind: 'done' | 'planned';
  ride?: MergedRide;
  /** Opis źródła, gdy pozycja nie pochodzi z jazd (np. dziennik TREX). */
  sourceLabel?: string;
};

const SOURCE_DOT: Record<RideSource, string> = {
  intervals: 'bg-source-intervals',
  strava: 'bg-source-strava',
  wahoo: 'bg-source-wahoo',
  hammerhead: 'bg-source-hammerhead',
};

function eventTileClass(ev: CalendarWorkoutEvent, todayIso: string) {
  let cls = 'bg-orange-50 border-orange-200 text-ink';
  if (ev.status === 'completed') cls = 'bg-green-50 border-green-200 text-green-900';
  else if (ev.status === 'skipped') cls = 'bg-surface-subtle border-dashed border-line-strong text-ink-faint line-through';
  else if (ev.type === 'trex') cls = 'bg-sky-50 border-sky-200 text-sky-950';
  if (ev.status === 'planned' && ev.date < todayIso) cls += ' opacity-60';
  return cls;
}

export const CalendarPlannerView: React.FC<CalendarPlannerViewProps> = ({
  events,
  workouts,
  intervalsConfigured,
  syncingIntervals,
  onUpdateStatus,
  onUpdateEvent,
  onDeleteEvent,
  onCreateEvent,
  onPushToIntervals,
  ftpWatts,
  onPullFromIntervals,
  pullingIntervals,
  lastIntervalsSync,
  rides = [],
  markDuplicates = true,
  onChooseRideSource,
  intervalsEvents = [],
  trexLogs = [],
  renderStrengthPlanner,
}) => {
  const [strengthOpen, setStrengthOpen] = useState(false);
  const todayIso = isoLocal(new Date());
  const [view, setView] = useState<'week' | 'month'>('week');
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [moveTarget, setMoveTarget] = useState<CalendarWorkoutEvent | null>(null);
  const [moveDate, setMoveDate] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<CalendarWorkoutEvent | null>(null);
  const [editDraft, setEditDraft] = useState<{
    date: string;
    title: string;
    durationMin: number;
    targetTss: number;
    workoutId: string;
    notes: string;
  } | null>(null);
  const [addingDate, setAddingDate] = useState<string | null>(null);
  const [newEventForm, setNewEventForm] = useState({
    type: 'cycling' as 'cycling' | 'trex',
    workoutId: workouts[0]?.id ?? '',
    title: workouts[0]?.title ?? 'Trening na trenażerze',
    durationMin: workouts[0]?.durationMin ?? 60,
    targetTss: workouts[0]?.tss ?? 55,
    notes: '',
  });

  // Esc zamyka otwarte okno (edycja, dodawanie, przenoszenie)
  useEffect(() => {
    if (!selectedEvent && !addingDate && !moveTarget && !strengthOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setStrengthOpen(false);
      setSelectedEvent(null);
      setEditDraft(null);
      setAddingDate(null);
      setMoveTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedEvent, addingDate, moveTarget, strengthOpen]);

  const sel = parseIso(selectedDate);
  const year = sel.getFullYear();
  const month = sel.getMonth();
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const weekStart = mondayOf(selectedDate);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const gridDays = useMemo(() => getMonthGrid(year, month), [year, month]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarWorkoutEvent[]>();
    for (const ev of events) {
      const arr = map.get(ev.date) || [];
      arr.push(ev);
      map.set(ev.date, arr);
    }
    return map;
  }, [events]);

  // Wykonane jazdy z Intervals.icu (co faktycznie było) oraz plan z kalendarza Intervals.icu
  const intervalsByDate = useMemo(() => {
    const map = new Map<string, ExternalItem[]>();
    const push = (date: string, item: ExternalItem) => {
      const arr = map.get(date) || [];
      arr.push(item);
      map.set(date, arr);
    };
    const attached = new Set(
      [...eventsByDate.values()].flat().map((ev) => ev.completedActivity?.id).filter(Boolean) as string[]
    );
    for (const ride of rides) {
      // jazda już sparowana z treningiem z kalendarza – pokazuje ją sam trening
      if (ride.all.some((r) => r.source === 'intervals' && attached.has(r.id))) continue;
      const r = ride.primary;
      const load = r.load ? ` · ${r.load} TSS` : '';
      const watts = r.np ? ` · NP ${r.np} W` : '';
      const hr = !r.np && r.avgHr ? ` · ${r.avgHr} bpm` : '';
      // Dla sportów innych niż jazda podajemy rodzaj (np. Koszykówka), bo nazwa bywa ogólna.
      const sport = r.kind === 'ride' ? '' : `${sportLabel(r.sport)} · `;
      push(ride.date, {
        key: `ride_${ride.key}`,
        label: r.name,
        meta: `${sport}${formatDuration(r.movingSec)}${load}${watts}${hr}`,
        kind: 'done',
        ride,
      });
    }
    // Plan z Intervals.icu jest importowany do kalendarza (synchronizacja),
    // więc tu pokazujemy go tylko, jeśli jeszcze nie został pobrany.
    const importedIds = new Set([...eventsByDate.values()].flat().map((ev) => ev.intervalsEventId));
    for (const e of intervalsEvents) {
      if (e.category !== 'WORKOUT' || importedIds.has(String(e.id))) continue;
      const date = e.start_date_local.slice(0, 10);
      if ((eventsByDate.get(date) || []).some((ev) => ev.type === 'cycling')) continue;
      push(date, {
        key: `ev_${e.id}`,
        label: e.name,
        meta: `${formatDuration(e.moving_time)}${e.icu_training_load ? ` · ${e.icu_training_load} TSS` : ''}`,
        kind: 'planned',
      });
    }
    // Sesje z dziennika TREX (moduł Taśmy TREX), o ile ten dzień nie ma już wykonanego treningu siłowego
    const logsByDate = new Map<string, TrexSessionLog[]>();
    for (const log of trexLogs) {
      const date = log.completedDate.slice(0, 10);
      logsByDate.set(date, [...(logsByDate.get(date) || []), log]);
    }
    for (const [date, logs] of logsByDate) {
      if ((eventsByDate.get(date) || []).some((ev) => ev.type === 'trex' && ev.status === 'completed')) continue;
      const names = [...new Set(logs.map((l) => l.exerciseName.replace(/^\d+\.\s*/, '')))];
      push(date, {
        key: `trexlog_${date}`,
        label: `Taśmy TREX · ${names.length} ${names.length === 1 ? 'ćwiczenie' : names.length < 5 ? 'ćwiczenia' : 'ćwiczeń'}`,
        meta: names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : ''),
        kind: 'done',
        sourceLabel: 'dziennik TREX',
      });
    }
    return map;
  }, [rides, intervalsEvents, eventsByDate, trexLogs]);

  // Podsumowanie widocznego okresu
  const periodEvents = useMemo(
    () =>
      view === 'week'
        ? events.filter((e) => e.date >= weekDays[0] && e.date <= weekDays[6])
        : events.filter((e) => e.date.startsWith(monthPrefix)),
    [events, view, weekDays, monthPrefix]
  );
  const periodActive = periodEvents.filter((e) => e.status !== 'skipped');
  const periodDone = periodEvents.filter((e) => e.status === 'completed');
  const periodTssPlanned = periodActive.reduce((a, e) => a + e.targetTss, 0);
  const periodTssDone = periodDone.reduce((a, e) => a + e.targetTss, 0);

  const rangeLabel =
    view === 'month'
      ? `${MONTH_NOM[month]} ${year}`
      : (() => {
          const a = parseIso(weekDays[0]);
          const b = parseIso(weekDays[6]);
          return a.getMonth() === b.getMonth()
            ? `${a.getDate()}–${b.getDate()} ${MONTH_GEN[b.getMonth()]} ${b.getFullYear()}`
            : `${a.getDate()} ${MONTH_GEN[a.getMonth()].slice(0, 3)}. – ${b.getDate()} ${MONTH_GEN[b.getMonth()].slice(0, 3)}. ${b.getFullYear()}`;
        })();

  const weekEmpty =
    weekDays.every((d) => !(eventsByDate.get(d)?.length) && !(intervalsByDate.get(d)?.length));
  const weekRangeShort = (() => {
    const a = parseIso(weekDays[0]);
    const b = parseIso(weekDays[6]);
    return a.getMonth() === b.getMonth()
      ? `${a.getDate()}–${b.getDate()} ${MONTH_GEN[b.getMonth()]}`
      : `${a.getDate()} ${MONTH_GEN[a.getMonth()]} – ${b.getDate()} ${MONTH_GEN[b.getMonth()]}`;
  })();
  const emptyWeekNote = (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-line-strong bg-surface-subtle px-4 py-3">
      <div className="flex-1 min-w-[180px] flex flex-col">
        <span className="text-sm font-bold">Pusty tydzień</span>
        <span className="text-[13px] text-ink-muted">Nic nie zaplanowano na {weekRangeShort}.</span>
      </div>
      <button type="button" className="btn-vl" onClick={() => setAddingDate(selectedDate)}>
        <Plus className="w-4 h-4" />
        Dodaj trening
      </button>
    </div>
  );

  const shiftWeek = (n: number) => setSelectedDate((d) => addDays(d, 7 * n));
  const shiftMonth = (n: number) => {
    const target = new Date(year, month + n, 1);
    setSelectedDate(
      target.getFullYear() === parseIso(todayIso).getFullYear() && target.getMonth() === parseIso(todayIso).getMonth()
        ? todayIso
        : isoLocal(target)
    );
  };
  const shift = (n: number) => (view === 'week' ? shiftWeek(n) : shiftMonth(n));

  const moveEvent = async (ev: CalendarWorkoutEvent, date: string) => {
    if (ev.date === date || ev.source === 'intervals') return;
    await onUpdateEvent(ev.id, {
      date,
      title: ev.title,
      category: ev.category,
      durationMin: ev.durationMin,
      targetTss: ev.targetTss,
      workoutId: ev.workoutId,
      notes: ev.notes,
    });
    setSelectedDate(date);
  };

  const { drag, handlePointerDown, shouldSuppressClick } = useDayDrag<CalendarWorkoutEvent>((ev, date) => {
    void moveEvent(ev, date);
  });

  const dragProps = (ev: CalendarWorkoutEvent) =>
    ev.source === 'intervals'
      ? {}
      : {
          onPointerDown: handlePointerDown(ev),
          style: { touchAction: 'pan-y' as const },
        };

  const openEditEvent = (ev: CalendarWorkoutEvent) => {
    if (shouldSuppressClick()) return;
    setSelectedEvent(ev);
    setEditDraft({
      date: ev.date,
      title: ev.title,
      durationMin: ev.durationMin,
      targetTss: ev.targetTss,
      workoutId: ev.workoutId || '',
      notes: ev.notes || '',
    });
  };

  const handleSaveEdit = async () => {
    if (!selectedEvent || !editDraft) return;
    await onUpdateEvent(selectedEvent.id, {
      date: editDraft.date,
      title: editDraft.title,
      category: selectedEvent.category,
      durationMin: editDraft.durationMin,
      targetTss: editDraft.targetTss,
      workoutId: editDraft.workoutId || undefined,
      notes: editDraft.notes,
    });
    setSelectedEvent(null);
    setEditDraft(null);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingDate) return;
    const matched = workouts.find((w) => w.id === newEventForm.workoutId);
    await onCreateEvent({
      date: addingDate,
      title: newEventForm.title,
      type: newEventForm.type,
      category: newEventForm.type === 'trex' ? 'trex' : matched?.category || 'endurance',
      workoutId: newEventForm.type === 'cycling' ? newEventForm.workoutId : undefined,
      durationMin: newEventForm.durationMin,
      targetTss: newEventForm.targetTss,
      status: 'planned',
      notes: newEventForm.notes,
    });
    setAddingDate(null);
  };

  const upcomingEvents = useMemo(
    () => events.filter((e) => e.date >= todayIso && e.status === 'planned').slice(0, 30),
    [events, todayIso]
  );

  const dayEvents = eventsByDate.get(selectedDate) || [];
  const dayExternal = intervalsByDate.get(selectedDate) || [];

  /* ---------- kafelki ---------- */

  const renderTile = (ev: CalendarWorkoutEvent, compact = false) => (
    <button
      key={ev.id}
      type="button"
      onClick={() => {
        if (shouldSuppressClick()) return;
        setSelectedDate(ev.date);
        if (!compact) openEditEvent(ev);
      }}
      {...dragProps(ev)}
      title={ev.source === 'intervals' ? `${ev.title} — zmieniaj w Intervals.icu` : `${ev.title} — przeciągnij, aby przenieść`}
      className={`w-full text-left rounded-lg border px-2 py-1.5 text-xs font-semibold select-none ${
        ev.source === 'intervals' ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
      } ${eventTileClass(ev, todayIso)} ${drag?.item.id === ev.id ? 'opacity-40' : ''}`}
    >
      <span className={compact ? 'block truncate' : 'line-clamp-2 break-words'}>{ev.title}</span>
      {!compact && (
        <span className="mt-0.5 flex items-center justify-between gap-1 font-mono-tabular text-[11px] font-medium opacity-80">
          <span>
            {hm(ev.durationMin)}
            {ev.type === 'cycling' && ev.targetTss > 0 ? ` · ${ev.targetTss}` : ''}
          </span>
          {ev.source === 'intervals' && (
            <span className="w-2 h-2 rounded-full bg-source-intervals shrink-0" aria-label="Intervals.icu" />
          )}
        </span>
      )}
    </button>
  );

  const renderExternal = (item: ExternalItem, compact = false) => {
    const src = item.ride?.primary.source;
    const multi = markDuplicates && (item.ride?.all.length ?? 0) > 1;
    return (
      <div
        key={item.key}
        title={`${item.kind === 'done' ? `Wykonane (${src ? SOURCE_LABELS[src] : item.sourceLabel ?? 'Intervals.icu'})` : 'Plan w Intervals.icu'}: ${item.label} ${item.meta}${
          multi ? ` · wykryto w ${item.ride!.all.length} źródłach` : ''
        }`}
        className={`rounded-lg border px-2 py-1.5 text-xs font-semibold ${
          item.kind === 'done' ? 'bg-green-50 border-green-300 text-green-900' : 'bg-violet-50 border-violet-200 text-violet-900'
        }`}
      >
        <span className={compact ? 'block truncate' : 'line-clamp-2 break-words'}>
          {item.kind === 'done' ? '✓ ' : ''}
          {item.label}
        </span>
        {!compact && <span className="block font-mono-tabular text-[11px] font-medium opacity-85 truncate">{item.meta}</span>}
        {!compact && src && (
          <span className="mt-1 flex flex-wrap items-center gap-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-surface px-1.5 py-0.5 text-[10px] font-bold text-ink-secondary">
              <span className={`w-1.5 h-1.5 rounded-full ${SOURCE_DOT[src]}`} aria-hidden="true" />
              {SOURCE_LABELS[src]}
            </span>
            {multi && (
              <span className="inline-flex rounded-full bg-surface px-1.5 py-0.5 text-[10px] font-bold text-ink-muted">
                {item.ride!.all.length} źródła
              </span>
            )}
          </span>
        )}
      </div>
    );
  };

  const dayNumBadge = (iso: string) => {
    const d = parseIso(iso);
    const isToday = iso === todayIso;
    return (
      <span
        className={`inline-flex items-center justify-center min-w-7 h-7 px-1.5 rounded-full font-mono-tabular text-sm font-bold ${
          isToday ? 'bg-brand text-on-brand' : 'text-ink'
        }`}
      >
        {d.getDate()}
      </span>
    );
  };

  /* ---------- panel dnia ---------- */

  const dayPanel = (
    <section aria-labelledby="cal-day-title" className="card-vl xl:sticky xl:top-6">
      <div className="flex flex-col gap-1">
        <span className="eyebrow-vl">
          {selectedDate === todayIso ? 'Dziś · ' : ''}
          {WEEKDAY_LONG[sel.getDay()]}, {sel.getDate()} {MONTH_GEN[sel.getMonth()]}
        </span>
        <h2 id="cal-day-title" className="m-0 font-display text-xl font-bold">
          {dayEvents.length + dayExternal.length === 0
            ? 'Dzień wolny'
            : `${dayEvents.length + dayExternal.length} ${dayEvents.length + dayExternal.length === 1 ? 'trening' : 'treningi'}`}
        </h2>
      </div>

      {dayEvents.map((ev) => (
        <article
          key={ev.id}
          {...dragProps(ev)}
          className={`rounded-xl border p-3 flex flex-col gap-2.5 select-none ${eventTileClass(ev, todayIso).replace('opacity-60', '')}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className={`m-0 text-[15px] font-bold leading-snug ${ev.status === 'skipped' ? 'line-through' : ''}`}>
                {ev.title}
              </h3>
              <p className="m-0 mt-0.5 font-mono-tabular text-xs text-ink-muted no-underline">
                {ev.type === 'trex' ? 'TREX · ' : 'Trenażer · '}
                {hm(ev.durationMin)} h{ev.targetTss > 0 ? ` · TSS ${ev.targetTss}` : ''}
              </p>
            </div>
            <span
              className={`shrink-0 inline-flex items-center h-6 px-2.5 rounded-full text-[11px] font-semibold no-underline ${
                ev.status === 'completed'
                  ? 'bg-green-100 text-green-800'
                  : ev.status === 'skipped'
                    ? 'bg-slate-200 text-slate-700'
                    : 'bg-blue-50 text-blue-700'
              }`}
            >
              {ev.status === 'completed' ? 'Wykonany' : ev.status === 'skipped' ? 'Pominięty' : 'Zaplanowany'}
            </span>
          </div>
          {ev.type === 'cycling' && ev.workoutSteps && ev.workoutSteps.length > 0 && (
            <ZoneProfile intervals={ev.workoutSteps} height={56} />
          )}
          {ev.type === 'cycling' && !ev.workoutSteps?.length && ev.workoutId && (() => {
            const w = workouts.find((x) => x.id === ev.workoutId);
            return w ? <ZoneProfile intervals={w.intervals} height={56} /> : null;
          })()}
          {ev.completedActivity && (
            <p className="m-0 text-xs text-green-800 no-underline">
              ✓ {ev.completedActivity.name} · {ev.completedActivity.movingMin} min
              {ev.completedActivity.load ? ` · ${ev.completedActivity.load} TSS` : ''}
            </p>
          )}
          {ev.source === 'intervals' && (
            <p className="m-0 text-[11px] text-ink-muted no-underline">
              <span className="inline-block w-2 h-2 rounded-full bg-source-intervals mr-1.5 align-middle" />
              Z Intervals.icu — datę i treść zmieniaj w Intervals.icu.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {ev.status === 'planned' ? (
              <button
                type="button"
                onClick={() => onUpdateStatus(ev.id, 'completed')}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[10px] bg-brand text-on-brand text-[13px] font-semibold cursor-pointer hover:bg-brand-hover"
              >
                <CheckCircle2 className="w-4 h-4" />
                Ukończony
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onUpdateStatus(ev.id, 'planned')}
                className="inline-flex items-center h-9 px-3 rounded-[10px] border border-line-strong bg-surface text-[13px] font-semibold text-ink cursor-pointer hover:bg-surface-subtle"
              >
                Przywróć plan
              </button>
            )}
            <button
              type="button"
              onClick={() => openEditEvent(ev)}
              className="inline-flex items-center h-9 px-3 rounded-[10px] border border-line-strong bg-surface text-[13px] font-semibold text-ink cursor-pointer hover:bg-surface-subtle"
            >
              Szczegóły
            </button>
            {ev.source !== 'intervals' && (
              <button
                type="button"
                onClick={() => {
                  setMoveTarget(ev);
                  setMoveDate(ev.date);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[10px] border border-line-strong bg-surface text-[13px] font-semibold text-ink cursor-pointer hover:bg-surface-subtle"
              >
                <MoveHorizontal className="w-4 h-4" />
                Przenieś…
              </button>
            )}
          </div>
        </article>
      ))}

      {dayExternal.map((item) => (
        <div key={item.key} className="flex flex-col gap-1">
          {renderExternal(item)}
          {item.kind === 'planned' && (
            <span className="text-[11px] text-ink-muted">Plan w Intervals.icu — pobierz przez Synchronizuj</span>
          )}
          {item.ride && item.ride.all.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
              <span>Ta sama aktywność jest w {item.ride.all.length} źródłach. Pokaż z:</span>
              <span role="radiogroup" aria-label="Źródło tej aktywności" className="inline-flex p-0.5 rounded-lg bg-line">
                {item.ride.all.map((r) => {
                  const on = r.source === item.ride!.primary.source;
                  return (
                    <button
                      key={r.source}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => !on && onChooseRideSource?.(item.ride!.key, r.source)}
                      className={`h-7 px-2 rounded-md text-[11px] font-semibold cursor-pointer ${
                        on ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {SOURCE_LABELS[r.source]}
                    </button>
                  );
                })}
              </span>
              {item.ride.manual && <span className="text-ink-faint">· wybrane ręcznie</span>}
            </div>
          )}
        </div>
      ))}

      {dayEvents.length + dayExternal.length === 0 && (
        <p className="m-0 text-sm text-ink-muted">Brak treningów w tym dniu.</p>
      )}

      <button
        type="button"
        onClick={() => setAddingDate(selectedDate)}
        className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[10px] border border-line-strong bg-surface text-sm font-semibold cursor-pointer hover:bg-surface-subtle"
      >
        <Plus className="w-4 h-4" />
        Dodaj trening
      </button>
    </section>
  );

  /* ---------- widok ---------- */

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      {/* Nagłówek */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="sr-only lg:not-sr-only m-0 font-display text-[32px] font-bold tracking-[-0.02em]">Kalendarz</h1>
          <span className="text-sm text-ink-muted">
            {view === 'week' ? 'Ten tydzień' : MONTH_NOM[month]}: {periodDone.length} z {periodActive.length} sesji ·{' '}
            <span className="font-mono-tabular">
              {periodTssDone} / {periodTssPlanned} TSS
            </span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {renderStrengthPlanner && (
            <button
              type="button"
              onClick={() => setStrengthOpen(true)}
              className="inline-flex items-center gap-2 h-10 px-3.5 rounded-[10px] border border-line-strong bg-surface text-sm font-semibold cursor-pointer hover:bg-surface-subtle"
            >
              <Dumbbell className="w-4 h-4" />
              Trening siłowy
            </button>
          )}
          {intervalsConfigured && (
            <button
              type="button"
              onClick={() => onPullFromIntervals()}
              disabled={pullingIntervals}
              title={
                lastIntervalsSync
                  ? `Ostatnia synchronizacja: ${new Date(lastIntervalsSync).toLocaleString('pl-PL')}`
                  : 'Pobierz treningi z Intervals.icu'
              }
              className="inline-flex items-center gap-2 h-10 px-3.5 rounded-[10px] border border-line-strong bg-surface text-sm font-semibold cursor-pointer hover:bg-surface-subtle disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${pullingIntervals ? 'animate-spin' : ''}`} />
              {pullingIntervals ? 'Synchronizuję…' : 'Synchronizuj'}
            </button>
          )}
          {intervalsConfigured && (
            <button
              type="button"
              onClick={() => onPushToIntervals(upcomingEvents.filter((e) => e.source !== 'intervals'))}
              disabled={syncingIntervals || upcomingEvents.length === 0}
              className="inline-flex items-center gap-2 h-10 px-3.5 rounded-[10px] border border-line-strong bg-surface text-sm font-semibold cursor-pointer hover:bg-surface-subtle disabled:opacity-60"
            >
              <UploadCloud className="w-4 h-4" />
              {syncingIntervals ? 'Wysyłam…' : 'Wyślij do Intervals'}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              triggerFileDownload(`velolab_kalendarz_${monthPrefix}.ics`, exportEventsToIcs(events), 'text/calendar;charset=utf-8')
            }
            disabled={events.length === 0}
            className="inline-flex items-center gap-2 h-10 px-3.5 rounded-[10px] border border-line-strong bg-surface text-sm font-semibold cursor-pointer hover:bg-surface-subtle disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            .ICS
          </button>
        </div>
      </header>

      {/* ===== Telefon: pasek tygodnia ===== */}
      <section className="lg:hidden card-vl !p-3 !gap-2" aria-label="Wybór dnia">
        <div className="flex items-center justify-between px-1">
          <span className="font-display text-base font-bold">
            {MONTH_NOM[parseIso(weekDays[3]).getMonth()]} {parseIso(weekDays[3]).getFullYear()}
          </span>
          <button
            type="button"
            onClick={() => setSelectedDate(todayIso)}
            className="h-9 px-3 rounded-full border border-line-strong bg-surface text-[13px] font-semibold cursor-pointer"
          >
            Dziś
          </button>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => shiftWeek(-1)}
            aria-label="Poprzedni tydzień"
            className="w-7 h-12 shrink-0 flex items-center justify-center text-ink-faint cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 grid grid-cols-7 gap-1">
            {weekDays.map((iso, i) => {
              const d = parseIso(iso);
              const isSel = iso === selectedDate;
              const isToday = iso === todayIso;
              const evs = eventsByDate.get(iso) || [];
              const ext = intervalsByDate.get(iso) || [];
              const over = drag?.overDate === iso;
              return (
                <button
                  key={iso}
                  type="button"
                  data-drop-date={iso}
                  onClick={() => setSelectedDate(iso)}
                  aria-pressed={isSel}
                  aria-label={`${WEEKDAY_LONG[d.getDay()]} ${d.getDate()} ${MONTH_GEN[d.getMonth()]}, treningów: ${evs.length + ext.length}`}
                  className={`h-[62px] rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                    over
                      ? 'bg-brand-soft ring-2 ring-brand'
                      : isSel
                        ? 'bg-ink text-surface'
                        : isToday
                          ? 'bg-brand-soft text-brand-strong'
                          : 'text-ink'
                  }`}
                >
                  <span className={`text-[11px] font-semibold ${isSel ? 'opacity-80' : 'text-ink-faint'}`}>{DAY_HEADERS[i]}</span>
                  <span className="font-mono-tabular text-base font-bold">{d.getDate()}</span>
                  <span className="flex gap-0.5 h-1.5">
                    {evs.slice(0, 3).map((ev) => (
                      <span
                        key={ev.id}
                        className={`w-1.5 h-1.5 rounded-full ${
                          ev.status === 'completed' ? 'bg-green-500' : ev.type === 'trex' ? 'bg-sky-500' : 'bg-brand'
                        }`}
                      />
                    ))}
                    {ext.slice(0, 1).map((x) => (
                      <span key={x.key} className="w-1.5 h-1.5 rounded-full bg-green-600" />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => shiftWeek(1)}
            aria-label="Następny tydzień"
            className="w-7 h-12 shrink-0 flex items-center justify-center text-ink-faint cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
        {weekEmpty ? (
          emptyWeekNote
        ) : (
          <p className="m-0 px-1 text-[11px] text-ink-faint">Przytrzymaj trening i przeciągnij na inny dzień.</p>
        )}
      </section>

      <div className="flex flex-col xl:flex-row gap-5 lg:gap-6 xl:items-start">
        {/* ===== Desktop: siatka ===== */}
        <section className="hidden lg:flex card-vl flex-1 min-w-0 !gap-4" aria-label="Kalendarz treningów">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => shift(-1)}
              aria-label="Poprzedni okres"
              className="w-10 h-10 rounded-[10px] border border-line-strong bg-surface flex items-center justify-center cursor-pointer hover:bg-surface-subtle"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => shift(1)}
              aria-label="Następny okres"
              className="w-10 h-10 rounded-[10px] border border-line-strong bg-surface flex items-center justify-center cursor-pointer hover:bg-surface-subtle"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(todayIso)}
              className="h-10 px-3.5 rounded-[10px] border border-line-strong bg-surface text-sm font-semibold cursor-pointer hover:bg-surface-subtle"
            >
              Dziś
            </button>
            <h2 className="m-0 ml-2 font-display text-lg font-bold">{rangeLabel}</h2>
            <div className="flex-1" />
            <div role="group" aria-label="Widok" className="flex p-1 rounded-[10px] bg-line">
              {(['week', 'month'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  aria-pressed={view === v}
                  className={`h-8 px-3.5 rounded-lg text-[13px] font-semibold cursor-pointer ${
                    view === v ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'
                  }`}
                >
                  {v === 'week' ? 'Tydzień' : 'Miesiąc'}
                </button>
              ))}
            </div>
          </div>

          {view === 'week' ? (
            <div className="grid grid-cols-7 gap-2">
              {weekDays.map((iso, i) => {
                const evs = eventsByDate.get(iso) || [];
                const ext = intervalsByDate.get(iso) || [];
                const over = drag?.overDate === iso;
                const isSel = iso === selectedDate;
                return (
                  <div
                    key={iso}
                    data-drop-date={iso}
                    className={`group flex flex-col gap-1.5 rounded-xl border p-2 min-h-[380px] transition-colors ${
                      over
                        ? 'border-brand bg-brand-soft'
                        : isSel
                          ? 'border-brand-line bg-surface'
                          : 'border-line bg-surface-subtle'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedDate(iso)}
                      className="flex items-center justify-between gap-1 px-0.5 pb-1 cursor-pointer"
                      aria-label={`Pokaż dzień ${iso}`}
                    >
                      <span className="text-xs font-semibold text-ink-muted">{DAY_HEADERS[i]}</span>
                      {dayNumBadge(iso)}
                    </button>
                    {evs.map((ev) => renderTile(ev))}
                    {ext.map((x) => renderExternal(x))}
                    <button
                      type="button"
                      onClick={() => setAddingDate(iso)}
                      aria-label={`Dodaj trening ${iso}`}
                      className="mt-auto h-8 rounded-lg border border-dashed border-line-strong text-ink-faint text-xs font-semibold opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-brand-strong hover:border-brand cursor-pointer inline-flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Dodaj
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div>
              <div className="grid grid-cols-7 gap-1 pb-1">
                {DAY_HEADERS.map((d) => (
                  <div key={d} className="text-center text-xs font-semibold text-ink-muted py-1">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {gridDays.map((iso) => {
                  const inMonth = iso.startsWith(monthPrefix);
                  const evs = eventsByDate.get(iso) || [];
                  const ext = intervalsByDate.get(iso) || [];
                  const over = drag?.overDate === iso;
                  const isSel = iso === selectedDate;
                  const shown = evs.slice(0, 3);
                  const more = evs.length - shown.length + ext.length;
                  return (
                    <div
                      key={iso}
                      data-drop-date={iso}
                      onClick={() => setSelectedDate(iso)}
                      className={`min-h-[104px] rounded-lg border p-1.5 flex flex-col gap-1 cursor-pointer transition-colors ${
                        over
                          ? 'border-brand bg-brand-soft'
                          : isSel
                            ? 'border-brand-line bg-surface'
                            : inMonth
                              ? 'border-line bg-surface'
                              : 'border-transparent bg-surface-subtle'
                      }`}
                    >
                      <span className={inMonth ? '' : 'opacity-50'}>{dayNumBadge(iso)}</span>
                      {shown.map((ev) => renderTile(ev, true))}
                      {ext.length > 0 && evs.length < 3 && renderExternal(ext[0], true)}
                      {more > (ext.length > 0 && evs.length < 3 ? 1 : 0) && (
                        <span className="text-[11px] font-semibold text-ink-muted px-1">
                          +{more - (ext.length > 0 && evs.length < 3 ? 1 : 0)} więcej
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {view === 'week' && weekEmpty && emptyWeekNote}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-orange-100 border border-orange-200" />Rower (plan)</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-sky-100 border border-sky-200" />TREX</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-green-100 border border-green-200" />Wykonany</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-green-50 border border-green-300" />Wykonana jazda (Intervals.icu, Strava)</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-violet-100 border border-violet-200" />Plan z Intervals.icu</span>
            <span className="text-ink-faint">Przeciągnij trening, aby zmienić dzień</span>
          </div>
        </section>

        {/* ===== Panel dnia ===== */}
        <div className="w-full xl:w-[340px] xl:shrink-0">{dayPanel}</div>
      </div>

      {/* Duch przeciąganego treningu */}
      {drag && (
        <div
          aria-hidden="true"
          className="fixed z-50 pointer-events-none px-3 py-2 rounded-lg bg-ink text-surface text-xs font-semibold shadow-xl max-w-[220px] truncate"
          style={{ left: drag.x + 14, top: drag.y + 14 }}
        >
          {drag.item.title}
          {drag.overDate && drag.overDate !== drag.item.date && (
            <span className="block font-normal opacity-80">
              → {WEEKDAY_LONG[parseIso(drag.overDate).getDay()]} {parseIso(drag.overDate).getDate()}
            </span>
          )}
        </div>
      )}

      {/* Przenieś trening (bez przeciągania) */}
      {strengthOpen && renderStrengthPlanner && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/55 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Trening siłowy"
          onClick={(e) => {
            if (e.target === e.currentTarget) setStrengthOpen(false);
          }}
        >
          <div className="relative w-full sm:max-w-5xl max-h-[92vh] overflow-y-auto bg-surface rounded-t-2xl sm:rounded-2xl shadow-xl">
            <button
              type="button"
              onClick={() => setStrengthOpen(false)}
              aria-label="Zamknij"
              className="absolute right-3 top-3 z-10 w-9 h-9 inline-flex items-center justify-center rounded-full bg-surface-subtle text-ink-muted hover:text-ink cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            {renderStrengthPlanner(() => setStrengthOpen(false))}
          </div>
        </div>
      )}

      {moveTarget && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-950/60 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="move-title">
          <div className="w-full sm:max-w-md bg-surface rounded-t-2xl sm:rounded-2xl p-5 flex flex-col gap-4 shadow-xl">
            <div>
              <h3 id="move-title" className="m-0 font-display text-lg font-bold">Przenieś trening</h3>
              <p className="m-0 mt-1 text-sm text-ink-muted">{moveTarget.title}</p>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: 7 }, (_, i) => addDays(mondayOf(moveTarget.date), i)).map((iso, i) => {
                const active = iso === moveDate;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setMoveDate(iso)}
                    aria-pressed={active}
                    className={`h-14 rounded-xl flex flex-col items-center justify-center text-xs font-semibold cursor-pointer border ${
                      active ? 'bg-brand text-on-brand border-brand' : iso === moveTarget.date ? 'border-line-strong text-ink-faint' : 'border-line text-ink'
                    }`}
                  >
                    {DAY_HEADERS[i]}
                    <span className="font-mono-tabular text-sm font-bold">{parseIso(iso).getDate()}</span>
                  </button>
                );
              })}
            </div>
            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
              Albo wybierz datę
              <input
                type="date"
                value={moveDate}
                onChange={(e) => setMoveDate(e.target.value)}
                className="h-11 px-3 rounded-[10px] border border-line-strong bg-surface text-sm font-mono-tabular text-ink"
              />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMoveTarget(null)}
                className="flex-1 h-12 rounded-[10px] border border-line-strong bg-surface text-[15px] font-semibold cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="button"
                disabled={!moveDate || moveDate === moveTarget.date}
                onClick={async () => {
                  const ev = moveTarget;
                  setMoveTarget(null);
                  await moveEvent(ev, moveDate);
                }}
                className="flex-1 h-12 rounded-[10px] bg-brand text-on-brand text-[15px] font-bold cursor-pointer disabled:opacity-50"
              >
                Przenieś
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Event Modal */}

      {selectedEvent && editDraft && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/55 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-surface border border-line rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-5 shadow-xl pb-[calc(20px+env(safe-area-inset-bottom))]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-ink-muted">
                  {selectedEvent.type === 'trex' ? 'Trening siłowy z ekspanderami Trex' : 'Trening na trenażerze'}
                  {' · '}
                  {new Date(`${selectedEvent.date}T12:00:00`).toLocaleDateString('pl-PL', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
                <h3 className="font-display text-xl font-bold text-ink m-0">{selectedEvent.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedEvent(null);
                  setEditDraft(null);
                }}
                aria-label="Zamknij"
                className="w-10 h-10 -mr-2 -mt-1 shrink-0 rounded-[10px] flex items-center justify-center text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const planDay = getPlanDay(selectedEvent.planDayId);
              if (selectedEvent.source === 'intervals') {
                const act = selectedEvent.completedActivity;
                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 font-medium">
                        Z kalendarza Intervals.icu
                      </span>
                      <span className="font-mono-tabular text-ink-secondary">
                        Plan: {selectedEvent.durationMin} min
                        {selectedEvent.targetTss ? ` · ${selectedEvent.targetTss} TSS` : ''}
                      </span>
                    </div>
                    {selectedEvent.workoutSteps && selectedEvent.workoutSteps.length > 0 && (
                      <WorkoutChart intervals={selectedEvent.workoutSteps} ftpWatts={ftpWatts} height={150} />
                    )}
                    {act && (
                      <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                        <div className="font-semibold">✓ Wykonano: {act.name}</div>
                        <div className="font-mono-tabular mt-0.5">
                          {act.movingMin} min
                          {act.load ? ` · ${act.load} TSS` : ''}
                          {act.np ? ` · NP ${act.np} W` : ''}
                          {act.avgHr ? ` · śr. tętno ${act.avgHr}` : ''}
                        </div>
                      </div>
                    )}
                    {selectedEvent.intervalsDescription ? (
                      <pre className="p-3 bg-surface-subtle border border-line rounded-lg text-xs text-ink whitespace-pre-wrap font-mono-tabular leading-relaxed max-h-72 overflow-y-auto">
                        {selectedEvent.intervalsDescription}
                      </pre>
                    ) : (
                      <p className="text-xs text-ink-muted">Brak opisu kroków w Intervals.icu.</p>
                    )}
                    <p className="text-[11px] text-ink-muted">
                      Zmiany treningu rób w Intervals.icu – przy kolejnej synchronizacji nadpiszą wersję w White Socks Club.
                    </p>
                  </div>
                );
              }
              if (selectedEvent.strengthExercises && selectedEvent.strengthExercises.length > 0) {
                return (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-ink">Ćwiczenia</h4>
                    <LibraryExerciseList exercises={selectedEvent.strengthExercises} />
                  </div>
                );
              }
              if (!planDay && !selectedEvent.strengthSession) return null;
              return (
                <div className="space-y-4">
                  {planDay && (
                    <div className="p-4 bg-surface-subtle border border-line rounded-lg space-y-2 text-xs text-ink-secondary">
                      <p className="text-sm text-ink leading-relaxed">{planDay.summary}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                        <div>
                          <div className="text-ink-muted">{planDay.type === 'trex' ? 'Gumy' : 'Moc'}</div>
                          <div className="font-mono-tabular font-semibold text-ink">
                            {planDay.type === 'trex'
                              ? planDay.power(ftpWatts).replace(/^Gumy?:\s*/, '')
                              : planDay.power(ftpWatts)}
                          </div>
                        </div>
                        <div>
                          <div className="text-ink-muted">{planDay.type === 'trex' ? 'Tempo' : 'Kadencja'}</div>
                          <div className="font-semibold text-ink">{planDay.cadence}</div>
                        </div>
                        <div>
                          <div className="text-ink-muted">Czas</div>
                          <div className="font-mono-tabular font-semibold text-ink">
                            {planDay.durationMin} min
                          </div>
                        </div>
                      </div>
                      <p>
                        <span className="font-medium text-ink">Rozgrzewka: </span>
                        {planDay.warmup}
                      </p>
                      <p>
                        <span className="font-medium text-ink">Schłodzenie: </span>
                        {planDay.cooldown}
                      </p>
                    </div>
                  )}
                  {selectedEvent.strengthSession && (
                    <StrengthSessionGuide
                      sessionKey={selectedEvent.strengthSession}
                      week={planDay?.week}
                      compact
                    />
                  )}
                </div>
              );
            })()}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onUpdateStatus(selectedEvent.id, 'completed');
                  setSelectedEvent(null);
                  setEditDraft(null);
                }}
                className="btn-vl !bg-green-600 !border-green-700 !text-white hover:!bg-green-700"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Oznacz jako ukończony</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onUpdateStatus(selectedEvent.id, 'planned');
                  setSelectedEvent(null);
                  setEditDraft(null);
                }}
                className="btn-vl"
              >
                Przywróć zaplanowany
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onUpdateStatus(selectedEvent.id, 'skipped');
                  setSelectedEvent(null);
                  setEditDraft(null);
                }}
                className="btn-vl"
              >
                Pominięty
              </button>
            </div>

            {(() => {
              if (selectedEvent.type !== 'cycling') return null;
              const base = workouts.find((x) => x.id === selectedEvent.workoutId);
              const intervals = selectedEvent.workoutSteps?.length ? selectedEvent.workoutSteps : base?.intervals;
              if (!intervals?.length) return null;
              const workout = {
                ...(base || {}),
                title: selectedEvent.title,
                description: base?.description || selectedEvent.notes || '',
                intervals,
              } as TrainerWorkout;
              return (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-ink-muted">Pobierz trening:</span>
                  <button type="button" onClick={() => downloadWorkoutFit(workout, ftpWatts)} title="Plik na licznik (Garmin, Wahoo, Hammerhead)" className="btn-vl">
                    <Download className="w-3.5 h-3.5" />
                    .FIT
                  </button>
                  <button type="button" onClick={() => downloadWorkoutZwo(workout)} title="Plik do Zwifta" className="btn-vl">
                    <Download className="w-3.5 h-3.5" />
                    .ZWO
                  </button>
                </div>
              );
            })()}

            <div className="space-y-3">
              {selectedEvent.type === 'cycling' && (
                <div>
                  <label className="block text-xs font-semibold text-ink-muted mb-1.5">
                    Podmień jednostkę z bazy treningów
                  </label>
                  <select
                    value={editDraft.workoutId}
                    onChange={(e) => {
                      const w = workouts.find((item) => item.id === e.target.value);
                      if (w) {
                        setEditDraft({
                          ...editDraft,
                          workoutId: w.id,
                          title: w.title,
                          durationMin: w.durationMin,
                          targetTss: w.tss,
                        });
                      }
                    }}
                    className="w-full h-11 px-3 text-sm bg-surface text-ink border border-line-strong rounded-[10px] focus:outline-none focus:ring-2 focus:ring-brand/30"
                  >
                    <option value="">-- Zachowaj obecny --</option>
                    {workouts.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.title} ({w.durationMin}m · {w.tss} TSS)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-semibold text-ink-muted mb-1.5">Data</label>
                  <input
                    type="date"
                    value={editDraft.date}
                    onChange={(e) => setEditDraft({ ...editDraft, date: e.target.value })}
                    className="w-full font-mono-tabular h-11 px-3 text-sm bg-surface text-ink border border-line-strong rounded-[10px] focus:outline-none focus:ring-2 focus:ring-brand/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-muted mb-1.5">Czas (min)</label>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    value={editDraft.durationMin}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, durationMin: Number(e.target.value) || 30 })
                    }
                    className="w-full font-mono-tabular h-11 px-3 text-sm bg-surface text-ink border border-line-strong rounded-[10px] focus:outline-none focus:ring-2 focus:ring-brand/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-muted mb-1.5">TSS</label>
                  <input
                    type="number"
                    min={0}
                    max={600}
                    value={editDraft.targetTss}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, targetTss: Number(e.target.value) || 0 })
                    }
                    className="w-full font-mono-tabular h-11 px-3 text-sm bg-surface text-ink border border-line-strong rounded-[10px] focus:outline-none focus:ring-2 focus:ring-brand/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-muted mb-1.5">Tytuł</label>
                <input
                  type="text"
                  value={editDraft.title}
                  onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                  className="w-full h-11 px-3 text-sm bg-surface text-ink border border-line-strong rounded-[10px] focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-muted mb-1.5">Notatki</label>
                <textarea
                  rows={2}
                  value={editDraft.notes}
                  onChange={(e) => setEditDraft({ ...editDraft, notes: e.target.value })}
                  className="w-full h-11 px-3 text-sm bg-surface text-ink border border-line-strong rounded-[10px] focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-line">
              <button
                type="button"
                onClick={() => {
                  const ev = selectedEvent;
                  setSelectedEvent(null);
                  setEditDraft(null);
                  onDeleteEvent(ev);
                }}
                className="btn-vl !border-transparent !text-red-700 hover:!bg-red-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Usuń z kalendarza</span>
              </button>

              <button
                type="button"
                onClick={handleSaveEdit}
                className="btn-vl-primary"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Zapisz zmiany</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add New Event Modal */}
      {addingDate && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/55 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-surface border border-line rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl pb-[calc(20px+env(safe-area-inset-bottom))]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-ink m-0">
                Dodaj trening · {addingDate.slice(8, 10)}.{addingDate.slice(5, 7)}
              </h3>
              <button
                type="button"
                onClick={() => setAddingDate(null)}
                aria-label="Zamknij"
                className="w-10 h-10 -mr-2 -mt-1 shrink-0 rounded-[10px] flex items-center justify-center text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex gap-1 p-1 bg-line rounded-xl">
              <button
                type="button"
                onClick={() => setNewEventForm({ ...newEventForm, type: 'cycling' })}
                className={`flex-1 h-9 text-[13px] font-semibold rounded-lg cursor-pointer ${
                  newEventForm.type === 'cycling' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'
                }`}
              >
                Trenażer kolarski
              </button>
              <button
                type="button"
                onClick={() =>
                  setNewEventForm({
                    ...newEventForm,
                    type: 'trex',
                    title: 'Trening uzupełniający z taśmami TREX',
                    durationMin: 25,
                    targetTss: 15,
                  })
                }
                className={`flex-1 h-9 text-[13px] font-semibold rounded-lg cursor-pointer ${
                  newEventForm.type === 'trex' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'
                }`}
              >
                Taśmy TREX
              </button>
            </div>

            {newEventForm.type === 'cycling' && (
              <div>
                <label className="block text-xs font-semibold text-ink-muted mb-1.5">
                  Wybierz z bazy treningów
                </label>
                <select
                  value={newEventForm.workoutId}
                  onChange={(e) => {
                    const w = workouts.find((item) => item.id === e.target.value);
                    if (w) {
                      setNewEventForm({
                        ...newEventForm,
                        workoutId: w.id,
                        title: w.title,
                        durationMin: w.durationMin,
                        targetTss: w.tss,
                      });
                    }
                  }}
                  className="w-full h-11 px-3 text-sm bg-surface text-ink border border-line-strong rounded-[10px] focus:outline-none focus:ring-2 focus:ring-brand/30"
                >
                  {workouts.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title} ({w.durationMin}m)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-ink-muted mb-1.5">Nazwa</label>
              <input
                type="text"
                required
                value={newEventForm.title}
                onChange={(e) => setNewEventForm({ ...newEventForm, title: e.target.value })}
                className="w-full h-11 px-3 text-sm bg-surface text-ink border border-line-strong rounded-[10px] focus:outline-none focus:ring-2 focus:ring-brand/30"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-ink-muted mb-1.5">Czas (min)</label>
                <input
                  type="number"
                  min={5}
                  max={480}
                  value={newEventForm.durationMin}
                  onChange={(e) =>
                    setNewEventForm({ ...newEventForm, durationMin: Number(e.target.value) || 30 })
                  }
                  className="w-full font-mono-tabular h-11 px-3 text-sm bg-surface text-ink border border-line-strong rounded-[10px] focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-muted mb-1.5">TSS</label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={newEventForm.targetTss}
                  onChange={(e) =>
                    setNewEventForm({ ...newEventForm, targetTss: Number(e.target.value) || 0 })
                  }
                  className="w-full font-mono-tabular h-11 px-3 text-sm bg-surface text-ink border border-line-strong rounded-[10px] focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddingDate(null)}
                className="btn-vl"
              >
                Anuluj
              </button>
              <button
                type="submit"
                className="btn-vl-primary"
              >
                Dodaj sesję
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
