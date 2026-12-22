// Секрети задаються в Cloudflare Pages → Settings → Variables and Secrets:
// SUPABASE_URL, SUPABASE_ANON_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch { return new Response('bad', { status: 400 }); }
  const s = (v, n) => String(v ?? '').trim().slice(0, n);
  if (b.website) return Response.json({ ok: true }); // пастка для ботів
  const row = {
    barber: s(b.barber, 20), services: Array.isArray(b.services) ? b.services.slice(0, 20).map(x => s(x, 60)) : [],
    estimated_total: Number(b.estimated_total) | 0, appointment_date: s(b.appointment_date, 10),
    appointment_time: s(b.appointment_time, 5), client_name: s(b.client_name, 80),
    client_phone: s(b.client_phone, 60), notes: s(b.notes, 500), status: 'new'
  };
  if (!['Мар’яна', 'Катерина'].includes(row.barber) || !row.services.length || !row.client_name || !row.client_phone
    || !/^\d{4}-\d\d-\d\d$/.test(row.appointment_date) || !/^\d\d:\d\d$/.test(row.appointment_time))
    return new Response('bad', { status: 400 });
  let saved = false;
  try {
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/bookings`, { method: 'POST', body: JSON.stringify(row),
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' } });
    saved = r.ok;
  } catch {}
  const text = `✂️ Нова заявка\nМайстер: ${row.barber}\nПослуги: ${row.services.join(', ')}\nСума: ≈${row.estimated_total} грн\nКоли: ${row.appointment_date} ${row.appointment_time}\nКлієнт: ${row.client_name}\nКонтакт: ${row.client_phone}\nКоментар: ${row.notes || '—'}${saved ? '' : '\n⚠️ Не збережено в базі'}`;
  const tg = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text }) });
  return tg.ok ? Response.json({ ok: true }) : new Response('telegram', { status: 502 });
}
