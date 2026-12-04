-- 1. Verified accounts come from real sign-ins (auth.identities), never from what users type.
-- 2. Profile links must be plain https URLs (they're rendered as public links).
-- 3. Users can add their own interests besides the fixed cause areas.

-- ---------- 1. Verified accounts ----------
alter table public.profiles
  add column verified_accounts jsonb not null default '{}'
  check (jsonb_typeof(verified_accounts) = 'object');

-- Public summary of providers the user has actually signed in with.
-- GitHub stores the username (public anyway); other providers store "" (presence = verified),
-- so no email addresses are exposed.
create function app.sync_verified_accounts(p_user uuid) returns void
language sql security definer set search_path = ''
as $$
  update public.profiles p
  set verified_accounts = coalesce((
    select jsonb_object_agg(
      i.provider,
      case when i.provider = 'github'
           then coalesce(i.identity_data ->> 'user_name', i.identity_data ->> 'preferred_username', '')
           else '' end)
    from auth.identities i
    where i.user_id = p_user and i.provider in ('github', 'google', 'linkedin_oidc')
  ), '{}'::jsonb)
  where p.id = p_user
$$;

create function app.tg_identities_sync() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.sync_verified_accounts(coalesce(new.user_id, old.user_id));
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id then
    perform app.sync_verified_accounts(old.user_id);
  end if;
  return null;
end
$$;

revoke execute on function app.sync_verified_accounts(uuid) from public;
revoke execute on function app.tg_identities_sync() from public;

create trigger on_auth_identity_changed
  after insert or update or delete on auth.identities
  for each row execute function app.tg_identities_sync();

-- Backfill everyone who already signed in with GitHub/Google.
select app.sync_verified_accounts(p.id) from public.profiles p;

-- verified_accounts is readable with the rest of the public profile but is NOT in the
-- column-level update grant, so users can't edit it.

-- ---------- 2. Safe profile links ----------
create function app.valid_profile_links(l jsonb) returns boolean
language sql immutable parallel safe set search_path = ''
as $$
  select coalesce(bool_and(
    e.key in ('github', 'linkedin', 'lesswrong', 'alignmentForum', 'scholar')
    and jsonb_typeof(e.value) = 'string'
    and char_length(e.value #>> '{}') <= 300
    and (e.value #>> '{}') ~ '^https://[A-Za-z0-9.-]+(/[^\s<>"''`]*)?$'
  ), true)
  from jsonb_each(l) e
$$;

-- Existing rows are cleaned first, then every future write is checked.
update public.profiles
set links = coalesce((
  select jsonb_object_agg(e.key, e.value)
  from jsonb_each(links) e
  where app.valid_profile_links(jsonb_build_object(e.key, e.value))
), '{}'::jsonb)
where not app.valid_profile_links(links);

alter table public.profiles
  add constraint profile_links_are_https check (app.valid_profile_links(links));

-- ---------- 3. Custom interests ----------
create function app.valid_interests(a text[]) returns boolean
language sql immutable parallel safe set search_path = ''
as $$
  select cardinality(a) <= 20
     and not exists (select 1 from unnest(a) x where char_length(btrim(x)) not between 2 and 40)
$$;

alter table public.user_prefs
  add column interests text[] not null default '{}'
  constraint interests_valid check (app.valid_interests(interests));

grant insert (interests), update (interests) on public.user_prefs to authenticated;
