-- RPCs called by the service layer, deadline settlement, scheduled job, storage.

-- ---------- Public pledge facts (Discover / project stats) ----------
-- Anonymous per-project rows so the client can run evaluateProject() from src/lib/rules.ts.
-- donor_key is a per-project rank, so it counts distinct donors without revealing who they are.
create function public.project_pledge_facts(p_project_ids uuid[])
returns table (
  project_id uuid,
  donor_key text,
  amount numeric,
  matched_amount numeric,
  region text,
  status public.pledge_status,
  created_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select pl.project_id,
         dense_rank() over (partition by pl.project_id order by pl.donor_id)::text,
         pl.amount, pl.matched_amount, pl.region, pl.status, pl.created_at
  from public.pledges pl
  join public.projects p on p.id = pl.project_id
  where pl.project_id = any (p_project_ids)
    and (p.status in ('live', 'frozen') or p.creator_id = auth.uid() or app.is_admin())
$$;

revoke execute on function public.project_pledge_facts(uuid[]) from public;
grant execute on function public.project_pledge_facts(uuid[]) to anon, authenticated;

-- ---------- Deadline settlement (phase 1: cancel non-qualifying projects) ----------
-- Release, partial release and charging belong to the payments phase; qualifying projects
-- keep their pledges pending until then. Frozen projects are never settled automatically.
create function app.cancel_open_pledges(p_project_id uuid, p_source text, p_reason text)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_title text;
  v_count integer;
begin
  select p.title into v_title from public.projects p where p.id = p_project_id;
  perform set_config('app.ledger_source', p_source, true);
  perform set_config('app.ledger_reason', coalesce(p_reason, ''), true);

  with cancelled as (
    update public.pledges set status = 'cancelled'
    where project_id = p_project_id and status in ('pending', 'needs_action')
    returning donor_id
  ), notified as (
    insert into public.notifications (user_id, type, title, body, project_id)
    select distinct c.donor_id, 'project_not_funded'::public.notification_type, 'Pledge cancelled',
           '''' || v_title || ''' ' || coalesce(p_reason, 'was cancelled') || '. You weren''t charged.',
           p_project_id
    from cancelled c
    where app.wants_notification(c.donor_id, 'project_not_funded')
    returning 1
  )
  select count(*) into v_count from cancelled;

  perform set_config('app.ledger_source', '', true);
  perform set_config('app.ledger_reason', '', true);
  return v_count;
end
$$;

create function app.settle_project(p_project_id uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_project public.projects%rowtype;
  v_donors integer;
  v_regions integer;
begin
  select * into v_project from public.projects where id = p_project_id for update;
  if not found or v_project.status <> 'live' or v_project.deadline > now() then
    return 'skipped';
  end if;
  select count(distinct pl.donor_id), count(distinct pl.region) into v_donors, v_regions
  from public.pledges pl
  where pl.project_id = p_project_id and pl.status not in ('cancelled', 'refunded');
  if app.qualifies(v_donors, v_regions) then
    return 'qualifies';
  end if;
  perform app.cancel_open_pledges(p_project_id, 'system',
    'didn''t reach 5 donors from 5 regions by its deadline');
  return 'cancelled';
end
$$;

create function app.settle_expired_projects() returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_n integer := 0;
begin
  for v_id in
    select p.id from public.projects p
    where p.status = 'live' and p.deadline <= now()
      and exists (select 1 from public.pledges pl
                  where pl.project_id = p.id and pl.status in ('pending', 'needs_action'))
  loop
    if app.settle_project(v_id) = 'cancelled' then
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end
$$;

revoke execute on function app.cancel_open_pledges(uuid, text, text) from public;
revoke execute on function app.settle_project(uuid) from public;
revoke execute on function app.settle_expired_projects() from public;

select cron.schedule('settle-expired-projects', '7 * * * *', 'select app.settle_expired_projects()');

-- ---------- Admin actions ----------

create function app.require_admin() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not app.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end
$$;

create function public.review_project(p_project_id uuid, p_decision text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_admin();
  if p_decision not in ('approve', 'reject') then
    raise exception 'invalid_decision';
  end if;
  update public.projects
  set status = case when p_decision = 'approve' then 'live' else 'rejected' end::public.project_status
  where id = p_project_id and status = 'in_review';
  if not found then
    raise exception 'not_in_review';
  end if;
end
$$;

-- Freeze pauses a project (hidden from Discover, no new pledges, never charged).
-- Unfreezing after the deadline settles it immediately.
create function public.set_project_frozen(p_project_id uuid, p_frozen boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_admin();
  update public.projects
  set status = case when p_frozen then 'frozen' else 'live' end::public.project_status
  where id = p_project_id and status in ('live', 'frozen');
  if not found then
    raise exception 'not_found';
  end if;
  if not p_frozen then
    perform app.settle_project(p_project_id);
  end if;
end
$$;

create function public.admin_cancel_all_pledges(p_project_id uuid, p_reason text default null)
returns integer
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_admin();
  if not exists (select 1 from public.projects where id = p_project_id) then
    raise exception 'not_found';
  end if;
  return app.cancel_open_pledges(p_project_id, 'admin',
    coalesce(nullif(trim(p_reason), ''), 'was cancelled by an admin'));
end
$$;

revoke execute on function public.review_project(uuid, text) from public, anon;
revoke execute on function public.set_project_frozen(uuid, boolean) from public, anon;
revoke execute on function public.admin_cancel_all_pledges(uuid, text) from public, anon;
grant execute on function public.review_project(uuid, text) to authenticated;
grant execute on function public.set_project_frozen(uuid, boolean) to authenticated;
grant execute on function public.admin_cancel_all_pledges(uuid, text) to authenticated;

-- ---------- Storage: project cover images ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Users upload into a folder named after their user id; public read is via the public bucket URL.
create policy "Users upload their own covers" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users update their own covers" on storage.objects
  for update to authenticated
  using (bucket_id = 'covers' and owner_id = (select auth.uid())::text);
create policy "Users delete their own covers" on storage.objects
  for delete to authenticated
  using (bucket_id = 'covers' and owner_id = (select auth.uid())::text);
