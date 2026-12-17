alter table public.profiles
  add column archived_at timestamptz,
  add column password_reset_pending boolean not null default false,
  add constraint profiles_access_state_check
    check (not active or (archived_at is null and not password_reset_pending));

create table convalor_private.member_access_links (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(32), 'hex'),
  kind text not null check (kind in ('invite', 'reset')),
  issued_for_role text not null check (issued_for_role in ('admin', 'manager', 'member', 'viewer')),
  initial_password_hash text,
  attempt_id uuid,
  attempt_expires_at timestamptz,
  password_before_attempt bytea
);

alter table convalor_private.member_access_links enable row level security;
revoke all on convalor_private.member_access_links from public, anon, authenticated;

create function convalor_private.guard_member_link_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role and exists (
    select from convalor_private.member_access_links
    where user_id = old.id and attempt_expires_at > clock_timestamp()
  ) then
    raise exception using errcode = '40001', message = 'Aguarde a pessoa concluir o acesso para alterar o perfil.';
  end if;
  return new;
end
$$;

revoke execute on function convalor_private.guard_member_link_role() from public, anon, authenticated;
create trigger guard_member_link_role before update of role on public.profiles
for each row execute function convalor_private.guard_member_link_role();

create function convalor_private.manage_member_access(
  p_actor_id uuid, p_user_id uuid, p_action text, p_initial_password text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor_role text;
  profile public.profiles%rowtype;
  link convalor_private.member_access_links%rowtype;
  invite_pending boolean;
begin
  -- Serialize account actions and check the live roles inside the transaction.
  perform pg_advisory_xact_lock(61584722);
  select role into actor_role from public.profiles where id = p_actor_id and active for share;
  select * into profile from public.profiles where id = p_user_id for update;
  if p_actor_id = p_user_id or profile.id is null
    or not coalesce(actor_role = 'admin' or (actor_role = 'manager' and profile.role in ('member', 'viewer')), false) then
    raise exception using errcode = '42501', message = 'Seu perfil não pode administrar este cadastro.';
  end if;
  if profile.archived_at is not null then
    if p_action = 'archive' then return jsonb_build_object('archived', true); end if;
    raise exception using errcode = 'P0002', message = 'O cadastro foi excluído.';
  end if;

  select * into link from convalor_private.member_access_links where user_id = p_user_id;
  invite_pending := profile.active and exists (
    select from auth.users where id = p_user_id and invited_at is not null
      and nullif(encrypted_password, '') is null
  );
  if p_action = 'status' then
    return jsonb_build_object('invite_pending', invite_pending, 'reset_pending', profile.password_reset_pending);
  end if;

  if p_action = 'archive' then
    delete from convalor_private.member_access_links where user_id = p_user_id;
    update public.profiles
      set active = false, password_reset_pending = false, archived_at = clock_timestamp()
      where id = p_user_id;
    return jsonb_build_object('archived', true);
  end if;

  if p_action = 'reset' and not profile.password_reset_pending then
    if not profile.active or p_initial_password is null then
      raise exception using errcode = '22023', message = 'Ative o cadastro antes de redefinir a senha.';
    end if;
    if link.attempt_expires_at > clock_timestamp() then
      raise exception using errcode = '40001', message = 'Este cadastro está concluindo o acesso. Tente novamente.';
    end if;
    delete from convalor_private.member_access_links where user_id = p_user_id;
    link := null;
    update public.profiles set active = false, password_reset_pending = true where id = p_user_id;
  elsif p_action not in ('copy', 'reset') then
    raise exception using errcode = '22023', message = 'Ação inválida.';
  elsif not profile.password_reset_pending and not invite_pending then
    raise exception using errcode = 'P0002', message = 'A pessoa já definiu a senha ou o cadastro está inativo.';
  end if;

  if link.token is null then
    if p_initial_password is not null and (char_length(p_initial_password) < 8 or octet_length(p_initial_password) > 72) then
      raise exception using errcode = '22023', message = 'A senha inicial deve ter pelo menos 8 caracteres e até 72 bytes.';
    end if;
    insert into convalor_private.member_access_links (user_id, kind, issued_for_role, initial_password_hash)
      values (p_user_id, case when p_action = 'reset' then 'reset' else 'invite' end,
        profile.role,
        case when p_initial_password is not null then extensions.crypt(p_initial_password, extensions.gen_salt('bf', 10)) end)
      returning * into link;
  elsif link.issued_for_role is distinct from profile.role then
    update convalor_private.member_access_links
      set token = default, issued_for_role = profile.role, attempt_id = null,
        attempt_expires_at = null, password_before_attempt = null
      where user_id = p_user_id returning * into link;
  end if;
  return jsonb_build_object('token', link.token, 'initial_password_required', link.initial_password_hash is not null);
end
$$;

create function convalor_private.use_member_access_link(
  p_token text, p_attempt_id uuid, p_action text, p_initial_password text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  link convalor_private.member_access_links%rowtype;
  profile public.profiles%rowtype;
  account auth.users%rowtype;
  password_version bytea;
begin
  perform pg_advisory_xact_lock(61584722);
  select * into link from convalor_private.member_access_links where token = p_token;
  select * into profile from public.profiles where id = link.user_id for update;
  select * into account from auth.users where id = link.user_id;
  if link.token is null or p_attempt_id is null or profile.archived_at is not null or account.id is null
    or link.issued_for_role is distinct from profile.role
    or (link.kind = 'reset' and not profile.password_reset_pending)
    or (link.kind = 'invite' and not profile.active) then
    raise exception using errcode = 'P0002', message = 'Este link já foi concluído ou está indisponível.';
  end if;

  password_version := pg_catalog.sha256(convert_to(coalesce(account.encrypted_password, ''), 'UTF8'));
  if p_action = 'claim' then
    if link.kind = 'invite' and nullif(account.encrypted_password, '') is not null then
      raise exception using errcode = 'P0002', message = 'A pessoa já definiu a senha deste convite.';
    end if;
    if link.attempt_expires_at > clock_timestamp() then
      raise exception using errcode = '40001', message = 'A senha está sendo salva. Aguarde e tente novamente.';
    end if;
    if link.initial_password_hash is not null and (
      p_initial_password is null or octet_length(p_initial_password) > 72
      or extensions.crypt(p_initial_password, link.initial_password_hash) is distinct from link.initial_password_hash
    ) then
      raise exception using errcode = '22023', message = 'Senha inicial incorreta.';
    end if;
    update convalor_private.member_access_links
      set attempt_id = p_attempt_id, attempt_expires_at = clock_timestamp() + interval '2 minutes',
        password_before_attempt = password_version
      where user_id = link.user_id;
    return jsonb_build_object('user_id', account.id);
  end if;

  if link.attempt_id is distinct from p_attempt_id then
    raise exception using errcode = '40001', message = 'O link mudou. Abra o link atual para continuar.';
  end if;
  if p_action = 'release' then
    update convalor_private.member_access_links
      set attempt_id = null, attempt_expires_at = null, password_before_attempt = null
      where user_id = link.user_id;
    return '{}'::jsonb;
  end if;
  if p_action <> 'complete' or nullif(account.encrypted_password, '') is null
    or password_version is not distinct from link.password_before_attempt or account.email_confirmed_at is null then
    raise exception using errcode = '40001', message = 'O Supabase ainda não confirmou a nova senha.';
  end if;
  if link.kind = 'reset' then
    update public.profiles set active = true, password_reset_pending = false where id = link.user_id;
  end if;
  delete from convalor_private.member_access_links where user_id = link.user_id;
  return jsonb_build_object('email', account.email);
end
$$;

grant usage on schema convalor_private to service_role;

create function public.manage_member_access(
  p_actor_id uuid, p_user_id uuid, p_action text, p_initial_password text default null
) returns jsonb
language sql security invoker set search_path = '' as $$
  select convalor_private.manage_member_access(p_actor_id, p_user_id, p_action, p_initial_password)
$$;

create function public.use_member_access_link(
  p_token text, p_attempt_id uuid, p_action text, p_initial_password text default null
) returns jsonb
language sql security invoker set search_path = '' as $$
  select convalor_private.use_member_access_link(p_token, p_attempt_id, p_action, p_initial_password)
$$;

revoke execute on function convalor_private.manage_member_access(uuid, uuid, text, text),
  convalor_private.use_member_access_link(text, uuid, text, text),
  public.manage_member_access(uuid, uuid, text, text),
  public.use_member_access_link(text, uuid, text, text) from public, anon, authenticated;

grant execute on function convalor_private.manage_member_access(uuid, uuid, text, text),
  convalor_private.use_member_access_link(text, uuid, text, text),
  public.manage_member_access(uuid, uuid, text, text),
  public.use_member_access_link(text, uuid, text, text) to service_role;
