create extension if not exists pgcrypto;

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  check (start_date is null or end_date is null or end_date >= start_date)
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (trip_id, id)
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  description text not null check (length(trim(description)) between 1 and 120),
  expense_date date,
  payer_id uuid not null,
  base_amount_paise bigint not null check (base_amount_paise > 0),
  tax_percent numeric(5,2) not null default 0 check (tax_percent between 0 and 100),
  tax_amount_paise bigint not null check (tax_amount_paise >= 0),
  total_amount_paise bigint not null check (total_amount_paise = base_amount_paise + tax_amount_paise),
  split_method text not null check (split_method in ('equal', 'shares')),
  created_at timestamptz not null default now(),
  unique (trip_id, id),
  foreign key (trip_id, payer_id) references public.participants(trip_id, id) on delete no action deferrable initially deferred
);

create table if not exists public.expense_splits (
  trip_id uuid not null,
  expense_id uuid not null,
  participant_id uuid not null,
  share_units integer not null check (share_units > 0),
  amount_paise bigint not null check (amount_paise >= 0),
  primary key (expense_id, participant_id),
  foreign key (trip_id, expense_id) references public.expenses(trip_id, id) on delete cascade,
  foreign key (trip_id, participant_id) references public.participants(trip_id, id) on delete no action deferrable initially deferred
);

create table if not exists public.repayments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  from_participant_id uuid not null,
  to_participant_id uuid not null,
  amount_paise bigint not null check (amount_paise > 0),
  paid_on date,
  created_at timestamptz not null default now(),
  check (from_participant_id <> to_participant_id),
  foreign key (trip_id, from_participant_id) references public.participants(trip_id, id) on delete no action deferrable initially deferred,
  foreign key (trip_id, to_participant_id) references public.participants(trip_id, id) on delete no action deferrable initially deferred
);

create index if not exists trips_owner_created_idx on public.trips(owner_id, created_at desc);
create index if not exists participants_trip_idx on public.participants(trip_id, created_at);
create index if not exists expenses_trip_date_idx on public.expenses(trip_id, expense_date desc, created_at desc);
create index if not exists expense_splits_trip_idx on public.expense_splits(trip_id, expense_id);
create index if not exists repayments_trip_date_idx on public.repayments(trip_id, paid_on desc, created_at desc);

alter table public.trips enable row level security;
alter table public.participants enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;
alter table public.repayments enable row level security;

drop policy if exists trips_owner_all on public.trips;
create policy trips_owner_all on public.trips
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists participants_trip_owner_all on public.participants;
create policy participants_trip_owner_all on public.participants
  for all to authenticated
  using (exists (select 1 from public.trips t where t.id = participants.trip_id and t.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = participants.trip_id and t.owner_id = (select auth.uid())));

drop policy if exists expenses_trip_owner_all on public.expenses;
create policy expenses_trip_owner_all on public.expenses
  for all to authenticated
  using (exists (select 1 from public.trips t where t.id = expenses.trip_id and t.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = expenses.trip_id and t.owner_id = (select auth.uid())));

drop policy if exists expense_splits_trip_owner_all on public.expense_splits;
create policy expense_splits_trip_owner_all on public.expense_splits
  for all to authenticated
  using (exists (select 1 from public.trips t where t.id = expense_splits.trip_id and t.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = expense_splits.trip_id and t.owner_id = (select auth.uid())));

drop policy if exists repayments_trip_owner_all on public.repayments;
create policy repayments_trip_owner_all on public.repayments
  for all to authenticated
  using (exists (select 1 from public.trips t where t.id = repayments.trip_id and t.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = repayments.trip_id and t.owner_id = (select auth.uid())));

revoke all on public.trips, public.participants, public.expenses, public.expense_splits, public.repayments from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.trips, public.participants, public.expenses, public.expense_splits, public.repayments to authenticated;

create or replace function public.save_expense(
  p_trip_id uuid,
  p_expense_id uuid,
  p_description text,
  p_expense_date date,
  p_payer_id uuid,
  p_base_amount_paise bigint,
  p_tax_percent numeric,
  p_tax_amount_paise bigint,
  p_total_amount_paise bigint,
  p_split_method text,
  p_splits jsonb
) returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  saved_id uuid;
  split_count integer;
  split_total bigint;
begin
  if p_splits is null or jsonb_typeof(p_splits) <> 'array' or jsonb_array_length(p_splits) = 0 then
    raise exception 'At least one expense split is required';
  end if;

  select count(*), coalesce(sum(split.amount_paise), 0)
    into split_count, split_total
  from jsonb_to_recordset(p_splits) as split(participant_id uuid, share_units integer, amount_paise bigint);

  if split_count <> jsonb_array_length(p_splits) or split_total <> p_total_amount_paise then
    raise exception 'Expense splits must add up to the total amount';
  end if;

  if p_split_method = 'equal' and exists (
    select 1
    from jsonb_to_recordset(p_splits) as split(participant_id uuid, share_units integer, amount_paise bigint)
    where split.share_units <> 1
  ) then
    raise exception 'Equal splits must use one share per person';
  end if;

  if p_expense_id is null then
    insert into public.expenses (
      trip_id, description, expense_date, payer_id, base_amount_paise,
      tax_percent, tax_amount_paise, total_amount_paise, split_method
    ) values (
      p_trip_id, trim(p_description), p_expense_date, p_payer_id, p_base_amount_paise,
      p_tax_percent, p_tax_amount_paise, p_total_amount_paise, p_split_method
    ) returning id into saved_id;
  else
    update public.expenses set
      description = trim(p_description),
      expense_date = p_expense_date,
      payer_id = p_payer_id,
      base_amount_paise = p_base_amount_paise,
      tax_percent = p_tax_percent,
      tax_amount_paise = p_tax_amount_paise,
      total_amount_paise = p_total_amount_paise,
      split_method = p_split_method
    where id = p_expense_id and trip_id = p_trip_id
    returning id into saved_id;

    if saved_id is null then
      raise exception 'Expense not found';
    end if;

    delete from public.expense_splits where trip_id = p_trip_id and expense_id = saved_id;
  end if;

  insert into public.expense_splits (trip_id, expense_id, participant_id, share_units, amount_paise)
  select p_trip_id, saved_id, split.participant_id, split.share_units, split.amount_paise
  from jsonb_to_recordset(p_splits) as split(participant_id uuid, share_units integer, amount_paise bigint);

  return saved_id;
end;
$$;

revoke all on function public.save_expense(uuid, uuid, text, date, uuid, bigint, numeric, bigint, bigint, text, jsonb) from public;
grant execute on function public.save_expense(uuid, uuid, text, date, uuid, bigint, numeric, bigint, bigint, text, jsonb) to authenticated;
