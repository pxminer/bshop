create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  barber text not null, services jsonb not null, estimated_total integer not null,
  appointment_date date not null, appointment_time time not null,
  client_name text not null, client_phone text not null, notes text,
  status text not null default 'new'
);
alter table public.bookings enable row level security;
grant insert on public.bookings to anon;
create policy "anon insert" on public.bookings for insert to anon with check (status = 'new');
