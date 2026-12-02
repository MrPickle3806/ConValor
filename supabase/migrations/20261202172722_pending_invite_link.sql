create function public.find_pending_member_invite(p_admin_id uuid, p_email text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select from public.profiles where id = p_admin_id and role = 'admin' and active) then
    raise exception using errcode = '42501', message = 'Apenas administradores podem convidar pessoas.';
  end if;

  return (
    select jsonb_build_object('id', p.id, 'role', p.role)
    from auth.users u
    join public.profiles p using (id)
    where lower(u.email) = lower(btrim(p_email))
      and u.invited_at is not null
      and u.email_confirmed_at is null
      and u.last_sign_in_at is null
      and p.active
  );
end
$$;

revoke execute on function public.find_pending_member_invite(uuid, text) from public, anon, authenticated;
grant execute on function public.find_pending_member_invite(uuid, text) to service_role;
