import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Check, HeartPulse, RefreshCw, Save, UserCheck } from 'lucide-react';
import {
  AthleteGender,
  AthleteProfile,
  FormLevel,
  GarminDailyHealth,
  TrainingGoal,
} from '../types/training';
import { FORM_LABELS, GOAL_LABELS } from '../utils/planGenerator';
import { DataBackupCard } from './DataBackupCard';
import { AccountCard } from './AccountCard';
import { SharingCard } from './SharingCard';

interface ProfileViewProps {
  profile: AthleteProfile;
  latestHealth: GarminDailyHealth | null;
  intervalsFtp?: number;
  intervalsWeight?: number;
  intervalsRestingHr?: number;
  onSaveProfile: (nextProfile: Omit<AthleteProfile, 'uid'>) => Promise<void>;
  onNavigateToHealth: () => void;
}

const WEEKDAYS = [
  { id: 1, short: 'Pn' },
  { id: 2, short: 'Wt' },
  { id: 3, short: 'Śr' },
  { id: 4, short: 'Cz' },
  { id: 5, short: 'Pt' },
  { id: 6, short: 'Sb' },
  { id: 7, short: 'Nd' },
];

const GENDER_OPTIONS: Array<{ id: AthleteGender; label: string }> = [
  { id: 'mezczyzna', label: 'Mężczyzna' },
  { id: 'kobieta', label: 'Kobieta' },
  { id: 'inne', label: 'Inna' },
];

function getWkgTier(wkg: number, gender: AthleteGender): string {
  const offset = gender === 'kobieta' ? -0.55 : 0;
  if (wkg >= 5.0 + offset) return 'Poziom Elita / Pro';
  if (wkg >= 4.2 + offset) return 'Zaawansowany ścigant (Kat. 2–3)';
  if (wkg >= 3.4 + offset) return 'Mocny amator / Gran Fondo';
  if (wkg >= 2.6 + offset) return 'Średniozaawansowany kolarz szosowy';
  return 'Baza / Rekondycja';
}

function getBmiLabel(bmi: number): string {
  if (bmi < 18.5) return 'Niedowaga';
  if (bmi < 25) return 'Norma kolarska';
  if (bmi < 30) return 'Lekka nadwaga';
  return 'Powyżej normy';
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  latestHealth,
  intervalsFtp,
  intervalsWeight,
  intervalsRestingHr,
  onSaveProfile,
  onNavigateToHealth,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName || 'Kolarz');
  const [gender, setGender] = useState<AthleteGender>(profile.gender || 'mezczyzna');
  const [heightCm, setHeightCm] = useState<number>(profile.heightCm || 178);
  const [weightKg, setWeightKg] = useState<number>(profile.weightKg || 74);
  const [birthYear, setBirthYear] = useState<number>(profile.birthYear || 1990);
  const [ftpWatts, setFtpWatts] = useState<number>(profile.ftpWatts || 260);
  const [maxHr, setMaxHr] = useState<number>(profile.maxHr || 186);
  const [restingHr, setRestingHr] = useState<number>(profile.restingHr || 52);
  const [vo2max, setVo2max] = useState<number>(profile.vo2max || 54);
  const [formLevel, setFormLevel] = useState<FormLevel>(profile.formLevel);
  const [primaryGoal, setPrimaryGoal] = useState<TrainingGoal>(profile.primaryGoal);
  const [weeklyFrequency, setWeeklyFrequency] = useState<number>(profile.weeklyFrequency);
  const [preferredDays, setPreferredDays] = useState<number[]>(
    profile.preferredDays?.length > 0 ? profile.preferredDays : [2, 4, 6, 7]
  );
  const [autoSyncGoogleCalendar, setAutoSyncGoogleCalendar] = useState<boolean>(
    profile.autoSyncGoogleCalendar
  );

  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName || 'Kolarz');
    setGender(profile.gender || 'mezczyzna');
    setHeightCm(profile.heightCm || 178);
    setWeightKg(profile.weightKg || 74);
    setBirthYear(profile.birthYear || 1990);
    setFtpWatts(profile.ftpWatts || 260);
    setMaxHr(profile.maxHr || 186);
    setRestingHr(profile.restingHr || 52);
    setVo2max(profile.vo2max || 54);
    setFormLevel(profile.formLevel);
    setPrimaryGoal(profile.primaryGoal);
    setWeeklyFrequency(profile.weeklyFrequency);
    setPreferredDays(profile.preferredDays?.length > 0 ? profile.preferredDays : [2, 4, 6, 7]);
    setAutoSyncGoogleCalendar(profile.autoSyncGoogleCalendar);
  }, [profile]);

  const currentYear = new Date().getFullYear();
  const age = Math.max(12, Math.min(95, currentYear - (birthYear || 1990)));
  const wkg = useMemo(() => ftpWatts / Math.max(35, weightKg), [ftpWatts, weightKg]);
  const bmi = useMemo(() => {
    const m = Math.max(1.2, heightCm / 100);
    return weightKg / (m * m);
  }, [heightCm, weightKg]);

  const powerZones = useMemo(
    () => [
      { z: 'Z1 Regeneracja', pct: '< 55%', range: `< ${Math.round(ftpWatts * 0.55)} W` },
      { z: 'Z2 Tlenowa (Baza)', pct: '56–75%', range: `${Math.round(ftpWatts * 0.56)}–${Math.round(ftpWatts * 0.75)} W` },
      { z: 'Z3 Tempo', pct: '76–90%', range: `${Math.round(ftpWatts * 0.76)}–${Math.round(ftpWatts * 0.9)} W` },
      { z: 'Z4 Próg FTP', pct: '91–105%', range: `${Math.round(ftpWatts * 0.91)}–${Math.round(ftpWatts * 1.05)} W` },
      { z: 'Z5 VO2max', pct: '106–120%', range: `${Math.round(ftpWatts * 1.06)}–${Math.round(ftpWatts * 1.2)} W` },
      { z: 'Z6 Beztlenowa', pct: '> 121%', range: `> ${Math.round(ftpWatts * 1.21)} W` },
    ],
    [ftpWatts]
  );

  // Karvonen HR reserve zones
  const hrZones = useMemo(() => {
    const reserve = Math.max(40, maxHr - restingHr);
    const calc = (pct: number) => Math.round(restingHr + reserve * pct);
    return [
      { z: 'Z1 Regeneracja', range: `${calc(0.5)}–${calc(0.6)} bpm` },
      { z: 'Z2 Tlenowa', range: `${calc(0.6)}–${calc(0.7)} bpm` },
      { z: 'Z3 Tempo', range: `${calc(0.7)}–${calc(0.8)} bpm` },
      { z: 'Z4 Próg', range: `${calc(0.8)}–${calc(0.9)} bpm` },
      { z: 'Z5 VO2max', range: `${calc(0.9)}–${maxHr} bpm` },
    ];
  }, [maxHr, restingHr]);

  const toggleDay = (dayId: number) => {
    setPreferredDays((prev) => {
      if (prev.includes(dayId)) {
        if (prev.length <= 1) return prev;
        return prev.filter((d) => d !== dayId);
      }
      const next = [...prev, dayId].sort((a, b) => a - b);
      if (next.length > weeklyFrequency) {
        setWeeklyFrequency(next.length);
      }
      return next;
    });
  };

  const applyGarminOrIntervalsMetrics = () => {
    let applied = 0;
    if (latestHealth?.weightKg) {
      setWeightKg(latestHealth.weightKg);
      applied++;
    } else if (intervalsWeight) {
      setWeightKg(intervalsWeight);
      applied++;
    }
    if (latestHealth?.restingHr) {
      setRestingHr(latestHealth.restingHr);
      applied++;
    } else if (intervalsRestingHr) {
      setRestingHr(intervalsRestingHr);
      applied++;
    }
    if (latestHealth?.vo2max) {
      setVo2max(latestHealth.vo2max);
      applied++;
    }
    if (intervalsFtp) {
      setFtpWatts(intervalsFtp);
      applied++;
    }
    setSaveNotice(
      applied > 0
        ? `Wczytano ${applied} parametrów z połączonych danych Garmin / Intervals. Kliknij „Zapisz profil”, aby utrwalić.`
        : 'Brak nowych pomiarów wagi/HR/VO2max do wczytania.'
    );
  };

  const estimateMaxHr = () => {
    const tanaka = Math.round(208 - 0.7 * age);
    setMaxHr(tanaka);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveNotice(null);
    setSaveError(null);
    try {
      await onSaveProfile({
        email: profile.email,
        displayName: displayName.trim() || 'Kolarz',
        gender,
        heightCm,
        weightKg,
        birthYear,
        ftpWatts,
        maxHr,
        restingHr,
        vo2max,
        formLevel,
        primaryGoal,
        weeklyFrequency,
        preferredDays,
        autoSyncGoogleCalendar,
      });
      setSaveNotice('Profil zawodnika został zaktualizowany i zsynchronizowany w bazie.');
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Nie udało się zapisać profilu zawodnika.'
      );
    } finally {
      setSaving(false);
    }
  };

  const hasSyncableHealth = Boolean(
    latestHealth?.weightKg ||
      latestHealth?.restingHr ||
      latestHealth?.vo2max ||
      intervalsFtp ||
      intervalsWeight ||
      intervalsRestingHr
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Profil Zawodnika i Parametry Fizjologiczne
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Edytuj wzrost, wagę, płeć, rok urodzenia, FTP oraz strefy tętna. Dane automatycznie
            kalibrują generator planów i kalkulator stref mocy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasSyncableHealth && (
            <button
              type="button"
              onClick={applyGarminOrIntervalsMetrics}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-orange-600" />
              <span>Wczytaj z Garmin / Intervals</span>
            </button>
          )}
          <button
            type="button"
            onClick={onNavigateToHealth}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <HeartPulse className="w-3.5 h-3.5 text-orange-400" />
            <span>Panel zdrowia Garmin</span>
          </button>
        </div>
      </div>

      {saveNotice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-xs font-medium text-emerald-900">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{saveNotice}</span>
        </div>
      )}

      {saveError && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-medium text-rose-900">
          {saveError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          {/* Dane podstawowe */}
          <div className="space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-orange-600" />
              <span>Dane podstawowe i budowa ciała</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Imię lub pseudonim
                </label>
                <input
                  id="prof-name"
                  type="text"
                  maxLength={120}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="prof-birth" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Rok urodzenia ({age} lat)
                </label>
                <input
                  id="prof-birth"
                  type="number"
                  min={1930}
                  max={2015}
                  value={birthYear}
                  onChange={(e) => setBirthYear(Number(e.target.value) || 1990)}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">Płeć</span>
              <div className="grid grid-cols-3 gap-2.5">
                {GENDER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setGender(opt.id)}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      gender === opt.id
                        ? 'border-orange-600 bg-orange-50/70 text-slate-900 font-semibold'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prof-height" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Wzrost (cm)
                </label>
                <input
                  id="prof-height"
                  type="number"
                  min={100}
                  max={250}
                  value={heightCm}
                  onChange={(e) => setHeightCm(Number(e.target.value) || 175)}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="prof-weight" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Waga (kg)
                </label>
                <input
                  id="prof-weight"
                  type="number"
                  min={30}
                  max={250}
                  step={0.5}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value) || 70)}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Parametry mocy i HR */}
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-orange-600" />
              <span>Wydolność, FTP i Tętno</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="prof-ftp" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  FTP (W)
                </label>
                <input
                  id="prof-ftp"
                  type="number"
                  min={50}
                  max={800}
                  value={ftpWatts}
                  onChange={(e) => setFtpWatts(Number(e.target.value) || 220)}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="prof-maxhr" className="text-xs font-semibold text-slate-700">
                    HR max (bpm)
                  </label>
                  <button
                    type="button"
                    onClick={estimateMaxHr}
                    className="text-[11px] text-orange-600 hover:underline cursor-pointer"
                  >
                    Wylicz z wieku
                  </button>
                </div>
                <input
                  id="prof-maxhr"
                  type="number"
                  min={100}
                  max={240}
                  value={maxHr}
                  onChange={(e) => setMaxHr(Number(e.target.value) || 185)}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="prof-resthr" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  HR spoczynkowe
                </label>
                <input
                  id="prof-resthr"
                  type="number"
                  min={25}
                  max={130}
                  value={restingHr}
                  onChange={(e) => setRestingHr(Number(e.target.value) || 52)}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="prof-vo2" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  VO2max
                </label>
                <input
                  id="prof-vo2"
                  type="number"
                  min={15}
                  max={100}
                  step={0.5}
                  value={vo2max}
                  onChange={(e) => setVo2max(Number(e.target.value) || 52)}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Ustawienia treningowe */}
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <h2 className="font-display text-base font-bold text-slate-900">
              Domyślny profil treningowy i synchronizacja
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prof-form" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Aktualna forma
                </label>
                <select
                  id="prof-form"
                  value={formLevel}
                  onChange={(e) => setFormLevel(e.target.value as FormLevel)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {(Object.keys(FORM_LABELS) as FormLevel[]).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {FORM_LABELS[lvl].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="prof-goal" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Główny cel
                </label>
                <select
                  id="prof-goal"
                  value={primaryGoal}
                  onChange={(e) => setPrimaryGoal(e.target.value as TrainingGoal)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {(Object.keys(GOAL_LABELS) as TrainingGoal[]).map((g) => (
                    <option key={g} value={g}>
                      {GOAL_LABELS[g].title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label htmlFor="prof-freq" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Treningów tygodniowo
                </label>
                <select
                  id="prof-freq"
                  value={weeklyFrequency}
                  onChange={(e) => setWeeklyFrequency(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white font-mono-tabular"
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <option key={n} value={n}>
                      {n} dni / tydzień
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((day) => {
                  const active = preferredDays.includes(day.id);
                  return (
                    <button
                      key={day.id}
                      type="button"
                      onClick={() => toggleDay(day.id)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>
            </div>

          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Zapisywanie...' : 'Zapisz profil zawodnika'}</span>
            </button>
          </div>
        </div>

        {/* Right Summary & Zones */}
        <div className="lg:col-span-5 space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500">Moc względna</div>
              <div className="mt-1 text-2xl font-bold font-mono-tabular text-orange-600">
                {wkg.toFixed(2)} W/kg
              </div>
              <div className="mt-1 text-xs text-slate-600">{getWkgTier(wkg, gender)}</div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500">Wskaźnik BMI</div>
              <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
                {bmi.toFixed(1)}
              </div>
              <div className="mt-1 text-xs text-slate-600">
                {heightCm} cm · {weightKg} kg ({getBmiLabel(bmi)})
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900">
              Strefy mocy Coggan ({ftpWatts} W)
            </h2>
            <div className="divide-y divide-slate-100 text-xs">
              {powerZones.map((item) => (
                <div key={item.z} className="py-2 flex items-center justify-between">
                  <span className="font-medium text-slate-700">{item.z}</span>
                  <div className="flex items-center gap-3 font-mono-tabular">
                    <span className="text-slate-400">{item.pct}</span>
                    <span className="font-semibold text-slate-900 w-24 text-right">{item.range}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900">
              Strefy tętna Karvonen ({restingHr}–{maxHr} bpm)
            </h2>
            <div className="divide-y divide-slate-100 text-xs">
              {hrZones.map((item) => (
                <div key={item.z} className="py-2 flex items-center justify-between">
                  <span className="font-medium text-slate-700">{item.z}</span>
                  <span className="font-mono-tabular font-semibold text-slate-900">
                    {item.range}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </form>

      <AccountCard />

      <SharingCard athleteName={profile.displayName || ''} />

      <DataBackupCard />
    </div>
  );
};
