import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, HeartPulse } from 'lucide-react';
import { AppShell } from './components/shell/AppShell';
import type { AthleteSummary } from './components/shell/AthleteSwitcher';
import { AthletesView, NewAthleteInput } from './components/AthletesView';
import { CalendarPlannerView } from './components/CalendarPlannerView';
import { ConfirmationModal } from './components/ConfirmationModal';
import { AppTabId, DashboardOverview } from './components/DashboardOverview';
import { GarminHealthView } from './components/GarminHealthView';
import { IntervalsAnalyticsView } from './components/IntervalsAnalyticsView';
import { IntegrationsView } from './components/IntegrationsView';
import { StrengthPlannerView } from './components/StrengthPlannerView';
import {
  completeStravaLoginFromUrl,
  disconnectStrava,
  getCachedStravaActivities,
  getStravaApp,
  getStravaLastSync,
  getStravaTokens,
  saveStravaApp,
  startStravaLogin,
  syncStravaActivities,
} from './services/stravaService';
import {
  completeWahooLoginFromUrl,
  disconnectWahoo,
  getCachedWahooActivities,
  getWahooApp,
  getWahooLastSync,
  getWahooTokens,
  pushEventsToWahoo,
  startWahooLogin,
  syncWahooActivities,
  WAHOO_CLUB_CLIENT_ID,
} from './services/wahooService';
import {
  completeHammerheadLoginFromUrl,
  disconnectHammerhead,
  getCachedHammerheadActivities,
  getHammerheadApp,
  getHammerheadLastSync,
  getHammerheadTokens,
  pushEventsToHammerhead,
  startHammerheadLogin,
  syncHammerheadActivities,
} from './services/hammerheadService';
import type { DeviceProvider } from './components/IntegrationsView';
import {
  RideSource,
  fromIntervals,
  fromDevice,
  fromStrava,
  getMarkDuplicates,
  getSourceOverrides,
  getSourcePriority,
  mergeRides,
  saveMarkDuplicates,
  saveSourceOverrides,
  saveSourcePriority,
} from './services/sources';
import { PlanSurveyView } from './components/PlanSurveyView';
import { ProfileView } from './components/ProfileView';
import { TrexModuleView } from './components/TrexModuleView';
import { WorkoutLibraryView } from './components/WorkoutLibraryView';
import {
  applyCalendarChanges,
  createCalendarEvent,
  createTrexLog,
  deleteCalendarEvent,
  deleteUserWorkout,
  fetchAthleteProfile,
  isCloudActive,
  cloudAccountId,
  defaultWorkoutsFor,
  withMissingDefaultWorkouts,
  addMissingDefaultWorkouts,
  fetchCalendarEvents,
  fetchHealthLogs,
  fetchTrexLogs,
  fetchUserPlans,
  fetchUserWorkouts,
  LOCAL_USER_ID,
  saveAthleteProfile,
  saveGeneratedPlanAndEvents,
  saveHealthLogs,
  saveUserWorkout,
  seedDefaultWorkoutsForUser,
  updateCalendarEventDetails,
  updateCalendarEventStatus,
} from './services/firestoreStore';
import {
  buildStudio260PlanAndEvents,
  isStudio260Imported,
  markStudio260Imported,
} from './services/studio260Import';
import { accountDisplayName } from './services/account';
import {
  addAthleteEntry,
  DEFAULT_ATHLETE_ID,
  getActiveAthleteId,
  listAthleteEntries,
  removeAthlete,
  scopedKey,
  setActiveAthleteId,
  setSharedAthletes,
  sharedRole,
} from './services/athletes';
import {
  accountUidOfShared,
  isSharedAthleteId,
  leaveAthlete,
  listMyAthletes,
  sharedAthleteId,
  SHARES_CHANGED_EVENT,
} from './services/sharing';
import {
  fetchIntervalsCalendar,
  clearIntervalsCredentials,
  getIntervalsCredentials,
  mapIntervalsWorkouts,
  fetchIntervalsDashboard,
  IntervalsDashboardResponse,
  pushEventsToIntervalsIcu,
} from './services/intervalsService';
import {
  AthleteProfile,
  CalendarWorkoutEvent,
  GarminDailyHealth,
  TrainerWorkout,
  TrainingPlan,
  TrexSessionLog,
} from './types/training';
import { PlanSurveyInput } from './utils/planGenerator';

interface PendingConfirmAction {
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  destructive?: boolean;
  run: () => Promise<void>;
}

export default function App() {
  // Aplikacja działa bez logowania – wszystkie dane są zapisywane w tej przeglądarce,
  // osobno dla każdego zawodnika (zawodnik domyślny: LOCAL_USER_ID).
  const [athleteId, setAthleteId] = useState<string>(() => getActiveAthleteId());
  const user = { uid: athleteId };
  const [athletes, setAthletes] = useState<AthleteSummary[]>([]);

  const refreshAthletes = useCallback(async () => {
    const entries = listAthleteEntries();
    const summaries = await Promise.all(
      entries.map(async (e) => {
        const [p, pl] = await Promise.all([fetchAthleteProfile(e.id), fetchUserPlans(e.id)]);
        return {
          id: e.id,
          shared: e.shared,
          name: p?.displayName || e.name,
          ftpWatts: p?.ftpWatts,
          weightKg: p?.weightKg,
          planTitle: pl[0]?.title?.replace(/^[„"]|[”"]$/g, ''),
          isDefault: e.id === DEFAULT_ATHLETE_ID,
        } satisfies AthleteSummary;
      })
    );
    setAthletes(summaries);
  }, []);

  const [activeTab, setActiveTab] = useState<AppTabId>('kokpit');
  const [dataSubTab, setDataSubTab] = useState<'garmin' | 'intervals'>('intervals');
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [profile, setProfile] = useState<AthleteProfile | null>(null);
  const [workouts, setWorkouts] = useState<TrainerWorkout[]>([]);
  const [plans, setPlans] = useState<TrainingPlan[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarWorkoutEvent[]>([]);
  const [trexLogs, setTrexLogs] = useState<TrexSessionLog[]>([]);
  const [healthLogs, setHealthLogs] = useState<GarminDailyHealth[]>([]);

  const [intervalsData, setIntervalsData] = useState<IntervalsDashboardResponse | null>(null);
  const [loadingIntervals, setLoadingIntervals] = useState(false);
  const [syncingIntervals, setSyncingIntervals] = useState(false);

  const readStrava = () => ({
    app: getStravaApp(),
    tokens: getStravaTokens(),
    lastSync: getStravaLastSync(),
    activities: getCachedStravaActivities(),
  });
  const [strava, setStrava] = useState(readStrava);
  const readDevices = () => ({
    wahoo: {
      app: getWahooApp(),
      connected: Boolean(getWahooTokens()),
      lastSync: getWahooLastSync(),
      activities: getCachedWahooActivities(),
    },
    hammerhead: {
      app: getHammerheadApp(),
      connected: Boolean(getHammerheadTokens()),
      lastSync: getHammerheadLastSync(),
      activities: getCachedHammerheadActivities(),
    },
  });
  const [devices, setDevices] = useState(readDevices);
  const [deviceBusy, setDeviceBusy] = useState<Partial<Record<DeviceProvider, 'sync' | 'push'>>>({});
  const [syncingStrava, setSyncingStrava] = useState(false);
  const readSources = () => ({
    priority: getSourcePriority(),
    overrides: getSourceOverrides(),
    markDuplicates: getMarkDuplicates(),
  });
  const [sourcesCfg, setSourcesCfg] = useState(readSources);

  const [toast, setToast] = useState<{
    kind: 'ok' | 'err';
    text: string;
    action?: { label: string; run: () => void | Promise<void> };
  } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const showToast = useCallback(
    (kind: 'ok' | 'err', text: string, action?: { label: string; run: () => void | Promise<void> }) => {
      setToast({ kind, text, action });
      setTimeout(
        () => {
          setToast((prev) => (prev?.text === text ? null : prev));
        },
        action ? 8000 : 5000
      );
    },
    []
  );

  // Zawodnicy, którzy udostępnili dane zalogowanemu trenerowi — dołączają do przełącznika zawodników.
  const loadSharedAthletes = useCallback(async () => {
    const me = cloudAccountId();
    if (!me) return;
    try {
      const list = await listMyAthletes(me);
      setSharedAthletes(
        list.map((a) => ({ id: sharedAthleteId(a.athleteUid), name: a.name, createdAt: '', shared: a.role }))
      );
    } catch (err) {
      console.warn('Nie udało się pobrać udostępnionych zawodników.', err);
    }
    await refreshAthletes();
  }, [refreshAthletes]);

  useEffect(() => {
    void loadSharedAthletes();
    const onChange = () => void loadSharedAthletes();
    window.addEventListener(SHARES_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(SHARES_CHANGED_EVENT, onChange);
  }, [loadSharedAthletes]);

  // Zapis odrzucony przez reguły (np. trener z rolą „podgląd”) — czytelny komunikat zamiast cichego błędu.
  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => {
      if ((e.reason as { code?: string })?.code === 'permission-denied') {
        e.preventDefault();
        showToast('err', 'Brak uprawnień do zmiany tych danych. Zawodnik udostępnił je tylko do podglądu.');
      }
    };
    window.addEventListener('unhandledrejection', onRejection);
    return () => window.removeEventListener('unhandledrejection', onRejection);
  }, [showToast]);

  const navigateToTab = useCallback((tab: AppTabId, subTab?: 'garmin' | 'intervals') => {
    setActiveTab(tab);
    if (subTab) setDataSubTab(subTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const loadIntervals = useCallback(async () => {
    setLoadingIntervals(true);
    try {
      const oldestDate = new Date();
      oldestDate.setDate(oldestDate.getDate() - 42);
      const newestDate = new Date();
      newestDate.setDate(newestDate.getDate() + 14);
      const data = await fetchIntervalsDashboard(
        oldestDate.toISOString().slice(0, 10),
        newestDate.toISOString().slice(0, 10)
      );
      setIntervalsData(data);
    } finally {
      setLoadingIntervals(false);
    }
  }, []);

  const loadWorkspaceData = useCallback(
    async (signedInUser: { uid: string }) => {
      setLoadingWorkspace(true);
      try {
        const sharedAthlete = isSharedAthleteId(signedInUser.uid);
        let userProfile = await fetchAthleteProfile(signedInUser.uid);
        if (!userProfile) {
          const entryName = listAthleteEntries().find((a) => a.id === signedInUser.uid)?.name;
          const defaultProfile: Omit<AthleteProfile, 'uid'> = {
            displayName:
              signedInUser.uid === LOCAL_USER_ID ? (isCloudActive() && accountDisplayName()) || 'Kolarz' : entryName || 'Zawodnik',
            gender: 'mezczyzna',
            heightCm: 178,
            weightKg: 84,
            birthYear: 1979,
            ftpWatts: 225,
            maxHr: 186,
            restingHr: 52,
            vo2max: 54,
            formLevel: 'sredniozaawansowany',
            primaryGoal: 'ftp',
            weeklyFrequency: 4,
            preferredDays: [2, 4, 6, 7],
            autoSyncGoogleCalendar: false,
          };
          // profilu udostępnionego zawodnika trener nie zapisuje — pokazujemy wartości domyślne
          if (!sharedAthlete) await saveAthleteProfile(signedInUser.uid, defaultProfile, true);
          userProfile = { uid: signedInUser.uid, ...defaultProfile };
          // nowe konto: zaczynamy od ankiety, z której powstaje pierwszy plan
          if (!sharedAthlete && signedInUser.uid === LOCAL_USER_ID && isCloudActive()) {
            setActiveTab('ankieta');
          }
        }
        setProfile(userProfile);

        let userWorkouts = await fetchUserWorkouts(signedInUser.uid);
        if (userWorkouts.length === 0) {
          userWorkouts = sharedAthlete
            ? defaultWorkoutsFor(signedInUser.uid)
            : await seedDefaultWorkoutsForUser(signedInUser.uid);
        } else {
          // nowe treningi WSC trafiają też do już zapisanych baz (własne zostają bez zmian)
          userWorkouts = sharedAthlete
            ? withMissingDefaultWorkouts(signedInUser.uid, userWorkouts).list
            : await addMissingDefaultWorkouts(signedInUser.uid, userWorkouts);
        }
        setWorkouts(userWorkouts);

        if (signedInUser.uid === LOCAL_USER_ID && !isCloudActive() && !isStudio260Imported()) {
          const { plan, events } = buildStudio260PlanAndEvents(
            signedInUser.uid,
            userProfile.ftpWatts,
            userProfile.weightKg
          );
          await saveGeneratedPlanAndEvents(signedInUser.uid, plan, events);
          markStudio260Imported();
        }

        const [userPlans, userEvents, userTrexLogs, userHealthLogs] = await Promise.all([
          fetchUserPlans(signedInUser.uid),
          fetchCalendarEvents(signedInUser.uid),
          fetchTrexLogs(signedInUser.uid),
          fetchHealthLogs(signedInUser.uid),
        ]);
        setPlans(userPlans);
        setCalendarEvents(userEvents);
        setTrexLogs(userTrexLogs);
        setHealthLogs(userHealthLogs);
      } catch (err) {
        console.error('Workspace load error:', err);
        showToast('err', 'Część danych profilu nie została wczytana. Odśwież stronę lub spróbuj ponownie.');
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [showToast]
  );


  const handleSaveWorkout = async (workout: TrainerWorkout, isNew: boolean) => {
    const withOwner = { ...workout, ownerId: user.uid };
    await saveUserWorkout(user.uid, withOwner, isNew);
    setWorkouts((prev) => {
      if (isNew) return [withOwner, ...prev];
      return prev.map((w) => (w.id === withOwner.id ? withOwner : w));
    });
    showToast('ok', `Zapisano trening „${withOwner.title}”.`);
  };

  const handleDeleteWorkout = async (workoutId: string) => {
    const target = workouts.find((w) => w.id === workoutId);
    setPendingConfirm({
      title: 'Usunąć własny trening?',
      description: `Czy na pewno chcesz usunąć trening „${target?.title || ''}” z Twojej bazy?`,
      confirmLabel: 'Usuń trening',
      destructive: true,
      run: async () => {
        await deleteUserWorkout(user.uid, workoutId);
        setWorkouts((prev) => prev.filter((w) => w.id !== workoutId));
        showToast('ok', 'Usunięto trening z bazy.');
      },
    });
  };

  const handleScheduleWorkout = async (workout: TrainerWorkout, date: string) => {
    const newEv: CalendarWorkoutEvent = {
      id: `ev_${Date.now()}`,
      ownerId: user.uid,
      date,
      title: workout.title,
      type: 'cycling',
      category: workout.category,
      workoutId: workout.id,
      durationMin: workout.durationMin,
      targetTss: workout.tss,
      status: 'planned',
      notes: `Trenażer ERG · IF ${workout.intensityFactor}`,
    };
    await createCalendarEvent(user.uid, newEv);
    setCalendarEvents((prev) => [...prev, newEv].sort((a, b) => a.date.localeCompare(b.date)));
    showToast('ok', `Zaplanowano „${workout.title}” na ${date}.`);
  };

  const activeProfile: AthleteProfile = profile || {
    uid: user.uid,
    displayName: 'Kolarz',
    gender: 'mezczyzna',
    heightCm: 178,
    weightKg: 84,
    birthYear: 1979,
    ftpWatts: 225,
    maxHr: 186,
    restingHr: 52,
    vo2max: 54,
    formLevel: 'sredniozaawansowany',
    primaryGoal: 'ftp',
    weeklyFrequency: 4,
    preferredDays: [2, 4, 6, 7],
    autoSyncGoogleCalendar: false,
  };

  const handleSaveProfileEditor = async (nextProfile: Omit<AthleteProfile, 'uid'>) => {
    await saveAthleteProfile(user.uid, nextProfile, !profile);
    setProfile({ uid: user.uid, ...nextProfile });
    void refreshAthletes();
    showToast('ok', 'Zapisano zaktualizowane dane profilu zawodnika.');
  };

  const handleGenerateAndSavePlan = async (
    survey: PlanSurveyInput,
    plan: TrainingPlan,
    events: CalendarWorkoutEvent[],
    _syncGoogleCalendar: boolean
  ) => {
    try {
      const updatedProfile: Omit<AthleteProfile, 'uid'> = {
        email: activeProfile.email,
        displayName: activeProfile.displayName,
        gender: activeProfile.gender,
        heightCm: activeProfile.heightCm,
        birthYear: activeProfile.birthYear,
        maxHr: activeProfile.maxHr,
        restingHr: activeProfile.restingHr,
        vo2max: activeProfile.vo2max,
        weightKg: survey.weightKg,
        ftpWatts: survey.ftpWatts,
        formLevel: survey.formLevel,
        primaryGoal: survey.goal,
        weeklyFrequency: survey.weeklyFrequency,
        preferredDays: survey.preferredDays,
        autoSyncGoogleCalendar: false,
      };
      await saveAthleteProfile(user.uid, updatedProfile, !profile);
      setProfile({ uid: user.uid, ...updatedProfile });

      await saveGeneratedPlanAndEvents(user.uid, plan, events);
      setPlans((prev) => [plan, ...prev]);
      void refreshAthletes();
      setCalendarEvents((prev) => [...prev, ...events].sort((a, b) => a.date.localeCompare(b.date)));
      navigateToTab('kalendarz');
      showToast('ok', `Wygenerowano plan (${events.length} sesji) i zapisano w kalendarzu.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd zapisu planu w bazie.';
      showToast('err', msg);
      throw err;
    }
  };

  const handleDeleteCalendarEvent = (ev: CalendarWorkoutEvent) => {
    setPendingConfirm({
      title: 'Usunąć trening z kalendarza?',
      description: `Czy na pewno usunąć zaplanowaną sesję „${ev.title}” (${ev.date})?`,
      confirmLabel: 'Usuń z kalendarza',
      destructive: true,
      run: async () => {
        await deleteCalendarEvent(user.uid, ev.id);
        setCalendarEvents((prev) => prev.filter((item) => item.id !== ev.id));
        showToast('ok', 'Usunięto sesję z kalendarza.');
      },
    });
  };

  const [lastIntervalsSync, setLastIntervalsSync] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(scopedKey('intervalsLastSync'));
    } catch {
      return null;
    }
  });
  const [pullingIntervals, setPullingIntervals] = useState(false);

  /**
   * Pobiera treningi z kalendarza Intervals.icu (60 dni wstecz, 120 dni naprzód).
   * Intervals.icu jest źródłem prawdy: w dni, w które ma trening rowerowy, zastępuje
   * treningi rowerowe z planu Studio260; usunięte w Intervals znikają też tutaj.
   */
  const handleSyncFromIntervals = useCallback(
    async (silent = false) => {
      if (!getIntervalsCredentials()) {
        if (!silent) showToast('err', 'Najpierw połącz Intervals.icu kluczem API (zakładka Garmin i Dane → Intervals.icu).');
        return;
      }
      setPullingIntervals(true);
      try {
        const from = new Date();
        from.setDate(from.getDate() - 60);
        const to = new Date();
        to.setDate(to.getDate() + 120);
        const oldest = from.toISOString().slice(0, 10);
        const newest = to.toISOString().slice(0, 10);
        const res = await fetchIntervalsCalendar(oldest, newest);
        if (!res.ok) {
          if (!silent) showToast('err', res.error);
          return;
        }
        const uid = getActiveAthleteId();
        const storedProfile = await fetchAthleteProfile(uid);
        const pulled = mapIntervalsWorkouts(
          uid,
          res.events,
          res.activities,
          storedProfile?.ftpWatts || 225
        );
        const current = await fetchCalendarEvents(uid);
        const pulledIds = new Set(pulled.map((e) => e.id));
        const rideDates = new Set(pulled.filter((e) => e.type === 'cycling').map((e) => e.date));
        const strengthDates = new Set(pulled.filter((e) => e.type === 'trex').map((e) => e.date));

        const deleteIds = current
          .filter((e) => {
            if (e.date < oldest || e.date > newest) return false;
            // trening z Intervals, którego już tam nie ma
            if (e.source === 'intervals') return !pulledIds.has(e.id);
            // trening z planu Studio260 w dniu, w którym Intervals ma swój trening tego rodzaju
            if (e.planDayId) {
              return e.type === 'cycling' ? rideDates.has(e.date) : strengthDates.has(e.date);
            }
            return false;
          })
          .map((e) => e.id);

        // zachowaj ręcznie ustawiony status „pominięty”
        const prevById = new Map(current.map((e) => [e.id, e]));
        const upserts = pulled.map((e) =>
          e.status === 'planned' && prevById.get(e.id)?.status === 'skipped'
            ? { ...e, status: 'skipped' as const }
            : e
        );

        const all = await applyCalendarChanges(uid, upserts, deleteIds);
        if (getActiveAthleteId() !== uid) return; // w międzyczasie przełączono zawodnika
        setCalendarEvents(all);
        const stamp = new Date().toISOString();
        setLastIntervalsSync(stamp);
        try {
          window.localStorage.setItem(scopedKey('intervalsLastSync'), stamp);
        } catch {
          // ignore
        }
        if (!silent) {
          const done = pulled.filter((e) => e.status === 'completed').length;
          showToast(
            'ok',
            `Pobrano ${pulled.length} treningów z Intervals.icu (${done} wykonanych)${
              deleteIds.length ? `, zastąpiono/usunięto ${deleteIds.length} lokalnych` : ''
            }.`
          );
        }
      } finally {
        setPullingIntervals(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const handleStravaSync = useCallback(
    async (silent: boolean) => {
      if (!getStravaTokens()) return;
      setSyncingStrava(true);
      try {
        const res = await syncStravaActivities();
        setStrava(readStrava());
        if (!silent) {
          if (res.ok) showToast('ok', `Pobrano ze Stravy ${res.count} aktywności z ostatnich 60 dni.`);
          else showToast('err', res.error);
        } else if (!res.ok) {
          showToast('err', `Strava: ${res.error}`);
        }
      } finally {
        setSyncingStrava(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [showToast]
  );

  useEffect(() => {
    void (async () => {
      // powrót z logowania do Stravy (…?code=…&state=…)
      const stravaReturn = await completeStravaLoginFromUrl();
      if (stravaReturn.handled) {
        if (listAthleteEntries().some((a) => a.id === stravaReturn.athleteId)) {
          setActiveAthleteId(stravaReturn.athleteId);
          setAthleteId(stravaReturn.athleteId);
          setLastIntervalsSync(window.localStorage.getItem(scopedKey('intervalsLastSync', stravaReturn.athleteId)));
        }
        setStrava(readStrava());
        setSourcesCfg(readSources());
        setActiveTab('integracje');
        if (stravaReturn.error) showToast('err', stravaReturn.error);
        else {
          showToast('ok', 'Połączono ze Stravą. Pobieram jazdy…');
          void handleStravaSync(false);
        }
      } else {
        void handleStravaSync(true);
      }
      // powrót z logowania do Wahoo / Hammerhead
      for (const [provider, complete] of [
        ['wahoo', completeWahooLoginFromUrl],
        ['hammerhead', completeHammerheadLoginFromUrl],
      ] as const) {
        const ret = await complete();
        if (ret.handled) {
          if (listAthleteEntries().some((a) => a.id === ret.athleteId)) {
            setActiveAthleteId(ret.athleteId);
            setAthleteId(ret.athleteId);
          }
          setDevices(readDevices());
          setSourcesCfg(readSources());
          setActiveTab('integracje');
          if (ret.error) showToast('err', ret.error);
          else {
            showToast('ok', `Połączono z ${DEVICE_NAMES[provider]}. Pobieram aktywności…`);
            void handleDeviceSync(provider, false);
          }
        } else {
          void handleDeviceSync(provider, true);
        }
      }
      await loadWorkspaceData({ uid: getActiveAthleteId() });
      void refreshAthletes();
      void loadIntervals();
      // automatyczna synchronizacja treningów z Intervals.icu przy starcie
      await handleSyncFromIntervals(true);
    })();
  }, [loadWorkspaceData, loadIntervals, handleSyncFromIntervals, refreshAthletes]);

  const handlePushToIntervals = async (eventsToSync: CalendarWorkoutEvent[]) => {
    setSyncingIntervals(true);
    try {
      const res = await pushEventsToIntervalsIcu(eventsToSync, workouts);
      if (res.ok) {
        showToast('ok', `Wysłano ${res.count} treningów kolarskich do kalendarza Intervals.icu.`);
        await loadIntervals();
      } else {
        showToast('err', res.error || 'Nie udało się wysłać treningów do Intervals.icu.');
      }
    } finally {
      setSyncingIntervals(false);
    }
  };

  /**
   * Wysyła trening z biblioteki do kalendarza Intervals.icu na wybrany dzień, a potem pobiera
   * kalendarz, żeby trening był widoczny także tutaj. Ponowne wysłanie aktualizuje ten sam wpis.
   */
  const handleSendWorkoutToIntervals = async (workout: TrainerWorkout, date: string) => {
    const uid = user.uid;
    const res = await pushEventsToIntervalsIcu(
      [
        {
          id: `lib_${workout.id}_${date}`,
          ownerId: uid,
          date,
          title: workout.title,
          type: 'cycling',
          category: workout.category,
          workoutId: workout.id,
          durationMin: workout.durationMin,
          targetTss: workout.tss,
          status: 'planned',
        },
      ],
      [workout]
    );
    if (!res.ok) {
      showToast('err', res.error || 'Nie udało się wysłać treningu do Intervals.icu.');
      return;
    }
    await handleSyncFromIntervals(true);
    // Ten sam trening dodany wcześniej ręcznie na ten dzień zastępuje wersja z Intervals.icu.
    const stored = await fetchCalendarEvents(uid);
    if (res.eventIds?.some((id) => stored.some((e) => e.id === `icu_${id}`))) {
      const copies = stored.filter(
        (e) =>
          e.workoutId === workout.id &&
          e.date === date &&
          e.status === 'planned' &&
          e.source !== 'intervals' &&
          !e.planId
      );
      if (copies.length > 0) {
        const all = await applyCalendarChanges(uid, [], copies.map((e) => e.id));
        if (getActiveAthleteId() === uid) setCalendarEvents(all);
      }
    }
    showToast('ok', `Wysłano „${workout.title}” do Intervals.icu na ${date}.`);
  };

  const handleSaveHealthLogs = async (logs: GarminDailyHealth[]) => {
    const saved = await saveHealthLogs(user.uid, logs);
    setHealthLogs((prev) => {
      const map = new Map<string, GarminDailyHealth>();
      for (const item of prev) map.set(item.date, item);
      for (const item of saved) map.set(item.date, item);
      return [...map.values()].sort((a, b) => b.date.localeCompare(a.date));
    });
  };

  const handleSyncProfileHealthPatch = async (patch: {
    weightKg?: number;
    restingHr?: number;
    vo2max?: number;
  }) => {
    const nextProfile: Omit<AthleteProfile, 'uid'> = {
      ...activeProfile,
      weightKg: patch.weightKg ?? activeProfile.weightKg,
      restingHr: patch.restingHr ?? activeProfile.restingHr,
      vo2max: patch.vo2max ?? activeProfile.vo2max,
    };
    await saveAthleteProfile(user.uid, nextProfile, !profile);
    setProfile({ uid: user.uid, ...nextProfile });
    showToast('ok', 'Zaktualizowano wagę / tętno spoczynkowe / VO2max w profilu.');
  };


  const DEVICE_NAMES: Record<DeviceProvider, string> = { wahoo: 'Wahoo', hammerhead: 'Hammerhead' };

  const handleDeviceSync = useCallback(
    async (provider: DeviceProvider, silent: boolean) => {
      const connected = provider === 'wahoo' ? getWahooTokens() : getHammerheadTokens();
      if (!connected) return;
      setDeviceBusy((b) => ({ ...b, [provider]: 'sync' }));
      try {
        const res = provider === 'wahoo' ? await syncWahooActivities() : await syncHammerheadActivities();
        setDevices(readDevices());
        if (!silent) {
          if (res.ok) showToast('ok', `Pobrano z ${DEVICE_NAMES[provider]} ${res.count} aktywności z ostatnich 60 dni.`);
          else showToast('err', res.error);
        } else if (!res.ok) {
          showToast('err', `${DEVICE_NAMES[provider]}: ${res.error}`);
        }
      } finally {
        setDeviceBusy((b) => ({ ...b, [provider]: undefined }));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [showToast]
  );

  /** Zaplanowane jazdy z bazy treningów na najbliższe 14 dni – to, co wysyłamy na licznik. */
  const upcomingRidesForDevice = () => {
    const today = new Date();
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const from = iso(today);
    const to = iso(new Date(today.getTime() + 14 * 86400 * 1000));
    return calendarEvents.filter(
      (e) => e.type === 'cycling' && e.status === 'planned' && e.workoutId && e.date >= from && e.date <= to
    );
  };

  const handleDevicePush = async (provider: DeviceProvider) => {
    const events = upcomingRidesForDevice();
    if (events.length === 0) {
      showToast('err', 'Brak zaplanowanych jazd z bazy treningów na najbliższe 14 dni.');
      return;
    }
    setDeviceBusy((b) => ({ ...b, [provider]: 'push' }));
    try {
      const ftp = activeProfile?.ftpWatts || 200;
      const res =
        provider === 'wahoo'
          ? await pushEventsToWahoo(events, workouts, ftp)
          : await pushEventsToHammerhead(events, workouts);
      if (res.ok) {
        showToast(
          'ok',
          `Wysłano na ${DEVICE_NAMES[provider]} ${res.sent} ${res.sent === 1 ? 'trening' : 'treningów'}${
            res.skipped ? ` (pominięto ${res.skipped} bez struktury interwałów)` : ''
          }.`
        );
      } else showToast('err', res.error);
    } finally {
      setDeviceBusy((b) => ({ ...b, [provider]: undefined }));
    }
  };

  const handleAddStrengthSessions = async (
    newEvents: Array<Omit<CalendarWorkoutEvent, 'id' | 'ownerId'>>,
    replaceIds: string[]
  ) => {
    for (const id of replaceIds) {
      await deleteCalendarEvent(user.uid, id);
    }
    const stamp = Date.now();
    const created: CalendarWorkoutEvent[] = newEvents.map((ev, i) => ({
      ...ev,
      id: `str_${stamp}_${i}`,
      ownerId: user.uid,
    }));
    for (const ev of created) {
      await createCalendarEvent(user.uid, ev);
    }
    setCalendarEvents((prev) =>
      [...prev.filter((e) => !replaceIds.includes(e.id)), ...created].sort((a, b) =>
        a.date.localeCompare(b.date)
      )
    );
    showToast('ok', `Dodano ${created.length} sesji siłowych do kalendarza.`);
  };

  const switchAthlete = async (id: string, nextTab?: AppTabId) => {
    if (id === athleteId) {
      if (nextTab) navigateToTab(nextTab);
      return;
    }
    setActiveAthleteId(id);
    setAthleteId(id);
    setProfile(null);
    setPlans([]);
    setCalendarEvents([]);
    setTrexLogs([]);
    setHealthLogs([]);
    setIntervalsData(null);
    setStrava(readStrava());
    setDevices(readDevices());
    setSourcesCfg(readSources());
    try {
      setLastIntervalsSync(window.localStorage.getItem(scopedKey('intervalsLastSync', id)));
    } catch {
      setLastIntervalsSync(null);
    }
    if (nextTab) navigateToTab(nextTab);
    await loadWorkspaceData({ uid: id });
    const name = listAthleteEntries().find((a) => a.id === id)?.name;
    const p = await fetchAthleteProfile(id);
    showToast('ok', `Przełączono na zawodnika: ${p?.displayName || name || 'Zawodnik'}.`);
    void loadIntervals();
    void handleSyncFromIntervals(true);
    void handleStravaSync(true);
  };

  const handleAddAthlete = async (input: NewAthleteInput) => {
    const entry = addAthleteEntry(input.name);
    await saveAthleteProfile(
      entry.id,
      {
        displayName: entry.name,
        gender: 'mezczyzna',
        weightKg: input.weightKg,
        ftpWatts: input.ftpWatts,
        formLevel: input.formLevel,
        primaryGoal: 'ftp',
        weeklyFrequency: 3,
        preferredDays: [2, 4, 6],
        autoSyncGoogleCalendar: false,
      },
      true
    );
    await refreshAthletes();
    await switchAthlete(entry.id);
  };

  const handleDeleteAthlete = (a: AthleteSummary) => {
    if (a.shared) {
      setPendingConfirm({
        title: `Przestać prowadzić zawodnika ${a.name}?`,
        description:
          'Stracisz dostęp do jego danych. Dane zawodnika na jego koncie zostają bez zmian — może Cię dodać ponownie.',
        confirmLabel: 'Przestań prowadzić',
        destructive: true,
        run: async () => {
          const me = cloudAccountId();
          if (!me) return;
          await leaveAthlete(accountUidOfShared(a.id), me);
          if (a.id === athleteId) await switchAthlete(DEFAULT_ATHLETE_ID);
          await loadSharedAthletes();
          showToast('ok', `Nie prowadzisz już zawodnika ${a.name}.`);
        },
      });
      return;
    }
    setPendingConfirm({
      title: `Usunąć zawodnika ${a.name}?`,
      description:
        'Z tej przeglądarki znikną jego profil, plany, kalendarz, dane zdrowotne, dziennik TREX i połączenie z Intervals.icu. Tego nie da się cofnąć.',
      confirmLabel: 'Usuń zawodnika',
      destructive: true,
      run: async () => {
        const wasActive = a.id === athleteId;
        removeAthlete(a.id);
        if (wasActive) await switchAthlete(DEFAULT_ATHLETE_ID);
        await refreshAthletes();
        showToast('ok', `Usunięto zawodnika ${a.name}.`);
      },
    });
  };

  const rides = useMemo(
    () =>
      mergeRides(
        [
          ...fromIntervals(intervalsData?.activities || []),
          ...fromStrava(strava.activities),
          ...fromDevice(devices.wahoo.activities, 'wahoo'),
          ...fromDevice(devices.hammerhead.activities, 'hammerhead'),
        ],
        sourcesCfg.priority,
        sourcesCfg.overrides
      ),
    [intervalsData, strava.activities, devices, sourcesCfg]
  );

  const updateSources = (patch: Partial<ReturnType<typeof readSources>>) => {
    const next = { ...sourcesCfg, ...patch };
    if (patch.priority) saveSourcePriority(patch.priority);
    if (patch.overrides) saveSourceOverrides(patch.overrides);
    if (patch.markDuplicates !== undefined) saveMarkDuplicates(patch.markDuplicates);
    setSourcesCfg(next);
  };

  const sortedHealth = [...healthLogs].sort((a, b) => b.date.localeCompare(a.date));
  const latestHealth = sortedHealth[0] || null;
  const intervalsFtp = intervalsData?.athlete?.sportSettings?.find((s) => s.ftp)?.ftp;
  const intervalsWeight = intervalsData?.athlete?.icu_weight;
  const intervalsRestingHr = intervalsData?.athlete?.icu_resting_hr;

  return (
    <AppShell
      activeTab={activeTab}
      onNavigate={(tab) => navigateToTab(tab)}
      profile={activeProfile}
      athletes={athletes}
      activeAthleteId={athleteId}
      onSwitchAthlete={(id) => void switchAthlete(id)}
    >
      {toast && (
        <div
          role={toast.kind === 'err' ? 'alert' : 'status'}
          className="fixed z-40 left-4 right-4 bottom-[100px] lg:bottom-6 lg:left-auto lg:right-6 lg:max-w-md"
        >
          <div
            className={`flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm shadow-xl ${
              toast.kind === 'ok'
                ? 'bg-slate-900 text-slate-50'
                : 'bg-white border border-rose-200 text-slate-900'
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-white text-xs font-bold ${
                toast.kind === 'ok' ? 'bg-green-600' : 'bg-red-600'
              }`}
            >
              {toast.kind === 'ok' ? '✓' : '!'}
            </span>
            <span className="flex-1">{toast.text}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  const run = toast.action!.run;
                  setToast(null);
                  void run();
                }}
                className={`shrink-0 h-8 px-2.5 rounded-lg text-sm font-bold cursor-pointer ${
                  toast.kind === 'ok' ? 'text-orange-300 hover:bg-white/10' : 'text-brand-strong hover:bg-brand-soft'
                }`}
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Zamknij komunikat"
              className={`shrink-0 w-8 h-8 rounded-lg cursor-pointer ${
                toast.kind === 'ok' ? 'text-slate-300 hover:text-white' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              ×
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 py-5 sm:px-6 lg:px-10 lg:py-8">
        {sharedRole(athleteId) && (
          <p
            role="note"
            className="mb-4 px-4 py-3 rounded-xl border border-sky-200 bg-sky-50 text-sm text-sky-900"
          >
            Oglądasz dane zawodnika, który Ci je udostępnił.{' '}
            {sharedRole(athleteId) === 'edit'
              ? 'Możesz układać mu plan i kalendarz; profil, treningi z bazy i dziennik zmienia tylko on.'
              : 'To tylko podgląd — zmian nie da się zapisać.'}
          </p>
        )}
        {loadingWorkspace && !profile ? (
          <div role="status" aria-live="polite" className="flex flex-col gap-5 lg:gap-6">
            <span className="sr-only">Wczytywanie danych zawodnika…</span>
            <div className="flex flex-col gap-2" aria-hidden="true">
              <div className="h-3 w-28 rounded bg-line animate-pulse" />
              <div className="h-8 w-56 rounded-lg bg-line animate-pulse" />
              <div className="h-3 w-80 max-w-full rounded bg-line animate-pulse" />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5" aria-hidden="true">
              <div className="card-vl lg:col-span-2 gap-4">
                <div className="h-3 w-32 rounded bg-line animate-pulse" />
                <div className="h-6 w-2/3 rounded bg-line animate-pulse" />
                <div className="h-24 rounded-xl bg-surface-subtle animate-pulse" />
                <div className="flex gap-2">
                  <div className="h-10 w-36 rounded-[10px] bg-line animate-pulse" />
                  <div className="h-10 w-28 rounded-[10px] bg-surface-subtle animate-pulse" />
                </div>
              </div>
              <div className="card-vl gap-4">
                <div className="h-3 w-24 rounded bg-line animate-pulse" />
                <div className="h-28 w-28 mx-auto rounded-full bg-surface-subtle animate-pulse" />
                <div className="h-3 w-full rounded bg-line animate-pulse" />
              </div>
            </div>
            <div className="card-vl gap-3" aria-hidden="true">
              <div className="h-3 w-40 rounded bg-line animate-pulse" />
              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: 7 }, (_, i) => (
                  <div key={i} className="h-20 rounded-lg bg-surface-subtle animate-pulse" />
                ))}
              </div>
            </div>
          </div>
        ) : activeTab === 'kokpit' ? (
          <DashboardOverview
            profile={activeProfile}
            activePlan={plans[0] || null}
            calendarEvents={calendarEvents}
            workouts={workouts}
            latestHealth={latestHealth}
            intervalsWellness={intervalsData?.wellness || []}
            intervalsConfigured={Boolean(intervalsData?.configured)}
            lastIntervalsSync={lastIntervalsSync}
            pullingIntervals={pullingIntervals}
            onSyncIntervals={() => {
              void (async () => {
                await handleSyncFromIntervals(false);
                await loadIntervals();
              })();
            }}
            onNavigate={navigateToTab}
            onCompleteEvent={async (eventId) => {
              await updateCalendarEventStatus(user.uid, eventId, 'completed');
              setCalendarEvents((prev) =>
                prev.map((e) => (e.id === eventId ? { ...e, status: 'completed' } : e))
              );
              showToast('ok', 'Oznaczono trening jako ukończony.');
            }}
          />
        ) : activeTab === 'zawodnicy' ? (
          <AthletesView
            athletes={athletes}
            activeId={athleteId}
            activeName={activeProfile.displayName || 'Kolarz'}
            activeFtp={activeProfile.ftpWatts}
            activeWeight={activeProfile.weightKg}
            onSwitch={(id) => void switchAthlete(id)}
            onAdd={handleAddAthlete}
            onDelete={handleDeleteAthlete}
            onOpenProfile={() => navigateToTab('profil')}
            onNewPlan={(id) => void switchAthlete(id, 'ankieta')}
          />
        ) : activeTab === 'treningi' ? (
          <WorkoutLibraryView
            workouts={workouts}
            ftpWatts={activeProfile.ftpWatts}
            onSaveWorkout={handleSaveWorkout}
            onDeleteWorkout={handleDeleteWorkout}
            onScheduleWorkout={handleScheduleWorkout}
            onSendToIntervals={handleSendWorkoutToIntervals}
          />
        ) : activeTab === 'ankieta' ? (
          <PlanSurveyView
            key={athleteId}
            uid={user.uid}
            athletes={athletes}
            activeAthleteId={athleteId}
            onSelectAthlete={(id) => void switchAthlete(id)}
            onCreateAthlete={async (name, ftpWatts, weightKg) => {
              const entry = addAthleteEntry(name);
              await saveAthleteProfile(
                entry.id,
                {
                  displayName: entry.name,
                  gender: 'mezczyzna',
                  weightKg,
                  ftpWatts,
                  formLevel: 'sredniozaawansowany',
                  primaryGoal: 'ftp',
                  weeklyFrequency: 3,
                  preferredDays: [2, 4, 6],
                  autoSyncGoogleCalendar: false,
                },
                true
              );
              await refreshAthletes();
              await switchAthlete(entry.id);
            }}
            profile={activeProfile}
            workouts={workouts}
            googleCalendarConnected={false}
            onGenerateAndSavePlan={handleGenerateAndSavePlan}
          />
        ) : activeTab === 'kalendarz' ? (
          <CalendarPlannerView
            trexLogs={trexLogs}
            renderStrengthPlanner={(close) => (
              <StrengthPlannerView
                profile={activeProfile}
                calendarEvents={calendarEvents}
                onAddToCalendar={async (evs, ids) => {
                  await handleAddStrengthSessions(evs, ids);
                  close();
                }}
              />
            )}
            events={calendarEvents}
            workouts={workouts}
            googleEvents={[]}
            googleConnected={false}
            intervalsConfigured={Boolean(intervalsData?.configured)}
            syncingGoogle={false}
            syncingIntervals={syncingIntervals}
            onUpdateStatus={async (eventId, status) => {
              await updateCalendarEventStatus(user.uid, eventId, status);
              setCalendarEvents((prev) =>
                prev.map((e) => (e.id === eventId ? { ...e, status } : e))
              );
            }}
            onUpdateEvent={async (eventId, fields) => {
              const before = calendarEvents.find((e) => e.id === eventId);
              const uid = user.uid;
              const apply = async (f: typeof fields) => {
                await updateCalendarEventDetails(uid, eventId, f);
                setCalendarEvents((prev) =>
                  prev.map((e) => (e.id === eventId ? { ...e, ...f } : e)).sort((a, b) => a.date.localeCompare(b.date))
                );
              };
              await apply(fields);
              const moved =
                before &&
                fields.date !== before.date &&
                fields.title === before.title &&
                fields.durationMin === before.durationMin &&
                fields.targetTss === before.targetTss &&
                (fields.notes ?? '') === (before.notes ?? '');
              if (moved) {
                const d = new Date(`${fields.date}T12:00:00`);
                const label = d.toLocaleDateString('pl-PL', { weekday: 'long', day: '2-digit', month: '2-digit' });
                showToast('ok', `Przeniesiono „${before.title}” na ${label}.`, {
                  label: 'Cofnij',
                  run: async () => {
                    if (getActiveAthleteId() !== uid) return;
                    await apply({ ...fields, date: before.date });
                    showToast('ok', 'Przywrócono poprzedni dzień.');
                  },
                });
              } else {
                showToast('ok', 'Zaktualizowano trening w kalendarzu.');
              }
            }}
            onDeleteEvent={handleDeleteCalendarEvent}
            onCreateEvent={async (evInput) => {
              const created: CalendarWorkoutEvent = {
                ...evInput,
                id: `ev_${Date.now()}`,
                ownerId: user.uid,
              };
              await createCalendarEvent(user.uid, created);
              setCalendarEvents((prev) =>
                [...prev, created].sort((a, b) => a.date.localeCompare(b.date))
              );
              showToast('ok', `Dodano „${created.title}” na ${created.date}.`);
            }}
            onRequestGoogleSync={() => undefined}
            onRequestGoogleFetch={async () => undefined}
            onPushToIntervals={handlePushToIntervals}
            onPullFromIntervals={async () => {
              // plan z kalendarza Intervals.icu + świeża lista wykonanych aktywności
              await Promise.all([handleSyncFromIntervals(false), loadIntervals()]);
            }}
            pullingIntervals={pullingIntervals}
            lastIntervalsSync={lastIntervalsSync}
            ftpWatts={activeProfile.ftpWatts}
            rides={rides}
            markDuplicates={sourcesCfg.markDuplicates}
            onChooseRideSource={(key: string, source: RideSource) => {
              const best = rides.find((r) => r.key === key)?.all[0]?.source;
              const overrides = { ...sourcesCfg.overrides };
              if (source === best) delete overrides[key];
              else overrides[key] = source;
              updateSources({ overrides });
            }}
            intervalsEvents={intervalsData?.events || []}
          />
        ) : activeTab === 'dane' ? (
          <div className="flex flex-col gap-5 lg:gap-6">
            <header className="flex flex-col gap-4">
              <h1 className="sr-only lg:not-sr-only m-0 font-display text-[32px] font-bold tracking-[-0.02em]">
                Dane i forma
              </h1>
              <div role="tablist" aria-label="Źródło danych" className="flex p-1 rounded-xl bg-line self-stretch sm:self-start">
                {(
                  [
                    { id: 'intervals', label: 'Trening', source: 'Intervals.icu', icon: Activity },
                    { id: 'garmin', label: 'Zdrowie', source: 'Garmin', icon: HeartPulse },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  const active = dataSubTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setDataSubTab(t.id)}
                      className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[10px] text-sm font-semibold cursor-pointer transition-colors ${
                        active ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${t.id === 'intervals' ? 'text-source-intervals' : 'text-source-garmin'}`} />
                      {t.label}
                      <span className="hidden sm:inline font-normal text-ink-faint">· {t.source}</span>
                    </button>
                  );
                })}
              </div>
            </header>

            {dataSubTab === 'garmin' ? (
              <GarminHealthView
                profile={activeProfile}
                healthLogs={sortedHealth}
                intervalsWellness={intervalsData?.wellness || []}
                onSaveHealthLogs={handleSaveHealthLogs}
                onSyncProfileMetrics={handleSyncProfileHealthPatch}
              />
            ) : (
              <IntervalsAnalyticsView
                profile={activeProfile}
                calendarEvents={calendarEvents}
                intervalsData={intervalsData}
                loading={loadingIntervals}
                onRefresh={async () => {
                  await loadIntervals();
                  await handleSyncFromIntervals(true);
                }}
                onUpdateFtpWeightFromIntervals={async (ftpWatts, weightKg) => {
                  const nextProfile: Omit<AthleteProfile, 'uid'> = {
                    ...activeProfile,
                    ftpWatts,
                    weightKg,
                  };
                  await saveAthleteProfile(user.uid, nextProfile, !profile);
                  setProfile({ uid: user.uid, ...nextProfile });
                  showToast('ok', `Zaktualizowano profil: ${ftpWatts} W · ${weightKg} kg.`);
                }}
              />
            )}
          </div>
        ) : activeTab === 'integracje' ? (
          <IntegrationsView
            key={athleteId}
            athleteName={activeProfile.displayName || "Zawodnik"}
            intervals={{
              configured: Boolean(intervalsData?.configured),
              athleteId: getIntervalsCredentials()?.athleteId,
              lastSync: lastIntervalsSync,
              activities: intervalsData?.activities?.length ?? 0,
            }}
            syncingIntervals={pullingIntervals || loadingIntervals}
            onIntervalsSync={async () => {
              await loadIntervals();
              await handleSyncFromIntervals(false);
            }}
            onIntervalsConnect={() => navigateToTab('dane', 'intervals')}
            onIntervalsDisconnect={() =>
              setPendingConfirm({
                title: 'Rozłączyć Intervals.icu?',
                description:
                  'Klucz API zostanie usunięty z tej przeglądarki. Treningi już pobrane do kalendarza zostaną. Żeby połączyć ponownie, wkleisz klucz jeszcze raz.',
                confirmLabel: 'Rozłącz',
                destructive: true,
                run: async () => {
                  clearIntervalsCredentials();
                  await loadIntervals();
                  showToast('ok', 'Rozłączono Intervals.icu.');
                },
              })
            }
            strava={{
              app: strava.app,
              tokens: strava.tokens,
              lastSync: strava.lastSync,
              activities: strava.activities.length,
            }}
            syncingStrava={syncingStrava}
            onStravaConnect={async (creds) => {
              saveStravaApp(creds);
              const res = await startStravaLogin();
              if (!res.ok) showToast('err', res.error || 'Nie udało się otworzyć logowania Stravy.');
            }}
            onStravaSync={() => handleStravaSync(false)}
            onStravaDisconnect={() =>
              setPendingConfirm({
                title: 'Rozłączyć Stravę?',
                description:
                  'White Socks Club cofnie swój dostęp w Stravie i usunie pobrane jazdy z tej przeglądarki. Dane aplikacji (Client ID) zostaną, więc połączysz się ponownie jednym kliknięciem.',
                confirmLabel: 'Rozłącz',
                destructive: true,
                run: async () => {
                  await disconnectStrava();
                  setStrava(readStrava());
                  showToast('ok', 'Rozłączono Stravę.');
                },
              })
            }
            devices={{
              wahoo: {
                clientId: devices.wahoo.app?.clientId || WAHOO_CLUB_CLIENT_ID,
                connected: devices.wahoo.connected,
                lastSync: devices.wahoo.lastSync,
                activities: devices.wahoo.activities.length,
                busy: deviceBusy.wahoo,
              },
              hammerhead: {
                clientId: devices.hammerhead.app?.clientId ?? '',
                clientSecret: devices.hammerhead.app?.clientSecret ?? '',
                connected: devices.hammerhead.connected,
                lastSync: devices.hammerhead.lastSync,
                activities: devices.hammerhead.activities.length,
                busy: deviceBusy.hammerhead,
              },
            }}
            upcomingRides={upcomingRidesForDevice().length}
            onDeviceConnect={async (provider, creds) => {
              const res =
                provider === 'wahoo'
                  ? await startWahooLogin(creds.clientId)
                  : await startHammerheadLogin({ clientId: creds.clientId, clientSecret: creds.clientSecret ?? '' });
              if (!res.ok) showToast('err', res.error || 'Nie udało się otworzyć logowania.');
            }}
            onDeviceSync={(provider) => handleDeviceSync(provider, false)}
            onDevicePush={handleDevicePush}
            onDeviceDisconnect={(provider) =>
              setPendingConfirm({
                title: `Rozłączyć ${DEVICE_NAMES[provider]}?`,
                description: `White Socks Club cofnie swój dostęp w ${DEVICE_NAMES[provider]} i usunie pobrane aktywności z tej przeglądarki.${
                  provider === 'hammerhead' ? ' Hammerhead usunie też treningi wysłane z White Socks Club.' : ''
                } Dane aplikacji zostaną, więc połączysz się ponownie jednym kliknięciem.`,
                confirmLabel: 'Rozłącz',
                destructive: true,
                run: async () => {
                  if (provider === 'wahoo') await disconnectWahoo();
                  else await disconnectHammerhead();
                  setDevices(readDevices());
                  showToast('ok', `Rozłączono ${DEVICE_NAMES[provider]}.`);
                },
              })
            }
            healthDays={healthLogs.length}
            onOpenGarmin={() => navigateToTab('dane', 'garmin')}
            priority={sourcesCfg.priority}
            onReorder={(priority) => updateSources({ priority })}
            markDuplicates={sourcesCfg.markDuplicates}
            onToggleMark={(markDuplicates) => updateSources({ markDuplicates })}
            duplicates={rides.filter((r) => r.all.length > 1).length}
            manualChoices={Object.keys(sourcesCfg.overrides).length}
            onClearManual={() => updateSources({ overrides: {} })}
          />
        ) : activeTab === 'profil' ? (
          <ProfileView
            profile={activeProfile}
            latestHealth={latestHealth}
            intervalsFtp={intervalsFtp}
            intervalsWeight={intervalsWeight}
            intervalsRestingHr={intervalsRestingHr}
            onSaveProfile={handleSaveProfileEditor}
            onNavigateToHealth={() => navigateToTab('dane', 'garmin')}
          />
        ) : (
          <TrexModuleView
            logs={trexLogs}
            calendarEvents={calendarEvents}
            profile={activeProfile}
            onAddPlannerSessions={handleAddStrengthSessions}
            onLogSession={async (logInput) => {
              const created: TrexSessionLog = {
                ...logInput,
                id: `trex_${Date.now()}`,
                ownerId: user.uid,
              };
              await createTrexLog(user.uid, created);
              setTrexLogs((prev) => [created, ...prev]);
            }}
          />
        )}
      </main>

      <ConfirmationModal
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        details={pendingConfirm?.details}
        confirmLabel={pendingConfirm?.confirmLabel || 'Potwierdź'}
        destructive={pendingConfirm?.destructive}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null);
        }}
        onConfirm={async () => {
          if (!pendingConfirm) return;
          setConfirmBusy(true);
          try {
            await pendingConfirm.run();
            setPendingConfirm(null);
          } finally {
            setConfirmBusy(false);
          }
        }}
      />
    </AppShell>
  );
}
