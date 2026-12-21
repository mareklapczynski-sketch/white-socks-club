import React, { useEffect, useRef } from 'react';
import { Info, X } from 'lucide-react';

export type HealthGuideSection = 'gotowosc' | 'hrv' | 'tetno' | 'sen' | 'bodybattery' | 'trend';

interface GuideItem {
  id: HealthGuideSection;
  title: string;
  dot?: string;
  read: string[];
  impact: string;
}

/** Objaśnienia wskaźników zdrowia i ich wpływu na wytrenowanie, zmęczenie i gotowość. */
const ITEMS: GuideItem[] = [
  {
    id: 'gotowosc',
    title: 'Gotowość – jak ją liczymy',
    read: [
      'Gotowość to podsumowanie ostatniej nocy: snu, HRV na tle Twojej średniej, Body Battery i stresu. Każdy wskaźnik daje plus albo minus, a wynik decyduje o etykiecie: wysoka, umiarkowana albo niska gotowość.',
      'Liczy się porównanie z Twoją normą, nie z innymi osobami. Jedna gorsza noc to sygnał, a nie powód do paniki.',
    ],
    impact:
      'Przy wysokiej gotowości rób zaplanowane mocne jednostki (próg, VO2max). Przy umiarkowanej skróć interwały albo obniż moc o 3–5%. Przy niskiej zamień trening na luźną jazdę w strefie 1–2 albo odpoczynek – to chroni wytrenowanie przed spadkiem przez chorobę lub przetrenowanie.',
  },
  {
    id: 'hrv',
    title: 'HRV – zmienność rytmu serca',
    dot: 'bg-green-600',
    read: [
      'HRV mierzy różnice w odstępach między uderzeniami serca w nocy (w milisekundach). Wyższa wartość zwykle oznacza, że układ nerwowy jest zrelaksowany i ciało się regeneruje.',
      'Wartości bardzo różnią się między ludźmi, dlatego porównuj tylko ze sobą. Patrz na trend z kilku dni, a nie na pojedynczy pomiar.',
      'Spadek o ponad 10–15% poniżej Twojej średniej przez 2–3 dni to sygnał zmęczenia, choroby, stresu albo alkoholu.',
    ],
    impact:
      'Stabilne lub rosnące HRV przy rosnącym obciążeniu oznacza, że dobrze znosisz trening i wytrenowanie (niebieska linia na wykresie formy) może dalej rosnąć. Spadające HRV przy wysokim zmęczeniu to znak, że warto wcześniej zrobić tydzień lżejszy.',
  },
  {
    id: 'tetno',
    title: 'Tętno spoczynkowe',
    dot: 'bg-red-500',
    read: [
      'Najniższe tętno w nocy lub tuż po przebudzeniu. Z czasem, wraz z poprawą wydolności, zwykle powoli spada.',
      'Wzrost o 5 i więcej uderzeń na minutę ponad Twoją normę przez kilka dni często poprzedza chorobę albo oznacza niedoregenerowanie, odwodnienie lub stres.',
    ],
    impact:
      'Tętno spoczynkowe działa odwrotnie niż HRV: niższe jest lepsze. Gdy rośnie, a HRV spada jednocześnie, zmęczenie (różowa linia) jest za wysokie względem regeneracji – odpuść intensywność, zanim forma spadnie do strefy wysokiego ryzyka.',
  },
  {
    id: 'sen',
    title: 'Sen',
    dot: 'bg-indigo-600',
    read: [
      'Słupki pokazują długość snu w ostatnich nocach: ciemne – co najmniej 7 h, jasne – 6–7 h, żółte – poniżej 6 h.',
      'Dla osób trenujących zalecane jest 7–9 h. Ważna jest też regularność: podobne godziny zasypiania i wstawania.',
    ],
    impact:
      'W czasie snu powstają adaptacje do treningu – to wtedy rośnie wytrenowanie. Kilka krótkich nocy z rzędu obniża HRV, podnosi tętno spoczynkowe i sprawia, że mocne interwały dają mniej, a kosztują więcej.',
  },
  {
    id: 'bodybattery',
    title: 'Body Battery i stres (Garmin)',
    dot: 'bg-sky-600',
    read: [
      'Body Battery (0–100) to szacunek Garmina, ile energii masz rano. Powyżej 75 – dobrze zregenerowany, 55–75 – przeciętnie, poniżej 55 – zmęczony.',
      'Stres (średnia z dnia, 0–100) wynika z HRV w ciągu dnia. Do 30 to spokojny dzień, od 50 w górę – duże obciążenie, także pozatreningowe (praca, emocje).',
    ],
    impact:
      'Stres z życia sumuje się ze stresem treningowym. W tygodniu z dużym stresem i niskim Body Battery lepiej utrzymać plan objętości, a obniżyć intensywność, żeby forma nie spadła zbyt głęboko.',
  },
  {
    id: 'trend',
    title: 'Wykres trendu',
    read: [
      'Wykres pokazuje do 21 ostatnich dni. Każda linia ma własną skalę, dlatego nie porównuj ich wysokości między sobą – patrz, w którą stronę idzie każda z nich.',
      'Dobry kierunek: zielona (HRV) stabilna lub w górę, czerwona (tętno) stabilna lub w dół, fioletowa (sen) równa i wysoko.',
      'Sygnał ostrzegawczy: zielona w dół i czerwona w górę jednocześnie przez kilka dni.',
    ],
    impact:
      'Zestaw ten wykres z wykresem formy w zakładce Trening: gdy forma jest głęboko ujemna (strefa wysokiego ryzyka), a HRV spada i tętno rośnie, to najlepszy moment na dzień lub dwa odpoczynku.',
  },
];

interface HealthGuideDialogProps {
  open: boolean;
  section?: HealthGuideSection;
  onClose: () => void;
}

export const HealthGuideDialog: React.FC<HealthGuideDialogProps> = ({ open, section, onClose }) => {
  const refs = useRef<Partial<Record<HealthGuideSection, HTMLElement | null>>>({});
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    if (section) requestAnimationFrame(() => refs.current[section]?.scrollIntoView({ block: 'start' }));
    return () => window.removeEventListener('keydown', onKey);
  }, [open, section]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/55 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="health-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full sm:max-w-xl max-h-[88vh] overflow-y-auto bg-surface rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 flex flex-col gap-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <h3 id="health-guide-title" className="m-0 font-display text-lg font-bold">
            Jak czytać dane zdrowotne
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij"
            className="shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-full bg-surface-subtle text-ink-muted hover:text-ink cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {ITEMS.map((item) => (
          <section
            key={item.id}
            ref={(el) => {
              refs.current[item.id] = el;
            }}
            className={`flex flex-col gap-2 scroll-mt-2 rounded-xl p-4 ${
              item.id === section ? 'bg-brand-soft ring-1 ring-brand/40' : 'bg-surface-subtle'
            }`}
          >
            <h4 className="m-0 flex items-center gap-2 text-sm font-bold text-ink">
              {item.dot && <span className={`w-3 h-[3px] rounded ${item.dot}`} aria-hidden="true" />}
              {item.title}
            </h4>
            {item.read.map((p) => (
              <p key={p} className="m-0 text-sm text-ink-secondary">
                {p}
              </p>
            ))}
            <p className="m-0 text-sm text-ink-secondary">
              <strong className="text-ink">Wpływ na trening: </strong>
              {item.impact}
            </p>
          </section>
        ))}
        <p className="m-0 text-xs text-ink-faint">
          To wskazówki treningowe, nie porada medyczna. Przy niepokojących objawach skonsultuj się z lekarzem.
        </p>
      </div>
    </div>
  );
};

/** Mały przycisk „Jak czytać” obok tytułu sekcji. */
export const HealthGuideButton: React.FC<{ onClick: () => void; label?: string }> = ({ onClick, label = 'Jak czytać' }) => (
  <button
    type="button"
    onClick={onClick}
    aria-haspopup="dialog"
    className="inline-flex items-center gap-1 h-7 px-2 rounded-full border border-line-strong bg-surface text-xs font-semibold text-ink-secondary cursor-pointer hover:bg-surface-subtle shrink-0"
  >
    <Info className="w-3.5 h-3.5" />
    {label}
  </button>
);
