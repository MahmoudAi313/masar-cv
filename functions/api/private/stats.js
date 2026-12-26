/* Private dashboard data. Read-only: this endpoint never increments anything.
   Requires the secret token (env.STATS_TOKEN) as ?k=… or the x-stats-key header.
   Visitor counts come from a random per-browser id that the server only ever
   sees hashed — no cookies, no IP, no personal data. */
function safeEqual(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  if (!left || !right || left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

function cairoStamp(date) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
      .format(date)
      .replace(',', '');
  } catch (error) {
    return date.toISOString();
  }
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const key = url.searchParams.get('k') || request.headers.get('x-stats-key') || '';
  if (!env.STATS_TOKEN || !safeEqual(key, env.STATS_TOKEN)) return json({ error: 'unauthorized' }, 401);

  try {
    const since = "date('now','-29 day')";

    const totalsRows = (await env.DB.prepare('SELECT name, value FROM counters').all()).results || [];
    const totals = { visits: 0, analyses: 0, wa: 0, visitors: 0, returning: 0, analyzed: 0 };
    for (const row of totalsRows) {
      if (row.name in totals) totals[row.name] = Number(row.value) || 0;
    }

    const uniqueRow = (await env.DB.prepare('SELECT COUNT(DISTINCT visitor) AS u FROM visitors').all()).results?.[0];
    const returningRow = (
      await env.DB
        .prepare(
          'SELECT COUNT(*) AS r FROM (SELECT visitor FROM visitors GROUP BY visitor HAVING COUNT(DISTINCT day) > 1)'
        )
        .all()
    ).results?.[0];
    const analyzedRow = (
      await env.DB.prepare('SELECT COUNT(DISTINCT visitor) AS a FROM visitors WHERE analyzed = 1').all()
    ).results?.[0];

    /* The site already showed 72 visits before this counter existed, so the
       visitor totals start from the same 72 and only grow from real traffic. */
    const newUnique = Number(uniqueRow?.u) || 0;
    const newReturning = Number(returningRow?.r) || 0;
    const newAnalyzed = Number(analyzedRow?.a) || 0;
    const visitors = {
      unique: totals.visitors + newUnique,
      returning: totals.returning + newReturning,
      analyzed: totals.analyzed + newAnalyzed,
      new_unique: newUnique,
      new_analyzed: newAnalyzed,
    };

    const dailyRows =
      (
        await env.DB.prepare(
          `SELECT day, metric, SUM(count) AS c FROM daily WHERE day >= ${since} GROUP BY day, metric ORDER BY day DESC`
        ).all()
      ).results || [];
    const dailyVisitorRows =
      (
        await env.DB
          .prepare(`SELECT day, COUNT(*) AS c FROM visitors WHERE day >= ${since} GROUP BY day`)
          .all()
      ).results || [];

    const dailyMap = new Map();
    for (const row of dailyRows) {
      const entry = dailyMap.get(row.day) || { day: row.day, visits: 0, analyses: 0, wa: 0, visitors: 0 };
      if (row.metric in entry) entry[row.metric] = Number(row.c) || 0;
      dailyMap.set(row.day, entry);
    }
    for (const row of dailyVisitorRows) {
      const entry = dailyMap.get(row.day) || { day: row.day, visits: 0, analyses: 0, wa: 0, visitors: 0 };
      entry.visitors = Number(row.c) || 0;
      dailyMap.set(row.day, entry);
    }
    const daily = [...dailyMap.values()].sort((a, b) => (a.day < b.day ? 1 : -1));

    const grouped = async (column) =>
      (
        await env.DB.prepare(
          `SELECT ${column} AS k, SUM(count) AS c FROM daily WHERE metric = 'visits' AND day >= ${since} GROUP BY ${column} ORDER BY c DESC LIMIT 12`
        ).all()
      ).results || [];

    const [sources, countries, devices] = await Promise.all([
      grouped('source'),
      grouped('country'),
      grouped('device'),
    ]);

    const now = new Date();
    const lastDay = (await env.DB.prepare('SELECT MAX(day) AS d FROM daily').all()).results?.[0]?.d || null;

    return json({
      totals,
      visitors,
      daily,
      sources: sources.map((r) => ({ key: r.k, count: Number(r.c) || 0 })),
      countries: countries.map((r) => ({ key: r.k, count: Number(r.c) || 0 })),
      devices: devices.map((r) => ({ key: r.k, count: Number(r.c) || 0 })),
      last_day: lastDay,
      updated: now.toISOString(),
      updated_cairo: cairoStamp(now),
      timezone: 'Africa/Cairo',
    });
  } catch (error) {
    return json({ error: 'unavailable' }, 503);
  }
}
