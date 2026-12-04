-- What someone came for, chosen on the front page: backing projects, getting funding, or both.
-- Only used to shape menus and the home screen; it never limits what anyone can do.
alter table public.user_prefs
  add column role text check (role is null or role in ('backer', 'creator', 'both'));

grant insert (role), update (role) on public.user_prefs to authenticated;

-- Usernames: email name + a short suffix. Previously two people with the same email name could
-- (rarely) get the same suffix and the second sign-up failed. Now we pick a free one.
create or replace function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_base text := left(lower(regexp_replace(split_part(coalesce(new.email, ''), '@', 1), '[^a-zA-Z0-9_]', '', 'g')), 21);
  v_hex text := replace(new.id::text, '-', '');
  v_handle text;
  i int := 0;
begin
  if char_length(v_base) < 2 then v_base := 'member'; end if;
  v_handle := v_base || '_' || substr(v_hex, 1, 6);
  while exists (select 1 from public.profiles p where p.handle = v_handle) loop
    i := i + 1;
    v_handle := v_base || '_' || substr(md5(v_hex || i::text), 1, 8);
  end loop;
  insert into public.profiles (id, name, handle, avatar_url)
  values (
    new.id,
    left(coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'New member'), 80),
    v_handle,
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  );
  insert into public.user_prefs (user_id) values (new.id);
  return new;
end
$$;
