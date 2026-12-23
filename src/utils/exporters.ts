import { CalendarWorkoutEvent, TrainerWorkout } from '../types/training';
import { exportWorkoutToFit } from './fitExport';

export function exportWorkoutToZwo(workout: TrainerWorkout): string {
  const segmentsXml = workout.intervals
    .map((seg) => {
      const power = (seg.powerPctFtp / 100).toFixed(2);
      const cadence = seg.cadenceRpm ? ` Cadence="${seg.cadenceRpm}"` : '';
      return `    <SteadyState Duration="${Math.max(10, Math.round(seg.durationSec))}" Power="${power}"${cadence} />`;
    })
    .join('\n');

  const safeTitle = workout.title.replace(/[<>&"']/g, '');
  const safeDesc = (workout.description || '').replace(/[<>&"']/g, '');

  return `<?xml version="1.0" encoding="UTF-8"?>
<workout_file>
  <author>White Socks Club</author>
  <name>${safeTitle}</name>
  <description>${safeDesc}</description>
  <sportType>bike</sportType>
  <workout>
${segmentsXml}
  </workout>
</workout_file>`;
}

/**
 * Nazwa kroku bez fragmentów, które Intervals.icu odczytałby jako czas, moc, strefę lub kadencję
 * (np. „Luz 30s”, „Over 105%”, „Baza Z2”, „Kadencja 105 rpm”).
 */
function intervalsStepLabel(label: string): string {
  return label
    .replace(/\([^)]*\d[^)]*\)/g, ' ')
    .replace(/\d+(?:[.,]\d+)?\s*(?:%(?:\s*FTP)?|rpm\b|sek\b|min\b|s\b|m\b|h\b|w\b)/gi, ' ')
    .replace(/\bZ\d\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function exportWorkoutToIntervalsDescription(workout: TrainerWorkout): string {
  return workout.intervals
    .map((seg) => {
      const mins = Math.floor(seg.durationSec / 60);
      const secs = seg.durationSec % 60;
      const durStr = secs === 0 ? `${mins}m` : `${mins > 0 ? `${mins}m` : ''}${secs}s`;
      const cad = seg.cadenceRpm ? ` ${seg.cadenceRpm}rpm` : '';
      const label = intervalsStepLabel(seg.label);
      return `- ${label ? `${label} ` : ''}${durStr} ${seg.powerPctFtp}%${cad}`;
    })
    .join('\n');
}

function formatIcsDate(dateStr: string, hour = 18, min = 0): string {
  const clean = dateStr.replace(/-/g, '');
  const hh = String(hour).padStart(2, '0');
  const mm = String(min).padStart(2, '0');
  return `${clean}T${hh}${mm}00`;
}

export function exportEventsToIcs(events: CalendarWorkoutEvent[]): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//White Socks Club//Cycling Trainer & TREX//PL',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const ev of events) {
    const startHour = ev.type === 'trex' ? 19 : 18;
    const endTotalMin = startHour * 60 + ev.durationMin;
    const endHour = Math.floor(endTotalMin / 60) % 24;
    const endMin = endTotalMin % 60;

    const cleanSummary = ev.title.replace(/[\r\n]/g, ' ');
    const cleanDesc = `${ev.notes || ''} | TSS: ${ev.targetTss} | Czas: ${ev.durationMin} min`.replace(/[\r\n]/g, ' ');

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}@velolab.local`);
    lines.push(`DTSTART:${formatIcsDate(ev.date, startHour, 0)}`);
    lines.push(`DTEND:${formatIcsDate(ev.date, endHour, endMin)}`);
    lines.push(`SUMMARY:${cleanSummary}`);
    lines.push(`DESCRIPTION:${cleanDesc}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/** Nazwa pliku z tytułu treningu, bez polskich znaków. */
function workoutFileName(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || 'trening';
}

export function downloadWorkoutZwo(workout: TrainerWorkout): void {
  triggerFileDownload(`${workoutFileName(workout.title)}.zwo`, exportWorkoutToZwo(workout), 'application/xml');
}

/** Plik .fit dla liczników; waty liczone z podanego FTP. */
export function downloadWorkoutFit(workout: Pick<TrainerWorkout, 'title' | 'intervals'>, ftpWatts: number): void {
  triggerFileDownload(
    `${workoutFileName(workout.title)}.fit`,
    exportWorkoutToFit(workout, ftpWatts),
    'application/octet-stream'
  );
}

export function triggerFileDownload(filename: string, content: BlobPart, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
