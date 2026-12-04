-- Private messages between a backer (or would-be backer) and a project's creator,
-- before or after pledging. One conversation per person per project.
-- Only the two people in a conversation can read it.

alter type public.notification_type add value if not exists 'new_message';

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  -- The person who started the conversation (not the creator).
  member_id uuid not null references public.profiles (id) on delete cascade,
  creator_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  member_read_at timestamptz not null default now(),
  creator_read_at timestamptz not null default '-infinity',
  constraint one_conversation_per_member unique (project_id, member_id),
  constraint not_with_yourself check (member_id <> creator_id)
);

create index conversations_member_idx on public.conversations (member_id, last_message_at desc);
create index conversations_creator_idx on public.conversations (creator_id, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index messages_conversation_idx on public.messages (conversation_id, created_at);

-- ---------- Helpers ----------
create function app.is_conversation_member(p_conversation uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation and (select auth.uid()) in (c.member_id, c.creator_id)
  )
$$;

-- ---------- Starting a conversation ----------
-- Open to any signed-in user on an approved, non-demo project they didn't create.
create function public.start_conversation(p_project_id uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_project public.projects%rowtype;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  select * into v_project from public.projects where id = p_project_id;
  if not found or v_project.approved_at is null or v_project.status = 'rejected' then
    raise exception 'not_found';
  end if;
  if v_project.is_demo then
    raise exception 'demo_project';
  end if;
  if v_project.creator_id = v_uid then
    raise exception 'own_project';
  end if;
  insert into public.conversations (project_id, member_id, creator_id)
  values (p_project_id, v_uid, v_project.creator_id)
  on conflict (project_id, member_id) do nothing;
  select id into v_id from public.conversations
  where project_id = p_project_id and member_id = v_uid;
  return v_id;
end
$$;

revoke execute on function public.start_conversation(uuid) from public, anon;
grant execute on function public.start_conversation(uuid) to authenticated;

-- ---------- Marking a conversation read ----------
create function public.mark_conversation_read(p_conversation uuid) returns void
language sql security definer set search_path = ''
as $$
  update public.conversations c
  set member_read_at = case when c.member_id = auth.uid() then now() else c.member_read_at end,
      creator_read_at = case when c.creator_id = auth.uid() then now() else c.creator_read_at end
  where c.id = p_conversation and auth.uid() in (c.member_id, c.creator_id)
$$;

revoke execute on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- ---------- Messages: server-set time, rate limit, conversation bookkeeping, notifications ----------
create function app.tg_messages_before() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.created_at := now();
  new.body := btrim(new.body);
  if (select count(*) from public.messages m
      where m.sender_id = new.sender_id and m.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'rate_limited';
  end if;
  return new;
end
$$;

create function app.tg_messages_after() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_conv public.conversations%rowtype;
  v_recipient uuid;
  v_sender text;
  v_title text;
begin
  update public.conversations c
  set last_message_at = new.created_at,
      member_read_at = case when c.member_id = new.sender_id then new.created_at else c.member_read_at end,
      creator_read_at = case when c.creator_id = new.sender_id then new.created_at else c.creator_read_at end
  where c.id = new.conversation_id
  returning * into v_conv;

  v_recipient := case when v_conv.member_id = new.sender_id then v_conv.creator_id else v_conv.member_id end;
  -- One unread "new message" notification per project is enough; don't spam.
  if app.wants_notification(v_recipient, 'new_message')
     and not exists (
       select 1 from public.notifications n
       where n.user_id = v_recipient and n.type = 'new_message'
         and n.project_id = v_conv.project_id and not n.read
     ) then
    select pr.name into v_sender from public.profiles pr where pr.id = new.sender_id;
    select p.title into v_title from public.projects p where p.id = v_conv.project_id;
    insert into public.notifications (user_id, type, title, body, project_id)
    values (v_recipient, 'new_message', 'New message about ' || coalesce(v_title, 'a project'),
            coalesce(nullif(v_sender, ''), 'Someone') || ': ' || left(new.body, 140), v_conv.project_id);
  end if;
  return null;
end
$$;

revoke execute on function app.is_conversation_member(uuid) from public;
grant execute on function app.is_conversation_member(uuid) to authenticated;
revoke execute on function app.tg_messages_before() from public;
revoke execute on function app.tg_messages_after() from public;

create trigger messages_before before insert on public.messages
  for each row execute function app.tg_messages_before();
create trigger messages_after after insert on public.messages
  for each row execute function app.tg_messages_after();

-- ---------- Row-level security: participants only (admins too can't read private chats) ----------
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
revoke all on table public.conversations, public.messages from anon, authenticated;

grant select on public.conversations to authenticated;
create policy "Participants read their conversations" on public.conversations
  for select to authenticated
  using ((select auth.uid()) in (member_id, creator_id));

grant select on public.messages to authenticated;
grant insert (conversation_id, sender_id, body) on public.messages to authenticated;
create policy "Participants read messages" on public.messages
  for select to authenticated
  using (app.is_conversation_member(conversation_id));
create policy "Participants send messages as themselves" on public.messages
  for insert to authenticated
  with check (sender_id = (select auth.uid()) and app.is_conversation_member(conversation_id));

-- ---------- Live updates (Supabase Realtime), if the publication exists ----------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end
$$;
