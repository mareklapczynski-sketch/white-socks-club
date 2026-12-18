import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import express from 'express';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthPkceState,
  deleteSessionToken,
  getRedirectUri,
  getSessionEntry,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSessionToken,
} from './server/oauthHelpers.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const INTERVALS_BASE = 'https://intervals.icu/api/v1';

const GARMIN_AUTHORIZE_URL = 'https://connect.garmin.com/oauth2Confirm';
const GARMIN_TOKEN_URL = 'https://diauth.garmin.com/di-oauth2-service/oauth/token';
const GARMIN_WELLNESS_BASE = 'https://apis.garmin.com/wellness-api/rest';

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

function getIntervalsAuthHeader(): { header: string; athleteId: string } | null {
  const apiKey = process.env['INTERVALS_ICU_API_KEY']?.trim();
  if (!apiKey) return null;
  const athleteId = process.env['INTERVALS_ICU_ATHLETE_ID']?.trim() || '0';
  const encoded = Buffer.from(`API_KEY:${apiKey}`).toString('base64');
  return { header: `Basic ${encoded}`, athleteId };
}

function getGarminConfig(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env['GARMIN_CLIENT_ID']?.trim();
  const clientSecret = process.env['GARMIN_CLIENT_SECRET']?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

function isoDateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function isoDateDaysAhead(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

interface GarminNormalizedDay {
  id: string;
  date: string;
  sleepHours?: number;
  deepSleepMin?: number;
  remSleepMin?: number;
  lightSleepMin?: number;
  sleepScore?: number;
  restingHr?: number;
  hrvMs?: number;
  bodyBatteryHigh?: number;
  bodyBatteryLow?: number;
  bodyBatteryCharged?: number;
  stressAvg?: number;
  steps?: number;
  activeMinutes?: number;
  weightKg?: number;
  vo2max?: number;
  source: 'garmin_api';
}

async function fetchGarminJsonSafe(
  endpoint: string,
  accessToken: string,
  startSec: number,
  endSec: number
): Promise<unknown[]> {
  const url = `${GARMIN_WELLNESS_BASE}/${endpoint}?uploadStartTimeInSeconds=${startSec}&uploadEndTimeInSeconds=${endSec}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });
  if (res.status === 401) {
    throw new Error('GARMIN_UNAUTHORIZED');
  }
  if (!res.ok) return [];
  const data = await res.json().catch(() => []);
  return Array.isArray(data) ? data : [];
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // --- Garmin Connect OAuth 2.0 (PKCE) & Health API ---
  app.get('/api/garmin/status', (req, res) => {
    const config = getGarminConfig();
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getSessionEntry(sid);
    res.json({
      configured: Boolean(config),
      connected: Boolean(session),
    });
  });

  app.get('/api/auth/garmin/url', (_req, res) => {
    const config = getGarminConfig();
    if (!config) {
      res.status(400).json({
        error:
          'GARMIN_CLIENT_ID i GARMIN_CLIENT_SECRET nie są skonfigurowane w ustawieniach sekretów.',
      });
      return;
    }

    const { state, nonce, codeChallenge } = createOAuthPkceState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: config.clientId,
      response_type: 'code',
      redirect_uri: getRedirectUri('/auth/callback'),
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });

    res.json({ url: `${GARMIN_AUTHORIZE_URL}?${params.toString()}` });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

    const stateCheck = consumeOAuthState(state, stateNonce);
    if (error || !code || !stateCheck.valid || !stateCheck.codeVerifier) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, error || 'Nieprawidłowy stan sesji OAuth'));
      return;
    }

    const config = getGarminConfig();
    if (!config) {
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'Brak konfiguracji GARMIN_CLIENT_ID/SECRET'));
      return;
    }

    try {
      const tokenResp = await fetch(GARMIN_TOKEN_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          code_verifier: stateCheck.codeVerifier,
          redirect_uri: getRedirectUri('/auth/callback'),
        }),
      });

      const tokenData = (await tokenResp.json().catch(() => ({}))) as {
        access_token?: string;
        refresh_token?: string;
        error?: string;
        error_description?: string;
      };

      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
      }

      const sessionId = crypto.randomBytes(32).toString('hex');
      saveSessionToken(sessionId, tokenData.access_token, tokenData.refresh_token);
      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('Garmin OAuth callback error:', err);
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'Nie udało się pobrać tokena Garmin Connect'));
    }
  });

  app.post('/api/auth/garmin/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteSessionToken(sid);
    res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
    res.json({ ok: true });
  });

  app.get('/api/garmin/health', async (req, res) => {
    const config = getGarminConfig();
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getSessionEntry(sid);

    if (!config || !session) {
      res.json({
        configured: Boolean(config),
        connected: false,
        metrics: [],
      });
      return;
    }

    try {
      const nowSec = Math.floor(Date.now() / 1000);
      const daysBack = 5;
      const windows = Array.from({ length: daysBack }, (_, idx) => {
        const end = nowSec - idx * 86400;
        const start = end - 86400;
        return { start, end };
      });

      const byDate = new Map<string, GarminNormalizedDay>();
      const ensureDay = (date: string): GarminNormalizedDay => {
        const existing = byDate.get(date);
        if (existing) return existing;
        const fresh: GarminNormalizedDay = { id: date, date, source: 'garmin_api' };
        byDate.set(date, fresh);
        return fresh;
      };

      for (const win of windows) {
        const [dailies, sleeps, hrvs, stresses, bodyComps, userMetrics] = await Promise.all([
          fetchGarminJsonSafe('dailies', session.accessToken, win.start, win.end),
          fetchGarminJsonSafe('sleeps', session.accessToken, win.start, win.end),
          fetchGarminJsonSafe('hrv', session.accessToken, win.start, win.end),
          fetchGarminJsonSafe('stressDetails', session.accessToken, win.start, win.end),
          fetchGarminJsonSafe('bodyComps', session.accessToken, win.start, win.end),
          fetchGarminJsonSafe('userMetrics', session.accessToken, win.start, win.end),
        ]);

        for (const raw of dailies as Array<Record<string, unknown>>) {
          const date = typeof raw['calendarDate'] === 'string' ? raw['calendarDate'] : '';
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
          const day = ensureDay(date);
          if (typeof raw['restingHeartRateInBeatsPerMinute'] === 'number') {
            day.restingHr = raw['restingHeartRateInBeatsPerMinute'];
          }
          if (typeof raw['averageStressLevel'] === 'number' && raw['averageStressLevel'] >= 0) {
            day.stressAvg = raw['averageStressLevel'];
          }
          if (typeof raw['steps'] === 'number') {
            day.steps = raw['steps'];
          }
          const modSec = typeof raw['moderateIntensityDurationInSeconds'] === 'number'
            ? raw['moderateIntensityDurationInSeconds']
            : 0;
          const vigSec = typeof raw['vigorousIntensityDurationInSeconds'] === 'number'
            ? raw['vigorousIntensityDurationInSeconds']
            : 0;
          if (modSec + vigSec > 0) {
            day.activeMinutes = Math.round((modSec + vigSec) / 60);
          }
        }

        for (const raw of sleeps as Array<Record<string, unknown>>) {
          const date = typeof raw['calendarDate'] === 'string' ? raw['calendarDate'] : '';
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
          const day = ensureDay(date);
          if (typeof raw['durationInSeconds'] === 'number') {
            day.sleepHours = Number((raw['durationInSeconds'] / 3600).toFixed(2));
          }
          if (typeof raw['deepSleepDurationInSeconds'] === 'number') {
            day.deepSleepMin = Math.round(raw['deepSleepDurationInSeconds'] / 60);
          }
          if (typeof raw['remSleepDurationInSeconds'] === 'number') {
            day.remSleepMin = Math.round(raw['remSleepDurationInSeconds'] / 60);
          }
          if (typeof raw['lightSleepDurationInSeconds'] === 'number') {
            day.lightSleepMin = Math.round(raw['lightSleepDurationInSeconds'] / 60);
          }
          const overallScore = (raw['overallSleepScore'] as Record<string, unknown> | undefined)?.['value'];
          if (typeof overallScore === 'number') {
            day.sleepScore = overallScore;
          }
        }

        for (const raw of hrvs as Array<Record<string, unknown>>) {
          const date = typeof raw['calendarDate'] === 'string' ? raw['calendarDate'] : '';
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
          const day = ensureDay(date);
          if (typeof raw['lastNightAvg'] === 'number') {
            day.hrvMs = Math.round(raw['lastNightAvg']);
          }
        }

        for (const raw of stresses as Array<Record<string, unknown>>) {
          const date = typeof raw['calendarDate'] === 'string' ? raw['calendarDate'] : '';
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
          const day = ensureDay(date);
          if (typeof raw['bodyBatteryChargedValue'] === 'number') {
            day.bodyBatteryCharged = raw['bodyBatteryChargedValue'];
          }
          if (typeof raw['bodyBatteryHighestValue'] === 'number') {
            day.bodyBatteryHigh = raw['bodyBatteryHighestValue'];
          }
          if (typeof raw['bodyBatteryLowestValue'] === 'number') {
            day.bodyBatteryLow = raw['bodyBatteryLowestValue'];
          }
        }

        for (const raw of bodyComps as Array<Record<string, unknown>>) {
          const ts = typeof raw['measurementTimeInSeconds'] === 'number'
            ? raw['measurementTimeInSeconds']
            : null;
          const date = ts ? new Date(ts * 1000).toISOString().slice(0, 10) : '';
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
          const day = ensureDay(date);
          if (typeof raw['weightInGrams'] === 'number') {
            day.weightKg = Number((raw['weightInGrams'] / 1000).toFixed(1));
          }
        }

        for (const raw of userMetrics as Array<Record<string, unknown>>) {
          const date = typeof raw['calendarDate'] === 'string' ? raw['calendarDate'] : '';
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
          const day = ensureDay(date);
          if (typeof raw['vo2Max'] === 'number') {
            day.vo2max = Number(raw['vo2Max'].toFixed(1));
          }
        }
      }

      const metrics = [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
      res.json({
        configured: true,
        connected: true,
        metrics,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'GARMIN_UNAUTHORIZED') {
        deleteSessionToken(sid);
        res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
        res.status(401).json({
          configured: true,
          connected: false,
          error: 'Sesja Garmin Connect wygasła. Połącz konto ponownie.',
          metrics: [],
        });
        return;
      }
      const message = err instanceof Error ? err.message : 'Garmin Health API error';
      res.status(500).json({ configured: true, connected: true, error: message, metrics: [] });
    }
  });

  // --- Intervals.icu API Proxy ---
  app.get('/api/intervals/status', (_req, res) => {
    const auth = getIntervalsAuthHeader();
    res.json({
      configured: Boolean(auth),
      athleteId: auth?.athleteId ?? null,
    });
  });

  app.get('/api/intervals/dashboard', async (req, res) => {
    const auth = getIntervalsAuthHeader();
    if (!auth) {
      res.json({
        configured: false,
        athlete: null,
        wellness: [],
        activities: [],
        events: [],
      });
      return;
    }

    const oldest =
      typeof req.query['oldest'] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query['oldest'])
        ? req.query['oldest']
        : isoDateDaysAgo(42);
    const newest =
      typeof req.query['newest'] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query['newest'])
        ? req.query['newest']
        : isoDateDaysAhead(14);
    const activitiesNewest =
      typeof req.query['activitiesNewest'] === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(req.query['activitiesNewest'])
        ? req.query['activitiesNewest']
        : isoDateDaysAhead(0);

    try {
      const headers = { Authorization: auth.header, Accept: 'application/json' };
      const [athleteRes, wellnessRes, activitiesRes, eventsRes] = await Promise.all([
        fetch(`${INTERVALS_BASE}/athlete/${encodeURIComponent(auth.athleteId)}`, { headers }),
        fetch(
          `${INTERVALS_BASE}/athlete/${encodeURIComponent(auth.athleteId)}/wellness?oldest=${oldest}&newest=${activitiesNewest}`,
          { headers }
        ),
        fetch(
          `${INTERVALS_BASE}/athlete/${encodeURIComponent(auth.athleteId)}/activities?oldest=${oldest}&newest=${activitiesNewest}`,
          { headers }
        ),
        fetch(
          `${INTERVALS_BASE}/athlete/${encodeURIComponent(auth.athleteId)}/events?oldest=${oldest}&newest=${newest}`,
          { headers }
        ),
      ]);

      if (!athleteRes.ok) {
        const text = await athleteRes.text();
        res.status(athleteRes.status).json({
          configured: true,
          error: `Intervals.icu API error (${athleteRes.status}): ${text.slice(0, 200)}`,
        });
        return;
      }

      const [athlete, wellness, activities, events] = await Promise.all([
        athleteRes.json(),
        wellnessRes.ok ? wellnessRes.json() : [],
        activitiesRes.ok ? activitiesRes.json() : [],
        eventsRes.ok ? eventsRes.json() : [],
      ]);

      res.json({
        configured: true,
        athlete,
        wellness: Array.isArray(wellness) ? wellness : [],
        activities: Array.isArray(activities) ? activities : [],
        events: Array.isArray(events) ? events : [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to connect to Intervals.icu';
      res.status(502).json({ configured: true, error: message });
    }
  });

  app.post('/api/intervals/events', async (req, res) => {
    const auth = getIntervalsAuthHeader();
    if (!auth) {
      res.status(400).json({ error: 'INTERVALS_ICU_API_KEY is not configured on the server.' });
      return;
    }

    const { events } = req.body as {
      events?: Array<{
        start_date_local: string;
        name: string;
        description?: string;
        category?: string;
        type?: string;
        moving_time?: number;
        icu_training_load?: number;
      }>;
    };

    if (!Array.isArray(events) || events.length === 0 || events.length > 60) {
      res.status(400).json({ error: 'Provide between 1 and 60 calendar events.' });
      return;
    }

    try {
      const response = await fetch(
        `${INTERVALS_BASE}/athlete/${encodeURIComponent(auth.athleteId)}/events/bulk?upsert=true`,
        {
          method: 'POST',
          headers: {
            Authorization: auth.header,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(
            events.map((ev) => ({
              start_date_local: ev.start_date_local,
              category: ev.category || 'WORKOUT',
              type: ev.type || 'VirtualRide',
              name: String(ev.name).slice(0, 140),
              description: String(ev.description || '').slice(0, 1500),
              moving_time: typeof ev.moving_time === 'number' ? ev.moving_time : undefined,
              icu_training_load: typeof ev.icu_training_load === 'number' ? ev.icu_training_load : undefined,
            }))
          ),
        }
      );

      if (!response.ok) {
        const errText = await response.text();
        res.status(response.status).json({ error: `Intervals.icu error: ${errText.slice(0, 200)}` });
        return;
      }

      const created = await response.json();
      res.json({ ok: true, created });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Intervals.icu sync failed';
      res.status(502).json({ error: message });
    }
  });

  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`White Socks Club server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
