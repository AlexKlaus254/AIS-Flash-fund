-- Funding limits, pledge state machine, ledger, settlement and RLS.
-- Runs in a transaction and rolls back: safe against the dev project.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.login(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_service() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"service_role"}', true);
$$;
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true);
$$;
grant execute on function pg_temp.login(uuid), pg_temp.as_service(), pg_temp.as_anon() to public;

-- ---------- Users ----------
insert into auth.users (id, email, phone, phone_confirmed_at) values
  ('c0000000-0000-4000-8000-000000000001', 'creator@test.local', null, null),
  ('d0000000-0000-4000-8000-000000000001', 'donor1@test.local', '15550000001', now()),
  ('d0000000-0000-4000-8000-000000000002', 'donor2@test.local', null, null),
  ('a0000000-0000-4000-8000-000000000001', 'admin@test.local', null, null);
update public.profiles set is_admin = true where id = 'a0000000-0000-4000-8000-000000000001';

select ok(exists (select 1 from public.profiles where id = 'c0000000-0000-4000-8000-000000000001'),
  'sign-up creates a profile');
select ok(exists (select 1 from public.user_prefs where user_id = 'c0000000-0000-4000-8000-000000000001'),
  'sign-up creates prefs');
select is((select count(*) from public.fee_config), 5::bigint, 'default fees are seeded');

-- pgTAP keeps results in temp tables (created by the assertions above); let the API roles
-- write to them when we switch roles below.
do $$
declare s text := pg_my_temp_schema()::regnamespace::text;
begin
  execute format('grant usage on schema %I to public', s);
  execute format('grant all on all tables in schema %I to public', s);
  execute format('grant all on all sequences in schema %I to public', s);
end
$$;

-- ---------- Project limits ----------
select throws_ok($$
  insert into public.projects (creator_id, title, cause_area, type, target, duration_days, budget_items)
  values ('c0000000-0000-4000-8000-000000000001', 'x', 'evals', 'research', 10000.01, 30, '[{"amount":10000.01}]')
$$, '23514', null, 'budget above $10,000 is rejected');
select throws_ok($$
  insert into public.projects (creator_id, title, cause_area, type, target, duration_days, budget_items)
  values ('c0000000-0000-4000-8000-000000000001', 'x', 'evals', 'research', 49, 30, '[{"amount":49}]')
$$, '23514', null, 'budget below $50 is rejected');
select throws_ok($$
  insert into public.projects (creator_id, title, cause_area, type, target, duration_days, budget_items)
  values ('c0000000-0000-4000-8000-000000000001', 'x', 'evals', 'research', 1000, 30, '[{"amount":500}]')
$$, '23514', null, 'budget items must sum to the target');
select throws_ok($$
  insert into public.projects (creator_id, title, cause_area, type, target, duration_days, budget_items)
  values ('c0000000-0000-4000-8000-000000000001', 'x', 'evals', 'research', 1000, 61, '[{"amount":1000}]')
$$, '23514', null, 'deadline over 60 days is rejected');
select throws_ok($$
  insert into public.projects (creator_id, title, cause_area, type, target, duration_days, budget_items)
  values ('c0000000-0000-4000-8000-000000000001', 'x', 'evals', 'research', 1000, 6, '[{"amount":1000}]')
$$, '23514', null, 'deadline under 7 days is rejected');

-- Creator submits a project through RLS.
select pg_temp.login('c0000000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$
  insert into public.projects (id, creator_id, title, cause_area, type, target, duration_days, budget_items, status)
  values ('10000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'P1',
          'evals', 'research', 1000, 30, '[{"amount":600},{"amount":400}]', 'in_review')
$$, 'creator submits a valid project for review');
select throws_ok($$
  insert into public.projects (creator_id, title, cause_area, type, target, duration_days, budget_items, status)
  values ('c0000000-0000-4000-8000-000000000001', 'P', 'evals', 'research', 1000, 30, '[{"amount":1000}]', 'live')
$$, 'P0001', 'project_must_start_in_review', 'creators cannot publish directly');
select throws_ok($$
  insert into public.projects (creator_id, title, cause_area, type, target, duration_days, budget_items)
  values ('d0000000-0000-4000-8000-000000000001', 'P', 'evals', 'research', 1000, 30, '[{"amount":1000}]')
$$, '42501', null, 'users cannot create projects for someone else');
reset role;

select pg_temp.as_anon();
set local role anon;
select is((select count(*) from public.projects where id = '10000000-0000-4000-8000-000000000001'),
  0::bigint, 'projects in review are hidden from the public');
reset role;

-- ---------- Review ----------
select pg_temp.login('d0000000-0000-4000-8000-000000000001');
set local role authenticated;
select throws_ok($$ select public.review_project('10000000-0000-4000-8000-000000000001', 'approve') $$,
  '42501', null, 'non-admins cannot approve');
reset role;

select pg_temp.login('a0000000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ select public.review_project('10000000-0000-4000-8000-000000000001', 'approve') $$,
  'admin approves');
reset role;

select ok((select approved_at is not null and deadline = approved_at + interval '30 days'
                  and report_deadline = deadline + interval '60 days'
           from public.projects where id = '10000000-0000-4000-8000-000000000001'),
  'approval starts the 30-day window from approved_at');
select throws_ok($$ update public.projects set target = 2000 where id = '10000000-0000-4000-8000-000000000001' $$,
  'P0001', 'funding_terms_locked', 'funding terms are locked after approval');

select pg_temp.as_anon();
set local role anon;
select is((select count(*) from public.projects where id = '10000000-0000-4000-8000-000000000001'),
  1::bigint, 'live projects are public');
reset role;

-- ---------- Pledges ----------
select pg_temp.login('d0000000-0000-4000-8000-000000000001');
set local role authenticated;
select throws_ok($$
  insert into public.pledges (project_id, donor_id, amount, fee, charge, method, region)
  values ('10000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 20, 0, 20, 'card', 'GB')
$$, '42501', null, 'clients cannot insert pledges directly');
reset role;

select pg_temp.as_service();
set local role service_role;
select throws_ok($$
  insert into public.pledges (project_id, donor_id, amount, fee, charge, method, region)
  values ('10000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', 20, 0, 20, 'card', 'GB')
$$, 'P0001', 'phone_not_verified', 'pledging requires a verified phone');
select throws_ok($$
  insert into public.pledges (project_id, donor_id, amount, fee, charge, method, region)
  values ('10000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 9.99, 0, 9.99, 'card', 'GB')
$$, 'P0001', 'below_min', 'minimum pledge is $10');
select throws_ok($$
  insert into public.pledges (project_id, donor_id, amount, fee, charge, method, region)
  values ('10000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 10, 0, 11, 'card', 'GB')
$$, '23514', null, 'charge must equal amount + fee');
select lives_ok($$
  insert into public.pledges (id, project_id, donor_id, amount, fee, charge, method, region)
  values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
          'd0000000-0000-4000-8000-000000000001', 150, 4.95, 154.95, 'card', 'GB')
$$, 'pledge within the cap succeeds');
select throws_ok($$
  insert into public.pledges (project_id, donor_id, amount, fee, charge, method, region)
  values ('10000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 60, 0, 60, 'card', 'GB')
$$, 'P0001', 'above_cap', 'per-donor cap (budget / 5) counts existing pledges');
select lives_ok($$
  insert into public.pledges (id, project_id, donor_id, amount, fee, charge, method, region)
  values ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
          'd0000000-0000-4000-8000-000000000001', 50, 0.75, 50.75, 'mpesa', 'KE')
$$, 'pledging up to exactly the cap succeeds');
select throws_ok($$
  update public.pledges set region = 'GB' where id = '20000000-0000-4000-8000-000000000002'
$$, 'P0001', 'pledge_immutable', 'region cannot change after pledging');
reset role;

select is((select count(*) from public.ledger_entries
           where user_id = 'd0000000-0000-4000-8000-000000000001' and kind = 'pledge_created'),
  2::bigint, 'each pledge writes a ledger row');
select throws_ok($$ update public.ledger_entries set amount = 0 $$,
  'P0001', 'ledger_entries is append-only', 'ledger rows cannot be updated');
select throws_ok($$ delete from public.ledger_entries $$,
  'P0001', 'ledger_entries is append-only', 'ledger rows cannot be deleted');

-- State machine
select throws_ok($$ update public.pledges set amount = 60 where id = '20000000-0000-4000-8000-000000000002' $$,
  'P0001', 'amount_locked', 'pledges can only be reduced');
select lives_ok($$ update public.pledges set amount = 20, fee = 0.31, charge = 20.31
                   where id = '20000000-0000-4000-8000-000000000002' $$, 'pending pledges can be reduced');
select is((select count(*) from public.ledger_entries
           where pledge_id = '20000000-0000-4000-8000-000000000002' and kind = 'pledge_reduced'),
  1::bigint, 'reductions are logged');
select throws_ok($$ update public.pledges set amount = 5, fee = 0, charge = 5
                    where id = '20000000-0000-4000-8000-000000000002' $$,
  '23514', null, 'reductions cannot go below the $10 minimum');
select lives_ok($$ update public.pledges set status = 'cancelled' where id = '20000000-0000-4000-8000-000000000001' $$,
  'pending -> cancelled');
select throws_ok($$ update public.pledges set status = 'pending' where id = '20000000-0000-4000-8000-000000000001' $$,
  'P0001', 'invalid_status_transition: cancelled -> pending', 'cancelled pledges stay cancelled');
select is((select count(*) from public.ledger_entries
           where pledge_id = '20000000-0000-4000-8000-000000000001' and kind = 'pledge_cancelled'),
  1::bigint, 'cancellations are logged');

-- ---------- Pledge visibility ----------
select pg_temp.login('d0000000-0000-4000-8000-000000000001');
set local role authenticated;
select is((select count(*) from public.pledges), 2::bigint, 'donors see their own pledges');
reset role;

select pg_temp.login('d0000000-0000-4000-8000-000000000002');
set local role authenticated;
select is((select count(*) from public.pledges), 0::bigint, 'donors cannot see other donors'' pledges');
reset role;

select pg_temp.login('c0000000-0000-4000-8000-000000000001');
set local role authenticated;
select is((select count(*) from public.pledges), 2::bigint, 'creators see pledges on their projects');
reset role;

select pg_temp.as_anon();
set local role anon;
select is((select count(*) from public.project_pledge_facts(array['10000000-0000-4000-8000-000000000001'::uuid])),
  2::bigint, 'public pledge facts are available for live projects');
select is((select count(distinct donor_key) from public.project_pledge_facts(array['10000000-0000-4000-8000-000000000001'::uuid])),
  1::bigint, 'pledge facts count distinct donors');
select ok((select bool_and(donor_key !~ '[0-9a-f]{8}-') from public.project_pledge_facts(array['10000000-0000-4000-8000-000000000001'::uuid])),
  'pledge facts do not reveal donor ids');
select throws_ok($$ select * from public.ledger_entries $$, '42501', null, 'anon cannot read the ledger');
reset role;

-- ---------- Profiles ----------
select pg_temp.login('d0000000-0000-4000-8000-000000000001');
set local role authenticated;
select throws_ok($$ update public.profiles set is_admin = true where id = 'd0000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'users cannot make themselves admin');
select throws_ok($$ update public.profiles set reputation = 100 where id = 'd0000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'users cannot set their own reputation');
select lives_ok($$ update public.profiles set bio = 'hi', country = 'GB' where id = 'd0000000-0000-4000-8000-000000000001' $$,
  'users edit their own profile');
update public.profiles set bio = 'hacked' where id = 'c0000000-0000-4000-8000-000000000001';
select throws_ok($$ update public.profiles set state = 'CA' where id = 'd0000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'state is only allowed for US');
reset role;
select isnt((select bio from public.profiles where id = 'c0000000-0000-4000-8000-000000000001'),
  'hacked', 'users cannot edit other profiles');

-- ---------- Freeze, admin cancel ----------
select pg_temp.login('a0000000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ select public.set_project_frozen('10000000-0000-4000-8000-000000000001', true) $$, 'admin freezes');
reset role;

select pg_temp.as_service();
set local role service_role;
select throws_ok($$
  insert into public.pledges (project_id, donor_id, amount, fee, charge, method, region)
  values ('10000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 10, 0, 10, 'card', 'GB')
$$, 'P0001', 'project_frozen', 'frozen projects take no pledges');
reset role;

select pg_temp.login('a0000000-0000-4000-8000-000000000001');
set local role authenticated;
select is(public.admin_cancel_all_pledges('10000000-0000-4000-8000-000000000001', 'test'), 1,
  'admin cancels all open pledges');
reset role;
select is((select source from public.ledger_entries
           where pledge_id = '20000000-0000-4000-8000-000000000002' and kind = 'pledge_cancelled'),
  'admin', 'admin cancellations are logged as admin');

-- ---------- Deadline settlement (seeded past-deadline projects) ----------
set local app.seeding = 'on';
insert into auth.users (id, email, phone, phone_confirmed_at) values
  ('d0000000-0000-4000-8000-000000000003', 'donor3@test.local', '15550000003', now());
insert into public.projects (id, creator_id, title, cause_area, type, target, duration_days, budget_items, status, approved_at)
values
  ('10000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'Expired',
   'evals', 'research', 100, 30, '[{"amount":100}]', 'live', now() - interval '31 days'),
  ('10000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', 'Frozen expired',
   'evals', 'research', 100, 30, '[{"amount":100}]', 'frozen', now() - interval '31 days');
insert into public.pledges (project_id, donor_id, amount, fee, charge, method, region, created_at) values
  ('10000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000003', 20, 0, 20, 'card', 'GB', now() - interval '20 days'),
  ('10000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000003', 20, 0, 20, 'card', 'GB', now() - interval '20 days');
set local app.seeding = '';

select is(app.settle_expired_projects(), 1, 'hourly job cancels the expired, non-qualifying live project');
select is((select status::text from public.pledges where project_id = '10000000-0000-4000-8000-000000000002'),
  'cancelled', 'its pledges are cancelled');
select is((select status::text from public.pledges where project_id = '10000000-0000-4000-8000-000000000003'),
  'pending', 'frozen projects keep pledges pending for an admin');
select ok(exists (select 1 from public.notifications
                  where user_id = 'd0000000-0000-4000-8000-000000000003' and type = 'project_not_funded'),
  'donors are notified that they were not charged');

select pg_temp.login('a0000000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ select public.set_project_frozen('10000000-0000-4000-8000-000000000003', false) $$,
  'admin unfreezes after the deadline');
reset role;
select is((select status::text from public.pledges where project_id = '10000000-0000-4000-8000-000000000003'),
  'cancelled', 'unfreezing after the deadline settles immediately');

-- ---------- Matching pool bookkeeping ----------
set local app.seeding = 'on';
insert into public.matching_pools (id, name, ratio, cap_per_pledge, total, remaining)
values ('30000000-0000-4000-8000-000000000001', 'Pool', 1, 50, 100, 30);
insert into public.projects (id, creator_id, title, cause_area, type, target, duration_days, budget_items, status, approved_at, matching_pool_id)
values ('10000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000001', 'Matched',
        'evals', 'research', 1000, 30, '[{"amount":1000}]', 'live', now(), '30000000-0000-4000-8000-000000000001');
set local app.seeding = '';

select pg_temp.as_service();
set local role service_role;
select throws_ok($$
  insert into public.pledges (project_id, donor_id, amount, fee, charge, method, region, matched_amount, matching_pool_id)
  values ('10000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000001', 40, 0, 40, 'card', 'GB', 40, '30000000-0000-4000-8000-000000000001')
$$, 'P0001', 'match_unavailable', 'matches cannot exceed what is left in the pool');
select lives_ok($$
  insert into public.pledges (id, project_id, donor_id, amount, fee, charge, method, region, matched_amount, matching_pool_id)
  values ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000001', 40, 0, 40, 'card', 'GB', 30, '30000000-0000-4000-8000-000000000001')
$$, 'a match within the pool succeeds');
reset role;
select is((select remaining from public.matching_pools where id = '30000000-0000-4000-8000-000000000001'),
  0.00::numeric, 'the match is taken from the pool');
update public.pledges set status = 'cancelled' where id = '20000000-0000-4000-8000-000000000004';
select is((select remaining from public.matching_pools where id = '30000000-0000-4000-8000-000000000001'),
  30.00::numeric, 'cancelling returns the match to the pool');

select * from finish();
rollback;
