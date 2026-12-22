# Деплой на Cloudflare Pages
1. Supabase: SQL Editor → виконайте schema.sql (обов’язково ДО деплою, також якщо таблиця вже є). URL та publishable key уже вписані у functions/_slots.js.
2. Telegram: у @BotFather створіть бота й скопіюйте токен. Напишіть боту, відкрийте https://api.telegram.org/bot<ТОКЕН>/getUpdates і знайдіть chat.id.
3. Розпакуйте архів і в корені проєкту (там, де лежать public/ та functions/) виконайте: `npx wrangler pages deploy public --project-name lucky-barber`
   (Drag-and-drop у панелі Cloudflare не підключає functions/, тому форма не працюватиме.)
4. Pages → проєкт → Settings → Variables and Secrets: додайте TELEGRAM_BOT_TOKEN (як Secret) та TELEGRAM_CHAT_ID. SUPABASE_URL і SUPABASE_ANON_KEY потрібні, лише якщо зміниться проєкт Supabase.
5. Повторіть команду з кроку 3 і надішліть тестову заявку.

## Деплой через Git (замість кроків 3 і 5)
Cloudflare Pages → Settings → Build: Framework preset = None, Build command = порожньо,
Build output directory = public, Root directory = порожньо (корінь репозиторію).

## Структура
- public/ — усе, що бачить браузер (index.html, services.js, assets/)
- functions/ — сервер: /api/book та /api/slots
- schema.sql — для Supabase, на сайт не потрапляє

## Записи
- Запис займає стільки часу, скільки тривають обрані послуги. Тривалість, ціни й графік змінюються у файлі public/services.js (після зміни задеплойте ще раз).
- Записи, додані вручну в таблицю, мають duration_min = 30, якщо не вказати інше.
- Щоб скасувати запис і звільнити час: Supabase → Table Editor → bookings → status = cancelled.
