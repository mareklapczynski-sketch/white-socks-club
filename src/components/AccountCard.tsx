import React, { useState } from 'react';
import { CloudUpload, KeyRound, LogIn, LogOut, MailCheck, RefreshCw, Trash2, UserPlus } from 'lucide-react';
import {
  accountErrorMessage,
  changePassword,
  deleteAccountWithData,
  hasPasswordLogin,
  isVerified,
  logOut,
  refreshVerification,
  registerWithEmail,
  resendVerification,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  useAccount,
} from '../services/account';
import { accountIntegrations, browserIntegrations, copyBrowserPrivateToAccount } from '../services/accountPrivate';

type Mode = 'login' | 'register' | 'reset';

const inputCls =
  'w-full px-3 py-2.5 text-sm border border-[var(--vl-line-strong)] rounded-lg bg-[var(--vl-surface)] text-ink focus:outline-none focus:ring-2 focus:ring-[var(--color-brand)]';

const GoogleMark = () => (
  <svg viewBox="0 0 48 48" className="w-4 h-4" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

/** Logowanie, rejestracja, reset hasła i potwierdzenie e-maila. */
export const AccountCard: React.FC = () => {
  const { ready, user } = useAccount();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } catch (err) {
      setMessage({ tone: 'error', text: accountErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setMessage(null);
    setPassword('');
    setPassword2('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'reset') {
      void run(async () => {
        await sendPasswordReset(email);
        setMessage({
          tone: 'ok',
          text: `Jeśli konto ${email.trim()} istnieje, wysłaliśmy na nie link do ustawienia nowego hasła.`,
        });
      });
      return;
    }
    if (mode === 'register') {
      if (password.length < 8) {
        setMessage({ tone: 'error', text: 'Hasło musi mieć co najmniej 8 znaków.' });
        return;
      }
      if (password !== password2) {
        setMessage({ tone: 'error', text: 'Hasła nie są takie same.' });
        return;
      }
      void run(async () => {
        await registerWithEmail(email, password);
      });
      return;
    }
    void run(async () => {
      await signInWithEmail(email, password);
    });
  };

  const heading = (
    <div>
      <h2 id="account-title" className="font-display text-base font-bold text-ink">
        Konto
      </h2>
      <p className="mt-1 text-sm text-ink-secondary">
        Po zalogowaniu Twoje dane, połączenia z Intervals.icu i Stravą oraz ustawienia są zapisane na koncie
        i dostępne na każdym urządzeniu. Bez logowania wszystko zostaje w tej przeglądarce.
      </p>
    </div>
  );

  const feedback = message && (
    <p
      role={message.tone === 'error' ? 'alert' : 'status'}
      className={`text-sm ${message.tone === 'error' ? 'text-red-600' : 'text-ink-secondary'}`}
    >
      {message.text}
    </p>
  );

  if (!ready) {
    return (
      <section aria-labelledby="account-title" aria-busy="true" className="card-vl p-5 sm:p-6 space-y-4">
        {heading}
        <div className="h-10 rounded-lg bg-[var(--vl-surface-subtle)] animate-pulse" />
      </section>
    );
  }

  // Zalogowany, ale e-mail niepotwierdzony.
  if (user && !isVerified(user)) {
    return (
      <section aria-labelledby="account-title" className="card-vl p-5 sm:p-6 space-y-4">
        {heading}
        <div className="flex gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200">
          <MailCheck className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-sm text-ink">
            <p className="font-semibold">Potwierdź adres e-mail</p>
            <p className="mt-1 text-ink-secondary">
              Wysłaliśmy link na <strong className="text-ink">{user.email}</strong>. Kliknij go, a potem wróć tutaj.
              Sprawdź też folder spam.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-vl-primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const ok = await refreshVerification();
                if (!ok) setMessage({ tone: 'error', text: 'Adres nie jest jeszcze potwierdzony.' });
              })
            }
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Już potwierdziłem
          </button>
          <button
            type="button"
            className="btn-vl"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await resendVerification();
                setMessage({ tone: 'ok', text: 'Wysłaliśmy link ponownie.' });
              })
            }
          >
            Wyślij link ponownie
          </button>
          <button type="button" className="btn-vl" disabled={busy} onClick={() => run(logOut)}>
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Wyloguj
          </button>
        </div>
        {feedback}
      </section>
    );
  }

  // Zalogowany i potwierdzony.
  if (user) {
    const viaGoogle = user.providerData.some((p) => p.providerId === 'google.com');
    const initial = (user.displayName || user.email || '?').trim().charAt(0).toUpperCase();
    return (
      <section aria-labelledby="account-title" className="card-vl p-5 sm:p-6 space-y-4">
        {heading}
        <div className="flex items-center gap-3">
          {user.photoURL ? (
            <img src={user.photoURL} alt="" className="w-10 h-10 rounded-full" referrerPolicy="no-referrer" />
          ) : (
            <span
              aria-hidden="true"
              className="w-10 h-10 rounded-full bg-[var(--color-brand)] text-white font-bold flex items-center justify-center"
            >
              {initial}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink truncate">{user.displayName || user.email}</p>
            <p className="text-xs text-ink-muted truncate">
              {user.displayName ? `${user.email} · ` : ''}
              {viaGoogle ? 'logowanie przez Google' : 'logowanie e-mailem'}
            </p>
          </div>
        </div>
        <BrowserIntegrationsOffer uid={user.uid} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-vl" disabled={busy} onClick={() => run(logOut)}>
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Wyloguj
          </button>
        </div>
        {feedback}
        <AccountSettings withPassword={hasPasswordLogin(user)} email={user.email ?? ''} />
      </section>
    );
  }

  // Niezalogowany.
  return (
    <section aria-labelledby="account-title" className="card-vl p-5 sm:p-6 space-y-4">
      {heading}

      {mode !== 'reset' && (
        <div className="max-w-md space-y-4">
          <button
            type="button"
            className="btn-vl w-full"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await signInWithGoogle();
              })
            }
          >
            <GoogleMark />
            Kontynuuj z Google
          </button>
          <div className="flex items-center gap-3 text-xs text-ink-muted" aria-hidden="true">
            <span className="h-px flex-1 bg-[var(--vl-line)]" />
            lub e-mailem
            <span className="h-px flex-1 bg-[var(--vl-line)]" />
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3 max-w-md" noValidate>
        {mode === 'reset' && (
          <p className="text-sm text-ink-secondary">
            Wpisz adres konta — wyślemy link do ustawienia nowego hasła.
          </p>
        )}
        <label className="block">
          <span className="block text-xs font-medium text-ink-secondary mb-1">E-mail</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputCls}
          />
        </label>
        {mode !== 'reset' && (
          <label className="block">
            <span className="block text-xs font-medium text-ink-secondary mb-1">
              Hasło{mode === 'register' ? ' (min. 8 znaków)' : ''}
            </span>
            <input
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              required
              minLength={mode === 'register' ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputCls}
            />
          </label>
        )}
        {mode === 'register' && (
          <label className="block">
            <span className="block text-xs font-medium text-ink-secondary mb-1">Powtórz hasło</span>
            <input
              type="password"
              autoComplete="new-password"
              required
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
              className={inputCls}
            />
          </label>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
          <button type="submit" className="btn-vl-primary" disabled={busy || !email.trim()}>
            {mode === 'register' ? (
              <>
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                Załóż konto
              </>
            ) : mode === 'reset' ? (
              'Wyślij link'
            ) : (
              <>
                <LogIn className="w-4 h-4" aria-hidden="true" />
                Zaloguj się
              </>
            )}
          </button>
          {mode === 'login' && (
            <button type="button" className="text-sm text-ink-secondary underline" onClick={() => switchMode('reset')}>
              Nie pamiętam hasła
            </button>
          )}
        </div>
      </form>

      {feedback}

      <p className="text-sm text-ink-secondary">
        {mode === 'login' ? (
          <>
            Nie masz konta?{' '}
            <button type="button" className="font-semibold text-[var(--color-brand)] underline" onClick={() => switchMode('register')}>
              Załóż je
            </button>
          </>
        ) : (
          <>
            {mode === 'register' ? 'Masz już konto? ' : ''}
            <button type="button" className="font-semibold text-[var(--color-brand)] underline" onClick={() => switchMode('login')}>
              {mode === 'register' ? 'Zaloguj się' : 'Wróć do logowania'}
            </button>
          </>
        )}
      </p>
    </section>
  );
};

/** Propozycja przeniesienia połączeń zapisanych w przeglądarce przed zalogowaniem. */
const BrowserIntegrationsOffer: React.FC<{ uid: string }> = ({ uid }) => {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const local = browserIntegrations();
  const account = accountIntegrations(uid);
  const missing = [
    local.intervals && !account.intervals ? 'Intervals.icu' : null,
    local.strava && !account.strava ? 'Strava' : null,
  ].filter(Boolean) as string[];
  if (state === 'done') {
    return (
      <p role="status" className="text-sm text-ink-secondary">
        Połączenia są na koncie. Odświeżam aplikację…
      </p>
    );
  }
  if (missing.length === 0) return null;
  return (
    <div className="p-4 rounded-xl border border-[var(--vl-line)] bg-[var(--vl-surface-subtle)] space-y-3">
      <p className="text-sm text-ink">
        W tej przeglądarce jest połączenie z <strong>{missing.join(' i ')}</strong> zapisane przed zalogowaniem.
        Przenieść je na konto? W przeglądarce nic nie zostanie usunięte.
      </p>
      {state === 'error' && (
        <p role="alert" className="text-sm text-red-600">
          Nie udało się przenieść połączeń. Spróbuj ponownie.
        </p>
      )}
      <button
        type="button"
        className="btn-vl-primary"
        disabled={state === 'busy'}
        onClick={async () => {
          setState('busy');
          try {
            await copyBrowserPrivateToAccount(uid);
            setState('done');
            window.setTimeout(() => window.location.reload(), 800);
          } catch {
            setState('error');
          }
        }}
      >
        <CloudUpload className="w-4 h-4" aria-hidden="true" />
        Przenieś połączenia na konto
      </button>
    </div>
  );
};

/** Zmiana hasła i usunięcie konta. */
const AccountSettings: React.FC<{ withPassword: boolean; email: string }> = ({ withPassword, email }) => {
  const [open, setOpen] = useState<'none' | 'password' | 'delete'>('none');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [next2, setNext2] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const toggle = (which: 'password' | 'delete') => {
    setOpen((o) => (o === which ? 'none' : which));
    setCurrent('');
    setNext('');
    setNext2('');
    setConfirmText('');
    setMessage(null);
  };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < 8) return setMessage({ tone: 'error', text: 'Nowe hasło musi mieć co najmniej 8 znaków.' });
    if (next !== next2) return setMessage({ tone: 'error', text: 'Nowe hasła nie są takie same.' });
    setBusy(true);
    setMessage(null);
    try {
      await changePassword(current, next);
      setOpen('none');
      setMessage({ tone: 'ok', text: 'Hasło zostało zmienione.' });
    } catch (err) {
      setMessage({ tone: 'error', text: accountErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const submitDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmText.trim().toUpperCase() !== 'USUŃ') {
      return setMessage({ tone: 'error', text: 'Wpisz USUŃ, żeby potwierdzić.' });
    }
    setBusy(true);
    setMessage(null);
    try {
      await deleteAccountWithData(withPassword ? current : null);
      window.location.reload();
    } catch (err) {
      setMessage({ tone: 'error', text: accountErrorMessage(err) });
      setBusy(false);
    }
  };

  return (
    <div className="pt-4 border-t border-[var(--vl-line)] space-y-3">
      <h3 className="text-sm font-semibold text-ink">Ustawienia konta</h3>
      <div className="flex flex-wrap gap-2">
        {withPassword && (
          <button type="button" className="btn-vl" aria-expanded={open === 'password'} onClick={() => toggle('password')}>
            <KeyRound className="w-4 h-4" aria-hidden="true" />
            Zmień hasło
          </button>
        )}
        <button
          type="button"
          className="btn-vl text-red-700"
          aria-expanded={open === 'delete'}
          onClick={() => toggle('delete')}
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
          Usuń konto
        </button>
      </div>

      {open === 'password' && (
        <form onSubmit={submitPassword} className="space-y-3 max-w-md" noValidate>
          <label className="block text-sm text-ink-secondary">
            Obecne hasło
            <input type="password" autoComplete="current-password" className={`${inputCls} mt-1`} value={current} onChange={(e) => setCurrent(e.target.value)} />
          </label>
          <label className="block text-sm text-ink-secondary">
            Nowe hasło (min. 8 znaków)
            <input type="password" autoComplete="new-password" className={`${inputCls} mt-1`} value={next} onChange={(e) => setNext(e.target.value)} />
          </label>
          <label className="block text-sm text-ink-secondary">
            Powtórz nowe hasło
            <input type="password" autoComplete="new-password" className={`${inputCls} mt-1`} value={next2} onChange={(e) => setNext2(e.target.value)} />
          </label>
          <button type="submit" className="btn-vl-primary" disabled={busy}>
            Zapisz nowe hasło
          </button>
        </form>
      )}

      {open === 'delete' && (
        <form onSubmit={submitDelete} className="space-y-3 max-w-md p-4 rounded-xl border border-red-200 bg-red-50" noValidate>
          <p className="text-sm text-ink">
            Konto <strong>{email}</strong> zostanie usunięte razem ze wszystkimi danymi na nim: profilem, planami,
            kalendarzem, treningami, dziennikiem TREX, połączeniami i udostępnieniami trenerom.{' '}
            <strong>Tego nie da się cofnąć.</strong>
          </p>
          <p className="text-sm text-ink-secondary">
            Jeśli chcesz zachować dane, najpierw pobierz kopię w karcie „Kopia danych”. Dane zapisane w tej
            przeglądarce bez logowania zostaną.
          </p>
          {withPassword ? (
            <label className="block text-sm text-ink-secondary">
              Hasło
              <input type="password" autoComplete="current-password" className={`${inputCls} mt-1`} value={current} onChange={(e) => setCurrent(e.target.value)} />
            </label>
          ) : (
            <p className="text-sm text-ink-secondary">Po kliknięciu potwierdzisz tożsamość w oknie Google.</p>
          )}
          <label className="block text-sm text-ink-secondary">
            Wpisz <strong>USUŃ</strong>, żeby potwierdzić
            <input type="text" autoComplete="off" className={`${inputCls} mt-1`} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
          </label>
          <button type="submit" className="btn-vl-primary bg-red-600 border-red-600 hover:bg-red-700" disabled={busy}>
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            {busy ? 'Usuwam…' : 'Usuń konto i dane'}
          </button>
        </form>
      )}

      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={`text-sm ${message.tone === 'error' ? 'text-red-600' : 'text-ink-secondary'}`}>
          {message.text}
        </p>
      )}
    </div>
  );
};
