# LUCKY BARBERSHOP: запуск
1. Supabase: SQL Editor → виконати `supabase.sql`. Settings → API Keys: взяти Publishable key (замість старого anon).
2. Telegram: @BotFather → /newbot → токен. Напишіть боту /start (або додайте в групу й напишіть там /start@ім’я_бота), відкрийте `https://api.telegram.org/bot<ТОКЕН>/getUpdates` і візьміть `chat.id`.
3. Cloudflare (потрібен Node.js), команди з цієї папки:
       npx wrangler login
       npx wrangler pages project create lucky-barbershop --production-branch main
       npx wrangler pages secret put SUPABASE_URL --project-name lucky-barbershop
       npx wrangler pages secret put SUPABASE_ANON_KEY --project-name lucky-barbershop
       npx wrangler pages secret put TELEGRAM_BOT_TOKEN --project-name lucky-barbershop
       npx wrangler pages secret put TELEGRAM_CHAT_ID --project-name lucky-barbershop
       npx wrangler pages deploy public --project-name lucky-barbershop --branch main
4. Зробіть тестовий запис і перевірте Telegram та таблицю bookings.

Перетягування папки в панелі Cloudflare не підходить: запис не працюватиме.
Локально: скопіюйте `.dev.vars.example` у `.dev.vars`, далі `npx wrangler pages dev public`.
Токени не додавайте в public/ і не публікуйте.

## Файли
- Ціни: `public/js/data.js`
- Відео: `public/video/video-1.mp4`, `video-2.mp4` (постери з тими ж іменами .jpg)
- Майстри: `img/14318.jpg` (Мар’яна), `img/14317.jpg` (Катерина, статус телефону й підпис уже обрізані)
