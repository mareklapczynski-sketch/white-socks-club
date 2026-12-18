import type { WorkoutInterval } from '../../types/training';

const ZONE_BG = [
  'bg-zone-1',
  'bg-zone-1',
  'bg-zone-2',
  'bg-zone-3',
  'bg-zone-4',
  'bg-zone-5',
  'bg-zone-6',
  'bg-zone-7',
];

const ZONE_NAMES = ['', 'Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6', 'Z7'];

interface ZoneProfileProps {
  intervals: WorkoutInterval[];
  /** Wysokość w pikselach. */
  height?: number;
  className?: string;
}

/**
 * Profil treningu jako słupki w kolorach stref mocy (Z1–Z7).
 * Szerokość słupka = czas odcinka, wysokość = moc w % FTP (skala do 150%).
 */
export function ZoneProfile({ intervals, height = 112, className = '' }: ZoneProfileProps) {
  if (intervals.length === 0) return null;
  const totalMin = Math.round(intervals.reduce((a, s) => a + s.durationSec, 0) / 60);
  const zonesUsed = [...new Set(intervals.map((s) => Math.min(7, Math.max(1, s.zone))))].sort();
  const label = `Profil interwałów: ${intervals.length} odcinków, ${totalMin} min, strefy ${zonesUsed
    .map((z) => ZONE_NAMES[z])
    .join(', ')}`;

  return (
    <div
      role="img"
      aria-label={label}
      className={`flex items-end gap-[2px] p-2 rounded-[10px] bg-surface-subtle ${className}`}
      style={{ height }}
    >
      {intervals.map((seg) => {
        const zone = Math.min(7, Math.max(1, seg.zone));
        const pct = Math.min(100, Math.max(14, (seg.powerPctFtp / 150) * 100));
        return (
          <div
            key={seg.id}
            title={`${seg.label} · ${Math.round(seg.durationSec / 60)} min · ${seg.powerPctFtp}% FTP`}
            className={`${ZONE_BG[zone]} rounded-t-[3px] min-w-[2px]`}
            style={{ flex: Math.max(1, seg.durationSec), height: `${pct}%` }}
          />
        );
      })}
    </div>
  );
}
