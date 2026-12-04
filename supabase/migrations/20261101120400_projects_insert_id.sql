-- Let clients choose the project id on insert (lets the service return it without a follow-up read).
grant insert (id) on public.projects to authenticated;
