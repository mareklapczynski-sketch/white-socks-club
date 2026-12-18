import { CalendarWorkoutEvent } from '../types/training';

const CALENDAR_API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

export interface GoogleCalendarEventSummary {
  id: string;
  summary: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  description?: string;
}

export async function listUpcomingGoogleCalendarEvents(
  accessToken: string,
  timeMinIso: string,
  timeMaxIso: string
): Promise<GoogleCalendarEventSummary[]> {
  const params = new URLSearchParams({
    timeMin: timeMinIso,
    timeMax: timeMaxIso,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '50',
  });

  const res = await fetch(`${CALENDAR_API}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) {
    throw new Error('GOOGLE_TOKEN_EXPIRED');
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Kalendarz Google (${res.status}): ${errText.slice(0, 160)}`);
  }

  const data = (await res.json()) as { items?: GoogleCalendarEventSummary[] };
  return Array.isArray(data.items) ? data.items : [];
}

export async function syncEventsToGoogleCalendar(
  accessToken: string,
  events: CalendarWorkoutEvent[]
): Promise<Array<{ localEventId: string; googleEventId: string }>> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Warsaw';
  const synced: Array<{ localEventId: string; googleEventId: string }> = [];

  for (const ev of events) {
    const startHour = ev.type === 'trex' ? 19 : 18;
    const startDate = `${ev.date}T${String(startHour).padStart(2, '0')}:00:00`;
    const endTotalMin = startHour * 60 + ev.durationMin;
    const endHour = Math.floor(endTotalMin / 60) % 24;
    const endMin = endTotalMin % 60;
    const endDate = `${ev.date}T${String(endHour).padStart(2, '0')}:${String(endMin).padStart(2, '0')}:00`;

    const body = {
      summary: `${ev.type === 'trex' ? '[TREX] ' : '[Trenażer] '}${ev.title}`,
      description: `${ev.notes || ''}\nPlanowany czas: ${ev.durationMin} min | TSS: ${ev.targetTss}\nZsynchronizowano z White Socks Club`,
      start: { dateTime: startDate, timeZone },
      end: { dateTime: endDate, timeZone },
      colorId: ev.type === 'trex' ? '5' : '6',
    };

    const url = ev.googleCalendarEventId
      ? `${CALENDAR_API}/${encodeURIComponent(ev.googleCalendarEventId)}`
      : CALENDAR_API;
    const method = ev.googleCalendarEventId ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (res.status === 401) {
      throw new Error('GOOGLE_TOKEN_EXPIRED');
    }
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Błąd zapisu w Kalendarzu Google (${res.status}): ${errText.slice(0, 140)}`);
    }

    const created = (await res.json()) as { id: string };
    synced.push({ localEventId: ev.id, googleEventId: created.id });
  }

  return synced;
}

export async function deleteEventFromGoogleCalendar(
  accessToken: string,
  googleEventId: string
): Promise<void> {
  const res = await fetch(`${CALENDAR_API}/${encodeURIComponent(googleEventId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401) {
    throw new Error('GOOGLE_TOKEN_EXPIRED');
  }
  if (!res.ok && res.status !== 404) {
    const errText = await res.text();
    throw new Error(`Błąd usuwania z Kalendarza Google (${res.status}): ${errText.slice(0, 140)}`);
  }
}
