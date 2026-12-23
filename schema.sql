-- Виконайте весь файл у Supabase → SQL Editor. Підходить і для нової, і для наявної таблиці.
-- Повторний запуск безпечний. Якщо щось не вдасться, жодна зміна не застосується.
begin;

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  barber text not null,
  services jsonb not null,
  estimated_total integer not null check (estimated_total >= 0),
  appointment_date date not null,
  appointment_time time not null,
  client_name text not null check (char_length(client_name) <= 80),
  client_phone text not null check (char_length(client_phone) <= 60),
  notes text check (char_length(notes) <= 500),
  status text not null default 'confirmed'
);

-- Записи з попередніх версій (статус new) стають підтвердженими
alter table public.bookings drop constraint if exists bookings_no_overlap;
drop index if exists public.bookings_confirmed_slot_uniq;
alter table public.bookings alter column status set default 'confirmed';
update public.bookings set status = 'confirmed' where status = 'new';

-- Нове написання імені (і в старих записах теж)
alter table public.bookings drop constraint if exists bookings_barber_check;
update public.bookings set barber = 'Маріанна' where barber in ('Мар’яна', 'Марианна');
alter table public.bookings add constraint bookings_barber_check check (barber in ('Маріанна', 'Катерина'));

-- Тривалість запису (старі записи отримають 30 хв)
alter table public.bookings add column if not exists duration_min integer not null default 30
  check (duration_min between 15 and 600);

-- В одного майстра активні записи не можуть накладатися в часі.
-- Скасований запис (status = 'cancelled') звільняє час.
create extension if not exists btree_gist;
drop index if exists public.bookings_active_slot_uniq;
-- Один майстер, дата й час = один підтверджений запис (помилка 23505)
create unique index bookings_confirmed_slot_uniq
  on public.bookings (barber, appointment_date, appointment_time) where status = 'confirmed';
alter table public.bookings add constraint bookings_no_overlap exclude using gist (
  barber with =,
  tsrange(appointment_date + appointment_time,
          appointment_date + appointment_time + make_interval(mins => duration_min)) with &&
) where (status = 'confirmed');

-- Сайт бачить лише зайнятий час, без імен і телефонів
drop function if exists public.busy_slots(text, date);
create or replace function public.busy_times(p_date date)
returns table (barber text, slot text, minutes integer)
language sql stable security definer set search_path = ''
as $$
  select b.barber, to_char(b.appointment_time, 'HH24:MI'), b.duration_min
  from public.bookings b
  where b.appointment_date = p_date and b.status = 'confirmed'
$$;
revoke all on function public.busy_times(date) from public;
grant execute on function public.busy_times(date) to anon;

alter table public.bookings enable row level security;
drop policy if exists "anon insert" on public.bookings;
create policy "anon insert" on public.bookings for insert to anon with check (status = 'confirmed');
grant insert on public.bookings to anon;
-- Політики читання для anon немає: сторонні не бачать заявки.
-- Сервер (service role) читає, створює та змінює записи для кнопок у Telegram.
grant select, insert, update on public.bookings to service_role;

-- Який кабінет відкрито в чаті з ботом, щоб не надсилати туди сповіщення про інший
create table if not exists public.bot_cabinets (chat_id text primary key, barber text);
alter table public.bot_cabinets enable row level security;
grant select, insert, update on public.bot_cabinets to service_role;

commit;

-- Якщо запуск упав з помилкою про "bookings_no_overlap" або "bookings_confirmed_slot_uniq", у базі вже є записи, що накладаються.
-- Знайдіть однакові час і майстра, зайвому поставте status = 'cancelled' і запустіть файл знову:
-- select appointment_date, appointment_time, barber, count(*), array_agg(id)
-- from public.bookings where status in ('new', 'confirmed')
-- group by 1, 2, 3 having count(*) > 1;
