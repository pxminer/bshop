import '../public/services.js';

export const L = globalThis.LUCKY;

export const supabaseHeaders = env => ({
  apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json'
});

// Зайняті проміжки всіх майстрів на дату, без даних клієнтів
export async function busyOn(env, date) {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/busy_times`, {
    method: 'POST', headers: supabaseHeaders(env), body: JSON.stringify({ p_date: date })
  });
  if (!r.ok) throw new Error('busy_times');
  const busy = Object.fromEntries(L.BARBERS.map(n => [n, []]));
  for (const x of await r.json()) {
    const start = L.toMin(x.slot);
    busy[x.barber]?.push([start, start + x.minutes]);
  }
  return busy;
}
