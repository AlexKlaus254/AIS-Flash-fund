-- Triggers: database-level enforcement of funding limits, pledge state machine, ledger.
--
-- `app.seeding = 'on'` (set only by the seed script over a direct DB connection) relaxes the
-- checks that depend on "now" (pledges must start pending, project must be open, phone verified)
-- so historical sample data can be loaded. Amount and cap checks always apply.

create function app.is_seeding() returns boolean
language sql stable set search_path = ''
as $$ select coalesce(current_setting('app.seeding', true), '') = 'on' $$;

create function app.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false) $$;

-- Ledger source for writes in this transaction: seed, an explicit setting (system/admin), or app.
create function app.ledger_source() returns text
language sql stable set search_path = ''
as $$
  select case
    when app.is_seeding() then 'seed'
    when coalesce(current_setting('app.ledger_source', true), '') in ('system', 'admin', 'app')
      then current_setting('app.ledger_source', true)
    else 'app'
  end
$$;

create function app.wants_notification(p_user uuid, p_type public.notification_type) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select (up.notification_prefs ->> p_type::text)::boolean from public.user_prefs up where up.user_id = p_user),
    true)
$$;

-- ---------- New users ----------

create function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_base text := lower(regexp_replace(split_part(coalesce(new.email, ''), '@', 1), '[^a-zA-Z0-9_]', '', 'g'));
begin
  if char_length(v_base) < 2 then v_base := 'member'; end if;
  insert into public.profiles (id, name, handle, avatar_url)
  values (
    new.id,
    left(coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'New member'), 80),
    left(v_base, 24) || '_' || substr(replace(new.id::text, '-', ''), 1, 5),
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  );
  insert into public.user_prefs (user_id) values (new.id);
  return new;
end
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.handle_new_user();

-- ---------- Projects ----------

create function app.tg_projects_before() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not app.is_seeding() then
      if new.status not in ('draft', 'in_review') then
        raise exception 'project_must_start_in_review';
      end if;
      new.created_at := now();
      new.approved_at := null;
      new.deadline := null;
      new.report_deadline := null;
      new.matching_pool_id := null;
    elsif new.approved_at is not null and new.deadline is null then
      new.deadline := new.approved_at + make_interval(days => new.duration_days);
      new.report_deadline := new.deadline + interval '60 days';
    end if;
    return new;
  end if;

  -- UPDATE
  if new.creator_id <> old.creator_id or new.created_at <> old.created_at then
    raise exception 'project_immutable';
  end if;
  if app.is_seeding() then return new; end if;

  -- Funding terms are fixed once a project has been approved.
  if old.approved_at is not null and (
       new.target <> old.target or new.duration_days <> old.duration_days
       or new.budget_items <> old.budget_items
       or new.approved_at is distinct from old.approved_at
       or new.deadline is distinct from old.deadline
       or new.report_deadline is distinct from old.report_deadline) then
    raise exception 'funding_terms_locked';
  end if;

  if new.status <> old.status then
    if not (
         (old.status = 'draft' and new.status = 'in_review')
      or (old.status = 'in_review' and new.status in ('live', 'rejected'))
      or (old.status = 'rejected' and new.status = 'in_review')
      or (old.status = 'live' and new.status = 'frozen')
      or (old.status = 'frozen' and new.status = 'live')) then
      raise exception 'invalid_project_transition: % -> %', old.status, new.status;
    end if;
    -- Approval starts the funding window.
    if old.status = 'in_review' and new.status = 'live' then
      new.approved_at := now();
      new.deadline := new.approved_at + make_interval(days => new.duration_days);
      new.report_deadline := new.deadline + interval '60 days';
    end if;
  end if;
  return new;
end
$$;

create trigger projects_before
  before insert or update on public.projects
  for each row execute function app.tg_projects_before();

-- ---------- Pledges ----------

create function app.tg_pledges_before() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_project public.projects%rowtype;
  v_already numeric;
  v_error text;
begin
  if tg_op = 'UPDATE' then
    if new.project_id <> old.project_id or new.donor_id <> old.donor_id
       or new.method <> old.method or new.region <> old.region
       or new.created_at <> old.created_at
       or new.matching_pool_id is distinct from old.matching_pool_id then
      raise exception 'pledge_immutable';
    end if;
    if new.status <> old.status and not (
         (old.status = 'pending' and new.status in ('cancelled', 'charged', 'needs_action'))
      or (old.status = 'needs_action' and new.status in ('pending', 'cancelled', 'charged'))
      or (old.status = 'charged' and new.status = 'refunded')) then
      raise exception 'invalid_status_transition: % -> %', old.status, new.status;
    end if;
    -- Pending pledges may only be reduced; everything else is locked.
    if new.amount <> old.amount
       and not (old.status = 'pending' and new.status = 'pending' and new.amount < old.amount) then
      raise exception 'amount_locked';
    end if;
    if new.matched_amount > old.matched_amount then
      raise exception 'match_cannot_increase';
    end if;
    new.updated_at := now();
    return new;
  end if;

  -- INSERT: lock the project row so concurrent pledges are checked against the cap one at a time.
  select * into v_project from public.projects where id = new.project_id for update;
  if not found then
    raise exception 'not_found';
  end if;

  if not app.is_seeding() then
    if new.status <> 'pending' then
      raise exception 'pledge_must_start_pending';
    end if;
    if v_project.status = 'frozen' then
      raise exception 'project_frozen';
    end if;
    if v_project.status <> 'live' then
      raise exception 'project_not_live';
    end if;
    if v_project.deadline <= now() then
      raise exception 'project_closed';
    end if;
    if not exists (
      select 1 from auth.users u where u.id = new.donor_id and u.phone_confirmed_at is not null
    ) then
      raise exception 'phone_not_verified';
    end if;
    if new.matching_pool_id is distinct from v_project.matching_pool_id and new.matching_pool_id is not null then
      raise exception 'wrong_matching_pool';
    end if;
    new.created_at := now();
  end if;

  select coalesce(sum(p.amount), 0) into v_already
  from public.pledges p
  where p.project_id = new.project_id and p.donor_id = new.donor_id
    and p.status not in ('cancelled', 'refunded');

  v_error := app.pledge_amount_error(new.amount, v_project.target, v_already);
  if v_error is not null then
    raise exception '%', v_error;
  end if;

  new.updated_at := now();
  return new;
end
$$;

create trigger pledges_before
  before insert or update on public.pledges
  for each row execute function app.tg_pledges_before();

-- Ledger rows and matching-pool bookkeeping for every pledge change.
create function app.tg_pledges_after() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_source text := app.ledger_source();
  v_actor uuid := auth.uid();
  v_reason text := nullif(current_setting('app.ledger_reason', true), '');
  v_was_counting boolean;
  v_is_counting boolean;
  v_release numeric := 0;
begin
  if tg_op = 'INSERT' then
    insert into public.ledger_entries (kind, project_id, pledge_id, user_id, amount, source, actor_id, metadata)
    values ('pledge_created', new.project_id, new.id, new.donor_id, new.amount, v_source, v_actor,
            jsonb_build_object('method', new.method, 'region', new.region, 'fee', new.fee,
                               'charge', new.charge, 'status', new.status));
    if new.matched_amount > 0 then
      if not app.is_seeding() then
        update public.matching_pools
        set remaining = remaining - new.matched_amount
        where id = new.matching_pool_id and active and remaining >= new.matched_amount;
        if not found then
          raise exception 'match_unavailable';
        end if;
      end if;
      insert into public.ledger_entries (kind, project_id, pledge_id, user_id, amount, source, actor_id, metadata)
      values ('match_committed', new.project_id, new.id, new.donor_id, new.matched_amount, v_source,
              v_actor, jsonb_build_object('pool_id', new.matching_pool_id));
    end if;
    return null;
  end if;

  -- UPDATE
  if new.amount < old.amount then
    insert into public.ledger_entries (kind, project_id, pledge_id, user_id, amount, source, actor_id, metadata)
    values ('pledge_reduced', new.project_id, new.id, new.donor_id, old.amount - new.amount, v_source,
            v_actor, jsonb_build_object('from', old.amount, 'to', new.amount,
                                        'fee', new.fee, 'charge', new.charge));
  end if;

  if new.status <> old.status then
    insert into public.ledger_entries (kind, project_id, pledge_id, user_id, amount, source, actor_id, metadata)
    values (case when new.status = 'cancelled' then 'pledge_cancelled'::public.ledger_kind
                 else 'pledge_status_changed'::public.ledger_kind end,
            new.project_id, new.id, new.donor_id, new.amount, v_source, v_actor,
            jsonb_strip_nulls(jsonb_build_object('from', old.status, 'to', new.status, 'reason', v_reason)));
  end if;

  -- Return matched funds to the pool when a pledge stops counting or its match shrinks.
  v_was_counting := old.status not in ('cancelled', 'refunded');
  v_is_counting := new.status not in ('cancelled', 'refunded');
  if v_was_counting and not v_is_counting then
    v_release := new.matched_amount;
  elsif new.matched_amount < old.matched_amount then
    v_release := old.matched_amount - new.matched_amount;
  end if;
  if v_release > 0 and new.matching_pool_id is not null then
    if not app.is_seeding() then
      update public.matching_pools
      set remaining = least(total, remaining + v_release)
      where id = new.matching_pool_id;
    end if;
    insert into public.ledger_entries (kind, project_id, pledge_id, user_id, amount, source, actor_id, metadata)
    values ('match_released', new.project_id, new.id, new.donor_id, v_release, v_source, v_actor,
            jsonb_build_object('pool_id', new.matching_pool_id));
  end if;
  return null;
end
$$;

create trigger pledges_after
  after insert or update on public.pledges
  for each row execute function app.tg_pledges_after();

-- ---------- Ledger is append-only ----------

create function app.tg_ledger_append_only() returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception 'ledger_entries is append-only';
end
$$;

create trigger ledger_no_update_delete
  before update or delete on public.ledger_entries
  for each row execute function app.tg_ledger_append_only();
create trigger ledger_no_truncate
  before truncate on public.ledger_entries
  for each statement execute function app.tg_ledger_append_only();

-- ---------- Q&A, updates, notifications ----------

create function app.tg_questions_before() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not app.is_seeding() then
      new.created_at := now();
      new.answer := null;
      new.answered_at := null;
    end if;
  elsif new.answer is distinct from old.answer and not app.is_seeding() then
    new.answered_at := case when new.answer is null then null else now() end;
  end if;
  return new;
end
$$;

create trigger questions_before
  before insert or update on public.questions
  for each row execute function app.tg_questions_before();

create function app.tg_questions_notify() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_creator uuid;
  v_title text;
  v_asker text;
begin
  if app.is_seeding() then return null; end if;
  select p.creator_id, p.title into v_creator, v_title from public.projects p where p.id = new.project_id;
  if v_creator is null or v_creator = new.asker_id
     or not app.wants_notification(v_creator, 'new_question') then
    return null;
  end if;
  select pr.name into v_asker from public.profiles pr where pr.id = new.asker_id;
  insert into public.notifications (user_id, type, title, body, project_id)
  values (v_creator, 'new_question', 'New question on ' || v_title,
          coalesce(v_asker, 'Someone') || ' asked: ' || new.text, new.project_id);
  return null;
end
$$;

create trigger questions_notify
  after insert on public.questions
  for each row execute function app.tg_questions_notify();

create function app.tg_updates_before() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not app.is_seeding() then
    new.created_at := now();
  end if;
  return new;
end
$$;

create trigger updates_before
  before insert on public.updates
  for each row execute function app.tg_updates_before();

-- Tell everyone with a counting pledge on the project.
create function app.tg_updates_notify() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if app.is_seeding() then return null; end if;
  insert into public.notifications (user_id, type, title, body, project_id)
  select distinct pl.donor_id, 'creator_update'::public.notification_type, 'Update: ' || new.title,
         p.title || ' posted a new update.', new.project_id
  from public.pledges pl
  join public.projects p on p.id = pl.project_id
  where pl.project_id = new.project_id
    and pl.status not in ('cancelled', 'refunded')
    and pl.donor_id <> new.author_id
    and app.wants_notification(pl.donor_id, 'creator_update');
  return null;
end
$$;

create trigger updates_notify
  after insert on public.updates
  for each row execute function app.tg_updates_notify();

-- Keep updated_at fresh on per-user state tables.
create function app.tg_touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

create trigger user_prefs_touch before update on public.user_prefs
  for each row execute function app.tg_touch_updated_at();
create trigger project_drafts_touch before insert or update on public.project_drafts
  for each row execute function app.tg_touch_updated_at();
create trigger fee_config_touch before update on public.fee_config
  for each row execute function app.tg_touch_updated_at();
