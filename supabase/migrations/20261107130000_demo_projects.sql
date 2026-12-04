-- Demo projects: the 20 sample projects stay visible (clearly labelled) so new visitors can see
-- how the site works, but they can never receive pledges or questions.

alter table public.projects add column is_demo boolean not null default false;

-- Mark the seeded sample projects: their fixed seed ids, plus anything created by a seed account.
update public.projects set is_demo = true
where id in (
    '1cef311d-a0db-5977-bac5-1fc3491d444c',
    '1a179ed6-69ed-5ef4-a1c4-2dbfd1865177',
    'f59fea44-7435-503c-bf67-cd46172e6947',
    '43fbb29b-f342-5436-bf30-2e6817b29995',
    '90292588-b375-50f4-b617-9d55e22f4aa3',
    '69c71d2c-eeb8-53ff-b5ed-bc4a6d08367c',
    '00d6b004-d3ce-5cbb-ac91-7c686bfba858',
    '4b448086-4e6c-58ac-a83b-396883ae16bd',
    '2e1e3cc3-85e5-53a3-86ed-09a00bdfbf63',
    'acf43b14-67e8-581a-9c08-d34a7f34472b',
    '9537a6f6-81f9-5c5e-a2cd-ecdee27ce81e',
    'cef1d81a-a4b3-5276-bc8d-dd0e793ee39f',
    '2b34f1c2-7bce-5a6d-a81b-8c2b6f18adc9',
    'aed1dec9-d247-58af-bfc5-459fd1414e9a',
    'e66f5ec7-8dbb-5db8-b293-8aa8a527104c',
    '77e1d807-c21d-5065-95fe-9c3c63b857ba',
    '773401e9-d9a5-5f40-af60-7d310246393d',
    'ba75d7f6-4ce7-5785-9005-665b220b8aea',
    '476ca830-ac8c-5e7c-aebf-42524cce8ad8',
    'c1934629-ba48-5c9d-8315-07fe8ca0a7c1'
)
or creator_id in (select u.id from auth.users u where u.email like 'seed+%@example.com');

-- is_demo is not in the client insert grant, so users can't create demo projects or unflag them.

-- Backstop for every pledge write path: no new pledges on demo projects (seeding excepted).
create function app.tg_pledges_demo_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if app.is_seeding() then
    return new;
  end if;
  if exists (select 1 from public.projects p where p.id = new.project_id and p.is_demo) then
    raise exception 'demo_project';
  end if;
  return new;
end
$$;

revoke execute on function app.tg_pledges_demo_guard() from public;

create trigger pledges_demo_guard
  before insert on public.pledges
  for each row execute function app.tg_pledges_demo_guard();

-- Nobody can answer questions on a demo project, so don't accept them.
create policy "No questions on demo projects" on public.questions
  as restrictive for insert to authenticated
  with check (not exists (select 1 from public.projects p where p.id = project_id and p.is_demo));
