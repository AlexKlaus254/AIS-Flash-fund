-- Project covers are either one of the built-in images ("preset:<cause>") or an image the
-- creator uploaded to our own "covers" storage bucket ("upload:<their user id>/<file>").
-- Outside image links aren't allowed: they could track visitors or be swapped after review.

create function app.valid_cover(p_cover text, p_creator uuid) returns boolean
language sql immutable parallel safe set search_path = ''
as $$
  select p_cover = ''
      or p_cover ~ '^preset:[a-z-]{2,40}$'
      or (
        p_cover ~ '^upload:[0-9a-f-]{36}/[A-Za-z0-9_-]{1,80}\.(jpg|jpeg|png|webp)$'
        and split_part(substr(p_cover, 8), '/', 1) = p_creator::text
      )
$$;

-- Older rows that used an outside link fall back to their cause's built-in image.
update public.projects
set cover_image = 'preset:' || cause_area::text
where not app.valid_cover(cover_image, creator_id);

alter table public.projects
  add constraint cover_is_preset_or_own_upload check (app.valid_cover(cover_image, creator_id));
