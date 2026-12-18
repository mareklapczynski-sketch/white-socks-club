import React, { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, KeyRound, LogOut, RefreshCw } from 'lucide-react';
import {
  clearIntervalsCredentials,
  IntervalsDashboardResponse,
  parseIntervalsCsv,
  saveIntervalsCredentials,
  testIntervalsCredentials,
} from '../services/intervalsService';
import {
  AthleteProfile,
  CalendarWorkoutEvent,
  IntervalsActivity,
  IntervalsWellnessPoint,
} from '../types/training';

interface IntervalsAnalyticsViewProps {
  profile: AthleteProfile;
  calendarEvents: CalendarWorkoutEvent[];
  intervalsData: IntervalsDashboardResponse | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onUpdateFtpWeightFromIntervals: (ftpWatts: number, weightKg: number) => Promise<void>;
}

export const IntervalsAnalyticsView: React.FC<IntervalsAnalyticsViewProps> = ({
  profile,
  calendarEvents,
  intervalsData,
  loading,
  onRefresh,
  onUpdateFtpWeightFromIntervals,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [csvActivities, setCsvActivities] = useState<IntervalsActivity[]>([]);
  const [csvNotice, setCsvNotice] = useState<string | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [athleteIdInput, setAthleteIdInput] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  const handleConnectIntervals = async (e: React.FormEvent) => {
    e.preventDefault();
    const creds = { apiKey: apiKeyInput.trim(), athleteId: athleteIdInput.trim() || '0' };
    if (!creds.apiKey) {
      setConnectError('Wklej klucz API z Intervals.icu.');
      return;
    }
    setConnecting(true);
    setConnectError(null);
    const test = await testIntervalsCredentials(creds);
    if (!test.ok) {
      setConnectError(test.error || 'Nie udało się połączyć z Intervals.icu.');
      setConnecting(false);
      return;
    }
    saveIntervalsCredentials(creds);
    setApiKeyInput('');
    setConnecting(false);
    await onRefresh();
  };

  const handleDisconnectIntervals = async () => {
    clearIntervalsCredentials();
    await onRefresh();
  };

  const activities: IntervalsActivity[] = useMemo(() => {
    if (intervalsData?.activities && intervalsData.activities.length > 0) {
      return [...intervalsData.activities].sort((a, b) =>
        b.start_date_local.localeCompare(a.start_date_local)
      );
    }
    if (csvActivities.length > 0) {
      return [...csvActivities].sort((a, b) => b.start_date_local.localeCompare(a.start_date_local));
    }
    // Fallback to completed White Socks Club trainer sessions when no external Intervals feed loaded yet
    return calendarEvents
      .filter((e) => e.status === 'completed' && e.type === 'cycling')
      .map((e) => ({
        id: e.id,
        name: e.title,
        start_date_local: e.date,
        type: 'VirtualRide',
        moving_time: e.durationMin * 60,
        icu_training_load: e.targetTss,
        trainer: true,
      }))
      .sort((a, b) => b.start_date_local.localeCompare(a.start_date_local));
  }, [intervalsData, csvActivities, calendarEvents]);

  const wellnessSeries: IntervalsWellnessPoint[] = useMemo(() => {
    if (intervalsData?.wellness && intervalsData.wellness.length > 0) {
      return [...intervalsData.wellness].sort((a, b) => a.id.localeCompare(b.id));
    }
    // Build a real CTL/ATL/TSB series from available activities if wellness array is empty
    if (activities.length === 0) return [];
    const sorted = [...activities].sort((a, b) =>
      a.start_date_local.localeCompare(b.start_date_local)
    );
    const tssByDate = new Map<string, number>();
    for (const act of sorted) {
      const d = act.start_date_local.slice(0, 10);
      tssByDate.set(d, (tssByDate.get(d) || 0) + (act.icu_training_load || 0));
    }
    const points: IntervalsWellnessPoint[] = [];
    let ctl = 25;
    let atl = 25;
    const today = new Date();
    for (let i = 27; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const dayTss = tssByDate.get(iso) || 0;
      ctl = ctl + (dayTss - ctl) / 42;
      atl = atl + (dayTss - atl) / 7;
      points.push({
        id: iso,
        ctl: Number(ctl.toFixed(1)),
        atl: Number(atl.toFixed(1)),
      });
    }
    return points;
  }, [intervalsData, activities]);

  const latestWellness = wellnessSeries[wellnessSeries.length - 1];
  const ctlVal = latestWellness?.ctl ?? 0;
  const atlVal = latestWellness?.atl ?? 0;
  const tsbVal = Number((ctlVal - atlVal).toFixed(1));

  const remoteFtp = intervalsData?.athlete?.sportSettings?.find((s) => s.ftp)?.ftp;
  const remoteWeight = intervalsData?.athlete?.icu_weight;

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const parsed = parseIntervalsCsv(text);
      setCsvActivities(parsed);
      setCsvNotice(`Zaimportowano ${parsed.length} aktywności z pliku ${file.name}.`);
    };
    reader.readAsText(file);
  };

  // Build SVG paths for CTL / ATL / TSB
  const pmcChart = useMemo(() => {
    if (wellnessSeries.length < 2) return null;
    const w = 720;
    const h = 210;
    const pad = 24;
    const values = wellnessSeries.flatMap((p) => [
      p.ctl ?? 0,
      p.atl ?? 0,
      (p.ctl ?? 0) - (p.atl ?? 0),
    ]);
    const minVal = Math.min(-25, ...values);
    const maxVal = Math.max(40, ...values);
    const span = Math.max(10, maxVal - minVal);

    const toX = (i: number) =>
      pad + (i / Math.max(1, wellnessSeries.length - 1)) * (w - pad * 2);
    const toY = (v: number) => pad + (1 - (v - minVal) / span) * (h - pad * 2);

    const buildPath = (getter: (p: IntervalsWellnessPoint) => number) =>
      wellnessSeries
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(idx).toFixed(1)} ${toY(getter(p)).toFixed(1)}`)
        .join(' ');

    return {
      w,
      h,
      zeroY: toY(0),
      ctlPath: buildPath((p) => p.ctl ?? 0),
      atlPath: buildPath((p) => p.atl ?? 0),
      tsbPath: buildPath((p) => (p.ctl ?? 0) - (p.atl ?? 0)),
      firstDate: wellnessSeries[0].id,
      lastDate: wellnessSeries[wellnessSeries.length - 1].id,
    };
  }, [wellnessSeries]);

  const fmtDate = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-');
    return `${d}.${m}.${y}`;
  };

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      {/* Połączenie */}
      {intervalsData && !intervalsData.configured && (
        <form onSubmit={handleConnectIntervals} className="card-vl">
          <div className="flex flex-col gap-1.5">
            <h2 className="m-0 text-base font-bold flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-brand" />
              Połącz Intervals.icu kluczem API
            </h2>
            <p className="m-0 text-sm text-ink-muted leading-relaxed max-w-3xl">
              W Intervals.icu wejdź w <strong>Settings → Developer Settings</strong>, wygeneruj <em>API Key</em> i
              wklej go poniżej. ID zawodnika (np. <code className="font-mono-tabular">i12345</code>) możesz zostawić
              puste. Klucz zapisuje się tylko w tej przeglądarce. Dane z Garmina (sen, HRV, tętno) trafią tu przez
              Intervals.icu, jeśli połączysz tam Garmin Connect.
            </p>
          </div>
          <div className="flex flex-col md:flex-row gap-2">
            <input
              type="password"
              autoComplete="off"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="Klucz API Intervals.icu"
              aria-label="Klucz API Intervals.icu"
              className="md:flex-1 w-full md:w-auto h-11 px-3 rounded-[10px] border border-line-strong bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
            />
            <input
              type="text"
              autoComplete="off"
              value={athleteIdInput}
              onChange={(e) => setAthleteIdInput(e.target.value)}
              placeholder="ID zawodnika (opcjonalnie)"
              aria-label="ID zawodnika w Intervals.icu"
              className="md:w-56 h-11 px-3 rounded-[10px] border border-line-strong bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
            />
            <button type="submit" disabled={connecting} className="btn-vl-primary !h-11 justify-center">
              {connecting ? 'Sprawdzam…' : 'Połącz'}
            </button>
            <a href="https://intervals.icu/settings" target="_blank" rel="noreferrer" className="btn-vl !h-11 justify-center">
              Ustawienia Intervals.icu
            </a>
          </div>
          {connectError && <p className="m-0 text-sm text-red-700">{connectError}</p>}
        </form>
      )}

      {intervalsData?.configured && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 text-sm text-ink-muted">
            <span className="w-2 h-2 rounded-full bg-green-600" aria-hidden="true" />
            Połączono z Intervals.icu
            {intervalsData.athlete?.name ? (
              <>
                {' '}jako <strong className="text-ink">{intervalsData.athlete.name}</strong>
              </>
            ) : null}
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={onRefresh} disabled={loading} className="btn-vl">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Pobieram…' : 'Odśwież'}
            </button>
            <button type="button" onClick={handleDisconnectIntervals} className="btn-vl">
              <LogOut className="w-4 h-4" />
              Rozłącz
            </button>
          </div>
        </div>
      )}

      {intervalsData?.error && (
        <div role="alert" className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-800">
          {intervalsData.error}
        </div>
      )}

      {csvNotice && (
        <div role="status" className="p-3.5 rounded-xl border border-green-200 bg-green-50 text-sm text-green-800">
          {csvNotice}
        </div>
      )}

      {remoteFtp && remoteFtp !== profile.ftpWatts && (
        <div className="p-4 rounded-xl border border-brand-line bg-brand-soft flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 text-sm">
            Intervals.icu podaje FTP <strong>{remoteFtp} W</strong>
            {remoteWeight ? ` i wagę ${remoteWeight} kg` : ''} — w White Socks Club masz {profile.ftpWatts} W.
          </p>
          <button
            type="button"
            onClick={() => onUpdateFtpWeightFromIntervals(remoteFtp, remoteWeight || profile.weightKg)}
            className="btn-vl-primary"
          >
            Zaktualizuj profil
          </button>
        </div>
      )}

      {/* Wskaźniki */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Fitness (CTL)', value: latestWellness ? ctlVal.toFixed(0) : '—', cls: 'text-blue-700' },
          { label: 'Zmęczenie (ATL)', value: latestWellness ? atlVal.toFixed(0) : '—', cls: 'text-pink-700' },
          {
            label: 'Forma (TSB)',
            value: !latestWellness
              ? '—'
              : tsbVal > 0
                ? `+${tsbVal.toFixed(0)}`
                : tsbVal < 0
                  ? `−${Math.abs(tsbVal).toFixed(0)}`
                  : '0',
            cls: 'text-amber-700',
          },
          { label: 'W/kg', value: (profile.ftpWatts / Math.max(35, profile.weightKg)).toFixed(2).replace('.', ','), cls: 'text-brand-strong' },
        ].map((k) => (
          <div key={k.label} className="card-vl !p-4 !gap-1">
            <span className="text-xs text-ink-muted">{k.label}</span>
            <span className={`font-mono-tabular text-2xl font-bold ${k.cls}`}>{k.value}</span>
          </div>
        ))}
      </div>

      {/* Wykres formy */}
      <section className="card-vl" aria-labelledby="pmc-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="pmc-title" className="eyebrow-vl m-0">
            Fitness, zmęczenie i forma{wellnessSeries.length > 1 ? ` · ${wellnessSeries.length} dni` : ''}
          </h2>
          <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5"><span className="w-3 h-[3px] rounded bg-chart-ctl" />Fitness</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-3 h-[3px] rounded bg-chart-atl" />Zmęczenie</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-3 h-[3px] rounded bg-chart-tsb" />Forma</span>
          </div>
        </div>
        {!pmcChart ? (
          <p className="m-0 py-10 text-center text-sm text-ink-muted">
            Brak danych obciążenia. Połącz Intervals.icu, zaimportuj plik CSV lub oznacz pierwsze treningi jako
            ukończone w kalendarzu.
          </p>
        ) : (
          <svg
            role="img"
            aria-label={`Wykres ${wellnessSeries.length} dni: fitness ${ctlVal.toFixed(0)}, zmęczenie ${atlVal.toFixed(0)}, forma ${tsbVal.toFixed(0)}`}
            viewBox={`0 0 ${pmcChart.w} ${pmcChart.h}`}
            className="w-full h-56 overflow-visible"
          >
            <line x1={24} x2={pmcChart.w - 24} y1={pmcChart.zeroY} y2={pmcChart.zeroY} stroke="var(--vl-line-strong)" strokeDasharray="4 4" strokeWidth="1" />
            <path d={pmcChart.atlPath} fill="none" stroke="var(--color-chart-atl)" strokeWidth="2" />
            <path d={pmcChart.tsbPath} fill="none" stroke="var(--color-chart-tsb)" strokeWidth="2" />
            <path d={pmcChart.ctlPath} fill="none" stroke="var(--color-chart-ctl)" strokeWidth="2.5" />
            <text x={24} y={pmcChart.h - 4} fontSize="11" fill="var(--vl-ink-faint)" fontFamily="JetBrains Mono">
              {fmtDate(pmcChart.firstDate)}
            </text>
            <text x={pmcChart.w - 24} y={pmcChart.h - 4} fontSize="11" fill="var(--vl-ink-faint)" fontFamily="JetBrains Mono" textAnchor="end">
              {fmtDate(pmcChart.lastDate)}
            </text>
          </svg>
        )}
      </section>

      {/* Aktywności */}
      <section className="card-vl !p-0 !gap-0 overflow-hidden" aria-labelledby="acts-title">
        <div className="px-5 py-4 lg:px-6 flex items-center justify-between gap-3 border-b border-line">
          <h2 id="acts-title" className="eyebrow-vl m-0">Ostatnie aktywności · {activities.length}</h2>
        </div>
        {activities.length === 0 ? (
          <p className="m-0 p-8 text-center text-sm text-ink-muted">
            Brak aktywności. Połącz Intervals.icu albo zaimportuj plik <code className="font-mono-tabular">activities.csv</code>.
          </p>
        ) : (
          <>
            {/* Telefon: lista */}
            <ul className="sm:hidden m-0 p-0 list-none divide-y divide-line">
              {activities.slice(0, 25).map((act) => (
                <li key={act.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="m-0 text-sm font-semibold truncate">{act.name}</p>
                    <p className="m-0 font-mono-tabular text-xs text-ink-muted">
                      {fmtDate(act.start_date_local)} · {Math.round((act.moving_time || 0) / 60)} min
                      {act.icu_weighted_avg_watts ? ` · NP ${Math.round(act.icu_weighted_avg_watts)} W` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono-tabular text-sm font-bold text-brand-strong">
                    {act.icu_training_load ? Math.round(act.icu_training_load) : '—'}
                    <span className="text-[11px] font-medium text-ink-faint"> TSS</span>
                  </span>
                </li>
              ))}
            </ul>
            {/* Desktop: tabela */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-ink-faint">
                    <th className="px-6 py-3 font-semibold">Data</th>
                    <th className="px-3 py-3 font-semibold">Aktywność</th>
                    <th className="px-3 py-3 font-semibold">Typ</th>
                    <th className="px-3 py-3 font-semibold text-right">Czas</th>
                    <th className="px-3 py-3 font-semibold text-right">Śr. / NP</th>
                    <th className="px-3 py-3 font-semibold text-right">TSS</th>
                    <th className="px-6 py-3 font-semibold text-right">Śr. tętno</th>
                  </tr>
                </thead>
                <tbody>
                  {activities.slice(0, 25).map((act) => (
                    <tr key={act.id} className="border-t border-line hover:bg-surface-subtle">
                      <td className="px-6 py-3 font-mono-tabular text-ink-muted whitespace-nowrap">{fmtDate(act.start_date_local)}</td>
                      <td className="px-3 py-3 font-semibold max-w-xs truncate">{act.name}</td>
                      <td className="px-3 py-3 text-ink-muted">{act.trainer ? 'Trenażer' : act.type}</td>
                      <td className="px-3 py-3 text-right font-mono-tabular">{Math.round((act.moving_time || 0) / 60)} min</td>
                      <td className="px-3 py-3 text-right font-mono-tabular">
                        {act.average_watts ? Math.round(act.average_watts) : '—'} / {act.icu_weighted_avg_watts ? Math.round(act.icu_weighted_avg_watts) : '—'} W
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular font-bold text-brand-strong">
                        {act.icu_training_load ? Math.round(act.icu_training_load) : '—'}
                      </td>
                      <td className="px-6 py-3 text-right font-mono-tabular text-ink-muted">
                        {act.average_heartrate ? `${Math.round(act.average_heartrate)} bpm` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Zaawansowane */}
      <details className="card-vl !gap-3 group">
        <summary className="eyebrow-vl cursor-pointer list-none flex items-center justify-between">
          Zaawansowane · import pliku activities.csv
          <span className="text-ink-faint group-open:rotate-180 transition-transform" aria-hidden="true">▾</span>
        </summary>
        <p className="m-0 text-sm text-ink-muted">
          Gdy nie chcesz łączyć konta, wczytaj eksport aktywności z Intervals.icu (plik CSV). Dane zostaną tylko w tej sesji.
        </p>
        <input ref={fileInputRef} type="file" accept=".csv,text/csv" onChange={handleCsvUpload} className="hidden" />
        <button type="button" onClick={() => fileInputRef.current?.click()} className="btn-vl self-start">
          <FileSpreadsheet className="w-4 h-4" />
          Wczytaj plik…
        </button>
      </details>
    </div>
  );
};
