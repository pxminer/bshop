create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  barber text not null check (barber in ('Мар’яна','Катерина')),
  services jsonb not null,
  estimated_total integer not null check (estimated_total >= 0),
  appointment_date date not null,
  appointment_time time not null,
  client_name text not null check (char_length(client_name) <= 80),
  client_phone text not null check (char_length(client_phone) <= 60),
  notes text check (char_length(notes) <= 500),
  status text not null default 'new'
);
alter table public.bookings enable row level security;
drop policy if exists "anon insert" on public.bookings;
create policy "anon insert" on public.bookings for insert to anon with check (status = 'new');
grant insert on public.bookings to anon;
-- Політики читання для anon немає: сторонні не бачать заявки.
