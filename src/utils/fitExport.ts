import { TrainerWorkout, WorkoutInterval } from '../types/training';

/**
 * Eksport treningu do pliku .fit (typ „workout”) dla liczników Garmin, Wahoo i Hammerhead.
 * Moc zapisujemy w watach liczonych z FTP zawodnika, więc nie zależy od FTP ustawionego w liczniku.
 */

const FIT_EPOCH_SEC = 631065600; // 31.12.1989 00:00 UTC
const POWER_BAND = 0.03; // zakres celu ±3%…
const MIN_BAND_WATTS = 5; // …ale nie węższy niż ±5 W

// Typy bazowe FIT
const ENUM = 0x00;
const UINT16 = 0x84;
const UINT32 = 0x86;
const STRING = 0x07;
const UINT32Z = 0x8c;

type FitField = [num: number, size: number, baseType: number];

const CRC_TABLE = [
  0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401,
  0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400,
];

function fitCrc(bytes: ArrayLike<number>): number {
  let crc = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    crc = ((crc >> 4) & 0x0fff) ^ CRC_TABLE[crc & 0xf] ^ CRC_TABLE[b & 0xf];
    crc = ((crc >> 4) & 0x0fff) ^ CRC_TABLE[crc & 0xf] ^ CRC_TABLE[(b >> 4) & 0xf];
  }
  return crc;
}

/** UTF-8 przycięte do limitu bajtów bez rozcinania znaków. */
function utf8(text: string, maxBytes: number): number[] {
  const encoder = new TextEncoder();
  const out: number[] = [];
  for (const ch of text.replace(/\s+/g, ' ').trim()) {
    const bytes = encoder.encode(ch);
    if (out.length + bytes.length > maxBytes) break;
    out.push(...bytes);
  }
  return out;
}

/** Rodzaj kroku FIT: 0 – praca, 2 – rozgrzewka, 3 – schłodzenie, 4 – odpoczynek. */
function stepIntensity(seg: WorkoutInterval, index: number, count: number): number {
  const label = seg.label.toLowerCase();
  if (/rozgrz|rozruch|warm/.test(label)) return 2;
  if (/schłodz|schlodz|wycisz|rozjazd|cool/.test(label)) return 3;
  if (seg.powerPctFtp <= 60 && index > 0 && index < count - 1) return 4;
  return 0;
}

export function exportWorkoutToFit(
  workout: Pick<TrainerWorkout, 'title' | 'intervals'>,
  ftpWatts: number,
  now: Date = new Date()
): Uint8Array<ArrayBuffer> {
  const data: number[] = [];
  const put = (value: number, size: number) => {
    let v = Math.max(0, Math.round(value));
    for (let i = 0; i < size; i++) {
      data.push(v % 256);
      v = Math.floor(v / 256);
    }
  };
  const putString = (bytes: number[], size: number) => {
    for (let i = 0; i < size; i++) data.push(bytes[i] ?? 0);
  };
  const define = (local: number, globalNum: number, fields: FitField[]) => {
    data.push(0x40 | local, 0, 0); // definicja, little-endian
    put(globalNum, 2);
    data.push(fields.length);
    for (const f of fields) data.push(...f);
  };

  const steps = workout.intervals.filter((s) => s.durationSec > 0);
  const createdAt = Math.floor(now.getTime() / 1000) - FIT_EPOCH_SEC;

  // file_id: type = workout, manufacturer = development
  define(0, 0, [[0, 1, ENUM], [1, 2, UINT16], [2, 2, UINT16], [3, 4, UINT32Z], [4, 4, UINT32]]);
  data.push(0, 5);
  put(255, 2);
  put(1, 2);
  put(createdAt, 4);
  put(createdAt, 4);

  // workout: sport = cycling
  const title = utf8(workout.title || 'Trening WSC', 60);
  define(1, 26, [[4, 1, ENUM], [6, 2, UINT16], [8, title.length + 1, STRING]]);
  data.push(1, 2);
  put(steps.length, 2);
  putString(title, title.length + 1);

  // workout_step
  const labels = steps.map((s) => utf8(s.label || 'Interwał', 48));
  const labelSize = Math.max(1, ...labels.map((l) => l.length + 1));
  define(2, 27, [
    [254, 2, UINT16], // message_index
    [0, labelSize, STRING], // wkt_step_name
    [1, 1, ENUM], // duration_type
    [2, 4, UINT32], // duration_value (ms)
    [3, 1, ENUM], // target_type
    [4, 4, UINT32], // target_value (0 = własny zakres)
    [5, 4, UINT32], // custom_target_value_low
    [6, 4, UINT32], // custom_target_value_high
    [7, 1, ENUM], // intensity
    [19, 1, ENUM], // secondary_target_type
    [20, 4, UINT32], // secondary_target_value
    [21, 4, UINT32], // secondary_custom_target_value_low
    [22, 4, UINT32], // secondary_custom_target_value_high
  ]);
  steps.forEach((seg, i) => {
    const watts = (ftpWatts * seg.powerPctFtp) / 100;
    const band = Math.max(MIN_BAND_WATTS, watts * POWER_BAND);
    const hasPower = watts > 0;
    const cadence = seg.cadenceRpm && seg.cadenceRpm > 0 ? seg.cadenceRpm : 0;
    data.push(2);
    put(i, 2);
    putString(labels[i], labelSize);
    put(0, 1); // czas
    put(seg.durationSec * 1000, 4);
    put(hasPower ? 4 : 2, 1); // moc albo bez celu
    put(0, 4);
    // Waty w FIT mają przesunięcie +1000 (0–1000 oznacza % FTP).
    put(hasPower ? 1000 + Math.max(0, Math.round(watts - band)) : 0, 4);
    put(hasPower ? 1000 + Math.round(watts + band) : 0, 4);
    put(stepIntensity(seg, i, steps.length), 1);
    put(cadence ? 3 : 2, 1); // kadencja albo bez celu
    put(0, 4);
    put(cadence ? Math.max(1, cadence - 5) : 0, 4);
    put(cadence ? cadence + 5 : 0, 4);
  });

  const header = [14, 0x20, 0, 0, 0, 0, 0, 0, 0x2e, 0x46, 0x49, 0x54]; // „.FIT”
  const profileVersion = 2132;
  header[2] = profileVersion & 0xff;
  header[3] = profileVersion >> 8;
  for (let i = 0; i < 4; i++) header[4 + i] = (data.length >>> (8 * i)) & 0xff;
  const headerCrc = fitCrc(header);
  const body = [...header, headerCrc & 0xff, headerCrc >> 8, ...data];
  const crc = fitCrc(body);
  return new Uint8Array([...body, crc & 0xff, crc >> 8]);
}
