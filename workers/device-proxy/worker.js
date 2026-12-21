/**
 * White Socks Club – pośrednik do Hammerhead API.
 *
 * API Hammerheada nie przyjmuje zapytań z przeglądarki (brak CORS), więc aplikacja wysyła je tutaj.
 * Pośrednik niczego nie zapisuje ani nie loguje: przekazuje zapytanie do api.hammerhead.io
 * i odsyła odpowiedź. Dane aplikacji (Client ID/Secret) i tokeny należą do zawodnika
 * i przechodzą tylko w zapytaniu.
 *
 * Adresy:  /api/hammerhead/auth/oauth/token        → https://api.hammerhead.io/v1/auth/oauth/token
 *          /api/hammerhead/auth/oauth/deauthorize  → https://api.hammerhead.io/v1/auth/oauth/deauthorize
 *          /api/hammerhead/api/activities…         → https://api.hammerhead.io/v1/api/activities…
 *          /api/hammerhead/api/workouts…           → https://api.hammerhead.io/v1/api/workouts…
 */
const UPSTREAM = 'https://api.hammerhead.io/v1';
const PREFIX = '/api/hammerhead';
const ALLOWED_PATHS = [/^\/auth\/oauth\/(token|deauthorize)$/, /^\/api\/activities(\/[^/]+)?$/, /^\/api\/workouts(\/file|\/[^/]+(\/file)?)$/];
const ALLOWED_ORIGINS = [/^https:\/\/whitesocksclub\.pl$/, /^https:\/\/www\.whitesocksclub\.pl$/, /^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/];

function corsHeaders(origin) {
  if (!origin || !ALLOWED_ORIGINS.some((re) => re.test(origin))) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Max-Age': '7200',
    Vary: 'Origin',
  };
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const cors = corsHeaders(origin);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (origin && !cors['Access-Control-Allow-Origin']) return new Response('Origin not allowed', { status: 403 });

    const path = url.pathname.startsWith(PREFIX) ? url.pathname.slice(PREFIX.length) : '';
    if (!ALLOWED_PATHS.some((re) => re.test(path))) {
      return new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers: { ...cors, 'Content-Type': 'application/json' } });
    }

    const headers = new Headers();
    for (const h of ['authorization', 'content-type', 'accept']) {
      const v = request.headers.get(h);
      if (v) headers.set(h, v);
    }
    const upstream = await fetch(`${UPSTREAM}${path}${url.search}`, {
      method: request.method,
      headers,
      // treść jest mała (formularz albo plik .zwo), więc buforujemy ją w całości
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer(),
      redirect: 'manual',
    });

    const out = new Headers(cors);
    for (const h of ['content-type', 'content-disposition']) {
      const v = upstream.headers.get(h);
      if (v) out.set(h, v);
    }
    out.set('Cache-Control', 'no-store');
    return new Response(upstream.body, { status: upstream.status, headers: out });
  },
};
