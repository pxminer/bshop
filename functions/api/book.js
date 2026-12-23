// Секрети задаються в Cloudflare Pages → Settings → Variables and Secrets:
// SUPABASE_URL, SUPABASE_ANON_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID,
// а для кнопок керування ще SUPABASE_SERVICE_ROLE_KEY і TELEGRAM_WEBHOOK_SECRET
import { L, busyOn, supabase, supabaseAdmin } from '../_slots.js';
import { tg, recipients, audience, canManage, notice } from '../_telegram.js';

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

  // Спершу база. Без збереженого запису в Telegram нічого не надсилається.
  const row = { barber: choice, services: names, estimated_total: total, duration_min: duration,
    appointment_date: date, appointment_time: time, client_name: name, client_phone: phone, notes, status: 'confirmed' };
  let id;
  try {
    // Щоб отримати id нового рядка, потрібен service role: анонімний ключ читати записи не може
    const manage = canManage(env);
    const r = manage
      ? await supabaseAdmin(env, 'bookings', { method: 'POST', body: row, headers: { Prefer: 'return=representation' } })
      : await supabase(env, 'bookings', row, { Prefer: 'return=minimal' });
    if (!r.ok) {
      const { code, message } = await r.json();
      // 23505: унікальний індекс (той самий час); 23P01: накладання довгих записів
      if (code === '23505' || code === '23P01') return taken();
      console.error('Supabase', r.status, code, message);
      return new Response('db', { status: 502 });
    }
    if (manage) id = (await r.json())[0]?.id;
  } catch (e) {
    console.error('Supabase', e);
    return new Response('db', { status: 502 });
  }

  // Лише кабінет обраного майстра та адміністратори; помилка в одного не заважає іншим
  const to = canManage(env) ? await audience(env, choice) : recipients(env, choice);
  if (!recipients(env, choice).length) console.error('Telegram: немає отримувачів для', choice);
  const sent = await Promise.all(to.map(async chat_id => {
    try {
      const res = await tg(env, 'sendMessage', { chat_id, ...notice(choice, date, 'Новий запис', !!id) });
      if (!res.ok) console.error('Telegram', res.status);
      return res.ok;
    } catch (e) { console.error('Telegram', e.name); return false; }
  }));
  const notified = sent.includes(true);
  return Response.json({ ok: true, saved: true, notified, barber: choice });
}
