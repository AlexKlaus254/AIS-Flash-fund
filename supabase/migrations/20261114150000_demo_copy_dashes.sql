-- Tidy the wording of the sample (is_demo) projects: no long dashes in text people read.
-- Only touches demo projects and their Q&A, updates and endorsements. Seeding mode keeps the
-- original timestamps (otherwise editing an answer would reset answered_at).
select set_config('app.seeding', 'on', true);

create function pg_temp.undash(s text) returns text language sql immutable as $$
  select replace(replace(replace(s,
    'Everything — code, notebooks, and a write-up — will be public.',
    'The code, notebooks and write-up will all be public.'),
    'Yes — MIT licensed, repo goes public at launch.',
    'Yes, MIT licensed. The repo goes public at launch.'),
    ' — ', ', ')
$$;

update public.projects
   set title = pg_temp.undash(title), pitch = pg_temp.undash(pitch),
       description = pg_temp.undash(description), goals = pg_temp.undash(goals),
       partial_plan = pg_temp.undash(partial_plan)
 where is_demo and concat(title, pitch, description, goals, partial_plan) like '%—%';

update public.questions q
   set text = pg_temp.undash(q.text), answer = pg_temp.undash(q.answer)
  from public.projects p
 where p.id = q.project_id and p.is_demo and concat(q.text, q.answer) like '%—%';

update public.updates u
   set title = pg_temp.undash(u.title), body = pg_temp.undash(u.body)
  from public.projects p
 where p.id = u.project_id and p.is_demo and concat(u.title, u.body) like '%—%';

update public.endorsements e
   set quote = pg_temp.undash(e.quote)
  from public.projects p
 where p.id = e.project_id and p.is_demo and e.quote like '%—%';

select set_config('app.seeding', '', true);
