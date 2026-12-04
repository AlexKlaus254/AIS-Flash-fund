-- AIS Flash Fund: core schema. Mirrors src/types.ts plus fee_config and ledger_entries.
-- Money is numeric(12,2) USD to match the app's dollar amounts.

create schema if not exists app;
comment on schema app is 'Internal helpers (rules port, triggers). Not exposed through the API.';
grant usage on schema app to anon, authenticated, service_role;

create extension if not exists pg_cron with schema pg_catalog;

-- ---------- Enums (src/types.ts) ----------

create type public.cause_area as enum (
  'technical-alignment', 'interpretability', 'evals', 'governance', 'field-building',
  'upskilling', 'travel', 'compute', 'communications'
);
create type public.project_type as enum ('learning', 'travel', 'research', 'event', 'compute');
create type public.payment_method as enum ('card', 'mpesa', 'apple_pay', 'google_pay');
create type public.pledge_status as enum ('pending', 'needs_action', 'charged', 'cancelled', 'refunded');
create type public.project_status as enum ('draft', 'in_review', 'live', 'rejected', 'frozen');
create type public.badge_kind as enum (
  'verified_identity', 'first_project', 'delivered', 'endorsed', 'top_donor', 'on_time_reports'
);
create type public.gpu_type as enum ('A100 40GB', 'A100 80GB', 'H100 80GB', 'L4', 'RTX 4090');
create type public.compute_request_status as enum ('submitted', 'matched', 'declined', 'fulfilled');
create type public.notification_type as enum (
  'pledge_update', 'project_funded', 'project_not_funded', 'new_question', 'creator_update',
  'deadline_reminder', 'region_needed'
);
create type public.report_status as enum ('open', 'resolved', 'dismissed');
create type public.fee_key as enum ('card', 'mpesa', 'apple_pay', 'google_pay', 'platform');
create type public.ledger_kind as enum (
  'pledge_created', 'pledge_reduced', 'pledge_cancelled', 'pledge_status_changed',
  'match_committed', 'match_released',
  -- Written by the payments phases:
  'charge_attempted', 'charge_succeeded', 'charge_failed', 'refund',
  'processing_fee', 'platform_fee', 'payout'
);

-- ---------- Rules port (src/lib/rules.ts) ----------
-- Kept in lockstep with the TypeScript rules by src/lib/rules.fixtures.json
-- (see supabase/tests/00_rules_parity.test.sql and src/lib/rules.parity.test.ts).

create function app.is_valid_budget(target numeric) returns boolean
language sql immutable parallel safe set search_path = ''
as $$ select target is not null and target >= 50 and target <= 10000 $$;

create function app.is_valid_deadline_days(days integer) returns boolean
language sql immutable parallel safe set search_path = ''
as $$ select days is not null and days between 7 and 60 $$;

create function app.max_pledge_for_budget(target numeric) returns numeric
language sql immutable parallel safe set search_path = ''
as $$ select round(target / 5, 2) $$;

create function app.remaining_donor_cap(target numeric, already numeric) returns numeric
language sql immutable parallel safe set search_path = ''
as $$ select greatest(0, round(app.max_pledge_for_budget(target) - coalesce(already, 0), 2)) $$;

-- null = ok, otherwise the same reason codes as validatePledgeAmount
create function app.pledge_amount_error(amount numeric, target numeric, already numeric) returns text
language sql immutable parallel safe set search_path = ''
as $$
  select case
    when amount is null or amount <= 0 then 'invalid'
    when amount < 10 then 'below_min'
    when amount > app.remaining_donor_cap(target, already) then 'above_cap'
  end
$$;

-- Non-numeric amounts count as 0, like Number(x) || 0 in sumBudgetItems.
create function app.budget_items_match_target(items jsonb, target numeric) returns boolean
language sql immutable parallel safe set search_path = ''
as $$
  select case
    when items is null or jsonb_typeof(items) <> 'array' or jsonb_array_length(items) = 0 then false
    else abs(
      (select round(sum(
         case
           when jsonb_typeof(i -> 'amount') = 'number' then (i ->> 'amount')::numeric
           when jsonb_typeof(i -> 'amount') = 'string' and (i ->> 'amount') ~ '^\s*-?\d+(\.\d+)?\s*$'
             then trim(i ->> 'amount')::numeric
           else 0
         end), 2)
       from jsonb_array_elements(items) as i) - target
    ) < 0.005
  end
$$;

create function app.qualifies(donors integer, regions integer) returns boolean
language sql immutable parallel safe set search_path = ''
as $$ select coalesce(donors, 0) >= 5 and coalesce(regions, 0) >= 5 $$;

create function app.is_valid_region(region text) returns boolean
language sql immutable parallel safe set search_path = ''
as $$ select region ~ '^[A-Z]{2}(-[A-Z]{2})?$' $$;

-- ---------- Tables ----------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 80),
  handle text not null unique check (handle ~ '^[a-z0-9_]{2,30}$'),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 500),
  bio text not null default '' check (char_length(bio) <= 1000),
  -- ISO 3166-1 alpha-2. Null until the user sets it; required before pledging.
  country text check (country ~ '^[A-Z]{2}$'),
  state text check (state ~ '^[A-Z]{2}$'),
  links jsonb not null default '{}' check (jsonb_typeof(links) = 'object'),
  badges public.badge_kind[] not null default '{}',
  reputation integer not null default 0 check (reputation between 0 and 100),
  is_admin boolean not null default false,
  joined_at timestamptz not null default now(),
  constraint state_only_for_us check (state is null or country = 'US')
);

create table public.matching_pools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  sponsor text not null default '',
  cause_areas public.cause_area[] not null default '{}',
  ratio numeric(6, 3) not null check (ratio > 0),
  cap_per_pledge numeric(12, 2) not null check (cap_per_pledge >= 0),
  total numeric(12, 2) not null check (total >= 0),
  remaining numeric(12, 2) not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint remaining_within_total check (remaining >= 0 and remaining <= total)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (id) on delete restrict,
  title text not null check (char_length(title) between 1 and 120),
  pitch text not null default '' check (char_length(pitch) <= 300),
  description text not null default '' check (char_length(description) <= 10000),
  cause_area public.cause_area not null,
  type public.project_type not null,
  cover_image text not null default '' check (char_length(cover_image) <= 500),
  target numeric(12, 2) not null check (app.is_valid_budget(target)),
  -- Funding window in days, counted from approval (approved_at), not from creation.
  duration_days integer not null check (app.is_valid_deadline_days(duration_days)),
  budget_items jsonb not null default '[]' check (jsonb_typeof(budget_items) = 'array'),
  milestones jsonb not null default '[]' check (jsonb_typeof(milestones) = 'array'),
  goals text not null default '' check (char_length(goals) <= 5000),
  progress_so_far text not null default '' check (char_length(progress_so_far) <= 5000),
  partial_plan text not null default '' check (char_length(partial_plan) <= 5000),
  status public.project_status not null default 'in_review',
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  deadline timestamptz,
  report_deadline timestamptz,
  matching_pool_id uuid references public.matching_pools (id) on delete set null,
  constraint budget_items_sum_to_target
    check (status = 'draft' or app.budget_items_match_target(budget_items, target)),
  constraint schedule_set_together
    check ((approved_at is null) = (deadline is null) and (deadline is null) = (report_deadline is null)),
  constraint live_projects_are_approved
    check (status not in ('live', 'frozen') or approved_at is not null),
  constraint deadline_is_window_after_approval
    check (deadline is null or deadline = approved_at + make_interval(days => duration_days)),
  constraint report_after_deadline check (report_deadline is null or report_deadline >= deadline)
);

create table public.pledges (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete restrict,
  donor_id uuid not null references public.profiles (id) on delete restrict,
  amount numeric(12, 2) not null check (amount >= 10),
  fee numeric(12, 2) not null check (fee >= 0),
  charge numeric(12, 2) not null,
  method public.payment_method not null,
  region text not null check (app.is_valid_region(region)),
  status public.pledge_status not null default 'pending',
  matched_amount numeric(12, 2) not null default 0 check (matched_amount >= 0),
  matching_pool_id uuid references public.matching_pools (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint charge_is_amount_plus_fee check (charge = amount + fee),
  constraint mpesa_counts_as_kenya check (method <> 'mpesa' or region = 'KE'),
  constraint match_needs_pool check (matched_amount = 0 or matching_pool_id is not null)
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  asker_id uuid not null references public.profiles (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 1000),
  answer text check (answer is null or char_length(answer) between 1 and 2000),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  constraint answered_together check ((answer is null) = (answered_at is null))
);

create table public.updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  body text not null check (char_length(body) between 1 and 10000),
  created_at timestamptz not null default now()
);

create table public.endorsers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.profiles (id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  title text not null default '' check (char_length(title) <= 160),
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.endorsements (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  endorser_id uuid not null references public.endorsers (id) on delete cascade,
  quote text not null check (char_length(quote) between 1 and 1000),
  created_at timestamptz not null default now(),
  unique (project_id, endorser_id)
);

create table public.compute_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  gpu_types public.gpu_type[] not null default '{}',
  hours_available integer not null default 0 check (hours_available >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.compute_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  gpu_type public.gpu_type not null,
  gpu_hours integer not null check (gpu_hours between 1 and 100000),
  duration_days integer not null check (duration_days between 1 and 365),
  purpose text not null default '' check (char_length(purpose) <= 5000),
  status public.compute_request_status not null default 'submitted',
  partner_id uuid references public.compute_partners (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  reporter_id uuid references public.profiles (id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 200),
  details text not null default '' check (char_length(details) <= 5000),
  status public.report_status not null default 'open',
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type public.notification_type not null,
  title text not null,
  body text not null default '',
  project_id uuid references public.projects (id) on delete cascade,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.saved_projects (
  user_id uuid not null references public.profiles (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, project_id)
);

-- One autosaved wizard draft per user (ProjectDraft, unvalidated by design).
create table public.project_drafts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now()
);

create table public.user_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  onboarded boolean not null default false,
  causes public.cause_area[] not null default '{}',
  dark_mode boolean not null default false,
  reduced_motion boolean not null default false,
  notification_prefs jsonb not null default
    '{"pledge_update":true,"project_funded":true,"project_not_funded":true,"new_question":true,"creator_update":true,"deadline_reminder":true,"region_needed":false}'
    check (jsonb_typeof(notification_prefs) = 'object'),
  linked_accounts jsonb not null default '{}' check (jsonb_typeof(linked_accounts) = 'object'),
  updated_at timestamptz not null default now()
);

-- Processing rates per method (optionally per billing country) plus the platform fee.
create table public.fee_config (
  id uuid primary key default gen_random_uuid(),
  key public.fee_key not null,
  country text check (country ~ '^[A-Z]{2}$'),
  pct numeric(6, 5) not null check (pct >= 0 and pct < 0.5),
  fixed numeric(8, 2) not null default 0 check (fixed >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  constraint platform_fee_is_global check (key <> 'platform' or (country is null and fixed = 0)),
  constraint one_rate_per_key_country unique nulls not distinct (key, country)
);

-- Append-only money log. Amounts are positive magnitudes; `kind` gives the direction.
create table public.ledger_entries (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind public.ledger_kind not null,
  project_id uuid references public.projects (id) on delete restrict,
  pledge_id uuid references public.pledges (id) on delete restrict,
  user_id uuid references public.profiles (id) on delete restrict,
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  processor text check (processor in ('stripe', 'paystack')),
  processor_ref text,
  source text not null default 'app' check (source in ('app', 'system', 'admin', 'seed')),
  actor_id uuid,
  metadata jsonb not null default '{}' check (jsonb_typeof(metadata) = 'object')
);

-- ---------- Indexes ----------

create index projects_status_deadline_idx on public.projects (status, deadline);
create index projects_creator_idx on public.projects (creator_id);
create index pledges_project_idx on public.pledges (project_id);
create index pledges_donor_project_idx on public.pledges (donor_id, project_id);
create index questions_project_idx on public.questions (project_id, created_at desc);
create index updates_project_idx on public.updates (project_id, created_at desc);
create index endorsements_project_idx on public.endorsements (project_id);
create index compute_requests_requester_idx on public.compute_requests (requester_id);
create index reports_project_idx on public.reports (project_id);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index saved_projects_project_idx on public.saved_projects (project_id);
create index ledger_project_idx on public.ledger_entries (project_id);
create index ledger_pledge_idx on public.ledger_entries (pledge_id);
create index ledger_user_idx on public.ledger_entries (user_id);

-- ---------- Default fees (src/lib/fees.ts DEFAULT_FEES) ----------

insert into public.fee_config (key, pct, fixed) values
  ('card', 0.029, 0.30),
  ('apple_pay', 0.029, 0.30),
  ('google_pay', 0.029, 0.30),
  ('mpesa', 0.015, 0),
  ('platform', 0.03, 0);
