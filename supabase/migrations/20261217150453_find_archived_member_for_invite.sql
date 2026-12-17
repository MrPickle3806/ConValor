-- Only the invite service can identify a login left behind by a prior archive.
-- Never select a merely disabled profile, a password reset, or an active invite.
create function convalor_private.find_archived_member_for_invite(p_admin_id uuid, p_email text)
returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select from public.profiles where id = p_admin_id and active and role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Apenas administradores podem convidar pessoas.';
  end if;

  return (
    select u.id
    from auth.users u join public.profiles p on p.id = u.id
    where lower(u.email) = lower(btrim(p_email))
      and u.deleted_at is null and not u.is_sso_user
      and p.archived_at is not null and not p.active and not p.password_reset_pending
      and p.id <> p_admin_id
  );
end
$$;

create function public.find_archived_member_for_invite(p_admin_id uuid, p_email text)
returns uuid
language sql stable security invoker set search_path = '' as $$
  select convalor_private.find_archived_member_for_invite(p_admin_id, p_email)
$$;

revoke execute on function public.find_archived_member_for_invite(uuid, text),
  convalor_private.find_archived_member_for_invite(uuid, text) from public, anon, authenticated;
grant execute on function public.find_archived_member_for_invite(uuid, text),
  convalor_private.find_archived_member_for_invite(uuid, text) to service_role;
