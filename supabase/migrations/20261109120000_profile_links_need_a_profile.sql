-- A profile link must point to an actual profile page, not just a site's home page
-- (e.g. "https://github.com/someone", not "https://github.com/"). Placeholder links from the
-- sample data are removed so "About the creator" only shows links people really added.

create or replace function app.valid_profile_links(l jsonb) returns boolean
language sql immutable parallel safe set search_path = ''
as $$
  select coalesce(bool_and(
    e.key in ('github', 'linkedin', 'lesswrong', 'alignmentForum', 'scholar')
    and jsonb_typeof(e.value) = 'string'
    and char_length(e.value #>> '{}') <= 300
    -- https, a host, then a path or query with at least one real character after the "/"
    and (e.value #>> '{}') ~ '^https://[A-Za-z0-9.-]+/[^\s<>"''`/?#][^\s<>"''`]*$|^https://[A-Za-z0-9.-]+/?\?[^\s<>"''`]+$'
  ), true)
  from jsonb_each(l) e
$$;

-- The check constraint uses the function, so drop it while cleaning, then put it back.
alter table public.profiles drop constraint profile_links_are_https;

update public.profiles
set links = coalesce((
  select jsonb_object_agg(e.key, e.value)
  from jsonb_each(links) e
  where app.valid_profile_links(jsonb_build_object(e.key, e.value))
), '{}'::jsonb)
where not app.valid_profile_links(links);

alter table public.profiles
  add constraint profile_links_are_https check (app.valid_profile_links(links));
