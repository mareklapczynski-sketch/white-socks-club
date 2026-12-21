import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Copy, ExternalLink, LogOut, RefreshCw, Send } from 'lucide-react';
import type { StravaAppCredentials, StravaTokens } from '../services/stravaService';
import { RideSource, SOURCE_LABELS } from '../services/sources';

const SOURCE_COLOR: Record<RideSource, string> = {
  intervals: 'bg-source-intervals',
  strava: 'bg-source-strava',
  wahoo: 'bg-source-wahoo',
  hammerhead: 'bg-source-hammerhead',
};

export type DeviceProvider = 'wahoo' | 'hammerhead';

export interface DeviceState {
  clientId: string;
  clientSecret?: string;
  connected: boolean;
  lastSync: string | null;
  activities: number;
  busy?: 'sync' | 'push';
}

interface IntegrationsViewProps {
  athleteName: string;
  intervals: { configured: boolean; athleteId?: string; lastSync: string | null; activities: number };
  syncingIntervals: boolean;
  onIntervalsSync: () => Promise<void>;
  onIntervalsConnect: () => void;
  onIntervalsDisconnect: () => void;
  strava: { app: StravaAppCredentials | null; tokens: StravaTokens | null; lastSync: string | null; activities: number };
  syncingStrava: boolean;
  onStravaConnect: (creds: StravaAppCredentials) => void;
  onStravaSync: () => Promise<void>;
  onStravaDisconnect: () => void;
  devices: Record<DeviceProvider, DeviceState>;
  upcomingRides: number;
  onDeviceConnect: (provider: DeviceProvider, creds: { clientId: string; clientSecret?: string }) => void;
  onDeviceSync: (provider: DeviceProvider) => Promise<void>;
  onDevicePush: (provider: DeviceProvider) => Promise<void>;
  onDeviceDisconnect: (provider: DeviceProvider) => void;
  healthDays: number;
  onOpenGarmin: () => void;
  priority: RideSource[];
  onReorder: (order: RideSource[]) => void;
  markDuplicates: boolean;
  onToggleMark: (on: boolean) => void;
  duplicates: number;
  manualChoices: number;
  onClearManual: () => void;
}

function fmtSync(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === today.toDateString()) return `dziś ${time}`;
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')} ${time}`;
}

const StatusPill: React.FC<{ on: boolean; children: React.ReactNode }> = ({ on, children }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
      on ? 'bg-green-50 text-green-800' : 'bg-surface-subtle text-ink-muted'
    }`}
  >
    <span className={`w-1.5 h-1.5 rounded-full ${on ? 'bg-green-600' : 'bg-ink-faint'}`} aria-hidden="true" />
    {children}
  </span>
);

const inputCls =
  'h-11 px-3 rounded-[10px] border border-line-strong bg-surface text-sm text-ink font-mono-tabular focus:outline-none focus:ring-2 focus:ring-brand/30';

const CopyValue: React.FC<{ value: string }> = ({ value }) => {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <code className="font-mono-tabular text-xs bg-surface border border-line rounded-md px-2 py-1 break-all">{value}</code>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        }}
        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-strong cursor-pointer"
      >
        {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
        {copied ? 'Skopiowano' : 'Kopiuj'}
      </button>
    </>
  );
};

const DEVICE_INFO: Record<DeviceProvider, { name: string; badge: string; subtitle: string }> = {
  wahoo: { name: 'Wahoo', badge: 'W', subtitle: 'ELEMNT i KICKR: wykonane jazdy do kalendarza, plan treningów na licznik' },
  hammerhead: { name: 'Hammerhead Karoo', badge: 'H', subtitle: 'Karoo: wykonane jazdy do kalendarza, plan treningów na licznik' },
};

const DeviceCard: React.FC<{
  provider: DeviceProvider;
  state: DeviceState;
  upcomingRides: number;
  onConnect: IntegrationsViewProps['onDeviceConnect'];
  onSync: IntegrationsViewProps['onDeviceSync'];
  onPush: IntegrationsViewProps['onDevicePush'];
  onDisconnect: IntegrationsViewProps['onDeviceDisconnect'];
}> = ({ provider, state, upcomingRides, onConnect, onSync, onPush, onDisconnect }) => {
  const info = DEVICE_INFO[provider];
  const [clientId, setClientId] = useState(state.clientId);
  const [clientSecret, setClientSecret] = useState(state.clientSecret ?? '');
  const [error, setError] = useState<string | null>(null);
  const redirect = `${window.location.origin}${window.location.pathname}`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId.trim()) {
      setError('Wpisz Client ID.');
      return;
    }
    if (provider === 'hammerhead' && clientSecret.trim().length < 10) {
      setError('Client Secret wygląda na niepełny – skopiuj go w całości.');
      return;
    }
    setError(null);
    onConnect(provider, { clientId: clientId.trim(), clientSecret: clientSecret.trim() });
  };

  return (
    <div className="flex flex-col gap-4 py-4 border-t border-line">
      <div className="flex flex-wrap items-center gap-4">
        <span className={`w-11 h-11 rounded-xl ${SOURCE_COLOR[provider]} text-white font-display font-bold flex items-center justify-center`}>
          {info.badge}
        </span>
        <div className="flex-1 min-w-[200px] flex flex-col gap-0.5">
          <span className="font-bold">{info.name}</span>
          <span className="text-[13px] text-ink-muted">{info.subtitle}</span>
          {state.connected && (
            <span className="font-mono-tabular text-xs text-ink-faint">{state.activities} aktywności z 60 dni</span>
          )}
        </div>
        <StatusPill on={state.connected}>
          {state.connected ? `Połączono${fmtSync(state.lastSync) ? ` · ${fmtSync(state.lastSync)}` : ''}` : 'Niepołączone'}
        </StatusPill>
        {state.connected && (
          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            <button type="button" className="btn-vl flex-1 sm:flex-none" disabled={Boolean(state.busy)} onClick={() => void onSync(provider)}>
              <RefreshCw className={`w-4 h-4 ${state.busy === 'sync' ? 'animate-spin' : ''}`} />
              Synchronizuj
            </button>
            <button
              type="button"
              className="btn-vl flex-1 sm:flex-none"
              disabled={Boolean(state.busy) || upcomingRides === 0}
              title={upcomingRides === 0 ? 'Brak zaplanowanych jazd z bazy treningów na najbliższe 14 dni' : undefined}
              onClick={() => void onPush(provider)}
            >
              <Send className={`w-4 h-4 ${state.busy === 'push' ? 'animate-pulse' : ''}`} />
              Wyślij plan ({upcomingRides})
            </button>
            <button type="button" className="btn-vl" onClick={() => onDisconnect(provider)}>
              <LogOut className="w-4 h-4" />
              Rozłącz
            </button>
          </div>
        )}
      </div>

      {!state.connected && (
        <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-xl bg-surface-subtle p-4">
          {provider === 'wahoo' ? (
            <ol className="m-0 pl-5 flex flex-col gap-2 text-[13px] text-ink-secondary">
              <li>
                Aplikację Wahoo zakłada się na{' '}
                <a href="https://developers.wahooligan.com/applications" target="_blank" rel="noreferrer" className="font-semibold inline-flex items-center gap-1">
                  developers.wahooligan.com
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>{' '}
                i czeka na zgodę Wahoo. W ustawieniach aplikacji ustaw „Confidential” na „No”.
              </li>
              <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
                Jako „Redirect URI” wpisz: <CopyValue value={redirect} />
              </li>
              <li>Wklej poniżej Client ID (sekret nie jest potrzebny).</li>
            </ol>
          ) : (
            <ol className="m-0 pl-5 flex flex-col gap-2 text-[13px] text-ink-secondary">
              <li>
                Zaloguj się na{' '}
                <a href="https://dashboard.hammerhead.io/partner/signup" target="_blank" rel="noreferrer" className="font-semibold inline-flex items-center gap-1">
                  dashboard.hammerhead.io/partner/signup
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>{' '}
                i załóż aplikację partnerską (nazwa dowolna, np. „White Socks Club”).
              </li>
              <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
                W „API Settings” jako „Redirect URL” wpisz: <CopyValue value={redirect} />
              </li>
              <li>Skopiuj stamtąd Client ID i Client Secret poniżej.</li>
            </ol>
          )}
          <div className={`grid grid-cols-1 ${provider === 'hammerhead' ? 'sm:grid-cols-2' : ''} gap-3`}>
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-muted">
              Client ID
              <input value={clientId} onChange={(e) => setClientId(e.target.value)} autoComplete="off" className={inputCls} />
            </label>
            {provider === 'hammerhead' && (
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-muted">
                Client Secret
                <input
                  type="password"
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  autoComplete="off"
                  className={inputCls}
                />
              </label>
            )}
          </div>
          {error && (
            <span role="alert" className="text-xs font-medium text-red-700">
              {error}
            </span>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-ink-faint max-w-md">
              Dane aplikacji i tokeny są zapisane na Twoim koncie (bez konta — w tej przeglądarce), osobno dla każdego zawodnika.
            </span>
            <button type="submit" className="btn-vl-primary w-full sm:w-auto">
              Zaloguj przez {provider === 'wahoo' ? 'Wahoo' : 'Hammerhead'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export const IntegrationsView: React.FC<IntegrationsViewProps> = (p) => {
  const [clientId, setClientId] = useState(p.strava.app?.clientId ?? '');
  const [clientSecret, setClientSecret] = useState(p.strava.app?.clientSecret ?? '');
  const [stravaError, setStravaError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const domain = window.location.hostname;
  const stravaConnected = Boolean(p.strava.tokens);

  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= p.priority.length) return;
    const next = [...p.priority];
    [next[i], next[j]] = [next[j], next[i]];
    p.onReorder(next);
  };

  const submitStrava = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d+$/.test(clientId.trim())) {
      setStravaError('Client ID to sam numer, np. 123456.');
      return;
    }
    if (clientSecret.trim().length < 20) {
      setStravaError('Client Secret wygląda na niepełny – skopiuj go w całości.');
      return;
    }
    setStravaError(null);
    p.onStravaConnect({ clientId, clientSecret });
  };

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="sr-only lg:not-sr-only m-0 font-display text-[32px] font-bold tracking-[-0.02em]">Integracje</h1>
        <p className="m-0 text-sm text-ink-muted max-w-2xl">
          Połączenia zawodnika <strong className="text-ink">{p.athleteName}</strong>. Każdy zawodnik ma własne konta i klucze,
          zapisane na koncie albo, bez konta, w tej przeglądarce.
        </p>
      </header>

      <div className="flex flex-wrap gap-5 items-start">
        <section className="card-vl flex-[999_1_560px] min-w-0" aria-labelledby="conn">
          <h2 id="conn" className="eyebrow-vl m-0">
            Połączone konta
          </h2>

          {/* Intervals.icu */}
          <div className="flex flex-wrap items-center gap-4 py-4 border-t border-line">
            <span className="w-11 h-11 rounded-xl bg-source-intervals text-white font-display font-bold flex items-center justify-center">
              i.
            </span>
            <div className="flex-1 min-w-[200px] flex flex-col gap-0.5">
              <span className="font-bold">Intervals.icu</span>
              <span className="text-[13px] text-ink-muted">Kalendarz w obie strony, aktywności i wellness z Garmina</span>
              {p.intervals.configured && (
                <span className="font-mono-tabular text-xs text-ink-faint">
                  Athlete ID {p.intervals.athleteId || '0'} · {p.intervals.activities} aktywności z 42 dni
                </span>
              )}
            </div>
            <StatusPill on={p.intervals.configured}>
              {p.intervals.configured
                ? `Połączono${fmtSync(p.intervals.lastSync) ? ` · ${fmtSync(p.intervals.lastSync)}` : ''}`
                : 'Niepołączone'}
            </StatusPill>
            <div className="flex gap-2 w-full sm:w-auto">
              {p.intervals.configured ? (
                <>
                  <button type="button" className="btn-vl flex-1 sm:flex-none" disabled={p.syncingIntervals} onClick={() => void p.onIntervalsSync()}>
                    <RefreshCw className={`w-4 h-4 ${p.syncingIntervals ? 'animate-spin' : ''}`} />
                    Synchronizuj
                  </button>
                  <button type="button" className="btn-vl" onClick={p.onIntervalsDisconnect}>
                    <LogOut className="w-4 h-4" />
                    Rozłącz
                  </button>
                </>
              ) : (
                <button type="button" className="btn-vl-primary flex-1 sm:flex-none" onClick={p.onIntervalsConnect}>
                  Połącz kluczem API
                </button>
              )}
            </div>
          </div>

          {/* Strava */}
          <div className="flex flex-col gap-4 py-4 border-t border-line">
            <div className="flex flex-wrap items-center gap-4">
              <span className="w-11 h-11 rounded-xl bg-source-strava text-white font-display font-bold flex items-center justify-center">
                S
              </span>
              <div className="flex-1 min-w-[200px] flex flex-col gap-0.5">
                <span className="font-bold">Strava</span>
                <span className="text-[13px] text-ink-muted">Jazdy trafiają do kalendarza jako wykonane</span>
                {stravaConnected && (
                  <span className="font-mono-tabular text-xs text-ink-faint">
                    {p.strava.tokens?.athleteName ? `${p.strava.tokens.athleteName} · ` : ''}
                    {p.strava.activities} aktywności z 60 dni
                  </span>
                )}
              </div>
              <StatusPill on={stravaConnected}>
                {stravaConnected
                  ? `Połączono${fmtSync(p.strava.lastSync) ? ` · ${fmtSync(p.strava.lastSync)}` : ''}`
                  : 'Niepołączone'}
              </StatusPill>
              {stravaConnected && (
                <div className="flex gap-2 w-full sm:w-auto">
                  <button type="button" className="btn-vl flex-1 sm:flex-none" disabled={p.syncingStrava} onClick={() => void p.onStravaSync()}>
                    <RefreshCw className={`w-4 h-4 ${p.syncingStrava ? 'animate-spin' : ''}`} />
                    Synchronizuj
                  </button>
                  <button type="button" className="btn-vl" onClick={p.onStravaDisconnect}>
                    <LogOut className="w-4 h-4" />
                    Rozłącz
                  </button>
                </div>
              )}
            </div>

            {!stravaConnected && (
              <form onSubmit={submitStrava} noValidate className="flex flex-col gap-4 rounded-xl bg-surface-subtle p-4">
                <ol className="m-0 pl-5 flex flex-col gap-2 text-[13px] text-ink-secondary">
                  <li>
                    Otwórz{' '}
                    <a href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer" className="font-semibold inline-flex items-center gap-1">
                      strava.com/settings/api
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>{' '}
                    i utwórz aplikację (nazwa i strona dowolne, np. „White Socks Club”).
                  </li>
                  <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    W polu „Authorization Callback Domain” wpisz:
                    <code className="font-mono-tabular text-xs bg-surface border border-line rounded-md px-2 py-1">{domain}</code>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(domain);
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 1500);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-strong cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'Skopiowano' : 'Kopiuj'}
                    </button>
                  </li>
                  <li>Skopiuj z niej Client ID i Client Secret poniżej.</li>
                </ol>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-muted">
                    Client ID
                    <input
                      value={clientId}
                      onChange={(e) => setClientId(e.target.value)}
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="np. 123456"
                      className="h-11 px-3 rounded-[10px] border border-line-strong bg-surface text-sm text-ink font-mono-tabular focus:outline-none focus:ring-2 focus:ring-brand/30"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-muted">
                    Client Secret
                    <input
                      type="password"
                      value={clientSecret}
                      onChange={(e) => setClientSecret(e.target.value)}
                      autoComplete="off"
                      placeholder="40 znaków"
                      className="h-11 px-3 rounded-[10px] border border-line-strong bg-surface text-sm text-ink font-mono-tabular focus:outline-none focus:ring-2 focus:ring-brand/30"
                    />
                  </label>
                </div>
                {stravaError && (
                  <span role="alert" className="text-xs font-medium text-red-700">
                    {stravaError}
                  </span>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-ink-faint max-w-md">
                    Dane aplikacji i tokeny są zapisane na Twoim koncie (bez konta — w tej przeglądarce), osobno dla każdego zawodnika. White Socks Club tylko odczytuje aktywności.
                  </span>
                  <button type="submit" className="btn-vl-primary w-full sm:w-auto">
                    Zaloguj przez Stravę
                  </button>
                </div>
              </form>
            )}
          </div>

          {(['wahoo', 'hammerhead'] as const).map((provider) => (
            <DeviceCard
              key={provider}
              provider={provider}
              state={p.devices[provider]}
              upcomingRides={p.upcomingRides}
              onConnect={p.onDeviceConnect}
              onSync={p.onDeviceSync}
              onPush={p.onDevicePush}
              onDisconnect={p.onDeviceDisconnect}
            />
          ))}

          {/* Garmin */}
          <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-line">
            <span className="w-11 h-11 rounded-xl bg-source-garmin text-white font-display font-bold flex items-center justify-center">
              G
            </span>
            <div className="flex-1 min-w-[200px] flex flex-col gap-0.5">
              <span className="font-bold">Garmin Connect</span>
              <span className="text-[13px] text-ink-muted">
                Sen, HRV, Body Battery. Domyślnie przez Intervals.icu; jazdy z Garmina przychodzą przez Intervals.icu lub Stravę.
              </span>
            </div>
            <StatusPill on={p.healthDays > 0}>{p.healthDays > 0 ? `${p.healthDays} dni danych` : 'Brak danych'}</StatusPill>
            <button type="button" className="btn-vl w-full sm:w-auto" onClick={p.onOpenGarmin}>
              Dane zdrowotne
            </button>
          </div>
        </section>

        <section className="card-vl flex-[1_1_320px] lg:max-w-[400px]" aria-labelledby="prio">
          <h2 id="prio" className="eyebrow-vl m-0">
            Priorytet źródeł
          </h2>
          <p className="m-0 text-[13px] text-ink-secondary">
            Gdy ta sama jazda przyjdzie z kilku miejsc, pokażemy ją raz: z najwyższego źródła na liście. W kalendarzu możesz to
            zmienić dla pojedynczej jazdy.
          </p>
          <ol className="m-0 p-0 list-none flex flex-col gap-2">
            {p.priority.map((s, i) => (
              <li key={s} className="flex items-center gap-2.5 p-2.5 rounded-xl border border-line bg-surface">
                <span className="font-mono-tabular text-sm font-bold text-ink-faint w-5 text-center">{i + 1}</span>
                <span className={`w-2.5 h-2.5 rounded-full ${SOURCE_COLOR[s]}`} aria-hidden="true" />
                <span className="flex-1 text-sm font-semibold">{SOURCE_LABELS[s]}</span>
                <button
                  type="button"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  aria-label={`Przesuń ${SOURCE_LABELS[s]} wyżej`}
                  className="w-9 h-9 rounded-lg border border-line-strong bg-surface flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === p.priority.length - 1}
                  aria-label={`Przesuń ${SOURCE_LABELS[s]} niżej`}
                  className="w-9 h-9 rounded-lg border border-line-strong bg-surface flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ol>
          <label className="flex items-center justify-between gap-3 text-sm font-medium cursor-pointer">
            Oznaczaj jazdy wykryte w kilku źródłach
            <input
              type="checkbox"
              role="switch"
              checked={p.markDuplicates}
              onChange={(e) => p.onToggleMark(e.target.checked)}
              className="w-5 h-5 accent-[var(--color-brand)] cursor-pointer"
            />
          </label>
          <div className="flex flex-col gap-1 pt-3 border-t border-line text-xs text-ink-muted">
            <span>
              Wykryte duplikaty z ostatnich tygodni: <strong className="font-mono-tabular text-ink">{p.duplicates}</strong>
            </span>
            {p.manualChoices > 0 && (
              <span className="flex flex-wrap items-center gap-2">
                Ręcznie wybrane źródła: <strong className="font-mono-tabular text-ink">{p.manualChoices}</strong>
                <button type="button" onClick={p.onClearManual} className="font-semibold text-brand-strong cursor-pointer">
                  Przywróć priorytet
                </button>
              </span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
