import React, { useState } from 'react';
import { LogIn, LogOut, MailCheck, RefreshCw, UserPlus } from 'lucide-react';
import {
  accountErrorMessage,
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
        Konto pozwoli trzymać dane w chmurze i korzystać z nich na każdym urządzeniu. Na razie dane nadal zapisują
        się w tej przeglądarce — przeniesienie ich na konto dojdzie w kolejnej wersji.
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
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-vl" disabled={busy} onClick={() => run(logOut)}>
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Wyloguj
          </button>
        </div>
        {feedback}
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
