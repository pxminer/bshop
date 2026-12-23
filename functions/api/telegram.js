// Webhook Telegram: розклад на день (/start, /schedule) та кнопки «Скасувати» й «Перенести» під сповіщенням про запис.
// Секрети: SUPABASE_SERVICE_ROLE_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_WEBHOOK_SECRET
import { L, supabaseAdmin, barberOf, barberFilter } from '../_slots.js';
import { tg, cabinetsOf, canSee, recipients, canManage, shortId, btn, mainKeyboard, bookingText, notice, OF, audience, openCabinet } from '../_telegram.js';

const DAYS = 12, LAST_PAGE = 5;
const WD = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const day = iso => new Date(iso + 'T12:00:00Z');
const short = iso => `${iso.slice(8)}.${iso.slice(5, 7)}`;
const rows = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

async function db(env, path, options) {
  const r = await supabaseAdmin(env, path, options);
  const data = await r.json().catch(() => null);
  if (!r.ok || data === null)
    throw Object.assign(new Error(`Supabase ${r.status}: ${data?.message ?? 'некоректна відповідь'}`), { code: data?.code });
  return data;
}

// Виклик Telegram, який не мовчить про помилку: fetch сам не вважає відповідь 400 чи 403 збоєм
async function call(env, method, body) {
  let r;
  try { r = await tg(env, method, body); }
  catch (e) { throw new Error(`Telegram ${method}: немає зв'язку (${e.name})`); }
  if (r.ok) return;
  const { description = '' } = await r.json().catch(() => ({}));
  // Повторне натискання тієї самої кнопки, змінювати нічого
  if (description.includes('message is not modified')) return;
  throw new Error(`Telegram ${method}: ${r.status} ${description}`);
}

// Пише помилку в лог і коротко в чат. Саме ніколи не кидає винятків.
async function report(env, chat_id, what, e) {
  console.error(what, e.code ?? '', e.message);
  if (!chat_id) return;
  try { await call(env, 'sendMessage', { chat_id, text: `⚠️ ${what}. ${e.message.slice(0, 200)}` }); }
  catch (err) { console.error('report', err.message); }
}

// Оновлює лише активний запис. Порожній результат означає, що його вже скасували або видалили.
const update = async (env, id, body) => (await db(env, `bookings?id=eq.${id}&status=eq.confirmed`,
  { method: 'PATCH', body, headers: { Prefer: 'return=representation' } }))[0];

// Вільний час майстрині на дату без урахування самого запису, який переносимо
async function freeTimes(env, b, date) {
  const others = await db(env, `bookings?select=appointment_time,duration_min&status=eq.confirmed&appointment_date=eq.${date}`
    + `&${barberFilter(barberOf(b))}&id=neq.${b.id}`);
  const busy = { [b.barber]: others.map(x => { const s = L.toMin(x.appointment_time); return [s, s + x.duration_min]; }) };
  const current = `${b.appointment_date} ${b.appointment_time.slice(0, 5)}`;
  return L.SLOTS.filter(t => `${date} ${t}` > L.now() && `${date} ${t}` !== current && L.isFree(busy, b.barber, t, b.duration_min));
}

function dateKeyboard(id, page) {
  const first = +day(L.now().slice(0, 10)) + page * DAYS * 864e5;
  const dates = Array.from({ length: DAYS }, (_, i) => new Date(first + i * 864e5).toISOString().slice(0, 10));
  const nav = [];
  if (page > 0) nav.push(btn('← Раніше', 'm', id, page - 1));
  if (page < LAST_PAGE) nav.push(btn('Далі →', 'm', id, page + 1));
  return { inline_keyboard: [...rows(dates.map(d => btn(`${WD[day(d).getUTCDay()]} ${short(d)}`, 'd', id, d.replaceAll('-', ''))), 3),
    nav, [btn('↩️ Назад', 'b', id)]] };
}

function timeKeyboard(id, date, times) {
  const ymd = date.replaceAll('-', '');
  return { inline_keyboard: [...rows(times.map(t => btn(t, 't', id, ymd + t.replace(':', ''))), 4),
    [btn('📅 Інша дата', 'm', id, 0), btn('↩️ Назад', 'b', id)]] };
}

// Повертає текст для answerCallbackQuery
async function handle(env, q) {
  const [action, id, arg] = String(q.data).split(':');
  if (!/^[0-9a-f]+$/i.test(id ?? '')) return { text: 'Невідома кнопка' };
  const where = { chat_id: q.message.chat.id, message_id: q.message.message_id };
  const keyboard = reply_markup => call(env, 'editMessageReplyMarkup', { ...where, reply_markup });
  const rewrite = (b, was) => call(env, 'editMessageText', { ...where, text: bookingText(b, was),
    reply_markup: b.status === 'confirmed' ? mainKeyboard(b.id) : { inline_keyboard: [] } })
    // Зміна в базі вже могла відбутися, тому це не «дію не виконано»
    .catch(e => report(env, where.chat_id, 'Не вдалося оновити повідомлення про запис', e));
  // Окреме повідомлення у відповідь: редагування Telegram не супроводжує сповіщенням
  const log = async (barber, date, what) => Promise.all([...new Set([...await audience(env, barber), ...recipients(env, barber).filter(id => id === String(where.chat_id))])].map(chat_id => call(env, 'sendMessage', { chat_id,
    ...notice(barber, date, what),
    // Тому, хто натиснув кнопку, нагадуємо про клієнта: контакти є в картці, на яку це відповідь
    ...(chat_id === String(where.chat_id) && { text: `${notice(barber, date, what).text}. Повідомте клієнта.`,
      reply_parameters: { message_id: where.message_id, allow_sending_without_reply: true } }) })
    .catch(e => report(env, where.chat_id, `Не вдалося сповістити ${chat_id}`, e))));
  const who = q.from?.first_name ?? 'адміністратор';

  const [b] = await db(env, `bookings?select=*&id=eq.${id}`);
  if (!b) { await keyboard({ inline_keyboard: [] }); return { text: 'Запис не знайдено в базі', show_alert: true }; }
  // Перевіряємо кабінет самого запису: стара кнопка могла лишитися в чужому чаті
  const master = barberOf(b);
  if (!canSee(cabinetsOf(env, where.chat_id), master)) return { text: 'Це запис іншого кабінету', show_alert: true };
  if (b.status !== 'confirmed') { await rewrite(b); return { text: 'Цей запис уже не активний' }; }
  const sid = shortId(b.id);
  const old = `${b.appointment_date} ${b.appointment_time.slice(0, 5)}`;

  if (action === 'b') { await keyboard(mainKeyboard(b.id)); return {}; }
  if (action === 'c') {
    await keyboard({ inline_keyboard: [[btn('Так, скасувати', 'x', sid), btn('↩️ Ні', 'b', sid)]] });
    return { text: 'Підтвердьте скасування' };
  }
  if (action === 'x') {
    const done = await update(env, id, { status: 'cancelled' });
    if (!done) return { text: 'Цей запис уже не активний' };
    await rewrite(done);
    await log(master, b.appointment_date, `${who} скасував(ла) запис`);
    return { text: 'Запис скасовано, час знову вільний' };
  }
  if (action !== 'b' && action !== 'c' && action !== 'x' && !master)
    return { text: 'У записі не вказаний майстер, перенесення недоступне', show_alert: true };
  if (action === 'm') {
    const page = Math.min(Math.max(Number(arg) || 0, 0), LAST_PAGE);
    await keyboard(dateKeyboard(sid, page));
    return { text: 'Оберіть нову дату' };
  }
  if (action !== 'm' && action !== 'd' && action !== 't') return { text: 'Невідома кнопка' };

  const m = /^(\d{4})(\d\d)(\d\d)(?:(\d\d)(\d\d))?$/.exec(arg ?? '');
  if (!m || (action === 't' && !m[4])) return { text: 'Невідома кнопка' };
  const date = `${m[1]}-${m[2]}-${m[3]}`;

  if (action === 'd') {
    const times = await freeTimes(env, b, date);
    await keyboard(timeKeyboard(sid, date, times));
    return { text: times.length ? `${short(date)}: оберіть час` : `${short(date)}: вільного часу немає`, show_alert: !times.length };
  }

  const time = `${m[4]}:${m[5]}`;
  const conflict = async () => {
    await keyboard(timeKeyboard(sid, date, await freeTimes(env, b, date)));
    return { text: `${short(date)} о ${time} уже зайнято. Запис не змінено. Оберіть інший час.`, show_alert: true };
  };
  if (!L.SLOTS.includes(time) || `${date} ${time}` <= L.now() || L.toMin(time) + b.duration_min > L.CLOSE)
    return { text: 'Цей час недоступний: він уже минув або послуга не встигне до закриття', show_alert: true };
  let moved;
  try {
    moved = await update(env, id, { appointment_date: date, appointment_time: time });
  } catch (e) {
    // 23505: той самий початок; 23P01: проміжки накладаються
    if (e.code === '23505' || e.code === '23P01') return conflict();
    throw e;
  }
  if (!moved) return { text: 'Цей запис уже не активний' };
  await rewrite(moved, old);
  await log(master, date, `${who} переніс(ла) запис`);
  return { text: 'Запис перенесено' };
}

// ---------- Розклад на день ----------

// Два кабінети. Бот не зберігає стан, тому ім'я майстра є в тексті кожної кнопки та в callback_data.
const cabinet = name => `👩 Кабінет ${OF[name]}`;
const BACK = '↩️ Кабінети';
const keys = list => ({ keyboard: list.map(row => row.map(text => ({ text }))), resize_keyboard: true, is_persistent: true });
const menuFor = cabinets => keys([cabinets.map(cabinet)]);
const DAY_BUTTONS = ['📅 Сьогодні', '➡️ Завтра', '📆 Обрати дату'];
const dayButton = (kind, name) => `${kind} · ${name}`;
const cabinetMenu = name => {
  const [today, tomorrow, pick] = DAY_BUTTONS.map(k => dayButton(k, name));
  return keys([[today, tomorrow], [pick], [BACK]]);
};
const plusDays = (iso, n) => new Date(+day(iso) + n * 864e5).toISOString().slice(0, 10);
const say = (env, chat_id, text, reply_markup) => call(env, 'sendMessage', { chat_id, text, reply_markup });

// Вільні проміжки майстрині; для сьогодні лише ті, що ще не минули
function freeGaps(list, date) {
  const [today, clock] = L.now().split(' ');
  if (date < today) return [];
  let from = L.toMin(L.SLOTS[0]);
  if (date === today) from = Math.max(from, L.toMin(clock));
  const gaps = [];
  for (const b of list) {
    const start = L.toMin(b.appointment_time);
    if (start > from) gaps.push([from, Math.min(start, L.CLOSE)]);
    from = Math.max(from, start + b.duration_min);
  }
  if (from < L.CLOSE) gaps.push([from, L.CLOSE]);
  return gaps.map(([a, z]) => `${L.toTime(a)}–${L.toTime(z)}`);
}

async function sendSchedule(env, chat_id, date, barber) {
  const menu = cabinetMenu(barber);
  const list = await db(env, `bookings?select=*&status=eq.confirmed&appointment_date=eq.${date}&${barberFilter(barber)}&order=appointment_time.asc`);
  const title = `👩 Кабінет ${OF[barber]}\n🗓 Розклад на ${short(date)} (${WD[day(date).getUTCDay()]})`;
  if (!list.length) return say(env, chat_id, `${title}\n\nНа цю дату записів поки немає — весь день вільний`, menu);

  // Кожен запис окремим повідомленням, щоб під ним були свої кнопки «Скасувати» й «Перенести»
  await say(env, chat_id, `${title}\n\nЗаписів: ${list.length}`, menu);
  for (const b of list) {
    const start = L.toMin(b.appointment_time);
    await say(env, chat_id, `🕒 ${L.toTime(start)}–${L.toTime(start + b.duration_min)}\n${[b.services ?? []].flat().join(', ')}\n${b.client_name}, ${b.client_phone}`
      + (b.notes ? `\nКоментар: ${b.notes}` : ''), mainKeyboard(b.id));
  }
  return say(env, chat_id, `Вільний час: ${freeGaps(list, date).join(', ') || 'вільного часу немає'}`, menu);
}

const trySchedule = async (env, chat_id, date, barber) => {
  try { await sendSchedule(env, chat_id, date, barber); }
  catch (e) { await report(env, chat_id, 'Не вдалося показати розклад', e); }
};

const NO_ACCESS = 'У вас немає доступу до розкладу';
const NO_CABINET = 'У вас немає доступу до цього кабінету';
// Налаштування чату важливіші: у спільному чаті видно лише те, що дозволено цьому чату
const cabinetsFor = (env, chat, from) => {
  const ofChat = cabinetsOf(env, chat);
  return ofChat.length ? ofChat : cabinetsOf(env, from);
};

// Збій запам'ятовування не має заважати перегляду розкладу
const remember = (env, chat, barber) => openCabinet(env, chat, barber).catch(e => report(env, chat, 'Помилка кабінету', e));

async function onMessage(env, m) {
  const text = String(m.text ?? '').trim();
  const command = /^\/(start|schedule)(@\w+)?(\s|$)/.test(text);
  const [kind, name] = text.split(' · ');
  const opened = L.BARBERS.find(n => text === cabinet(n));
  const barber = DAY_BUTTONS.includes(kind) && L.BARBERS.includes(name) ? name : null;
  // Кнопки без імені лишилися в чатах від попередньої версії: вони ведуть до вибору кабінету
  if (!command && !opened && !barber && !['Розклад', BACK, ...DAY_BUTTONS].includes(text)) return;
  const chat = m.chat.id;
  const cabinets = cabinetsFor(env, chat, m.from?.id);
  if (!cabinets.length) return say(env, chat, NO_ACCESS, { remove_keyboard: true });

  const wanted = opened ?? barber;
  if (wanted && !cabinets.includes(wanted)) return say(env, chat, NO_CABINET, menuFor(cabinets));
  // Меню кабінетів означає, що жоден не відкрито
  await remember(env, chat, wanted);
  if (opened) return say(env, chat, `Кабінет ${OF[opened]}. Оберіть день:`, cabinetMenu(opened));
  if (!barber) return say(env, chat, 'Оберіть кабінет:', menuFor(cabinets));

  const today = L.now().slice(0, 10);
  if (kind === '📅 Сьогодні') return trySchedule(env, chat, today, barber);
  if (kind === '➡️ Завтра') return trySchedule(env, chat, plusDays(today, 1), barber);
  const dates = Array.from({ length: 7 }, (_, i) => plusDays(today, i));
  return say(env, chat, `Кабінет ${OF[barber]}. Оберіть дату:`, { inline_keyboard: rows(dates.map(d =>
    btn(`${short(d)} (${WD[day(d).getUTCDay()]})`, 's', d.replaceAll('-', ''), L.BARBERS.indexOf(barber))), 2) });
}

export async function onRequestPost({ request, env }) {
  // Без правильного секрету запит не від Telegram
  if (!canManage(env) || request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.TELEGRAM_WEBHOOK_SECRET)
    return new Response('forbidden', { status: 403 });
  let update_; try { update_ = await request.json(); } catch { return new Response('bad', { status: 400 }); }
  const m = update_?.message, q = update_?.callback_query;
  // Завжди відповідаємо 200, інакше Telegram надсилатиме те саме оновлення повторно
  if (m) await onMessage(env, m).catch(e => report(env, m.chat.id, 'Помилка бота', e));
  if (q) await onCallback(env, q).catch(e => report(env, q.message?.chat.id, 'Помилка кнопки', e));
  return new Response('ok');
}

async function onCallback(env, q) {
  const reply = answer => call(env, 'answerCallbackQuery', { callback_query_id: q.id, ...answer });

  // Вибір дати в кабінеті: callback_data виду s:20261224:0 (останнє число — номер майстра)
  const picked = /^s:(\d{4})(\d\d)(\d\d)(?::(\d))?$/.exec(q.data);
  if (picked) {
    const cabinets = q.message ? cabinetsFor(env, q.message.chat.id, q.from?.id) : [];
    const barber = L.BARBERS[picked[4]];
    const ok = cabinets.length > 0 && (!barber || cabinets.includes(barber));
    // Збій відповіді на натискання не має скасовувати показ розкладу
    await reply(ok ? {} : { text: cabinets.length ? NO_CABINET : NO_ACCESS, show_alert: true })
      .catch(e => report(env, ok && q.message.chat.id, 'Помилка кнопки', e));
    if (!ok) return;
    if (barber) {
      await remember(env, q.message.chat.id, barber);
      await trySchedule(env, q.message.chat.id, picked.slice(1, 4).join('-'), barber);
    }
    else await say(env, q.message.chat.id, 'Оберіть кабінет:', menuFor(cabinets));
    return;
  }

  let answer;
  if (!q.message || !cabinetsOf(env, q.message.chat.id).length) answer = { text: 'Немає доступу', show_alert: true };
  else try { answer = await handle(env, q); }
  catch (e) {
    await report(env, q.message.chat.id, 'Не вдалося виконати дію', e);
    answer = { text: 'Не вдалося виконати дію. Спробуйте ще раз.', show_alert: true };
  }
  // Відповідаємо завжди, щоб кнопка не «крутилася»
  await reply(answer);
}
