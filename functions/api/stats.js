/* Public counters for masar-cv: reads two totals only.
   Nothing personal is stored or returned — the response is two numbers.
   Cached for 30 seconds at the edge so page loads never wait on the database. */
export async function onRequestGet({ env }) {
  try {
    const { results } = await env.DB
      .prepare("SELECT name, value FROM counters WHERE name IN ('visits','analyses')")
      .all();
    const out = { visits: 0, analyses: 0 };
    for (const row of results || []) {
      if (row.name === 'visits' || row.name === 'analyses') out[row.name] = Number(row.value) || 0;
    }
    return new Response(JSON.stringify(out), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=30',
      },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: 'unavailable' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
}
