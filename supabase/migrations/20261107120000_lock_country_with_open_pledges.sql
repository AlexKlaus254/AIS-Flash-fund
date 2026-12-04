-- Until payments verify a billing country, a pledge's region comes from the donor's profile.
-- Stop donors changing country/state while they have open pledges, so one person can't
-- re-pledge under different countries or hop regions to fake the 5-region rule.

create function app.tg_profiles_region_lock() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if app.is_seeding() then
    return new;
  end if;
  if (new.country is distinct from old.country or new.state is distinct from old.state)
     and exists (
       select 1 from public.pledges pl
       where pl.donor_id = new.id and pl.status in ('pending', 'needs_action')
     ) then
    raise exception 'country_locked';
  end if;
  return new;
end
$$;

revoke execute on function app.tg_profiles_region_lock() from public;

create trigger profiles_region_lock
  before update of country, state on public.profiles
  for each row execute function app.tg_profiles_region_lock();
