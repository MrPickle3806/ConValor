create table convalor_private.pending_member_invites (
  email text primary key,
  token uuid not null unique default gen_random_uuid(),
  requested_by uuid not null references public.profiles on delete cascade,
  display_name text not null,
  role text not null,
  birthday_month integer,
  birthday_day integer,
  expires_at timestamptz not null default (clock_timestamp() + interval '10 minutes')
);

create function public.reserve_member_invite(
  p_admin_id uuid, p_email text, p_display_name text, p_role text,
  p_birthday_month integer, p_birthday_day integer
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  invite_token uuid;
  email_address text := lower(btrim(p_email));
begin
  if not exists (select from public.profiles where id = p_admin_id and role = 'admin' and active) then
    raise exception using errcode = '42501', message = 'Apenas administradores podem convidar pessoas.';
  end if;

  delete from convalor_private.pending_member_invites where expires_at <= clock_timestamp();
  if exists (select from auth.users where lower(email) = email_address) then
    raise exception using errcode = '23505', message = 'Já existe uma conta ou um convite para este e-mail.';
  end if;

  insert into convalor_private.pending_member_invites (
    email, requested_by, display_name, role, birthday_month, birthday_day
  ) values (
    email_address, p_admin_id, btrim(p_display_name), p_role, p_birthday_month, p_birthday_day
  ) on conflict (email) do nothing
  returning token into invite_token;

  if not found then
    raise exception using errcode = '23505', message = 'Já existe um convite em andamento para este e-mail.';
  end if;
  return invite_token;
end
$$;

create function public.release_member_invite(p_token uuid) returns void
language sql security definer set search_path = '' as $$
  delete from convalor_private.pending_member_invites where token = p_token
$$;

revoke execute on function public.reserve_member_invite(uuid, text, text, text, integer, integer),
  public.release_member_invite(uuid) from public, anon, authenticated;
grant execute on function public.reserve_member_invite(uuid, text, text, text, integer, integer),
  public.release_member_invite(uuid) to service_role;

-- An invitation and its profile are committed in the same Auth transaction.
create function convalor_private.provision_invited_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  invitation convalor_private.pending_member_invites%rowtype;
  invite_token text := new.raw_user_meta_data ->> 'convalor_invite_token';
begin
  if invite_token is null then
    return new;
  end if;

  delete from convalor_private.pending_member_invites
  where email = lower(new.email)
    and token::text = invite_token
    and expires_at > clock_timestamp()
  returning * into invitation;
  if not found then
    raise exception using errcode = '42501', message = 'Convite inválido ou expirado.';
  end if;

  perform 1 from public.profiles where id = invitation.requested_by and role = 'admin' and active for share;
  if not found then
    raise exception using errcode = '42501', message = 'Quem enviou o convite perdeu acesso administrativo.';
  end if;

  insert into public.profiles (id, display_name, role, birthday_month, birthday_day)
  values (new.id, invitation.display_name, invitation.role, invitation.birthday_month, invitation.birthday_day);
  return new;
end
$$;

revoke execute on function convalor_private.provision_invited_profile() from public;
create trigger on_convalor_auth_user_created after insert on auth.users
for each row execute function convalor_private.provision_invited_profile();
