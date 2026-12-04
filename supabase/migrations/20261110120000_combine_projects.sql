-- Combining projects: someone who has pledged suggests merging 2-5 live projects (e.g. people
-- travelling to the same event, or working on the same problem). Every creator must accept.
-- When all accept, one joint project is created, the originals are marked "merged", and open
-- pledges move across (backers are notified and can cancel any time before they're charged).
-- The combined budget must stay within the normal $10,000 limit.

alter type public.project_status add value if not exists 'merged';
alter type public.notification_type add value if not exists 'merge_suggested';
alter type public.notification_type add value if not exists 'merge_update';

alter table public.projects add column merged_into uuid references public.projects (id);

-- People behind a joint project and each one's share of the budget (used to split payouts).
create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  share numeric(7, 6) not null check (share > 0 and share <= 1),
  source_project_ids uuid[] not null default '{}',
  primary key (project_id, user_id)
);

create table public.merge_suggestions (
  id uuid primary key default gen_random_uuid(),
  suggested_by uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  reason text not null check (char_length(btrim(reason)) between 10 and 1000),
  status text not null default 'open'
    check (status in ('open', 'declined', 'withdrawn', 'merged', 'closed')),
  merged_project_id uuid references public.projects (id),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create table public.merge_suggestion_projects (
  suggestion_id uuid not null references public.merge_suggestions (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  position smallint not null,
  creator_id uuid not null references public.profiles (id) on delete cascade,
  response text not null default 'pending' check (response in ('pending', 'accepted', 'declined')),
  responded_at timestamptz,
  primary key (suggestion_id, project_id)
);

create index merge_suggestion_projects_creator_idx on public.merge_suggestion_projects (creator_id);
create index merge_suggestion_projects_project_idx on public.merge_suggestion_projects (project_id);

-- ---------- Allow live -> merged in the project lifecycle ----------
create or replace function app.tg_projects_before() returns trigger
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
      new.merged_into := null;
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
      or (old.status = 'live' and new.status in ('frozen', 'merged'))
      or (old.status = 'frozen' and new.status = 'live')) then
      raise exception 'invalid_project_transition: % -> %', old.status, new.status;
    end if;
    if new.status = 'merged' and new.merged_into is null then
      raise exception 'merged_needs_target';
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

-- Merged projects stay viewable so people following old links see where it went.
drop policy "Live and frozen projects are public; owners and admins see the rest" on public.projects;
create policy "Live, frozen and merged projects are public; owners and admins see the rest"
  on public.projects for select to anon, authenticated
  -- status::text so this doesn't depend on the new enum value being committed yet.
  using (status::text in ('live', 'frozen', 'merged') or creator_id = (select auth.uid()) or (select app.is_admin()));

-- ---------- Visibility ----------
alter table public.project_members enable row level security;
alter table public.merge_suggestions enable row level security;
alter table public.merge_suggestion_projects enable row level security;
revoke all on table public.project_members, public.merge_suggestions, public.merge_suggestion_projects
  from anon, authenticated;

grant select on public.project_members to anon, authenticated;
create policy "Members of visible projects are public" on public.project_members
  for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id));

create function app.can_see_merge(p_suggestion uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.is_admin() or exists (
    select 1 from public.merge_suggestions s
    where s.id = p_suggestion and (
      s.suggested_by = auth.uid()
      or exists (select 1 from public.merge_suggestion_projects m
                 where m.suggestion_id = s.id and m.creator_id = auth.uid())
    )
  )
$$;
revoke execute on function app.can_see_merge(uuid) from public;
grant execute on function app.can_see_merge(uuid) to authenticated;

grant select on public.merge_suggestions, public.merge_suggestion_projects to authenticated;
create policy "Suggester, involved creators and admins see suggestions" on public.merge_suggestions
  for select to authenticated using (app.can_see_merge(id));
create policy "Suggester, involved creators and admins see suggestion projects"
  on public.merge_suggestion_projects for select to authenticated
  using (app.can_see_merge(suggestion_id));

-- ---------- Helpers ----------
create function app.notify(p_user uuid, p_type public.notification_type, p_title text, p_body text, p_project uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_user is not null and app.wants_notification(p_user, p_type) then
    insert into public.notifications (user_id, type, title, body, project_id)
    values (p_user, p_type, left(p_title, 200), left(p_body, 1000), p_project);
  end if;
end
$$;
revoke execute on function app.notify(uuid, public.notification_type, text, text, uuid) from public;

-- A project that can still be combined: live, not demo, deadline ahead.
create function app.is_combinable(p public.projects) returns boolean
language sql stable set search_path = ''
as $$ select p.status::text = 'live' and not p.is_demo and p.deadline > now() and p.merged_into is null $$;

-- ---------- Suggest ----------
create function public.suggest_merge(p_project_ids uuid[], p_title text, p_reason text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_ids uuid[];
  v_count int;
  v_total numeric;
  v_id uuid;
  r record;
  v_pos int := 0;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  select array_agg(distinct x) into v_ids from unnest(p_project_ids) x;
  v_count := coalesce(cardinality(v_ids), 0);
  if v_count < 2 or v_count > 5 or v_count <> cardinality(p_project_ids) then
    raise exception 'merge_count';
  end if;
  if (select count(*) from public.projects p where p.id = any (v_ids) and app.is_combinable(p)) <> v_count then
    raise exception 'merge_not_combinable';
  end if;
  if not exists (
    select 1 from public.pledges pl
    where pl.donor_id = v_uid and pl.project_id = any (v_ids) and pl.status in ('pending', 'needs_action')
  ) then
    raise exception 'merge_needs_pledge';
  end if;
  select sum(p.target) into v_total from public.projects p where p.id = any (v_ids);
  if v_total > 10000 then
    raise exception 'merge_over_limit';
  end if;
  if (select count(*) from public.merge_suggestions s
      where s.suggested_by = v_uid and s.created_at > now() - interval '1 day') >= 5 then
    raise exception 'rate_limited';
  end if;
  -- Same set already suggested and still open?
  if exists (
    select 1 from public.merge_suggestions s
    where s.status = 'open'
      and (select array_agg(m.project_id order by m.project_id) from public.merge_suggestion_projects m
           where m.suggestion_id = s.id) = (select array_agg(x order by x) from unnest(v_ids) x)
  ) then
    raise exception 'merge_already_suggested';
  end if;

  insert into public.merge_suggestions (suggested_by, title, reason)
  values (v_uid, btrim(p_title), btrim(p_reason))
  returning id into v_id;

  -- Keep the order the suggester chose; the first project's creator leads the joint project.
  for r in
    select p.id, p.creator_id, p.title, u.ord
    from unnest(p_project_ids) with ordinality u(pid, ord)
    join public.projects p on p.id = u.pid
    order by u.ord
  loop
    v_pos := v_pos + 1;
    insert into public.merge_suggestion_projects (suggestion_id, project_id, position, creator_id, response, responded_at)
    values (v_id, r.id, v_pos, r.creator_id,
            case when r.creator_id = v_uid then 'accepted' else 'pending' end,
            case when r.creator_id = v_uid then now() end);
    if r.creator_id <> v_uid then
      perform app.notify(r.creator_id, 'merge_suggested', 'Someone suggests combining your project',
        '"' || r.title || '" could be combined with ' || (v_count - 1) || ' other project(s) as "' ||
        btrim(p_title) || '". Review the suggestion to accept or decline.', r.id);
    end if;
  end loop;

  -- If the suggester created every project, there's nobody else to ask.
  if not exists (select 1 from public.merge_suggestion_projects m where m.suggestion_id = v_id and m.response = 'pending') then
    perform app.perform_merge(v_id);
  end if;
  return v_id;
end
$$;

-- ---------- The merge itself ----------
create function app.perform_merge(p_suggestion uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  s public.merge_suggestions%rowtype;
  v_lead public.projects%rowtype;
  v_ids uuid[];
  v_total numeric;
  v_deadline timestamptz;
  v_days int;
  v_pool uuid;
  v_new uuid;
  v_names text;
  v_desc text := '';
  v_goals text := '';
  v_progress text := '';
  v_partial text := '';
  v_items jsonb := '[]';
  v_milestones jsonb := '[]';
  p record;
  pl record;
  v_moved int := 0;
  v_moved_donors uuid[] := '{}';
  v_failed_donors uuid[] := '{}';
  v_donor uuid;
  v_amount numeric;
begin
  select * into s from public.merge_suggestions where id = p_suggestion for update;
  if s.status <> 'open' then
    raise exception 'merge_not_open';
  end if;

  select array_agg(m.project_id order by m.position) into v_ids
  from public.merge_suggestion_projects m where m.suggestion_id = s.id;

  -- Lock the projects and re-check everything still holds.
  perform 1 from public.projects where id = any (v_ids) order by id for update;
  if (select count(*) from public.projects pr where pr.id = any (v_ids) and app.is_combinable(pr)) <> cardinality(v_ids) then
    raise exception 'merge_not_combinable';
  end if;
  select sum(target), max(deadline) into v_total, v_deadline from public.projects where id = any (v_ids);
  if v_total > 10000 then
    raise exception 'merge_over_limit';
  end if;
  select * into v_lead from public.projects where id = v_ids[1];
  -- Matching only carries over when every project used the same pool.
  select case when count(distinct matching_pool_id) = 1 and count(matching_pool_id) = count(*)
              then min(matching_pool_id::text)::uuid end
  into v_pool from public.projects where id = any (v_ids);

  -- Build the joint project's content from the originals, labelled by person.
  for p in
    select pr.*, coalesce(nullif(pf.name, ''), 'Creator') as creator_name, m.position
    from public.merge_suggestion_projects m
    join public.projects pr on pr.id = m.project_id
    left join public.profiles pf on pf.id = pr.creator_id
    where m.suggestion_id = s.id
    order by m.position
  loop
    v_desc := v_desc || '## ' || p.creator_name || ': ' || p.title || E'\n\n' || p.description || E'\n\n';
    v_goals := v_goals || p.creator_name || ': ' || p.goals || E'\n';
    v_progress := v_progress || p.creator_name || ': ' || p.progress_so_far || E'\n';
    v_partial := v_partial || p.creator_name || ': ' || p.partial_plan || E'\n';
    select v_items || coalesce(jsonb_agg(
             jsonb_set(jsonb_set(i, '{id}', to_jsonb('m' || p.position || '-' || coalesce(i ->> 'id', ord::text))),
                       '{label}', to_jsonb(left(p.creator_name || ': ' || coalesce(i ->> 'label', ''), 200)))
             order by ord), '[]')
      into v_items
    from jsonb_array_elements(p.budget_items) with ordinality e(i, ord);
    select v_milestones || coalesce(jsonb_agg(
             jsonb_set(jsonb_set(i, '{id}', to_jsonb('m' || p.position || '-' || coalesce(i ->> 'id', ord::text))),
                       '{title}', to_jsonb(left(p.creator_name || ': ' || coalesce(i ->> 'title', ''), 200)))
             order by ord), '[]')
      into v_milestones
    from jsonb_array_elements(p.milestones) with ordinality e(i, ord);
  end loop;

  select string_agg(coalesce(nullif(pf.name, ''), 'Creator'), ', ' order by m.position) into v_names
  from public.merge_suggestion_projects m left join public.profiles pf on pf.id = m.creator_id
  where m.suggestion_id = s.id;

  -- Keep the latest original deadline, within the normal 7-60 day window.
  v_days := greatest(7, least(60, ceil(extract(epoch from (v_deadline - now())) / 86400)::int));

  insert into public.projects (creator_id, title, pitch, description, cause_area, type, cover_image, target,
    duration_days, budget_items, milestones, goals, progress_so_far, partial_plan, status)
  values (v_lead.creator_id, left(s.title, 120),
    left('A joint project by ' || v_names || '. ' || s.reason, 300),
    left(btrim(v_desc), 10000), v_lead.cause_area, v_lead.type, v_lead.cover_image, v_total, v_days,
    v_items, v_milestones, left(btrim(v_goals), 5000), left(btrim(v_progress), 5000),
    left(btrim(v_partial), 5000), 'in_review')
  returning id into v_new;
  -- Every original was already reviewed and every creator agreed, so it goes live now.
  update public.projects set status = 'live', matching_pool_id = v_pool where id = v_new;

  insert into public.project_members (project_id, user_id, share, source_project_ids)
  select v_new, pr.creator_id, round(sum(pr.target) / v_total, 6), array_agg(pr.id)
  from public.projects pr where pr.id = any (v_ids)
  group by pr.creator_id;

  -- Move open pledges: cancel on the original (recorded in the ledger), recreate on the joint project.
  perform set_config('app.ledger_source', 'system', true);
  perform set_config('app.ledger_reason', 'merged into ' || v_new::text, true);
  for pl in
    select * from public.pledges
    where project_id = any (v_ids) and status in ('pending', 'needs_action')
    order by created_at
  loop
    update public.pledges set status = 'cancelled' where id = pl.id;
    begin
      begin
        insert into public.pledges (project_id, donor_id, amount, fee, charge, method, region,
                                    matched_amount, matching_pool_id)
        values (v_new, pl.donor_id, pl.amount, pl.fee, pl.charge, pl.method, pl.region,
                case when v_pool is not null then pl.matched_amount else 0 end,
                case when v_pool is not null and pl.matched_amount > 0 then v_pool end);
      exception when others then
        -- e.g. the matching pool ran out: move the pledge without the match.
        insert into public.pledges (project_id, donor_id, amount, fee, charge, method, region)
        values (v_new, pl.donor_id, pl.amount, pl.fee, pl.charge, pl.method, pl.region);
      end;
      v_moved := v_moved + 1;
      v_moved_donors := array_append(v_moved_donors, pl.donor_id);
    exception when others then
      v_failed_donors := array_append(v_failed_donors, pl.donor_id);
    end;
  end loop;

  -- One message per backer, however many of the projects they had backed.
  foreach v_donor in array (select coalesce(array_agg(distinct d), '{}') from unnest(v_moved_donors) d) loop
    select sum(amount) into v_amount from public.pledges
    where project_id = v_new and donor_id = v_donor and status = 'pending';
    perform app.notify(v_donor, 'pledge_update', 'Your pledge moved to a joint project',
      'A project you backed is now part of "' || s.title || '". Your pledge ($' || v_amount ||
      ' in total) moved with it. Nothing is charged now; you can reduce or cancel it any time before it is.', v_new);
  end loop;
  foreach v_donor in array (select coalesce(array_agg(distinct d), '{}') from unnest(v_failed_donors) d) loop
    perform app.notify(v_donor, 'pledge_update', 'Please pledge again',
      'A project you backed is now part of "' || s.title || '", but we couldn''t move one of your pledges. ' ||
      'It was cancelled and you weren''t charged. You can pledge to the joint project.', v_new);
  end loop;
  perform set_config('app.ledger_source', '', true);
  perform set_config('app.ledger_reason', '', true);

  update public.projects set merged_into = v_new where id = any (v_ids);
  update public.projects set status = 'merged' where id = any (v_ids);

  update public.merge_suggestions set status = 'merged', merged_project_id = v_new, decided_at = now()
  where id = s.id;
  -- Other open suggestions that include any of these projects can no longer happen.
  update public.merge_suggestions os set status = 'closed', decided_at = now()
  where os.status = 'open' and os.id <> s.id
    and exists (select 1 from public.merge_suggestion_projects m
                where m.suggestion_id = os.id and m.project_id = any (v_ids));

  for p in select distinct m.creator_id from public.merge_suggestion_projects m where m.suggestion_id = s.id loop
    perform app.notify(p.creator_id, 'merge_update', 'Your projects are now combined',
      '"' || s.title || '" is live as one joint project. ' || v_moved || ' pledge(s) moved across.', v_new);
  end loop;
  if not exists (select 1 from public.merge_suggestion_projects m where m.suggestion_id = s.id and m.creator_id = s.suggested_by) then
    perform app.notify(s.suggested_by, 'merge_update', 'Your suggestion went ahead',
      'Every creator agreed. "' || s.title || '" is now one joint project.', v_new);
  end if;
  return v_new;
end
$$;
revoke execute on function app.perform_merge(uuid) from public;

-- ---------- Respond (creators) ----------
create function public.respond_to_merge(p_suggestion uuid, p_project_id uuid, p_accept boolean)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  s public.merge_suggestions%rowtype;
  v_title text;
  r record;
begin
  select * into s from public.merge_suggestions where id = p_suggestion for update;
  if not found then
    raise exception 'not_found';
  end if;
  if s.status <> 'open' then
    raise exception 'merge_not_open';
  end if;
  update public.merge_suggestion_projects
  set response = case when p_accept then 'accepted' else 'declined' end, responded_at = now()
  where suggestion_id = p_suggestion and project_id = p_project_id and creator_id = v_uid
    and response = 'pending';
  if not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if not p_accept then
    update public.merge_suggestions set status = 'declined', decided_at = now() where id = s.id;
    select title into v_title from public.projects where id = p_project_id;
    perform app.notify(s.suggested_by, 'merge_update', 'Combine suggestion declined',
      'The creator of "' || v_title || '" chose to keep it separate, so "' || s.title || '" won''t go ahead.', p_project_id);
    for r in select distinct m.creator_id from public.merge_suggestion_projects m
             where m.suggestion_id = s.id and m.creator_id <> v_uid loop
      perform app.notify(r.creator_id, 'merge_update', 'Combine suggestion declined',
        '"' || s.title || '" won''t go ahead: another creator chose to keep their project separate.', null);
    end loop;
    return 'declined';
  end if;

  if exists (select 1 from public.merge_suggestion_projects m where m.suggestion_id = s.id and m.response = 'pending') then
    return 'waiting';
  end if;
  perform app.perform_merge(s.id);
  return 'merged';
end
$$;

-- ---------- Withdraw (suggester) ----------
create function public.withdraw_merge(p_suggestion uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.merge_suggestions set status = 'withdrawn', decided_at = now()
  where id = p_suggestion and suggested_by = auth.uid() and status = 'open';
  if not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end
$$;

revoke execute on function public.suggest_merge(uuid[], text, text) from public, anon;
revoke execute on function public.respond_to_merge(uuid, uuid, boolean) from public, anon;
revoke execute on function public.withdraw_merge(uuid) from public, anon;
grant execute on function public.suggest_merge(uuid[], text, text) to authenticated;
grant execute on function public.respond_to_merge(uuid, uuid, boolean) to authenticated;
grant execute on function public.withdraw_merge(uuid) to authenticated;
