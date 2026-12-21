// Ключі НЕ пишіть тут: вони задаються як секрети Cloudflare (див. README)
import { ALL, BARBERS, total, kyivNow } from '../../public/js/data.js';
const json = (d, status = 200) => Response.json(d, { status });

export async function onRequestPost({ request, env }) {
  const b = await request.json().catch(() => null);
  if (!b || b.website) return json({ error: 'Некоректний запит.' }, 400);
  const t = (v, n) => String(v ?? '').trim().slice(0, n);
  const list = ALL.filter(s => Array.isArray(b.services) && b.services.includes(s[0]));
  const row = {
    barber: t(b.barber, 30), services: list.map(s => s[1]),
    estimated_total: list.reduce((a, s) => a + s[2], 0),
    appointment_date: t(b.date, 10), appointment_time: t(b.time, 5),
    client_name: t(b.name, 60), client_phone: t(b.phone, 40), notes: t(b.notes, 500), status: 'new'
  };
  if (!BARBERS.includes(row.barber) || !list.length || row.client_name.length < 2 || row.client_phone.length < 4
    || !/^\d{4}-\d\d-\d\d$/.test(row.appointment_date) || !/^(09|1[0-8]):(00|30)$/.test(row.appointment_time)
    || `${row.appointment_date} ${row.appointment_time}` <= kyivNow())
    return json({ error: 'Перевірте майстра, послуги, дату, час і контакти.' }, 400);

  const post = (url, headers, body) => fetch(url, { method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })
    .then(async r => { if (!r.ok) console.error(r.status, await r.text()); return r.ok; })
    .catch(e => (console.error(e.name), false));

  const key = env.SUPABASE_ANON_KEY || '';
  const saved = await post(`${env.SUPABASE_URL}/rest/v1/bookings`,
    { apikey: key, Prefer: 'return=minimal', ...(key.startsWith('eyJ') && { Authorization: `Bearer ${key}` }) }, row);
  const notified = await post(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {}, {
    chat_id: env.TELEGRAM_CHAT_ID,
    text: [`✂️ Нова заявка LUCKY`, `Майстер: ${row.barber}`, `Коли: ${row.appointment_date} о ${row.appointment_time}`,
      `Послуги: ${row.services.join(', ')}`, `Орієнтовно: ${total(list)}`, `Клієнт: ${row.client_name}`,
      `Контакт: ${row.client_phone}`, row.notes && `Коментар: ${row.notes}`,
      !saved && '⚠️ Не збережено в базі!'].filter(Boolean).join('\n')
  });
  if (!saved && !notified) return json({ error: 'Заявку не відправлено. Зателефонуйте нам, будь ласка.' }, 502);
  return json({ ok: true, notified });
}
