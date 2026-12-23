// Спільне для /api/book та /api/telegram: виклики Telegram, текст запису й кнопки
import { L } from './_slots.js';

export const tg = (env, method, body) => fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`,
  { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// TELEGRAM_CHAT_ID: один ID або кілька через кому
// Пробіли, порожні елементи та повтори відкидаються: ' 1, 2,,3, 2 ' → ['1', '2', '3']
export const parseIds = value => [...new Set(String(value ?? '').split(',').map(s => s.trim()).filter(Boolean))];
export const chatIds = env => parseIds(env.TELEGRAM_CHAT_ID);

// Кнопки працюють, лише коли задані обидва секрети
export const canManage = env => !!(env.SUPABASE_SERVICE_ROLE_KEY && env.TELEGRAM_WEBHOOK_SECRET);

// callback_data вміщує до 64 байтів, тому id передаємо без дефісів (Postgres приймає uuid і так)
export const shortId = id => String(id).replaceAll('-', '');

export const btn = (text, ...data) => ({ text, callback_data: data.join(':') });

export const mainKeyboard = id => ({ inline_keyboard: [[btn('❌ Скасувати', 'c', shortId(id)), btn('🕒 Перенести', 'm', shortId(id), 0)]] });

// b: рядок таблиці bookings; was: попередні дата й час після перенесення
export function bookingText(b, was) {
  const time = b.appointment_time.slice(0, 5), end = L.toTime(L.toMin(time) + b.duration_min);
  const title = b.status === 'cancelled' ? '❌ Скасовано' : was ? '🔁 Запис перенесено' : '✂️ Новий запис';
  return `${title}\nМайстер: ${b.barber}\nПослуги: ${b.services.join(', ')}\nСума: ≈${b.estimated_total} грн\nКоли: ${b.appointment_date} ${time}–${end} (≈${b.duration_min} хв)`
    + (was ? `\nБуло: ${was}` : '')
    + `\nКлієнт: ${b.client_name}\nТелефон: ${b.client_phone}\nКоментар: ${b.notes || '—'}`;
}
