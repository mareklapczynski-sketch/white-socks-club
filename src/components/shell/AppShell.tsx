import { ReactNode, useEffect, useState } from 'react';
import {
  Activity,
  Bike,
  CalendarDays,
  Dumbbell,
  LayoutDashboard,
  LucideIcon,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  UserRound,
  X,
} from 'lucide-react';
import type { AppTabId } from '../DashboardOverview';
import type { AthleteProfile } from '../../types/training';

interface NavItem {
  id: AppTabId;
  label: string;
  short?: string;
  icon: LucideIcon;
}

/** Główne sekcje — kolejność jak w projekcie (canvas „Nav / Sidebar”). */
const MAIN_NAV: NavItem[] = [
  { id: 'kokpit', label: 'Kokpit', icon: LayoutDashboard },
  { id: 'kalendarz', label: 'Kalendarz', icon: CalendarDays },
  { id: 'treningi', label: 'Treningi', icon: Bike },
  { id: 'trex', label: 'Taśmy TREX', short: 'TREX', icon: Dumbbell },
  { id: 'dane', label: 'Dane i forma', icon: Activity },
];

const FOOTER_NAV: NavItem[] = [{ id: 'profil', label: 'Profil zawodnika', icon: UserRound }];

/** Dolny pasek na telefonie: 4 najczęstsze sekcje. */
const TAB_BAR: AppTabId[] = ['kokpit', 'kalendarz', 'treningi', 'trex'];

const ALL_NAV = [...MAIN_NAV, ...FOOTER_NAV];

const TITLES: Partial<Record<AppTabId, string>> = {
  ankieta: 'Nowy plan',
};

function titleFor(tab: AppTabId) {
  return TITLES[tab] ?? ALL_NAV.find((n) => n.id === tab)?.label ?? 'VeloLab';
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

const COLLAPSE_KEY = 'velolab.sidebarCollapsed';

interface AppShellProps {
  activeTab: AppTabId;
  onNavigate: (tab: AppTabId) => void;
  profile: AthleteProfile;
  children: ReactNode;
}

export function AppShell({ activeTab, onNavigate, profile, children }: AppShellProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      // localStorage niedostępny – ignorujemy
    }
  }, [collapsed]);

  // Zamknij menu klawiszem Escape
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const go = (tab: AppTabId) => {
    setDrawerOpen(false);
    onNavigate(tab);
  };

  const name = profile.displayName || 'Kolarz';
  const wkg = (profile.ftpWatts / Math.max(35, profile.weightKg)).toFixed(2).replace('.', ',');

  return (
    <div className="min-h-screen bg-canvas text-ink lg:flex">
      {/* ===== Desktop: boczny sidebar ===== */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen bg-surface border-r border-line transition-[width] duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[248px]'
        }`}
      >
        <nav aria-label="Główna nawigacja" className="flex flex-col gap-5 h-full px-4 py-5 overflow-y-auto">
          <div className={`flex items-center ${collapsed ? 'flex-col gap-3' : 'justify-between'}`}>
            <button
              type="button"
              onClick={() => go('kokpit')}
              className="flex items-center gap-2.5 cursor-pointer"
              aria-label="VeloLab — przejdź do Kokpitu"
            >
              <img
                src={`${import.meta.env.BASE_URL}favicon.svg`}
                alt=""
                aria-hidden="true"
                width={32}
                height={32}
                className="w-8 h-8 shrink-0"
              />
              {!collapsed && (
                <span className="font-display text-xl font-bold tracking-tight">VeloLab</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Rozwiń menu' : 'Zwiń menu'}
              title={collapsed ? 'Rozwiń menu' : 'Zwiń menu'}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-faint hover:bg-surface-subtle hover:text-ink cursor-pointer"
            >
              {collapsed ? <PanelLeftOpen className="w-[18px] h-[18px]" /> : <PanelLeftClose className="w-[18px] h-[18px]" />}
            </button>
          </div>

          <button
            type="button"
            onClick={() => go('profil')}
            title={collapsed ? `${name} · FTP ${profile.ftpWatts} W` : undefined}
            className={`flex items-center gap-2.5 rounded-xl border border-line bg-surface-subtle text-left cursor-pointer hover:border-line-strong ${
              collapsed ? 'justify-center p-1.5' : 'p-2.5'
            }`}
          >
            <span className="w-9 h-9 shrink-0 rounded-full bg-orange-100 text-orange-800 text-[13px] font-bold flex items-center justify-center">
              {initials(name)}
            </span>
            {!collapsed && (
              <span className="flex flex-col min-w-0">
                <span className="text-sm font-bold truncate">{name}</span>
                <span className="font-mono-tabular text-[11px] text-ink-muted whitespace-nowrap truncate">
                  {profile.ftpWatts} W · {wkg} W/kg
                </span>
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => go('ankieta')}
            aria-label={collapsed ? 'Nowy plan' : undefined}
            title={collapsed ? 'Nowy plan' : undefined}
            className={`flex items-center justify-center gap-2 h-11 rounded-[10px] text-sm font-bold cursor-pointer transition-colors ${
              activeTab === 'ankieta'
                ? 'bg-ink text-surface'
                : 'bg-brand text-on-brand hover:bg-brand-hover'
            }`}
          >
            <Plus className="w-[18px] h-[18px]" strokeWidth={2.4} />
            {!collapsed && 'Nowy plan'}
          </button>

          <div className="flex flex-col gap-1">
            {!collapsed && (
              <span className="px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-ink-faint">
                Trening
              </span>
            )}
            {MAIN_NAV.map((item) => (
              <SidebarLink
                key={item.id}
                item={item}
                active={activeTab === item.id}
                collapsed={collapsed}
                onClick={() => go(item.id)}
              />
            ))}
          </div>

          <div className="flex-1" />

          <div className="flex flex-col gap-1 pt-3 border-t border-line">
            {FOOTER_NAV.map((item) => (
              <SidebarLink
                key={item.id}
                item={item}
                active={activeTab === item.id}
                collapsed={collapsed}
                onClick={() => go(item.id)}
              />
            ))}
          </div>
        </nav>
      </aside>

      {/* ===== Mobile: górny pasek z hamburgerem ===== */}
      <header className="lg:hidden sticky top-0 z-30 h-14 flex items-center gap-2 px-3 bg-surface border-b border-line">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Otwórz menu"
          aria-expanded={drawerOpen}
          className="w-11 h-11 rounded-[10px] flex items-center justify-center cursor-pointer"
        >
          <Menu className="w-[22px] h-[22px]" />
        </button>
        <span className="flex-1 font-display text-lg font-bold truncate">{titleFor(activeTab)}</span>
        <button
          type="button"
          onClick={() => go('profil')}
          aria-label={`Profil zawodnika: ${name}`}
          className="w-9 h-9 rounded-full bg-orange-100 text-orange-800 text-xs font-bold flex items-center justify-center cursor-pointer"
        >
          {initials(name)}
        </button>
      </header>

      {/* ===== Mobile: wysuwane menu ===== */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <button
            type="button"
            aria-label="Zamknij menu"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-slate-900/45 cursor-pointer"
          />
          <nav
            aria-label="Menu"
            className="absolute left-0 top-0 bottom-0 w-[312px] max-w-[85vw] bg-surface p-4 flex flex-col gap-4 shadow-2xl overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-xl font-bold">VeloLab</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Zamknij menu"
                className="w-11 h-11 rounded-[10px] flex items-center justify-center text-ink-muted cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => go('profil')}
              className="flex items-center gap-2.5 p-2.5 rounded-xl border-2 border-brand bg-brand-soft text-left cursor-pointer"
            >
              <span className="w-8 h-8 rounded-full bg-orange-100 text-orange-800 text-xs font-bold flex items-center justify-center">
                {initials(name)}
              </span>
              <span className="flex-1 font-bold truncate">{name}</span>
              <span className="font-mono-tabular text-xs text-ink-muted">{profile.ftpWatts} W</span>
            </button>

            <button
              type="button"
              onClick={() => go('ankieta')}
              className="h-12 rounded-[10px] bg-brand text-on-brand font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-[18px] h-[18px]" strokeWidth={2.4} />
              Nowy plan
            </button>

            <div className="flex flex-col gap-0.5">
              {MAIN_NAV.map((item) => (
                <DrawerLink key={item.id} item={item} active={activeTab === item.id} onClick={() => go(item.id)} />
              ))}
            </div>
            <div className="flex-1" />
            <div className="flex flex-col gap-0.5 pt-2 border-t border-line">
              {FOOTER_NAV.map((item) => (
                <DrawerLink key={item.id} item={item} active={activeTab === item.id} onClick={() => go(item.id)} />
              ))}
            </div>
          </nav>
        </div>
      )}

      {/* ===== Treść ===== */}
      <div className="flex-1 min-w-0 flex flex-col pb-[84px] lg:pb-0">{children}</div>

      {/* ===== Mobile: dolny pasek zakładek ===== */}
      <nav
        aria-label="Główne sekcje"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 flex bg-surface border-t border-line px-2 pt-1 pb-[calc(env(safe-area-inset-bottom)+8px)]"
      >
        {TAB_BAR.map((id) => {
          const item = MAIN_NAV.find((n) => n.id === id)!;
          const Icon = item.icon;
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => go(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex-1 h-14 flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
                active ? 'text-brand-strong' : 'text-ink-muted'
              }`}
            >
              <Icon className="w-[22px] h-[22px]" />
              {item.short ?? item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function SidebarLink({
  item,
  active,
  collapsed,
  onClick,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onClick: () => void;
}) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? item.label : undefined}
      title={collapsed ? item.label : undefined}
      className={`flex items-center gap-3 h-11 rounded-[10px] text-sm font-semibold cursor-pointer transition-colors ${
        collapsed ? 'justify-center' : 'px-3'
      } ${active ? 'bg-brand-soft text-brand-strong' : 'text-ink-secondary hover:bg-surface-subtle'}`}
    >
      <Icon className="w-5 h-5 shrink-0" />
      {!collapsed && item.label}
    </button>
  );
}

function DrawerLink({ item, active, onClick }: { item: NavItem; active: boolean; onClick: () => void }) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-3.5 h-12 px-3 rounded-[10px] text-[15px] font-semibold text-left cursor-pointer ${
        active ? 'bg-brand-soft text-brand-strong' : 'text-ink-secondary'
      }`}
    >
      <Icon className="w-5 h-5" />
      {item.label}
    </button>
  );
}
