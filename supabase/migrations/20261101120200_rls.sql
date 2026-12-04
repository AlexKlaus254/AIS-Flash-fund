-- Row-level security on every table, plus explicit column grants.
-- Supabase grants ALL on public tables to anon/authenticated by default; we revoke that and grant
-- only what each table needs, so RLS and grants both have to allow an operation.
-- Pledge writes, project review/freeze and other privileged writes go through the service role
-- (Edge Functions) or security-definer RPCs, never direct client writes.

alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'matching_pools', 'projects', 'pledges', 'questions', 'updates', 'endorsers',
    'endorsements', 'compute_partners', 'compute_requests', 'reports', 'notifications',
    'saved_projects', 'project_drafts', 'user_prefs', 'fee_config', 'ledger_entries'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end
$$;

-- ---------- profiles: public read, owner edits safe columns only ----------
grant select on public.profiles to anon, authenticated;
grant update (name, handle, avatar_url, bio, country, state, links) on public.profiles to authenticated;

create policy "Profiles are public" on public.profiles
  for select to anon, authenticated using (true);
create policy "Users update their own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------- projects ----------
grant select on public.projects to anon, authenticated;
grant insert (creator_id, title, pitch, description, cause_area, type, cover_image, target,
              duration_days, budget_items, milestones, goals, progress_so_far, partial_plan, status)
  on public.projects to authenticated;

create policy "Live and frozen projects are public; owners and admins see the rest" on public.projects
  for select to anon, authenticated
  using (status in ('live', 'frozen') or creator_id = (select auth.uid()) or (select app.is_admin()));
create policy "Creators submit their own projects" on public.projects
  for insert to authenticated
  with check (creator_id = (select auth.uid()) and status in ('draft', 'in_review'));

-- ---------- pledges: donor, project creator, admins. Writes via the pledges Edge Function ----------
grant select on public.pledges to authenticated;

create policy "Donors, project creators and admins read pledges" on public.pledges
  for select to authenticated
  using (
    donor_id = (select auth.uid())
    or exists (select 1 from public.projects p
               where p.id = project_id and p.creator_id = (select auth.uid()))
    or (select app.is_admin())
  );

-- ---------- questions ----------
grant select on public.questions to anon, authenticated;
grant insert (project_id, asker_id, text) on public.questions to authenticated;
grant update (answer) on public.questions to authenticated;

create policy "Questions on visible projects are public" on public.questions
  for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id));
create policy "Signed-in users ask on public projects" on public.questions
  for insert to authenticated
  with check (
    asker_id = (select auth.uid())
    and exists (select 1 from public.projects p where p.id = project_id and p.status in ('live', 'frozen'))
  );
create policy "Creators answer questions on their projects" on public.questions
  for update to authenticated
  using (exists (select 1 from public.projects p
                 where p.id = project_id and p.creator_id = (select auth.uid())))
  with check (exists (select 1 from public.projects p
                      where p.id = project_id and p.creator_id = (select auth.uid())));

-- ---------- updates ----------
grant select on public.updates to anon, authenticated;
grant insert (project_id, author_id, title, body) on public.updates to authenticated;

create policy "Updates on visible projects are public" on public.updates
  for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id));
create policy "Creators post updates on their projects" on public.updates
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.projects p
                where p.id = project_id and p.creator_id = (select auth.uid()))
  );

-- ---------- endorsers, endorsements, matching pools, compute partners: public read, admin write ----------
grant select on public.endorsers, public.endorsements, public.matching_pools, public.compute_partners
  to anon, authenticated;
grant insert, update, delete on public.endorsers, public.endorsements, public.matching_pools,
  public.compute_partners to authenticated;

create policy "Endorsers are public" on public.endorsers
  for select to anon, authenticated using (true);
create policy "Admins manage endorsers" on public.endorsers
  for all to authenticated using ((select app.is_admin())) with check ((select app.is_admin()));

create policy "Endorsements on visible projects are public" on public.endorsements
  for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id));
create policy "Admins manage endorsements" on public.endorsements
  for all to authenticated using ((select app.is_admin())) with check ((select app.is_admin()));

create policy "Matching pools are public" on public.matching_pools
  for select to anon, authenticated using (true);
create policy "Admins manage matching pools" on public.matching_pools
  for all to authenticated using ((select app.is_admin())) with check ((select app.is_admin()));

create policy "Compute partners are public" on public.compute_partners
  for select to anon, authenticated using (true);
create policy "Admins manage compute partners" on public.compute_partners
  for all to authenticated using ((select app.is_admin())) with check ((select app.is_admin()));

-- ---------- compute requests ----------
grant select on public.compute_requests to authenticated;
grant insert (requester_id, title, gpu_type, gpu_hours, duration_days, purpose)
  on public.compute_requests to authenticated;
grant update (status, partner_id) on public.compute_requests to authenticated;

create policy "Requesters and admins read compute requests" on public.compute_requests
  for select to authenticated
  using (requester_id = (select auth.uid()) or (select app.is_admin()));
create policy "Users submit their own compute requests" on public.compute_requests
  for insert to authenticated with check (requester_id = (select auth.uid()));
create policy "Admins update compute requests" on public.compute_requests
  for update to authenticated using ((select app.is_admin())) with check ((select app.is_admin()));

-- ---------- reports ----------
grant select on public.reports to authenticated;
grant insert (project_id, reporter_id, reason, details) on public.reports to authenticated;
grant update (status) on public.reports to authenticated;

create policy "Reporters and admins read reports" on public.reports
  for select to authenticated
  using (reporter_id = (select auth.uid()) or (select app.is_admin()));
create policy "Signed-in users report visible projects" on public.reports
  for insert to authenticated
  with check (reporter_id = (select auth.uid())
              and exists (select 1 from public.projects p where p.id = project_id));
create policy "Admins resolve reports" on public.reports
  for update to authenticated using ((select app.is_admin())) with check ((select app.is_admin()));

-- ---------- notifications: own only; created by triggers/functions ----------
grant select on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;

create policy "Users read their notifications" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users mark their notifications read" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- per-user state ----------
grant select, insert, delete on public.saved_projects to authenticated;
create policy "Users manage their saved projects" on public.saved_projects
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.projects p where p.id = project_id));

grant select, insert, update, delete on public.project_drafts to authenticated;
create policy "Users manage their draft" on public.project_drafts
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select on public.user_prefs to authenticated;
grant insert (user_id, onboarded, causes, dark_mode, reduced_motion, notification_prefs, linked_accounts),
      update (onboarded, causes, dark_mode, reduced_motion, notification_prefs, linked_accounts)
  on public.user_prefs to authenticated;
create policy "Users manage their prefs" on public.user_prefs
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- fee_config: public read (shown at checkout), admin write ----------
grant select on public.fee_config to anon, authenticated;
grant insert (key, country, pct, fixed, updated_by), update (pct, fixed, updated_by)
  on public.fee_config to authenticated;

create policy "Fees are public" on public.fee_config
  for select to anon, authenticated using (true);
create policy "Admins insert fees" on public.fee_config
  for insert to authenticated with check ((select app.is_admin()));
create policy "Admins update fees" on public.fee_config
  for update to authenticated using ((select app.is_admin())) with check ((select app.is_admin()));

-- ---------- ledger: read-only for the people it concerns ----------
grant select on public.ledger_entries to authenticated;

create policy "Users, project creators and admins read ledger rows" on public.ledger_entries
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.projects p
               where p.id = project_id and p.creator_id = (select auth.uid()))
    or (select app.is_admin())
  );
