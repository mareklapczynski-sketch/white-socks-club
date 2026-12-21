/**
 * WelcomeScreen – ekran powitalny White Socks Club dla niezalogowanego użytkownika.
 * Projekt: wersja A (ciemna), rejestracja i logowanie w jednej karcie, z szybkim logowaniem przez Google.
 *
 * Wymagania:
 * - React + Tailwind CSS v4 (jak w projekcie).
 * - Fonty: Bebas Neue (nagłówki) i Plus Jakarta Sans (tekst). Dodaj Bebas Neue do linku Google Fonts w index.html:
 *   https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap
 * - Logo WSC jest wbudowane w plik (komponent WscLogo), więc nie potrzeba osobnych grafik.
 *
 * Użycie:
 *   <WelcomeScreen
 *     onGoogle={() => signInWithGoogle()}
 *     onRegister={({ name, email, password }) => register(name, email, password)}
 *     onLogin={({ email, password }) => login(email, password)}
 *     onForgotPassword={(email) => sendReset(email)}
 *   />
 * Każdy callback może zwrócić Promise; błąd (throw) pokaże się w karcie jako komunikat.
 * onForgotPassword może zwrócić tekst — pokaże się jako informacja (np. „wysłaliśmy link”).
 * Zgoda na regulamin i politykę prywatności pojawia się dopiero, gdy podasz termsUrl i privacyUrl.
 */
import { FormEvent, useState } from 'react';

type Mode = 'register' | 'login';

export interface WelcomeScreenProps {
  onGoogle: () => void | Promise<void>;
  onRegister: (data: { name: string; email: string; password: string }) => void | Promise<void>;
  onLogin: (data: { email: string; password: string }) => void | Promise<void>;
  onForgotPassword?: (email: string) => void | string | Promise<void | string>;
  /** Wejście do aplikacji bez konta (dane tylko w tej przeglądarce). */
  onContinueWithoutAccount?: () => void;
  termsUrl?: string;
  privacyUrl?: string;
  initialMode?: Mode;
}

const display = "font-['Bebas_Neue',sans-serif] font-normal";
const inputClass =
  'min-h-11 w-full rounded-[10px] border border-slate-600 bg-slate-900 px-3 text-[15px] text-white placeholder:text-slate-500 focus:outline-2 focus:outline-offset-1 focus:outline-orange-600';
const labelClass = 'text-[13px] font-semibold text-slate-300';

export function WelcomeScreen({
  onGoogle,
  onRegister,
  onLogin,
  onForgotPassword,
  onContinueWithoutAccount,
  termsUrl,
  privacyUrl,
  initialMode = 'register',
}: WelcomeScreenProps) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isRegister = mode === 'register';
  const needsConsent = Boolean(termsUrl && privacyUrl);

  const run = async (fn: () => void | string | Promise<void | string>) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const info = await fn();
      if (typeof info === 'string') setNotice(info);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Coś poszło nie tak. Spróbuj ponownie.');
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isRegister) {
      if (password.length < 8) return setError('Hasło musi mieć co najmniej 8 znaków.');
      if (needsConsent && !accepted) return setError('Zaakceptuj regulamin i politykę prywatności.');
      void run(() => onRegister({ name: name.trim(), email: email.trim(), password }));
    } else {
      void run(() => onLogin({ email: email.trim(), password }));
    }
  };

  const features = [
    { title: 'Plan z ankiety', text: 'Podajesz FTP, cel i dni treningowe, a plan układa się sam.', icon: <path d="M3 20V14M8 20V8M13 20v-9M18 20V4" /> },
    { title: 'Kalendarz treningów', text: 'Sesje wysyłasz do Intervals.icu jednym kliknięciem.', icon: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></> },
    { title: 'Forma i regeneracja', text: 'Sen, tętno spoczynkowe i waga z Garmina obok treningów.', icon: <path d="M3 12h4l2-6 4 12 2-6h6" /> },
    { title: 'Siła z taśmami TREX', text: 'Ćwiczenia z instrukcją 3D, wpisane w ten sam kalendarz.', icon: <path d="M6 6v12M18 6v12M3 9v6M21 9v6M6 12h12" /> },
  ];

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-slate-900 font-['Plus_Jakarta_Sans',system-ui,sans-serif] text-white">
      {/* Dekoracyjne paski „skarpety” */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 hidden w-[34%] flex-col justify-center gap-7 lg:flex">
        <div className="h-11 rounded-l-full bg-orange-600" />
        <div className="h-11 rounded-l-full bg-orange-600" />
      </div>

      <header className="relative border-b border-slate-800">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-3">
          <WscLogo className="h-10 w-auto" />
          <button
            type="button"
            onClick={() => {
              switchMode('login');
              // na telefonie karta logowania jest pod opisem — przewijamy do niej
              document.getElementById('wsc-auth')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="min-h-11 cursor-pointer rounded-[10px] border border-slate-600 px-[18px] text-sm font-semibold text-white transition-colors hover:border-slate-400"
          >
            Zaloguj się
          </button>
        </div>
      </header>

      <main className="relative mx-auto flex w-full max-w-[1200px] flex-1 flex-wrap items-center gap-16 px-6 py-16">
        <section className="flex min-w-0 flex-[999_1_520px] flex-col gap-7">
          <p className="text-[13px] font-bold uppercase tracking-[2px] text-orange-300">Klub treningowy dla kolarzy</p>
          <h1 className={`${display} text-6xl leading-[0.93] tracking-[0.5px] sm:text-[84px]`}>
            Trening kolarski z planem, nie z przypadku
          </h1>
          <p className="max-w-[560px] text-lg leading-relaxed text-slate-300">
            White Socks Club układa plan jazd na trenażer pod Twój FTP i cel, prowadzi kalendarz treningów i zbiera dane
            z Intervals.icu i Garmina w jednym miejscu.
          </p>
          <ul className="grid max-w-[620px] grid-cols-1 gap-x-7 gap-y-5 sm:grid-cols-2">
            {features.map((f) => (
              <li key={f.title} className="flex items-start gap-3">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FB923C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 shrink-0">
                  {f.icon}
                </svg>
                <div>
                  <div className="text-[15px] font-bold">{f.title}</div>
                  <div className="text-sm leading-normal text-slate-400">{f.text}</div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section
          id="wsc-auth"
          aria-labelledby="wsc-auth-title"
          className="box-border min-w-0 max-w-[440px] scroll-mt-4 flex-[1_1_380px] rounded-[20px] border border-slate-700 bg-slate-800 p-8 shadow-[0_24px_48px_rgba(2,6,23,0.45)]"
        >
          <div role="tablist" className="mb-6 flex rounded-xl bg-slate-900 p-1">
            {(['register', 'login'] as Mode[]).map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchMode(m)}
                  className={`min-h-11 flex-1 cursor-pointer rounded-[9px] text-sm font-semibold transition-colors ${
                    active ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m === 'register' ? 'Rejestracja' : 'Logowanie'}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void run(onGoogle)}
            className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-white text-[15px] font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <GoogleIcon />
            <span>{isRegister ? 'Zarejestruj się przez Google' : 'Zaloguj się przez Google'}</span>
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-700" />
            lub e-mailem
            <div className="h-px flex-1 bg-slate-700" />
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <h2 id="wsc-auth-title" className="m-0 text-[22px] font-bold">
              {isRegister ? 'Załóż konto w klubie' : 'Witaj z powrotem'}
            </h2>

            {isRegister && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="wsc-name" className={labelClass}>Imię</label>
                <input id="wsc-name" type="text" autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="wsc-email" className={labelClass}>E-mail</label>
              <input id="wsc-email" type="email" required autoComplete="email" placeholder="imie@przyklad.pl" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="wsc-password" className={labelClass}>Hasło</label>
              <input
                id="wsc-password"
                type="password"
                required
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
              />
              {isRegister && <span className="text-xs text-slate-400">Co najmniej 8 znaków</span>}
            </div>

            {isRegister ? (
              needsConsent && (
              <label className="flex items-start gap-2.5 text-[13px] leading-normal text-slate-300">
                <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-px h-[18px] w-[18px] accent-orange-600" />
                <span>
                  Akceptuję <a href={termsUrl} className="text-orange-300 underline hover:text-orange-200">regulamin</a> i{' '}
                  <a href={privacyUrl} className="text-orange-300 underline hover:text-orange-200">politykę prywatności</a>
                </span>
              </label>
              )
            ) : (
              onForgotPassword && (
                <button
                  type="button"
                  onClick={() => void run(() => onForgotPassword(email.trim()))}
                  className="cursor-pointer self-start text-[13px] font-semibold text-orange-300 underline hover:text-orange-200"
                >
                  Nie pamiętasz hasła?
                </button>
              )
            )}

            {notice && (
              <p role="status" className="m-0 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[13px] text-emerald-200">
                {notice}
              </p>
            )}

            {error && (
              <p role="alert" className="m-0 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[13px] text-rose-200">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="min-h-12 cursor-pointer rounded-xl bg-orange-600 text-[15px] font-bold text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? 'Chwileczkę…' : isRegister ? 'Załóż konto' : 'Zaloguj się'}
            </button>

            {isRegister && (
              <p className="m-0 text-[13px] leading-normal text-slate-400">
                Po rejestracji wypełnisz krótką ankietę, a my ułożymy pierwszy plan.
              </p>
            )}
          </form>

          {onContinueWithoutAccount && (
            <button
              type="button"
              onClick={onContinueWithoutAccount}
              className="mt-5 w-full cursor-pointer text-center text-[13px] text-slate-400 underline hover:text-white"
            >
              Korzystaj bez konta (dane tylko w tej przeglądarce)
            </button>
          )}
        </section>
      </main>

      <footer className="relative border-t border-slate-800">
        <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-3 px-6 py-4 text-[13px] text-slate-400">
          <span>whitesocksclub.pl</span>
          <span>Działa z Intervals.icu i Garmin Connect</span>
        </div>
      </footer>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** Logo White Socks Club (znak WSC z paskami + napis), wersja na ciemne tło. */
export function WscLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 217 48" className={className} role="img" aria-label="White Socks Club">
      <g transform="translate(4 8)"><rect width="32" height="32" rx="7" fill="#1E293B"/><rect x="5" y="4.5" width="22" height="2.6" rx="1.3" fill="#EA580C"/><rect x="5" y="9" width="22" height="2.6" rx="1.3" fill="#EA580C"/><path d="M3.4209999999999994 14.700000000000001H5.434999999999999L6.366 24.922H6.403999999999999L7.3919999999999995 14.700000000000001H9.671999999999999L10.66 24.922H10.697999999999999L11.629 14.700000000000001H13.434L12.084999999999999 28.0H9.482L8.532 19.032H8.494L7.543999999999999 28.0H4.77Z M14.536999999999999 24.846V24.086H16.512999999999998V24.998Q16.512999999999998 26.29 17.596 26.29Q18.128 26.29 18.4035 25.9765Q18.679 25.663 18.679 24.96Q18.679 24.124 18.299 23.487499999999997Q17.919 22.851 16.893 21.958Q15.600999999999999 20.818 15.088 19.896500000000003Q14.575 18.975 14.575 17.816000000000003Q14.575 16.239 15.373 15.374500000000001Q16.171 14.51 17.691 14.51Q19.192 14.51 19.9615 15.374500000000001Q20.731 16.239 20.731 17.854V18.405H18.755V17.721Q18.755 17.037 18.488999999999997 16.7235Q18.223 16.41 17.71 16.41Q16.665 16.41 16.665 17.683Q16.665 18.405 17.054499999999997 19.032Q17.444 19.659 18.47 20.552Q19.781 21.692 20.275 22.623Q20.769 23.554000000000002 20.769 24.808Q20.769 26.442 19.9615 27.316000000000003Q19.154 28.19 17.615 28.19Q16.095 28.19 15.315999999999999 27.325499999999998Q14.536999999999999 26.461 14.536999999999999 24.846Z M22.233 24.922V17.778Q22.233 16.22 23.0215 15.364999999999998Q23.81 14.51 25.311 14.51Q26.811999999999998 14.51 27.600499999999997 15.364999999999998Q28.389 16.22 28.389 17.778V19.184H26.413V17.645Q26.413 16.41 25.368 16.41Q24.323 16.41 24.323 17.645V25.074Q24.323 26.29 25.368 26.29Q26.413 26.29 26.413 25.074V23.041H28.389V24.922Q28.389 26.48 27.600499999999997 27.335Q26.811999999999998 28.19 25.311 28.19Q23.81 28.19 23.0215 27.335Q22.233 26.48 22.233 24.922Z" fill="#fff"/></g><path d="M48.39 15.8H51.146L52.42 29.788H52.472L53.824 15.8H56.944L58.296 29.788H58.348L59.622 15.8H62.092L60.245999999999995 34.0H56.684L55.384 21.728H55.332L54.032 34.0H50.236Z M64.748 15.8H67.608V23.21H70.676V15.8H73.536V34.0H70.676V25.810000000000002H67.608V34.0H64.748Z M76.86800000000001 15.8H79.72800000000001V34.0H76.86800000000001Z M85.296 18.4H82.306V15.8H91.146V18.4H88.156V34.0H85.296Z M93.724 15.8H101.524V18.4H96.584V23.21H100.51V25.810000000000002H96.584V31.4H101.524V34.0H93.724Z  M109.228 29.684V28.644H111.93199999999999V29.892Q111.93199999999999 31.66 113.41399999999999 31.66Q114.142 31.66 114.51899999999999 31.231Q114.89599999999999 30.802 114.89599999999999 29.84Q114.89599999999999 28.696 114.37599999999999 27.825000000000003Q113.856 26.954 112.452 25.732Q110.684 24.172 109.982 22.911Q109.27999999999999 21.65 109.27999999999999 20.064Q109.27999999999999 17.906000000000002 110.37199999999999 16.723Q111.464 15.54 113.544 15.54Q115.59799999999998 15.54 116.65099999999998 16.723Q117.704 17.906000000000002 117.704 20.116V20.87H114.99999999999999V19.934Q114.99999999999999 18.998 114.636 18.569000000000003Q114.27199999999999 18.14 113.57 18.14Q112.13999999999999 18.14 112.13999999999999 19.882Q112.13999999999999 20.87 112.67299999999999 21.728Q113.20599999999999 22.586 114.60999999999999 23.808Q116.404 25.368000000000002 117.07999999999998 26.642000000000003Q117.75599999999999 27.916 117.75599999999999 29.632Q117.75599999999999 31.868 116.65099999999998 33.064Q115.54599999999999 34.26 113.44 34.26Q111.35999999999999 34.26 110.29399999999998 33.077Q109.228 31.894 109.228 29.684Z M120.386 29.684V20.116Q120.386 17.932000000000002 121.50399999999999 16.736Q122.62199999999999 15.54 124.728 15.54Q126.83399999999999 15.54 127.952 16.736Q129.07 17.932000000000002 129.07 20.116V29.684Q129.07 31.868 127.952 33.064Q126.83399999999999 34.26 124.728 34.26Q122.62199999999999 34.26 121.50399999999999 33.064Q120.386 31.868 120.386 29.684ZM126.21 29.866V19.934Q126.21 18.14 124.728 18.14Q123.246 18.14 123.246 19.934V29.866Q123.246 31.66 124.728 31.66Q126.21 31.66 126.21 29.866Z M132.01199999999997 29.788V20.012Q132.01199999999997 17.88 133.09099999999998 16.71Q134.17 15.54 136.224 15.54Q138.278 15.54 139.35699999999997 16.71Q140.43599999999998 17.88 140.43599999999998 20.012V21.936H137.732V19.83Q137.732 18.14 136.302 18.14Q134.87199999999999 18.14 134.87199999999999 19.83V29.996000000000002Q134.87199999999999 31.66 136.302 31.66Q137.732 31.66 137.732 29.996000000000002V27.214H140.43599999999998V29.788Q140.43599999999998 31.92 139.35699999999997 33.09Q138.278 34.26 136.224 34.26Q134.17 34.26 133.09099999999998 33.09Q132.01199999999997 31.92 132.01199999999997 29.788Z M143.35199999999998 15.8H146.21199999999996V23.47L149.85199999999998 15.8H152.71199999999996L149.30599999999998 22.482L152.76399999999998 34.0H149.77399999999997L147.35599999999997 25.887999999999998L146.21199999999996 28.201999999999998V34.0H143.35199999999998Z M154.82199999999997 29.684V28.644H157.52599999999998V29.892Q157.52599999999998 31.66 159.00799999999998 31.66Q159.73599999999996 31.66 160.11299999999997 31.231Q160.48999999999998 30.802 160.48999999999998 29.84Q160.48999999999998 28.696 159.96999999999997 27.825000000000003Q159.44999999999996 26.954 158.04599999999996 25.732Q156.27799999999996 24.172 155.57599999999996 22.911Q154.87399999999997 21.65 154.87399999999997 20.064Q154.87399999999997 17.906000000000002 155.96599999999995 16.723Q157.05799999999996 15.54 159.13799999999998 15.54Q161.19199999999998 15.54 162.24499999999998 16.723Q163.29799999999997 17.906000000000002 163.29799999999997 20.116V20.87H160.59399999999997V19.934Q160.59399999999997 18.998 160.22999999999996 18.569000000000003Q159.86599999999999 18.14 159.16399999999996 18.14Q157.73399999999998 18.14 157.73399999999998 19.882Q157.73399999999998 20.87 158.267 21.728Q158.79999999999998 22.586 160.20399999999998 23.808Q161.99799999999996 25.368000000000002 162.67399999999998 26.642000000000003Q163.34999999999997 27.916 163.34999999999997 29.632Q163.34999999999997 31.868 162.24499999999995 33.064Q161.13999999999996 34.26 159.03399999999996 34.26Q156.95399999999998 34.26 155.88799999999998 33.077Q154.82199999999997 31.894 154.82199999999997 29.684Z  M171.36599999999996 29.788V20.012Q171.36599999999996 17.88 172.44499999999996 16.71Q173.52399999999997 15.54 175.57799999999997 15.54Q177.63199999999998 15.54 178.71099999999996 16.71Q179.78999999999996 17.88 179.78999999999996 20.012V21.936H177.08599999999998V19.83Q177.08599999999998 18.14 175.65599999999998 18.14Q174.22599999999997 18.14 174.22599999999997 19.83V29.996000000000002Q174.22599999999997 31.66 175.65599999999998 31.66Q177.08599999999998 31.66 177.08599999999998 29.996000000000002V27.214H179.78999999999996V29.788Q179.78999999999996 31.92 178.71099999999996 33.09Q177.63199999999998 34.26 175.57799999999997 34.26Q173.52399999999997 34.26 172.44499999999996 33.09Q171.36599999999996 31.92 171.36599999999996 29.788Z M182.70599999999996 15.8H185.56599999999995V31.4H190.27199999999996V34.0H182.70599999999996Z M192.74599999999995 29.684V15.8H195.60599999999997V29.892Q195.60599999999997 30.828 195.98299999999995 31.244Q196.35999999999996 31.66 197.06199999999995 31.66Q197.76399999999995 31.66 198.14099999999996 31.244Q198.51799999999997 30.828 198.51799999999997 29.892V15.8H201.27399999999997V29.684Q201.27399999999997 31.894 200.18199999999996 33.077Q199.08999999999997 34.26 197.00999999999996 34.26Q194.92999999999995 34.26 193.83799999999997 33.077Q192.74599999999995 31.894 192.74599999999995 29.684Z M204.50199999999995 15.8H208.81799999999996Q211.02799999999996 15.8 212.04199999999997 16.826999999999998Q213.05599999999995 17.854 213.05599999999995 19.986V20.714Q213.05599999999995 22.118000000000002 212.60099999999994 23.002000000000002Q212.14599999999996 23.886000000000003 211.20999999999995 24.276V24.328000000000003Q213.34199999999996 25.056 213.34199999999996 28.124000000000002V29.684Q213.34199999999996 31.79 212.23699999999997 32.894999999999996Q211.13199999999995 34.0 208.99999999999994 34.0H204.50199999999995ZM208.47999999999996 23.21Q209.33799999999994 23.21 209.76699999999994 22.768Q210.19599999999994 22.326 210.19599999999994 21.286V20.272Q210.19599999999994 19.284 209.84499999999994 18.842Q209.49399999999994 18.4 208.73999999999995 18.4H207.36199999999994V23.21ZM208.99999999999994 31.4Q209.75399999999996 31.4 210.11799999999994 30.997Q210.48199999999994 30.594 210.48199999999994 29.606V28.02Q210.48199999999994 26.772 210.05299999999994 26.291Q209.62399999999994 25.810000000000002 208.63599999999994 25.810000000000002H207.36199999999994V31.4Z" fill="#FFFFFF"/>
    </svg>
  );
}

export default WelcomeScreen;
