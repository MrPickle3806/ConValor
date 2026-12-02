create function convalor_private.save_profile_birthday(
  p_user_id uuid, p_birthday_day integer, p_birthday_month integer, p_expected_updated_at timestamptz
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  saved_at timestamptz;
begin
  if not coalesce(convalor_private.actor_role() in ('admin', 'manager'), false) then
    raise exception using errcode = '42501', message = 'Sem acesso para editar aniversários.';
  end if;

  update public.profiles
    set birthday_day = p_birthday_day, birthday_month = p_birthday_month
    where id = p_user_id and active and updated_at = p_expected_updated_at
    returning updated_at into saved_at;
  return saved_at;
end
$$;

create function public.save_profile_birthday(
  p_user_id uuid, p_birthday_day integer, p_birthday_month integer, p_expected_updated_at timestamptz
) returns timestamptz
language sql security invoker set search_path = '' as $$
  select convalor_private.save_profile_birthday(p_user_id, p_birthday_day, p_birthday_month, p_expected_updated_at)
$$;

revoke execute on function convalor_private.save_profile_birthday(uuid, integer, integer, timestamptz),
  public.save_profile_birthday(uuid, integer, integer, timestamptz) from public, anon, authenticated;
grant execute on function convalor_private.save_profile_birthday(uuid, integer, integer, timestamptz),
  public.save_profile_birthday(uuid, integer, integer, timestamptz) to authenticated;
