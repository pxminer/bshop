// Спільне для /api/book та /api/telegram: виклики Telegram, текст запису й кнопки
import { L, barberOf, supabaseAdmin } from './_slots.js';

export const tg = (env, method, body) => fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`,
  { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// TELEGRAM_CHAT_ID: один ID або кілька через кому
// Пробіли, порожні елементи та повтори відкидаються: ' 1, 2,,3, 2 ' → ['1', '2', '3']
export const parseIds = value => [...new Set(String(value ?? '').split(',').map(s => s.trim()).filter(Boolean))];

// Кожен кабінет має свій список отримувачів. TELEGRAM_CHAT_ID: адміністратори, які бачать обидва кабінети.
const CABINET_VARS = { 'Маріанна': 'TELEGRAM_CHAT_ID_MARIANNA', 'Катерина': 'TELEGRAM_CHAT_ID_KATERYNA' };
const own = (env, barber) => parseIds(env[CABINET_VARS[barber]]);

// Кабінети, доступні цьому ID. Прив'язка до майстра сильніша за наявність у загальному списку.
export function cabinetsOf(env, id) {
  const key = String(id);
  const mine = L.BARBERS.filter(n => own(env, n).includes(key));
  if (mine.length) return mine;
  return parseIds(env.TELEGRAM_CHAT_ID).includes(key) ? [...L.BARBERS] : [];
}
// Запис без визначеного майстра бачать лише ті, хто має доступ до всіх кабінетів
export const canSee = (cabinets, barber) => barber ? cabinets.includes(barber) : cabinets.length === L.BARBERS.length;

// Кому надсилати сповіщення про запис цього майстра
export function recipients(env, barber) {
  const assigned = L.BARBERS.flatMap(n => own(env, n));
  const admins = parseIds(env.TELEGRAM_CHAT_ID).filter(id => !assigned.includes(id));
  return [...new Set([...(barber ? own(env, barber) : []), ...admins])];
}

// Кнопки працюють, лише коли задані обидва секрети
export const canManage = env => !!(env.SUPABASE_SERVICE_ROLE_KEY && env.TELEGRAM_WEBHOOK_SECRET);

// callback_data вміщує до 64 байтів, тому id передаємо без дефісів (Postgres приймає uuid і так)
export const shortId = id => String(id).replaceAll('-', '');

export const btn = (text, ...data) => ({ text, callback_data: data.join(':') });

export const mainKeyboard = id => ({ inline_keyboard: [[btn('❌ Скасувати', 'c', shortId(id)), btn('🕒 Перенести', 'm', shortId(id), 0)]] });

export const OF = { 'Маріанна': 'Маріанни', 'Катерина': 'Катерини' };

// Який кабінет зараз відкрито в чаті (null: жодного). Таблиця bot_cabinets зі schema.sql.
export async function openCabinet(env, chat_id, barber) {
  const r = await supabaseAdmin(env, 'bot_cabinets?on_conflict=chat_id',
    { method: 'POST', body: { chat_id: String(chat_id), barber }, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
  if (!r.ok) throw new Error(`Supabase ${r.status}: не вдалося запам'ятати кабінет, виконайте SQL для bot_cabinets`);
}

// Отримувачі сповіщення. Той, хто бачить обидва кабінети й відкрив інший, його не отримує.
export async function audience(env, barber) {
  const ids = recipients(env, barber);
  const both = ids.filter(id => cabinetsOf(env, id).length > 1);
  if (!barber || !both.length) return ids;
  try {
    const list = both.map(id => `"${id}"`).join(',');
    const r = await supabaseAdmin(env, `bot_cabinets?select=chat_id,barber&chat_id=in.(${encodeURIComponent(list)})`);
    if (!r.ok) throw new Error(`Supabase ${r.status}`);
    const elsewhere = (await r.json()).filter(x => x.barber && x.barber !== barber).map(x => x.chat_id);
    return ids.filter(id => !elsewhere.includes(id));
  } catch (e) {
    // Краще зайве сповіщення без даних клієнта, ніж пропущений запис
    console.error('bot_cabinets', e.message);
    return ids;
  }
}

// Сповіщення без даних клієнта: вони видні лише в кабінеті. Кнопка відкриває потрібний день.
export function notice(barber, date, what, withButton = true) {
  const dm = `${date.slice(8)}.${date.slice(5, 7)}`;
  return { text: `🔔 ${what} у кабінеті ${OF[barber] ?? '(майстер не вказаний)'} на ${dm}`,
    ...(withButton && barber && { reply_markup: { inline_keyboard: [[btn(`📂 Відкрити кабінет, ${dm}`, 's', date.replaceAll('-', ''), L.BARBERS.indexOf(barber))]] } }) };
}

// b: рядок таблиці bookings; was: попередні дата й час після перенесення
export function bookingText(b, was) {
  const time = b.appointment_time.slice(0, 5), end = L.toTime(L.toMin(time) + b.duration_min);
  const title = b.status === 'cancelled' ? '❌ Скасовано' : was ? '🔁 Запис перенесено' : '✂️ Новий запис';
  return `${title}\nМайстер: ${barberOf(b) ?? (b.barber || '—')}\nПослуги: ${[b.services ?? []].flat().join(', ')}\nСума: ≈${b.estimated_total} грн\nКоли: ${b.appointment_date} ${time}–${end} (≈${b.duration_min} хв)`
    + (was ? `\nБуло: ${was}` : '')
    + `\nКлієнт: ${b.client_name}\nТелефон: ${b.client_phone}\nКоментар: ${b.notes || '—'}`;
}
