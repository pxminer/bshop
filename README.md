# Деплой на Cloudflare Pages
1. Supabase: SQL Editor → виконайте schema.sql (обов’язково ДО деплою, також якщо таблиця вже є). URL та publishable key уже вписані у functions/_slots.js.
2. Telegram: у @BotFather створіть бота й скопіюйте токен. Напишіть боту, відкрийте https://api.telegram.org/bot<ТОКЕН>/getUpdates і знайдіть chat.id.
3. Розпакуйте архів і в корені проєкту (там, де лежать public/ та functions/) виконайте: `npx wrangler pages deploy public --project-name lucky-barber`
   (Drag-and-drop у панелі Cloudflare не підключає functions/, тому форма не працюватиме.)
4. Pages → проєкт → Settings → Variables and Secrets: додайте TELEGRAM_BOT_TOKEN (як Secret) та TELEGRAM_CHAT_ID (один ID або кілька через кому: ID1,ID2,ID3; після зміни задеплойте проєкт ще раз). SUPABASE_URL і SUPABASE_ANON_KEY потрібні, лише якщо зміниться проєкт Supabase.
5. Повторіть команду з кроку 3 і надішліть тестову заявку.

## Деплой через Git (замість кроків 3 і 5)
Cloudflare Pages → Settings → Build: Framework preset = None, Build command = порожньо,
Build output directory = public, Root directory = порожньо (корінь репозиторію).

## Структура
- public/ — усе, що бачить браузер (index.html, services.js, assets/)
- functions/ — сервер: /api/book, /api/slots та /api/telegram (кнопки бота)
- schema.sql — для Supabase, на сайт не потрапляє

## Записи
- Запис займає стільки часу, скільки тривають обрані послуги. Тривалість, ціни й графік змінюються у файлі public/services.js (після зміни задеплойте ще раз).
- Записи, додані вручну в таблицю, мають duration_min = 30, якщо не вказати інше.
- Скасувати або перенести запис можна кнопками під сповіщенням у Telegram (або вручну: Supabase → Table Editor → bookings → status = cancelled).

## Кнопки в Telegram
1. Cloudflare Pages → Settings → Variables and Secrets → додайте як Secret:
   - SUPABASE_SERVICE_ROLE_KEY: Supabase → Project Settings → API Keys (secret key `sb_secret_…` або service_role). Ніколи не кладіть його в public/ чи в Git.
   - TELEGRAM_WEBHOOK_SECRET: власний довгий випадковий рядок (латиниця, цифри, `_`, `-`).
   - TELEGRAM_BOT_TOKEN та TELEGRAM_CHAT_ID мають уже бути.
2. Задеплойте проєкт ще раз.
3. Прив'яжіть webhook: відкрийте в браузері (один рядок, замініть три значення):
   `https://api.telegram.org/bot<ТОКЕН>/setWebhook?url=https://<АДРЕСА-САЙТУ>/api/telegram&secret_token=<СЕКРЕТ>&allowed_updates=["message","callback_query"]`
4. Перевірка: `https://api.telegram.org/bot<ТОКЕН>/getWebhookInfo`. Після цього getUpdates (крок 2 вище) не працює, доки webhook не видалено.
