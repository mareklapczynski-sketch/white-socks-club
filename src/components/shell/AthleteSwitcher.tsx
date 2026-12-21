import { useEffect, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Users } from 'lucide-react';

export interface AthleteSummary {
  id: string;
  name: string;
  ftpWatts?: number;
  weightKg?: number;
  planTitle?: string;
  isDefault: boolean;
  /** Zawodnik, który udostępnił Ci dane jako trenerowi. */
  shared?: 'view' | 'edit';
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/** Kolor awatara zależny od zawodnika – żeby przełączenie było od razu widać. */
const AVATAR_TONES = [
  'bg-orange-100 text-orange-800',
  'bg-sky-100 text-sky-800',
  'bg-emerald-100 text-emerald-800',
  'bg-violet-100 text-violet-800',
  'bg-rose-100 text-rose-800',
  'bg-amber-100 text-amber-800',
];

export function avatarTone(id: string, list: { id: string }[]) {
  const idx = Math.max(0, list.findIndex((a) => a.id === id));
  return AVATAR_TONES[idx % AVATAR_TONES.length];
}

interface AthleteSwitcherProps {
  athletes: AthleteSummary[];
  activeId: string;
  /** Bieżące dane aktywnego zawodnika (świeższe niż lista). */
  activeName: string;
  activeFtp: number;
  activeWeight: number;
  collapsed?: boolean;
  variant?: 'sidebar' | 'drawer';
  onSwitch: (id: string) => void;
  onManage: () => void;
}

export function AthleteSwitcher({
  athletes,
  activeId,
  activeName,
  activeFtp,
  activeWeight,
  collapsed = false,
  variant = 'sidebar',
  onSwitch,
  onManage,
}: AthleteSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  // Lista jest „fixed”, żeby nie przycinał jej przewijany kontener nawigacji.
  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      setPos(
        collapsed
          ? { top: r.top, left: r.right + 8, width: 264 }
          : { top: r.bottom + 6, left: r.left, width: Math.max(r.width, 240) }
      );
    }
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const close = () => setOpen(false);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('resize', close);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const wkg = (activeFtp / Math.max(35, activeWeight)).toFixed(2).replace('.', ',');
  const tone = avatarTone(activeId, athletes);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Zawodnik: ${activeName}. Zmień zawodnika`}
        title={collapsed ? `${activeName} · FTP ${activeFtp} W` : undefined}
        className={`w-full flex items-center gap-2.5 rounded-xl text-left cursor-pointer ${
          variant === 'drawer'
            ? 'p-2.5 border-2 border-brand bg-brand-soft'
            : `border border-line bg-surface-subtle hover:border-line-strong ${collapsed ? 'justify-center p-1.5' : 'p-2.5'}`
        }`}
      >
        <span className={`w-9 h-9 shrink-0 rounded-full text-[13px] font-bold flex items-center justify-center ${tone}`}>
          {initials(activeName)}
        </span>
        {!collapsed && (
          <>
            <span className="flex-1 flex flex-col min-w-0">
              <span className="text-sm font-bold truncate">{activeName}</span>
              <span className="font-mono-tabular text-[11px] text-ink-muted whitespace-nowrap truncate">
                {activeFtp} W · {wkg} W/kg
              </span>
            </span>
            <ChevronsUpDown className="w-4 h-4 shrink-0 text-ink-faint" />
          </>
        )}
      </button>

      {open && pos && (
        <div
          className="fixed z-[60] rounded-xl border border-line bg-surface shadow-xl p-1.5 max-h-[70vh] overflow-y-auto"
          style={{ top: pos.top, left: pos.left, width: pos.width }}
        >
          <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-ink-faint">Zawodnicy</div>
          <ul role="listbox" aria-label="Wybierz zawodnika" className="m-0 p-0 list-none flex flex-col">
            {athletes.map((a) => {
              const on = a.id === activeId;
              const name = on ? activeName : a.name;
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={on}
                    onClick={() => {
                      setOpen(false);
                      if (!on) onSwitch(a.id);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left cursor-pointer ${
                      on ? 'bg-brand-soft' : 'hover:bg-surface-subtle'
                    }`}
                  >
                    <span className={`w-8 h-8 shrink-0 rounded-full text-xs font-bold flex items-center justify-center ${avatarTone(a.id, athletes)}`}>
                      {initials(name)}
                    </span>
                    <span className="flex-1 min-w-0 flex flex-col">
                      <span className="text-sm font-semibold truncate">
                        {name}
                        {a.isDefault && <span className="ml-1.5 text-[11px] font-medium text-ink-faint">ty</span>}
                        {a.shared && (
                          <span className="ml-1.5 text-[11px] font-medium text-ink-faint">
                            {a.shared === 'edit' ? 'udostępniony' : 'podgląd'}
                          </span>
                        )}
                      </span>
                      {a.ftpWatts !== undefined && (
                        <span className="font-mono-tabular text-[11px] text-ink-muted">FTP {on ? activeFtp : a.ftpWatts} W</span>
                      )}
                    </span>
                    {on && <Check className="w-4 h-4 text-brand-strong shrink-0" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-1 pt-1 border-t border-line">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onManage();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 h-10 rounded-lg text-sm font-semibold text-ink-secondary hover:bg-surface-subtle cursor-pointer"
            >
              <Users className="w-4 h-4" />
              Zarządzaj zawodnikami
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
