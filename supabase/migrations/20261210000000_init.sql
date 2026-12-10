-- PsicoBook — esquema inicial
-- Cada linha pertence a uma usuária (owner_id = auth.uid()). O RLS garante que
-- ninguém lê ou altera dados de outra conta, mesmo com a chave pública (anon).

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- tipos
create type public.attendance_mode as enum ('presencial', 'online');
create type public.billing_kind    as enum ('sessao', 'pacote', 'mensal');
create type public.session_status  as enum ('agendada', 'realizada', 'falta', 'cancelada');
create type public.absence_kind    as enum ('cobrada', 'bonificada', 'repor', 'reposta');

-- ---------------------------------------------------------------- pacientes
create table public.patients (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name             text not null check (length(trim(name)) > 0),
  phone            text not null default '',
  mode             public.attendance_mode not null default 'presencial',
  duration_min     smallint not null default 50 check (duration_min between 5 and 600),
  billing          public.billing_kind not null default 'sessao',
  price            numeric(10,2) check (price >= 0),
  package_price    numeric(10,2) check (package_price >= 0),
  package_sessions smallint check (package_sessions > 0),
  pay_method       text not null default 'Pix',
  due_day          smallint check (due_day between 1 and 31),
  notes            text not null default '',
  active           boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index patients_owner_idx on public.patients (owner_id);

-- ---------------------------------------------------------------- horários fixos
create table public.patient_slots (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  patient_id  uuid not null references public.patients (id) on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6), -- 0 = segunda … 6 = domingo
  start_time  time not null,
  mode        public.attendance_mode not null default 'presencial',
  every_weeks smallint not null default 1 check (every_weeks in (1, 2)),
  start_date  date,
  end_date    date,
  created_at  timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index patient_slots_patient_idx on public.patient_slots (patient_id);

-- ---------------------------------------------------------------- sessões
create table public.sessions (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  patient_id     uuid not null references public.patients (id) on delete restrict,
  date           date not null,
  start_time     time not null,
  duration_min   smallint not null default 50 check (duration_min between 5 and 600),
  mode           public.attendance_mode not null default 'presencial',
  status         public.session_status not null default 'agendada',
  absence        public.absence_kind,
  price          numeric(10,2) check (price >= 0),
  paid           boolean not null default false,
  paid_at        timestamptz,
  notes          text not null default '',
  from_slot      boolean not null default false,
  slot_id        uuid references public.patient_slots (id) on delete set null,
  slot_date      date,
  replaces_id    uuid references public.sessions (id) on delete set null,
  replaced_by_id uuid references public.sessions (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check ((status = 'falta') = (absence is not null))
);
create index sessions_owner_date_idx on public.sessions (owner_id, date);
create index sessions_patient_idx    on public.sessions (patient_id);
-- um horário fixo vira no máximo uma sessão por dia
create unique index sessions_slot_occurrence_uq on public.sessions (slot_id, slot_date) where slot_id is not null;

-- ---------------------------------------------------------------- pagamentos mensais (pacote / fechamento)
create table public.month_payments (
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete cascade,
  month      date not null check (extract(day from month) = 1),
  paid       boolean not null default false,
  amount     numeric(10,2) not null default 0,
  paid_at    timestamptz,
  primary key (patient_id, month)
);
create index month_payments_owner_idx on public.month_payments (owner_id);

-- ---------------------------------------------------------------- updated_at
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger patients_touch before update on public.patients for each row execute function public.touch_updated_at();
create trigger sessions_touch before update on public.sessions for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- RLS
alter table public.patients       enable row level security;
alter table public.patient_slots  enable row level security;
alter table public.sessions       enable row level security;
alter table public.month_payments enable row level security;

-- o paciente referenciado precisa ser da mesma usuária
create or replace function public.owns_patient(pid uuid) returns boolean
language sql stable security invoker set search_path = public as $$
  select exists (select 1 from public.patients p where p.id = pid and p.owner_id = auth.uid())
$$;

create policy patients_owner on public.patients for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy patient_slots_owner on public.patient_slots for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and public.owns_patient(patient_id));

create policy sessions_owner on public.sessions for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and public.owns_patient(patient_id));

create policy month_payments_owner on public.month_payments for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and public.owns_patient(patient_id));

-- visitantes sem login não têm acesso a nada
revoke all on public.patients, public.patient_slots, public.sessions, public.month_payments from anon;
