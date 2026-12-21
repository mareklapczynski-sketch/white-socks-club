import React, { useCallback, useEffect, useState } from 'react';
import { Copy, UserMinus, UserPlus, Users } from 'lucide-react';
import { useAccount } from '../services/account';
import { DEFAULT_ATHLETE_ID, getActiveAthleteId } from '../services/athletes';
import { cloudAccountId } from '../services/firestoreStore';
import {
  CoachedAthlete,
  CoachShare,
  isValidCoachId,
  leaveAthlete,
  listMyAthletes,
  listMyCoaches,
  notifySharesChanged,
  removeCoach,
  ROLE_LABELS,
  saveCoach,
  ShareRole,
} from '../services/sharing';

const inputCls =
  'w-full px-3 py-2.5 text-sm border border-[var(--vl-line-strong)] rounded-lg bg-[var(--vl-surface)] text-ink focus:outline-none focus:ring-2 focus:ring-[var(--color-brand)]';

/**
 * Współpraca z trenerem (tylko po zalogowaniu, dla własnego profilu):
 * zawodnik udostępnia dane trenerowi, a trener widzi listę prowadzonych zawodników.
 */
export const SharingCard: React.FC<{ athleteName: string }> = ({ athleteName }) => {
  const { user } = useAccount();
  const myUid = cloudAccountId();
  const visible = Boolean(myUid && user && user.uid === myUid && getActiveAthleteId() === DEFAULT_ATHLETE_ID);

  const [coaches, setCoaches] = useState<CoachShare[]>([]);
  const [athletes, setAthletes] = useState<CoachedAthlete[]>([]);
  const [loading, setLoading] = useState(true);
  const [coachId, setCoachId] = useState('');
  const [coachLabel, setCoachLabel] = useState('');
  const [role, setRole] = useState<ShareRole>('edit');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!myUid) return;
    setLoading(true);
    try {
      const [c, a] = await Promise.all([listMyCoaches(myUid), listMyAthletes(myUid)]);
      setCoaches(c);
      setAthletes(a);
    } catch {
      setMessage({ tone: 'error', text: 'Nie udało się wczytać udostępnień. Sprawdź internet.' });
    } finally {
      setLoading(false);
    }
  }, [myUid]);

  useEffect(() => {
    if (visible) void load();
  }, [visible, load]);

  if (!visible || !myUid || !user) return null;

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
      await load();
      notifySharesChanged();
      setMessage({ tone: 'ok', text: ok });
    } catch {
      setMessage({ tone: 'error', text: 'Nie udało się zapisać zmiany. Spróbuj ponownie.' });
    } finally {
      setBusy(false);
    }
  };

  const addCoach = (e: React.FormEvent) => {
    e.preventDefault();
    const id = coachId.trim();
    if (!isValidCoachId(id)) {
      setMessage({ tone: 'error', text: 'To nie wygląda na identyfikator trenera. Poproś go o skopiowanie go z karty „Współpraca z trenerem”.' });
      return;
    }
    if (id === myUid) {
      setMessage({ tone: 'error', text: 'To Twój własny identyfikator.' });
      return;
    }
    void run(async () => {
      await saveCoach(myUid, { coachUid: id, coachEmail: coachLabel, role }, { name: athleteName, email: user.email ?? '' });
      setCoachId('');
      setCoachLabel('');
    }, 'Trener ma dostęp do Twoich danych.');
  };

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(myUid);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section aria-labelledby="sharing-title" className="card-vl p-5 sm:p-6 space-y-5">
      <div>
        <h2 id="sharing-title" className="font-display text-base font-bold text-ink flex items-center gap-2">
          <Users className="w-4 h-4" aria-hidden="true" />
          Współpraca z trenerem
        </h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Udostępnij swoje dane trenerowi, żeby widział Twój kalendarz, plan, dane z Garmina i dziennik TREX.
          Trener nigdy nie widzi Twoich kluczy do Intervals.icu i Stravy. Dostęp możesz odebrać w każdej chwili.
        </p>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-ink">Twoi trenerzy</h3>
        {loading ? (
          <div className="h-10 rounded-lg bg-[var(--vl-surface-subtle)] animate-pulse" />
        ) : coaches.length === 0 ? (
          <p className="text-sm text-ink-muted">Nikomu nie udostępniasz danych.</p>
        ) : (
          <ul className="space-y-2">
            {coaches.map((c) => (
              <li key={c.coachUid} className="flex flex-wrap items-center gap-2 p-3 rounded-xl border border-[var(--vl-line)]">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink truncate">{c.coachEmail || 'Trener'}</p>
                  <p className="text-xs text-ink-muted font-mono-tabular truncate">{c.coachUid}</p>
                </div>
                <label className="sr-only" htmlFor={`role-${c.coachUid}`}>
                  Uprawnienia trenera
                </label>
                <select
                  id={`role-${c.coachUid}`}
                  className={`${inputCls} !w-auto`}
                  value={c.role}
                  disabled={busy}
                  onChange={(e) =>
                    void run(
                      () =>
                        saveCoach(myUid, { ...c, role: e.target.value as ShareRole }, { name: athleteName, email: user.email ?? '' }),
                      'Zmieniono uprawnienia trenera.'
                    )
                  }
                >
                  <option value="view">{ROLE_LABELS.view}</option>
                  <option value="edit">{ROLE_LABELS.edit}</option>
                </select>
                <button
                  type="button"
                  className="btn-vl text-red-700"
                  disabled={busy}
                  onClick={() => void run(() => removeCoach(myUid, c.coachUid), 'Trener nie ma już dostępu do Twoich danych.')}
                >
                  <UserMinus className="w-4 h-4" aria-hidden="true" />
                  Odbierz dostęp
                </button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={addCoach} className="grid gap-3 sm:grid-cols-2 pt-2" noValidate>
          <label className="block text-sm text-ink-secondary sm:col-span-2">
            Identyfikator trenera
            <input
              className={`${inputCls} mt-1 font-mono-tabular`}
              value={coachId}
              onChange={(e) => setCoachId(e.target.value)}
              placeholder="Trener kopiuje go ze swojej karty „Współpraca z trenerem”"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label className="block text-sm text-ink-secondary">
            Podpis (np. imię lub e-mail trenera)
            <input className={`${inputCls} mt-1`} value={coachLabel} onChange={(e) => setCoachLabel(e.target.value)} maxLength={200} />
          </label>
          <label className="block text-sm text-ink-secondary">
            Uprawnienia
            <select className={`${inputCls} mt-1`} value={role} onChange={(e) => setRole(e.target.value as ShareRole)}>
              <option value="edit">{ROLE_LABELS.edit}</option>
              <option value="view">{ROLE_LABELS.view}</option>
            </select>
          </label>
          <div className="sm:col-span-2">
            <button type="submit" className="btn-vl-primary" disabled={busy || !coachId.trim()}>
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              Udostępnij dane trenerowi
            </button>
          </div>
        </form>
      </div>

      <div className="space-y-2 pt-4 border-t border-[var(--vl-line)]">
        <h3 className="text-sm font-semibold text-ink">Jesteś trenerem?</h3>
        <p className="text-sm text-ink-secondary">
          Podaj zawodnikowi swój identyfikator. Gdy udostępni Ci dane, pojawi się w przełączniku zawodników.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="px-3 py-2 rounded-lg bg-[var(--vl-surface-subtle)] text-sm font-mono-tabular text-ink break-all">{myUid}</code>
          <button type="button" className="btn-vl" onClick={() => void copyId()}>
            <Copy className="w-4 h-4" aria-hidden="true" />
            {copied ? 'Skopiowano' : 'Kopiuj'}
          </button>
        </div>
        {!loading && athletes.length > 0 && (
          <ul className="space-y-2 pt-2">
            {athletes.map((a) => (
              <li key={a.athleteUid} className="flex flex-wrap items-center gap-2 p-3 rounded-xl border border-[var(--vl-line)]">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink truncate">{a.name}</p>
                  <p className="text-xs text-ink-muted truncate">
                    {a.email ? `${a.email} · ` : ''}
                    {ROLE_LABELS[a.role]}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-vl"
                  disabled={busy}
                  onClick={() => void run(() => leaveAthlete(a.athleteUid, myUid), `Nie prowadzisz już zawodnika ${a.name}.`)}
                >
                  <UserMinus className="w-4 h-4" aria-hidden="true" />
                  Przestań prowadzić
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={`text-sm ${message.tone === 'error' ? 'text-red-600' : 'text-ink-secondary'}`}>
          {message.text}
        </p>
      )}
    </section>
  );
};
