import '../public/services.js';

export const L = globalThis.LUCKY;

// Адреса й publishable-ключ не є секретами. Змінні Cloudflare, якщо задані, мають перевагу.
const SUPABASE_URL = 'https://laoaymuweyajufoqbbpg.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_b0svtATULVDw1-kiw7-8bw_Yry-r3Ub';

export function supabase(env, path, body, extra = {}) {
  const key = env.SUPABASE_ANON_KEY || SUPABASE_ANON_KEY;
  // Новий ключ sb_publishable_… передається лише в apikey; старий JWT-ключ потрібен ще й в Authorization
  const auth = key.startsWith('sb_') ? {} : { Authorization: `Bearer ${key}` };
  return fetch(`${env.SUPABASE_URL || SUPABASE_URL}/rest/v1/${path}`, {
    method: 'POST', body: JSON.stringify(body), headers: { apikey: key, ...auth, 'Content-Type': 'application/json', ...extra }
  });
}

// Запити з повними правами (в обхід RLS). Ключ є лише в змінних Cloudflare, у public/ йому не місце.
export function supabaseAdmin(env, path, { method = 'GET', body, headers = {} } = {}) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const auth = key.startsWith('sb_') ? {} : { Authorization: `Bearer ${key}` };
  return fetch(`${env.SUPABASE_URL || SUPABASE_URL}/rest/v1/${path}`, {
    method, body: body && JSON.stringify(body), headers: { apikey: key, ...auth, 'Content-Type': 'application/json', ...headers }
  });
}

// Зайняті проміжки всіх майстрів на дату, без даних клієнтів
export async function busyOn(env, date) {
  const r = await supabase(env, 'rpc/busy_times', { p_date: date });
  if (!r.ok) throw new Error('busy_times');
  const busy = Object.fromEntries(L.BARBERS.map(n => [n, []]));
  for (const x of await r.json()) {
    const start = L.toMin(x.slot);
    busy[x.barber]?.push([start, start + x.minutes]);
  }
  return busy;
}
