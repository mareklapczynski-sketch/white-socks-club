import React, { useEffect, useState } from 'react';
import { CloudUpload, LogOut } from 'lucide-react';
import { isVerified, logOut, useAccount } from '../services/account';
import { accountHasProfile } from '../services/cloudBackend';
import { copyLocalDataToAccount, hasLocalDefaultData, setCloudAccount } from '../services/firestoreStore';
import { copyBrowserPrivateToAccount, pullAccountPrivate, stopAccountPrivate } from '../services/accountPrivate';

type Phase =
  | { kind: 'checking' }
  | { kind: 'offer' }
  | { kind: 'copying' }
  | { kind: 'error'; text: string }
  | { kind: 'ready'; mode: string };

const Splash: React.FC<{ text: string }> = ({ text }) => (
  <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[var(--vl-canvas)] text-ink-secondary" aria-busy="true">
    <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="w-12 h-12 animate-pulse" />
    <p className="text-sm">{text}</p>
  </div>
);

/**
 * Wybiera miejsce zapisu danych przed uruchomieniem aplikacji:
 * bez konta — przeglądarka; zalogowany z potwierdzonym e-mailem — konto w chmurze.
 * Przy pierwszym logowaniu proponuje skopiowanie danych z przeglądarki na konto.
 * Zmiana konta (logowanie / wylogowanie) uruchamia aplikację od nowa z właściwymi danymi.
 */
export const AccountGate: React.FC<{ children: (mode: string) => React.ReactNode }> = ({ children }) => {
  const { ready, user } = useAccount();
  const cloudUid = ready && user && isVerified(user) ? user.uid : null;
  const [phase, setPhase] = useState<Phase>({ kind: 'checking' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setCloudAccount(null);
    stopAccountPrivate();
    if (!cloudUid) {
      setPhase({ kind: 'ready', mode: 'local' });
      return;
    }
    setPhase({ kind: 'checking' });
    accountHasProfile(cloudUid)
      .then((has) => {
        if (cancelled) return;
        if (!has && hasLocalDefaultData()) {
          setPhase({ kind: 'offer' });
          return;
        }
        return pullAccountPrivate(cloudUid).then(() => {
          if (cancelled) return;
          setCloudAccount(cloudUid);
          setPhase({ kind: 'ready', mode: cloudUid });
        });
      })
      .catch(() => {
        if (!cancelled) setPhase({ kind: 'error', text: 'Nie udało się połączyć z kontem. Sprawdź internet i spróbuj ponownie.' });
      });
    return () => {
      cancelled = true;
    };
  }, [ready, cloudUid, attempt]);

  const mode = cloudUid ?? 'local';
  // Aplikacja startuje dopiero, gdy miejsce zapisu jest ustawione dla bieżącego konta
  // (inaczej po zalogowaniu mogłaby na chwilę ruszyć z danymi z niewłaściwego miejsca).
  const stale = phase.kind === 'ready' && phase.mode !== mode;
  if (!ready || phase.kind === 'checking' || stale) return <Splash text="Wczytuję dane…" />;
  if (phase.kind === 'copying') return <Splash text="Przenoszę dane na konto…" />;

  if (phase.kind === 'offer' || phase.kind === 'error') {
    const copy = async () => {
      if (!cloudUid) return;
      setPhase({ kind: 'copying' });
      try {
        await copyLocalDataToAccount(cloudUid);
        await copyBrowserPrivateToAccount(cloudUid);
        await pullAccountPrivate(cloudUid);
        setCloudAccount(cloudUid);
        setPhase({ kind: 'ready', mode: cloudUid });
      } catch (err) {
        console.error('Copy to account failed:', err);
        setPhase({
          kind: 'error',
          text: 'Nie udało się przenieść wszystkich danych. Dane w przeglądarce są nienaruszone — spróbuj ponownie.',
        });
      }
    };
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--vl-canvas)]">
        <section aria-labelledby="migrate-title" className="card-vl p-6 max-w-lg w-full space-y-4">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="White Socks Club" className="h-10" />
          <h1 id="migrate-title" className="font-display text-xl font-bold text-ink">
            Przenieść dane na konto?
          </h1>
          <p className="text-sm text-ink-secondary">
            Jesteś zalogowany jako <strong className="text-ink">{user?.email}</strong>. To konto jest jeszcze puste,
            a w tej przeglądarce są Twoje dane: profil, plan, kalendarz, treningi i dziennik TREX.
          </p>
          <ul className="text-sm text-ink-secondary list-disc pl-5 space-y-1">
            <li>Dane zostaną skopiowane na konto i będą dostępne na każdym urządzeniu po zalogowaniu.</li>
            <li>Nic nie zostanie usunięte z tej przeglądarki — po wylogowaniu zobaczysz je jak dotąd.</li>
            <li>Połączenia z Intervals.icu i Stravą też trafią na konto. Pozostali zawodnicy zostają w tej przeglądarce.</li>
          </ul>
          {phase.kind === 'error' && (
            <p role="alert" className="text-sm text-red-600">
              {phase.text}
            </p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            {phase.kind === 'error' && !hasLocalDefaultData() ? (
              <button type="button" className="btn-vl-primary" onClick={() => setAttempt((n) => n + 1)}>
                Spróbuj ponownie
              </button>
            ) : (
              <button type="button" className="btn-vl-primary" onClick={() => void copy()}>
                <CloudUpload className="w-4 h-4" aria-hidden="true" />
                Przenieś dane na konto
              </button>
            )}
            <button
              type="button"
              className="btn-vl"
              onClick={async () => {
                if (!cloudUid) return;
                await pullAccountPrivate(cloudUid);
                setCloudAccount(cloudUid);
                setPhase({ kind: 'ready', mode: cloudUid });
              }}
            >
              Zacznij od pustego konta
            </button>
            <button type="button" className="btn-vl" onClick={() => void logOut()}>
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Wyloguj
            </button>
          </div>
        </section>
      </div>
    );
  }

  return <>{children(mode)}</>;
};
