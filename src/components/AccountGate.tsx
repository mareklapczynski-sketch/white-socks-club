import React, { useEffect, useState } from 'react';
import { CloudUpload, LogOut } from 'lucide-react';
import {
  accountErrorMessage,
  isGuestMode,
  isVerified,
  logOut,
  refreshVerification,
  registerWithEmail,
  resendVerification,
  sendPasswordReset,
  setGuestMode,
  signInWithEmail,
  signInWithGoogle,
  useAccount,
} from '../services/account';
import { WelcomeScreen, WscLogo } from './WelcomeScreen';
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
  const [guest, setGuest] = useState(isGuestMode);
  // po wylogowaniu tryb bez konta jest wyłączany — wracamy na ekran powitalny
  useEffect(() => setGuest(isGuestMode()), [user]);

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
    // Po potwierdzeniu e-maila w innej karcie zapisany token nie ma jeszcze tej informacji
    // i baza odmawia dostępu — wtedy odświeżamy token i próbujemy jeszcze raz.
    accountHasProfile(cloudUid)
      .catch(async (err) => {
        if ((err as { code?: string })?.code !== 'permission-denied') throw err;
        await refreshVerification();
        return accountHasProfile(cloudUid);
      })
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
  if (!ready) return <Splash text="Wczytuję dane…" />;

  // Niezalogowany: ekran powitalny (chyba że wybrał korzystanie bez konta).
  if (!user && !guest) {
    const friendly = async <T,>(fn: () => Promise<T>) => {
      try {
        return await fn();
      } catch (err) {
        throw new Error(accountErrorMessage(err));
      }
    };
    return (
      <WelcomeScreen
        onGoogle={() => friendly(async () => void (await signInWithGoogle()))}
        onRegister={({ name, email, password }) =>
          friendly(async () => void (await registerWithEmail(email, password, name)))
        }
        onLogin={({ email, password }) => friendly(async () => void (await signInWithEmail(email, password)))}
        onForgotPassword={(email) =>
          friendly(async () => {
            if (!email) throw Object.assign(new Error(), { code: 'auth/missing-email' });
            await sendPasswordReset(email);
            return `Jeśli konto ${email} istnieje, wysłaliśmy na nie link do ustawienia nowego hasła.`;
          })
        }
        onContinueWithoutAccount={() => {
          setGuestMode(true);
          setGuest(true);
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  // Zalogowany e-mailem, ale adres niepotwierdzony.
  if (user && !isVerified(user)) return <VerifyEmailScreen email={user.email ?? ''} />;

  if (phase.kind === 'checking' || stale) return <Splash text="Wczytuję dane…" />;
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

/** Prośba o potwierdzenie e-maila po rejestracji (w stylu ekranu powitalnego). */
const VerifyEmailScreen: React.FC<{ email: string }> = ({ email }) => {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (err) {
      setMsg({ tone: 'error', text: accountErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="min-h-screen flex flex-col bg-slate-900 text-white font-['Plus_Jakarta_Sans',system-ui,sans-serif]">
      <header className="border-b border-slate-800">
        <div className="mx-auto max-w-[1200px] px-6 py-3">
          <WscLogo className="h-10 w-auto" />
        </div>
      </header>
      <main className="flex-1 flex items-center justify-center px-6 py-16">
        <section
          aria-labelledby="verify-title"
          className="w-full max-w-[460px] rounded-[20px] border border-slate-700 bg-slate-800 p-8 space-y-5 shadow-[0_24px_48px_rgba(2,6,23,0.45)]"
        >
          <h1 id="verify-title" className="font-['Bebas_Neue',sans-serif] font-normal text-5xl leading-none tracking-[0.5px]">
            Potwierdź e-mail
          </h1>
          <p className="text-[15px] leading-relaxed text-slate-300">
            Wysłaliśmy link na <strong className="text-white">{email}</strong>. Kliknij go, a potem wróć tutaj.
            Sprawdź też folder spam.
          </p>
          {msg && (
            <p
              role={msg.tone === 'error' ? 'alert' : 'status'}
              className={`m-0 rounded-lg px-3 py-2 text-[13px] border ${
                msg.tone === 'error'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              {msg.text}
            </p>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const ok = await refreshVerification();
                if (!ok) setMsg({ tone: 'error', text: 'Adres nie jest jeszcze potwierdzony.' });
              })
            }
            className="min-h-12 w-full cursor-pointer rounded-xl bg-orange-600 text-[15px] font-bold text-white hover:bg-orange-700 disabled:opacity-60"
          >
            Już potwierdziłem
          </button>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await resendVerification();
                  setMsg({ tone: 'ok', text: 'Wysłaliśmy link ponownie.' });
                })
              }
              className="min-h-11 flex-1 cursor-pointer rounded-[10px] border border-slate-600 px-4 text-sm font-semibold hover:border-slate-400 disabled:opacity-60"
            >
              Wyślij link ponownie
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(logOut)}
              className="min-h-11 flex-1 cursor-pointer rounded-[10px] border border-slate-600 px-4 text-sm font-semibold hover:border-slate-400 disabled:opacity-60"
            >
              Wyloguj
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};
