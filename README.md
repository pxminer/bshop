# Деплой на Cloudflare Pages
1. Supabase: SQL Editor → виконайте schema.sql. У налаштуваннях API візьміть URL та anon (publishable) key.
2. Telegram: у @BotFather створіть бота й скопіюйте токен. Напишіть боту, відкрийте https://api.telegram.org/bot<ТОКЕН>/getUpdates і знайдіть chat.id.
3. Розпакуйте архів і в папці проєкту виконайте: `npx wrangler pages deploy . --project-name lucky-barber`
   (Drag-and-drop у панелі Cloudflare не підключає functions/, тому форма не працюватиме.)
4. Pages → проєкт → Settings → Variables and Secrets: додайте SUPABASE_URL, SUPABASE_ANON_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (токен — як Secret).
5. Повторіть команду з кроку 3 і надішліть тестову заявку.
