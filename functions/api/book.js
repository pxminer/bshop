// Секрети задаються в Cloudflare Pages → Settings → Variables and Secrets:
// SUPABASE_URL, SUPABASE_ANON_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
import { L, busyOn, supabaseHeaders } from '../_slots.js';

const taken = () => Response.json({ ok: false, error: 'slot_taken' }, { status: 409 });
const bad = () => new Response('bad', { status: 400 });

export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch { return bad(); }
  if (!b) return bad();
  const s = (v, n) => String(v ?? '').trim().slice(0, n);
  if (b.website) return Response.json({ ok: true }); // пастка для ботів

  const choice = s(b.barber, 30), date = s(b.appointment_date, 10), time = s(b.appointment_time, 5);
  const name = s(b.client_name, 80), phone = s(b.client_phone, 60), notes = s(b.notes, 500);
  // Ціну й тривалість рахує сервер за прайсом, а не бере з браузера
  const names = [...new Set(Array.isArray(b.services) ? b.services : [])];
  const chosen = names.map(n => L.ALL.find(x => x[0] === n));
  if (!L.BARBERS.includes(choice) || !chosen.length || chosen.includes(undefined) || !name || !phone
    || !/^\d{4}-\d\d-\d\d$/.test(date) || !L.SLOTS.includes(time) || `${date} ${time}` < L.now()) return bad();
  const total = chosen.reduce((a, x) => a + x[1], 0), duration = chosen.reduce((a, x) => a + x[2], 0);
  if (L.toMin(time) + duration > L.CLOSE) return bad();

  // Повторна перевірка перед записом. Якщо вона недоступна, накладку все одно зупинить обмеження в базі.
  try {
    if (!L.isFree(await busyOn(env, date), choice, time, duration)) return taken();
  } catch {}

  let saved = false;
  try {
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/bookings`, {
      method: 'POST', headers: { ...supabaseHeaders(env), Prefer: 'return=minimal' },
      body: JSON.stringify({ barber: choice, services: names, estimated_total: total, duration_min: duration,
        appointment_date: date, appointment_time: time, client_name: name, client_phone: phone, notes, status: 'new' })
    });
    saved = r.ok;
    if (!r.ok && ['23P01', '23505'].includes((await r.json()).code)) return taken(); // без повідомлення в Telegram
  } catch {}

  const end = L.toTime(L.toMin(time) + duration);
  const text = `✂️ Нова заявка\nМайстер: ${choice}\nПослуги: ${names.join(', ')}\nСума: ≈${total} грн\nКоли: ${date} ${time}–${end} (≈${duration} хв)\nКлієнт: ${name}\nТелефон: ${phone}\nКоментар: ${notes || '—'}${saved ? '' : '\n⚠️ Не збережено в базі. Перевірте, чи вільний цей час'}`;
  let notified = false;
  try {
    const tg = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text }) });
    notified = tg.ok;
  } catch {}
  return saved || notified ? Response.json({ ok: true, saved, notified, barber: choice }) : new Response('failed', { status: 502 });
}
