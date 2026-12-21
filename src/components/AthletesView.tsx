import React, { useState } from 'react';
import { CalendarPlus, Check, Plus, Trash2, UserRound } from 'lucide-react';
import { FormLevel } from '../types/training';
import { AthleteSummary, avatarTone, initials } from './shell/AthleteSwitcher';

export interface NewAthleteInput {
  name: string;
  ftpWatts: number;
  weightKg: number;
  formLevel: FormLevel;
}

interface AthletesViewProps {
  athletes: AthleteSummary[];
  activeId: string;
  /** Aktualne dane aktywnego zawodnika. */
  activeName: string;
  activeFtp: number;
  activeWeight: number;
  onSwitch: (id: string) => void;
  onAdd: (input: NewAthleteInput) => Promise<void>;
  onDelete: (athlete: AthleteSummary) => void;
  onOpenProfile: () => void;
  onNewPlan: (id: string) => void;
}

const LEVELS: { id: FormLevel; label: string }[] = [
  { id: 'poczatkujacy', label: 'Początkujący' },
  { id: 'sredniozaawansowany', label: 'Średniozaawansowany' },
  { id: 'zaawansowany', label: 'Zaawansowany' },
  { id: 'wyczynowy', label: 'Wyczynowy' },
];

const inputCls =
  'h-11 px-3 rounded-[10px] border bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand';

export const AthletesView: React.FC<AthletesViewProps> = ({
  athletes,
  activeId,
  activeName,
  activeFtp,
  activeWeight,
  onSwitch,
  onAdd,
  onDelete,
  onOpenProfile,
  onNewPlan,
}) => {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [ftp, setFtp] = useState('200');
  const [weight, setWeight] = useState('75');
  const [level, setLevel] = useState<FormLevel>('sredniozaawansowany');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setAdding(false);
    setName('');
    setFtp('200');
    setWeight('75');
    setLevel('sredniozaawansowany');
    setErrors({});
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    const ftpN = Number(ftp);
    const wN = Number(String(weight).replace(',', '.'));
    if (!name.trim()) next.name = 'Wpisz imię zawodnika.';
    if (!Number.isFinite(ftpN) || ftpN < 50 || ftpN > 800) next.ftp = 'FTP od 50 do 800 W.';
    if (!Number.isFinite(wN) || wN < 30 || wN > 250) next.weight = 'Waga od 30 do 250 kg.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSaving(true);
    try {
      await onAdd({ name: name.trim(), ftpWatts: Math.round(ftpN), weightKg: Number(wN.toFixed(1)), formLevel: level });
      reset();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="sr-only lg:not-sr-only m-0 font-display text-[32px] font-bold tracking-[-0.02em]">Zawodnicy</h1>
          <p className="m-0 text-sm text-ink-muted max-w-2xl">
            Każdy zawodnik ma własny profil, plan, kalendarz, dane zdrowotne i połączenie z Intervals.icu. Wszystko
            zostaje w tej przeglądarce.
          </p>
        </div>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className="btn-vl-primary !h-11 self-start sm:self-auto">
            <Plus className="w-4 h-4" />
            Dodaj zawodnika
          </button>
        )}
      </header>

      {adding && (
        <form onSubmit={submit} noValidate className="card-vl" aria-labelledby="add-athlete">
          <h2 id="add-athlete" className="m-0 text-base font-bold">Nowy zawodnik</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-muted sm:col-span-2 lg:col-span-1">
              Imię
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={Boolean(errors.name)}
                placeholder="np. Tomek"
                className={`${inputCls} ${errors.name ? 'border-red-500' : 'border-line-strong'}`}
              />
              {errors.name && <span className="text-xs font-medium text-red-700">{errors.name}</span>}
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-muted">
              FTP (W)
              <input
                inputMode="numeric"
                value={ftp}
                onChange={(e) => setFtp(e.target.value)}
                aria-invalid={Boolean(errors.ftp)}
                className={`${inputCls} font-mono-tabular ${errors.ftp ? 'border-red-500' : 'border-line-strong'}`}
              />
              {errors.ftp && <span className="text-xs font-medium text-red-700">{errors.ftp}</span>}
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-muted">
              Waga (kg)
              <input
                inputMode="decimal"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                aria-invalid={Boolean(errors.weight)}
                className={`${inputCls} font-mono-tabular ${errors.weight ? 'border-red-500' : 'border-line-strong'}`}
              />
              {errors.weight && <span className="text-xs font-medium text-red-700">{errors.weight}</span>}
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-muted">
              Poziom
              <select value={level} onChange={(e) => setLevel(e.target.value as FormLevel)} className={`${inputCls} border-line-strong`}>
                {LEVELS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="m-0 text-sm text-ink-muted">
            Po dodaniu przełączysz się na nowego zawodnika. Pozostałe dane uzupełnisz w profilu albo w kreatorze planu.
          </p>
          <div className="flex flex-wrap gap-2 justify-end">
            <button type="button" onClick={reset} className="btn-vl">
              Anuluj
            </button>
            <button type="submit" disabled={saving} className="btn-vl-primary">
              {saving ? 'Dodaję…' : 'Dodaj i przełącz'}
            </button>
          </div>
        </form>
      )}

      <ul className="m-0 p-0 list-none grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {athletes.map((a) => {
          const on = a.id === activeId;
          const n = on ? activeName : a.name;
          const ftpW = on ? activeFtp : a.ftpWatts;
          const wt = on ? activeWeight : a.weightKg;
          const wkg = ftpW && wt ? (ftpW / Math.max(35, wt)).toFixed(2).replace('.', ',') : '—';
          return (
            <li key={a.id} className={`card-vl ${on ? '!border-brand ring-1 ring-brand' : ''}`}>
              <div className="flex items-center gap-3">
                <span className={`w-12 h-12 shrink-0 rounded-full text-base font-bold flex items-center justify-center ${avatarTone(a.id, athletes)}`}>
                  {initials(n)}
                </span>
                <div className="flex-1 min-w-0 flex flex-col">
                  <span className="text-lg font-bold truncate">
                    {n}
                    {a.isDefault && <span className="ml-2 text-xs font-medium text-ink-faint">ty</span>}
                    {a.shared && (
                      <span className="ml-2 text-xs font-medium text-ink-faint">
                        {a.shared === 'edit' ? 'udostępnił Ci dane · możesz układać plan' : 'udostępnił Ci dane · tylko podgląd'}
                      </span>
                    )}
                  </span>
                  <span className="text-sm text-ink-muted truncate">{a.planTitle || 'Brak planu'}</span>
                </div>
                {on && (
                  <span className="shrink-0 inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-brand-soft text-brand-strong text-xs font-bold">
                    <Check className="w-3.5 h-3.5" />
                    Aktywny
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { l: 'FTP', v: ftpW ? `${ftpW} W` : '—' },
                  { l: 'Waga', v: wt ? `${String(wt).replace('.', ',')} kg` : '—' },
                  { l: 'W/kg', v: wkg },
                ].map((m) => (
                  <div key={m.l} className="rounded-[10px] bg-surface-subtle px-3 py-2 flex flex-col">
                    <span className="text-[11px] text-ink-faint">{m.l}</span>
                    <span className="font-mono-tabular text-sm font-bold">{m.v}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {on ? (
                  <button type="button" onClick={onOpenProfile} className="btn-vl">
                    <UserRound className="w-4 h-4" />
                    Profil
                  </button>
                ) : (
                  <button type="button" onClick={() => onSwitch(a.id)} className="btn-vl-primary">
                    Przełącz
                  </button>
                )}
                <button type="button" onClick={() => onNewPlan(a.id)} className="btn-vl">
                  <CalendarPlus className="w-4 h-4" />
                  Nowy plan
                </button>
                {!a.isDefault && (
                  <button
                    type="button"
                    onClick={() => onDelete(a)}
                    aria-label={a.shared ? `Przestań prowadzić zawodnika ${n}` : `Usuń zawodnika ${n}`}
                    className="btn-vl !px-3 text-red-700 ml-auto"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
