-- Keep the existing RPC and its version check for administrators and managers.
create or replace function convalor_private.save_profile_birthday(
  p_user_id uuid, p_birthday_day integer, p_birthday_month integer, p_expected_updated_at timestamptz
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  saved_at timestamptz;
  actor_role text := convalor_private.actor_role();
begin
  if actor_role is null or (p_user_id is distinct from auth.uid() and actor_role not in ('admin', 'manager')) then
    raise exception using errcode = '42501', message = 'Sem acesso para editar este aniversário.';
  end if;

  update public.profiles
    set birthday_day = p_birthday_day, birthday_month = p_birthday_month
    where id = p_user_id and active and updated_at = p_expected_updated_at
    returning updated_at into saved_at;
  return saved_at;
end
$$;

-- The insert and delete policies already use this predicate. The delete
-- policy additionally prevents deleting an image referenced by a profile.
create or replace function convalor_private.can_manage_profile_photo(object_name text) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (
    select from public.profiles p
    where (convalor_private.actor_role() = 'admin' or (p.id = auth.uid() and p.active))
      and object_name ~ ('^' || p.id::text || '/[A-Za-z0-9][A-Za-z0-9_-]{0,79}[.](jpg|jpeg|png|webp)$')
  )
$$;

-- Storage needs SELECT as well as DELETE to clean up an unlinked upload.
alter policy profile_photos_read on storage.objects to authenticated
  using (bucket_id = 'profile-photos' and (
    (select convalor_private.actor_role()) = 'admin'
    or exists (select from public.profiles where active and photo_path = name)
    or convalor_private.can_manage_profile_photo(name)
  ));

-- No target user or other profile fields can be supplied by the caller.
create function convalor_private.save_own_profile_photo(
  p_photo_path text, p_expected_updated_at timestamptz
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  saved_at timestamptz;
begin
  if actor is null or convalor_private.actor_role() is null then
    raise exception using errcode = '42501', message = 'Entre com uma conta ativa para alterar a foto.';
  end if;
  if p_photo_path is not null then
    if p_photo_path !~ ('^' || actor::text || '/[A-Za-z0-9][A-Za-z0-9_-]{0,79}[.](jpg|jpeg|png|webp)$') then
      raise exception using errcode = '42501', message = 'Escolha uma foto do seu perfil.';
    end if;
    if not exists (
      select from storage.objects where bucket_id = 'profile-photos' and name = p_photo_path
        and metadata ->> 'mimetype' in ('image/jpeg', 'image/png', 'image/webp')
        and (metadata ->> 'size')::bigint between 1 and 3145728
    ) then
      raise exception using errcode = '22023', message = 'Envie uma foto JPEG, PNG ou WebP de até 3 MB.';
    end if;
  end if;

  update public.profiles set photo_path = p_photo_path
    where id = actor and active and updated_at = p_expected_updated_at
    returning updated_at into saved_at;
  return saved_at;
end
$$;

create function public.save_own_profile_photo(p_photo_path text, p_expected_updated_at timestamptz)
returns timestamptz language sql security invoker set search_path = '' as $$
  select convalor_private.save_own_profile_photo(p_photo_path, p_expected_updated_at)
$$;

revoke execute on function convalor_private.save_own_profile_photo(text, timestamptz),
  public.save_own_profile_photo(text, timestamptz) from public, anon, authenticated;
grant execute on function convalor_private.save_own_profile_photo(text, timestamptz),
  public.save_own_profile_photo(text, timestamptz) to authenticated;
