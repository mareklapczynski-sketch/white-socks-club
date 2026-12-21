import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  FileUp,
  HeartPulse,
  Link2,
  LogOut,
  Moon,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import { HealthGuideButton, HealthGuideDialog, HealthGuideSection } from './HealthGuideDialog';
import {
  computeReadinessAssessment,
  convertIntervalsWellnessToGarminHealth,
  fetchGarminAuthUrl,
  fetchGarminHealthMetrics,
  fetchGarminStatus,
  isTrustedOAuthOrigin,
  logoutGarmin,
  parseGarminExportFile,
} from '../services/garminService';
import {
  AthleteProfile,
  GarminDailyHealth,
  IntervalsWellnessPoint,
} from '../types/training';

interface GarminHealthViewProps {
  profile: AthleteProfile;
  healthLogs: GarminDailyHealth[];
  intervalsWellness: IntervalsWellnessPoint[];
  onSaveHealthLogs: (logs: GarminDailyHealth[]) => Promise<void>;
  onSyncProfileMetrics: (patch: {
    weightKg?: number;
    restingHr?: number;
    vo2max?: number;
  }) => Promise<void>;
}

export const GarminHealthView: React.FC<GarminHealthViewProps> = ({
  profile,
  healthLogs,
  intervalsWellness,
  onSaveHealthLogs,
  onSyncProfileMetrics,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const [garminConfigured, setGarminConfigured] = useState(false);
  const [garminConnected, setGarminConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const refreshGarminData = async () => {
    setSyncing(true);
    setError(null);
    try {
      const resp = await fetchGarminHealthMetrics();
      setGarminConfigured(resp.configured);
      setGarminConnected(resp.connected);
      if (resp.error) {
        setError(resp.error);
      } else if (resp.metrics.length > 0) {
        await onSaveHealthLogs(resp.metrics);
        setNotice(`Zsynchronizowano ${resp.metrics.length} dni danych zdrowotnych z Garmin Connect.`);
      } else if (resp.connected) {
        setNotice('Konto Garmin Connect jest połączone. Brak nowych rekordów w oknie ostatnich 5 dni.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd odczytu Garmin Connect.');
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    fetchGarminStatus()
      .then((s) => {
        setGarminConfigured(s.configured);
        setGarminConnected(s.connected);
      })
      .catch(() => {
        setGarminConfigured(false);
        setGarminConnected(false);
      });
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(null);
        setGarminConnected(true);
        void refreshGarminData();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(event.data.error || 'Autoryzacja Garmin Connect została przerwana.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, []);

  const handleConnectGarmin = async () => {
    setError(null);
    setNotice(null);
    setConnecting(true);
    try {
      const authUrl = await fetchGarminAuthUrl();
      const popup = window.open(authUrl, 'oauth_popup', 'width=600,height=720');
      if (!popup) {
        setConnecting(false);
        setError('Zezwól na wyskakujące okna w przeglądarce, aby połączyć konto Garmin Connect.');
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        try {
          const status = await fetchGarminStatus();
          setGarminConfigured(status.configured);
          setGarminConnected(status.connected);
          if (status.connected) {
            void refreshGarminData();
          }
        } catch {
          // ignore manual close status error
        }
      }, 500);
    } catch (err) {
      setConnecting(false);
      setError(err instanceof Error ? err.message : 'Nie udało się uruchomić połączenia z Garmin.');
    }
  };

  const handleDisconnectGarmin = async () => {
    await logoutGarmin();
    setGarminConnected(false);
    setNotice('Rozłączono sesję Garmin Connect.');
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setError(null);
    setNotice(null);

    try {
      const allParsed: GarminDailyHealth[] = [];
      for (const file of Array.from(files)) {
        const text = await file.text();
        const parsed = parseGarminExportFile(text, file.name);
        allParsed.push(...parsed);
      }

      if (allParsed.length === 0) {
        setError(
          'Nie znaleziono rozpoznawalnych metryk zdrowotnych (obsługiwane pliki: UDSFile_*.json, sleepData_*.json, hrv_*.json oraz eksport CSV Garmin Connect).'
        );
        return;
      }

      await onSaveHealthLogs(allParsed);
      setNotice(`Zaimportowano i zapisano ${allParsed.length} rekordów dni z eksportu Garmin.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd podczas importu pliku Garmin.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const intervalsGarminCandidates = useMemo(
    () => convertIntervalsWellnessToGarminHealth(intervalsWellness),
    [intervalsWellness]
  );

  const handleImportFromIntervalsWellness = async () => {
    if (intervalsGarminCandidates.length === 0) return;
    setError(null);
    setSyncing(true);
    try {
      await onSaveHealthLogs(intervalsGarminCandidates);
      setNotice(
        `Zapisano ${intervalsGarminCandidates.length} dni danych zdrowotnych (HR spoczynkowe, HRV, sen, waga) zsynchronizowanych przez Intervals.icu.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd zapisu danych wellness.');
    } finally {
      setSyncing(false);
    }
  };

  const sortedLogs = useMemo(
    () => [...healthLogs].sort((a, b) => b.date.localeCompare(a.date)),
    [healthLogs]
  );
  const latest = sortedLogs[0] || null;
  const [guide, setGuide] = useState<HealthGuideSection | null>(null);
  const readiness = useMemo(
    () => computeReadinessAssessment(latest, sortedLogs),
    [latest, sortedLogs]
  );

  // Build clean dual trend SVG (HRV & Sleep over time)
  const chartSeries = useMemo(() => {
    const chrono = [...sortedLogs].slice(0, 21).reverse();
    if (chrono.length < 2) return null;
    const w = 720;
    const h = 190;
    const pad = 24;

    const sleepVals = chrono.map((d) => d.sleepHours ?? 7);
    const hrvVals = chrono.map((d) => d.hrvMs ?? 55);
    const rhrVals = chrono.map((d) => d.restingHr ?? 52);

    const toX = (idx: number) =>
      pad + (idx / Math.max(1, chrono.length - 1)) * (w - pad * 2);

    const scalePath = (vals: number[], minFloor: number, maxCeil: number) => {
      const minV = Math.min(minFloor, ...vals);
      const maxV = Math.max(maxCeil, ...vals);
      const span = Math.max(4, maxV - minV);
      return vals
        .map((v, i) => {
          const y = pad + (1 - (v - minV) / span) * (h - pad * 2);
          return `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(' ');
    };

    return {
      w,
      h,
      firstDate: chrono[0].date,
      lastDate: chrono[chrono.length - 1].date,
      sleepPath: scalePath(sleepVals, 4, 10),
      hrvPath: scalePath(hrvVals, 30, 90),
      rhrPath: scalePath(rhrVals, 40, 75),
    };
  }, [sortedLogs]);

  const canSyncToProfile = Boolean(
    latest && (latest.weightKg || latest.restingHr || latest.vo2max)
  );

  const fmtDate = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-');
    return `${d}.${m}.${y}`;
  };
  const DAY_SHORT = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So'];
  const hm = (h: number) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
  const sleep7 = [...sortedLogs].filter((d) => d.sleepHours !== undefined).slice(0, 7).reverse();

  const toneCls =
    readiness.tone === 'high'
      ? 'border-green-200 bg-green-50'
      : readiness.tone === 'moderate'
        ? 'border-amber-200 bg-amber-50'
        : readiness.tone === 'low'
          ? 'border-red-200 bg-red-50'
          : 'border-line bg-surface';

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      {/* Źródła danych zdrowotnych */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-sm text-ink-muted">
          <span
            className={`w-2 h-2 rounded-full ${garminConnected || sortedLogs.length > 0 ? 'bg-green-600' : 'bg-slate-400'}`}
            aria-hidden="true"
          />
          {garminConnected
            ? 'Garmin Connect połączony'
            : sortedLogs.length > 0
              ? `Zapisane dni: ${sortedLogs.length} · ostatni ${fmtDate(sortedLogs[0].date)}`
              : 'Brak danych zdrowotnych'}
        </span>
        <div className="flex flex-wrap gap-2">
          {intervalsGarminCandidates.length > 0 && (
            <button type="button" onClick={handleImportFromIntervalsWellness} disabled={syncing} className="btn-vl-primary">
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              Pobierz z Intervals.icu ({intervalsGarminCandidates.length} dni)
            </button>
          )}
          {garminConnected ? (
            <>
              <button type="button" onClick={refreshGarminData} disabled={syncing} className="btn-vl">
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Synchronizuję…' : 'Synchronizuj Garmin'}
              </button>
              <button type="button" onClick={handleDisconnectGarmin} className="btn-vl">
                <LogOut className="w-4 h-4" />
                Rozłącz
              </button>
            </>
          ) : garminConfigured ? (
            <button type="button" onClick={handleConnectGarmin} disabled={connecting} className="btn-vl">
              <Link2 className="w-4 h-4" />
              {connecting ? 'Autoryzacja…' : 'Połącz Garmin Connect'}
            </button>
          ) : null}
        </div>
      </div>

      {!garminConfigured && intervalsGarminCandidates.length === 0 && sortedLogs.length === 0 && (
        <div className="card-vl">
          <h2 className="m-0 text-base font-bold">Jak dostać dane z zegarka Garmin?</h2>
          <p className="m-0 text-sm text-ink-muted leading-relaxed max-w-3xl">
            Garmin nie wydaje prywatnych kluczy API. Najprościej: w <strong>Intervals.icu → Settings → Garmin Connect</strong>{' '}
            połącz konto i zaznacz <em>Download wellness data</em>, a potem połącz Intervals.icu w zakładce Trening.
            Pojawi się tu przycisk „Pobierz z Intervals.icu”. Możesz też wczytać plik z eksportu Garmin w sekcji
            Zaawansowane niżej.
          </p>
          <a href="https://intervals.icu/settings" target="_blank" rel="noreferrer" className="btn-vl self-start">
            Otwórz ustawienia Intervals.icu
          </a>
        </div>
      )}

      {notice && (
        <div role="status" className="p-3.5 rounded-xl border border-green-200 bg-green-50 text-sm text-green-800">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Gotowość */}
      <section className={`rounded-[14px] border p-5 lg:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 ${toneCls}`}>
        <div className="flex flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="eyebrow-vl">Gotowość{latest ? ` · ${fmtDate(latest.date)}` : ''}</span>
            <HealthGuideButton onClick={() => setGuide('gotowosc')} label="Jak czytać dane zdrowotne" />
          </span>
          <span className="font-display text-xl font-bold">{readiness.label}</span>
          <p className="m-0 text-sm text-ink-secondary max-w-3xl">{readiness.advice}</p>
        </div>
        {canSyncToProfile && latest && (
          <button
            type="button"
            onClick={() =>
              onSyncProfileMetrics({ weightKg: latest.weightKg, restingHr: latest.restingHr, vo2max: latest.vo2max })
            }
            className="btn-vl shrink-0 !h-auto min-h-10 py-2 text-left"
          >
            <UserCheck className="w-4 h-4 text-brand shrink-0" />
            Przenieś do profilu<span className="hidden sm:inline">: waga, tętno, VO2max</span>
          </button>
        )}
      </section>

      {/* Wskaźniki */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          {
            label: 'Sen',
            icon: <Moon className="w-4 h-4 text-indigo-500" />,
            value: latest?.sleepHours !== undefined ? `${hm(latest.sleepHours)} h` : '—',
            sub: latest?.sleepScore !== undefined ? `Wynik ${latest.sleepScore}/100` : latest?.deepSleepMin !== undefined ? `Głęboki ${latest.deepSleepMin} min` : '',
          },
          {
            label: 'HRV (noc)',
            icon: <Activity className="w-4 h-4 text-green-600" />,
            value: latest?.hrvMs !== undefined ? `${latest.hrvMs} ms` : '—',
            sub: '',
          },
          {
            label: 'Tętno spocz.',
            icon: <HeartPulse className="w-4 h-4 text-red-600" />,
            value: latest?.restingHr !== undefined ? `${latest.restingHr} bpm` : profile.restingHr ? `${profile.restingHr} bpm` : '—',
            sub: latest?.restingHr === undefined && profile.restingHr ? 'z profilu' : '',
          },
          {
            label: 'Body Battery',
            icon: <BatteryCharging className="w-4 h-4 text-sky-600" />,
            value: latest?.bodyBatteryHigh !== undefined ? `${latest.bodyBatteryHigh}` : '—',
            sub: latest?.stressAvg !== undefined ? `Stres ${latest.stressAvg}` : '',
          },
          {
            label: 'Kroki',
            icon: null,
            value: latest?.steps !== undefined ? latest.steps.toLocaleString('pl-PL') : '—',
            sub: `VO2max ${latest?.vo2max ?? profile.vo2max ?? '—'} · ${latest?.weightKg ?? profile.weightKg} kg`,
          },
        ].map((k, i) => {
          const sectionFor: Array<HealthGuideSection | null> = ['sen', 'hrv', 'tetno', 'bodybattery', null];
          const target = sectionFor[i];
          const body = (
            <>
              <span className="flex items-center justify-between text-xs text-ink-muted">
                {k.label}
                {k.icon}
              </span>
              <span className="font-mono-tabular text-2xl font-bold">{k.value}</span>
              {k.sub && <span className="font-mono-tabular text-xs text-ink-faint">{k.sub}</span>}
            </>
          );
          return target ? (
            <button
              key={k.label}
              type="button"
              onClick={() => setGuide(target)}
              title={`${k.label}: jak czytać`}
              className="card-vl !p-4 !gap-1 text-left cursor-pointer hover:border-line-strong"
            >
              {body}
            </button>
          ) : (
            <div key={k.label} className="card-vl !p-4 !gap-1">
              {body}
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 lg:gap-6">
        {/* Sen 7 dni */}
        <section className="card-vl" aria-labelledby="sleep-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="sleep-title" className="eyebrow-vl m-0">Sen · {sleep7.length || 7} nocy</h2>
            <HealthGuideButton onClick={() => setGuide('sen')} />
          </div>
          {sleep7.length === 0 ? (
            <p className="m-0 py-8 text-center text-sm text-ink-muted">Brak danych o śnie.</p>
          ) : (
            <div
              role="img"
              aria-label={`Sen w ostatnich nocach: od ${hm(Math.min(...sleep7.map((d) => d.sleepHours!)))} do ${hm(Math.max(...sleep7.map((d) => d.sleepHours!)))} h`}
              className="flex items-end gap-2 h-40"
            >
              {sleep7.map((d) => {
                const h = d.sleepHours!;
                const dt = new Date(`${d.date}T12:00:00`);
                return (
                  <div key={d.id} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="font-mono-tabular text-[11px] text-ink-muted">{hm(h)}</span>
                    <div
                      className={`w-full rounded-t-md ${h >= 7 ? 'bg-indigo-500' : h >= 6 ? 'bg-indigo-300' : 'bg-amber-400'}`}
                      style={{ height: `${Math.min(100, (h / 10) * 100) * 0.72}%` }}
                    />
                    <span className="text-[11px] font-semibold text-ink-faint">{DAY_SHORT[dt.getDay()]}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Trend */}
        <section className="card-vl lg:col-span-2" aria-labelledby="trend-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="trend-title" className="eyebrow-vl m-0">HRV, sen i tętno spoczynkowe · trend</h2>
              <HealthGuideButton onClick={() => setGuide('trend')} />
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted">
              <button type="button" onClick={() => setGuide('sen')} className="inline-flex items-center gap-1.5 bg-transparent border-0 p-0 text-inherit cursor-pointer hover:text-ink"><span className="w-3 h-[3px] rounded bg-indigo-600" />Sen</button>
              <button type="button" onClick={() => setGuide('hrv')} className="inline-flex items-center gap-1.5 bg-transparent border-0 p-0 text-inherit cursor-pointer hover:text-ink"><span className="w-3 h-[3px] rounded bg-green-600" />HRV</button>
              <button type="button" onClick={() => setGuide('tetno')} className="inline-flex items-center gap-1.5 bg-transparent border-0 p-0 text-inherit cursor-pointer hover:text-ink"><span className="w-3 h-[3px] rounded bg-red-500" />Tętno spocz.</button>
            </div>
          </div>
          {!chartSeries ? (
            <p className="m-0 py-10 text-center text-sm text-ink-muted">
              Za mało zapisanych dni, żeby pokazać trend. Pobierz dane z Intervals.icu albo wczytaj plik z Garmina.
            </p>
          ) : (
            <div className="flex flex-col gap-1">
            <svg
              role="img"
              aria-label={`Trend od ${fmtDate(chartSeries.firstDate)} do ${fmtDate(chartSeries.lastDate)}`}
              viewBox={`0 0 ${chartSeries.w} ${chartSeries.h}`}
              className="w-full h-40 sm:h-48 overflow-visible"
              preserveAspectRatio="none"
            >
              <path d={chartSeries.sleepPath} fill="none" stroke="#4f46e5" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
              <path d={chartSeries.hrvPath} fill="none" stroke="#16a34a" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
              <path d={chartSeries.rhrPath} fill="none" stroke="#ef4444" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
              <div className="flex justify-between font-mono-tabular text-[11px] text-ink-faint" aria-hidden="true">
                <span>{fmtDate(chartSeries.firstDate)}</span>
                <span>{fmtDate(chartSeries.lastDate)}</span>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Dziennik */}
      <section className="card-vl !p-0 !gap-0 overflow-hidden" aria-labelledby="log-title">
        <div className="px-5 py-4 lg:px-6 border-b border-line">
          <h2 id="log-title" className="eyebrow-vl m-0">Dziennik zdrowia · {sortedLogs.length} dni</h2>
        </div>
        {sortedLogs.length === 0 ? (
          <p className="m-0 p-8 text-center text-sm text-ink-muted">Brak zapisanych pomiarów dziennych.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-ink-faint whitespace-nowrap">
                  <th className="px-5 lg:px-6 py-3 font-semibold">Data</th>
                  <th className="px-3 py-3 font-semibold text-right">Sen</th>
                  <th className="px-3 py-3 font-semibold text-right">Tętno</th>
                  <th className="px-3 py-3 font-semibold text-right">HRV</th>
                  <th className="px-3 py-3 font-semibold text-right">Body Batt.</th>
                  <th className="px-3 py-3 font-semibold text-right">Stres</th>
                  <th className="px-3 py-3 font-semibold text-right">Kroki</th>
                  <th className="px-5 lg:px-6 py-3 font-semibold text-right">Waga</th>
                </tr>
              </thead>
              <tbody className="font-mono-tabular whitespace-nowrap">
                {sortedLogs.slice(0, 30).map((row) => (
                  <tr key={row.id} className="border-t border-line hover:bg-surface-subtle">
                    <td className="px-5 lg:px-6 py-3 whitespace-nowrap">{fmtDate(row.date)}</td>
                    <td className="px-3 py-3 text-right">{row.sleepHours !== undefined ? `${hm(row.sleepHours)} h` : '—'}</td>
                    <td className="px-3 py-3 text-right">{row.restingHr !== undefined ? row.restingHr : '—'}</td>
                    <td className="px-3 py-3 text-right font-semibold text-green-700">{row.hrvMs !== undefined ? `${row.hrvMs} ms` : '—'}</td>
                    <td className="px-3 py-3 text-right">
                      {row.bodyBatteryHigh !== undefined ? `${row.bodyBatteryLow ?? '—'}–${row.bodyBatteryHigh}` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right">{row.stressAvg !== undefined ? row.stressAvg : '—'}</td>
                    <td className="px-3 py-3 text-right">{row.steps !== undefined ? row.steps.toLocaleString('pl-PL') : '—'}</td>
                    <td className="px-5 lg:px-6 py-3 text-right">{row.weightKg !== undefined ? `${row.weightKg} kg` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Zaawansowane */}
      <details className="card-vl !gap-3 group">
        <summary className="eyebrow-vl cursor-pointer list-none flex items-center justify-between">
          Zaawansowane · import plików z Garmin Connect
          <span className="text-ink-faint group-open:rotate-180 transition-transform" aria-hidden="true">▾</span>
        </summary>
        <p className="m-0 text-sm text-ink-muted">
          Obsługiwane pliki z eksportu Garmin Connect: <code className="font-mono-tabular">UDSFile_*.json</code>,{' '}
          <code className="font-mono-tabular">sleepData_*.json</code>, <code className="font-mono-tabular">hrv_*.json</code> oraz CSV.
          Możesz wybrać kilka naraz.
        </p>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".json,.csv,application/json,text/csv"
          onChange={handleFileImport}
          className="hidden"
        />
        <button type="button" onClick={() => fileInputRef.current?.click()} className="btn-vl self-start">
          <FileUp className="w-4 h-4" />
          Wczytaj JSON / CSV
        </button>
      </details>
      <HealthGuideDialog open={guide !== null} section={guide ?? undefined} onClose={() => setGuide(null)} />
    </div>
  );
};
