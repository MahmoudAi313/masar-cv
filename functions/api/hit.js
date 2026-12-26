/* Event counter. Accepts one small JSON body: { t: 'v'|'a'|'w', r: referrer, v: visitor id }
   - v = page visit, a = CV analysed, w = WhatsApp button clicked.
   Only an event name, a referrer string, the Cloudflare country code, a coarse
   device class and a hashed random visitor id are stored. No CV content, no
   file names, no IP, no cookies, nothing that identifies a person.
   The visitor id is random and lives only in the visitor's browser; it is
   hashed here so the database never holds the value the browser keeps.
   Team traffic is excluded: the page sends ?internal=1 with its hits, and the
   same flag is refused here as a second check. */
const METRICS = { v: 'visits', a: 'analyses', w: 'wa' };
const VISITOR_PATTERN = /^[a-z0-9-]{8,64}$/i;

function sourceOf(referrer) {
  if (!referrer) return 'direct';
  let host = '';
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch (error) {
    return 'unknown';
  }
  if (/(^|\.)(facebook\.com|fb\.me|fb\.com|m\.facebook\.com)$/.test(host)) return 'facebook';
  if (/(^|\.)(whatsapp\.com|wa\.me|whatsapp\.net)$/.test(host)) return 'whatsapp';
  if (/(^|\.)google\.[a-z.]+$/.test(host)) return 'google';
  if (/(^|\.)instagram\.com$/.test(host)) return 'instagram';
  if (/(^|\.)tiktok\.com$/.test(host)) return 'tiktok';
  if (/(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|yandex\.[a-z.]+)$/.test(host)) return 'search';
  if (/(^|\.)(masar-cv-eg\.pages\.dev|mahmoudai313\.github\.io)$/.test(host)) return 'direct';
  return 'other';
}

function deviceOf(userAgent) {
  if (/iPad|Tablet|PlayBook|Silk/i.test(userAgent)) return 'tablet';
  if (/Mobi|Android|iPhone|iPod|Windows Phone/i.test(userAgent)) return 'mobile';
  return 'desktop';
}

/* Days are Cairo days, so the dashboard's daily table matches the clock the
   user reads on the site. */
function today() {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch (error) {
    return new Date().toISOString().slice(0, 10);
  }
}

async function visitorKey(raw) {
  if (typeof raw !== 'string' || !VISITOR_PATTERN.test(raw)) return null;
  try {
    const bytes = new TextEncoder().encode(`masar-cv:${raw}`);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.prototype.map
      .call(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 32);
  } catch (error) {
    return null;
  }
}

export async function onRequestPost({ request, env }) {
  const url = new URL(request.url);
  if (url.searchParams.get('internal') === '1') return new Response(null, { status: 204 });

  let body = {};
  try {
    body = await request.json();
  } catch (error) {
    body = {};
  }
  if (body && body.i) return new Response(null, { status: 204 });

  const metric = METRICS[body && body.t];
  if (!metric) return new Response(null, { status: 400 });

  const userAgent = request.headers.get('user-agent') || '';
  if (!userAgent || /bot|crawl|spider|headless|slurp|bingpreview|facebookexternalhit|preview/i.test(userAgent)) {
    return new Response(null, { status: 204 });
  }

  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).host !== url.host) return new Response(null, { status: 403 });
    } catch (error) {
      return new Response(null, { status: 403 });
    }
  }

  const cf = request.cf || {};
  const country = String(cf.country || 'XX').slice(0, 2).toUpperCase();
  const device = deviceOf(userAgent);
  const source = metric === 'visits' ? sourceOf(body.r) : '-';
  const day = today();
  const visitor = await visitorKey(body.v);

  const statements = [
    env.DB
      .prepare('INSERT INTO counters (name, value) VALUES (?, 1) ON CONFLICT(name) DO UPDATE SET value = value + 1')
      .bind(metric),
    env.DB
      .prepare(
        'INSERT INTO daily (day, metric, source, country, device, count) VALUES (?, ?, ?, ?, ?, 1) ON CONFLICT(day, metric, source, country, device) DO UPDATE SET count = count + 1'
      )
      .bind(day, metric, source, country, device),
  ];

  if (visitor) {
    if (metric === 'analyses') {
      statements.push(
        env.DB
          .prepare(
            'INSERT INTO visitors (day, visitor, analyzed) VALUES (?, ?, 1) ON CONFLICT(day, visitor) DO UPDATE SET analyzed = 1'
          )
          .bind(day, visitor)
      );
    } else if (metric === 'visits') {
      statements.push(
        env.DB
          .prepare('INSERT INTO visitors (day, visitor, analyzed) VALUES (?, ?, 0) ON CONFLICT(day, visitor) DO NOTHING')
          .bind(day, visitor)
      );
    }
  }

  try {
    await env.DB.batch(statements);
  } catch (error) {
    return new Response(null, { status: 204 });
  }
  return new Response(null, { status: 204 });
}
