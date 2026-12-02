create schema convalor_private;
revoke all on schema convalor_private from public;
grant usage on schema convalor_private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 100),
  role text not null check (role in ('admin', 'manager', 'member', 'viewer')),
  birthday_month integer,
  birthday_day integer,
  photo_path text,
  active boolean not null default true,
  updated_at timestamptz not null default clock_timestamp(),
  check (
    (birthday_month is null and birthday_day is null)
    or (birthday_month is not null and birthday_day is not null
      and birthday_month between 1 and 12
      and birthday_day between 1 and case birthday_month
        when 2 then 29 when 4 then 30 when 6 then 30 when 9 then 30 when 11 then 30
        else 31 end)
  ),
  check (photo_path is null or photo_path ~
    ('^' || id::text || '/[A-Za-z0-9][A-Za-z0-9_-]{0,79}[.](jpg|jpeg|png|webp)$'))
);

create table public.lunch_schedules (
  user_id uuid primary key references public.profiles on delete cascade,
  starts_at time(0),
  ends_at time(0),
  revision integer not null default 1 check (revision >= 1),
  check (
    (starts_at is null and ends_at is null)
    or (starts_at is not null and ends_at is not null
      and starts_at < ends_at and ends_at < time '24:00')
  )
);

create table public.vacations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  start_date date not null,
  end_date date not null,
  revision integer not null default 1 check (revision >= 1),
  check (isfinite(start_date) and isfinite(end_date) and start_date <= end_date)
);
create index vacations_date_range_idx on public.vacations (start_date, end_date, id);
create index vacations_user_idx on public.vacations (user_id);

create function convalor_private.actor_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create function convalor_private.can_edit_schedule(target_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (convalor_private.actor_role() in ('admin', 'manager')
      or (convalor_private.actor_role() = 'member' and target_id = auth.uid()))
      and exists (select from public.profiles where id = target_id and active),
    false
  )
$$;

create function convalor_private.can_view_schedule(target_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select convalor_private.actor_role() is not null
    and (convalor_private.actor_role() in ('admin', 'manager')
      or exists (select from public.profiles where id = target_id and active))
$$;

revoke execute on function convalor_private.actor_role(),
  convalor_private.can_edit_schedule(uuid), convalor_private.can_view_schedule(uuid) from public;
grant execute on function convalor_private.actor_role(),
  convalor_private.can_edit_schedule(uuid), convalor_private.can_view_schedule(uuid) to authenticated;

create function convalor_private.prepare_profile_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() = old.id and (new.role is distinct from old.role or new.active is distinct from old.active) then
    raise exception using errcode = '42501', message = 'Peça a outro administrador para alterar seu nível de acesso.';
  end if;
  new.display_name := btrim(new.display_name);
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end
$$;

create trigger prepare_profile_update before update on public.profiles
for each row execute function convalor_private.prepare_profile_update();

create function convalor_private.advance_vacation_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  return new;
end
$$;

create trigger advance_vacation_revision before update on public.vacations
for each row execute function convalor_private.advance_vacation_revision();

revoke execute on function convalor_private.prepare_profile_update(),
  convalor_private.advance_vacation_revision() from public;

alter table public.profiles enable row level security;
alter table public.lunch_schedules enable row level security;
alter table public.vacations enable row level security;

revoke all on public.profiles, public.lunch_schedules, public.vacations from public, anon, authenticated;
grant select on public.profiles, public.lunch_schedules, public.vacations to authenticated;
grant select on public.profiles to service_role;
grant update (display_name, role, birthday_month, birthday_day, photo_path, active) on public.profiles to authenticated;
grant insert (user_id, start_date, end_date), update (start_date, end_date), delete on public.vacations to authenticated;

create policy profiles_read on public.profiles for select to authenticated
  using ((select convalor_private.actor_role()) is not null
    and (active or (select convalor_private.actor_role()) = 'admin'));
create policy profiles_admin_update on public.profiles for update to authenticated
  using ((select convalor_private.actor_role()) = 'admin')
  with check ((select convalor_private.actor_role()) = 'admin');

create policy lunch_read on public.lunch_schedules for select to authenticated
  using (convalor_private.can_view_schedule(user_id));

create policy vacations_read on public.vacations for select to authenticated
  using (convalor_private.can_view_schedule(user_id));
create policy vacations_insert on public.vacations for insert to authenticated
  with check (convalor_private.can_edit_schedule(user_id));
create policy vacations_update on public.vacations for update to authenticated
  using (convalor_private.can_edit_schedule(user_id))
  with check (convalor_private.can_edit_schedule(user_id));
create policy vacations_delete on public.vacations for delete to authenticated
  using (convalor_private.can_edit_schedule(user_id));

create function public.save_lunch_schedule(
  p_user_id uuid, p_starts_at time, p_ends_at time, p_expected_revision integer
) returns public.lunch_schedules
language plpgsql security definer set search_path = '' as $$
declare
  schedule public.lunch_schedules%rowtype;
begin
  if not convalor_private.can_edit_schedule(p_user_id) then
    raise exception using errcode = '42501', message = 'Sem acesso para alterar este horário.';
  end if;
  if p_expected_revision is null then
    insert into public.lunch_schedules (user_id, starts_at, ends_at)
    values (p_user_id, p_starts_at, p_ends_at)
    on conflict (user_id) do nothing
    returning * into schedule;
  else
    update public.lunch_schedules
       set starts_at = p_starts_at, ends_at = p_ends_at, revision = revision + 1
     where user_id = p_user_id and revision = p_expected_revision
     returning * into schedule;
  end if;
  if not found then
    raise exception using errcode = '40001', message = 'Este horário foi atualizado. Consulte a grade e tente novamente.';
  end if;
  return schedule;
end
$$;

revoke execute on function public.save_lunch_schedule(uuid, time, time, integer) from public, anon, authenticated;
grant execute on function public.save_lunch_schedule(uuid, time, time, integer) to authenticated;
alter publication supabase_realtime add table public.lunch_schedules;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', false, 3145728, array['image/jpeg','image/png','image/webp']);

create function convalor_private.can_manage_profile_photo(object_name text) returns boolean
language sql stable set search_path = '' as $$
  select convalor_private.actor_role() = 'admin'
    and exists (select from public.profiles
      where object_name ~ ('^' || id::text || '/[A-Za-z0-9][A-Za-z0-9_-]{0,79}[.](jpg|jpeg|png|webp)$'))
$$;
revoke execute on function convalor_private.can_manage_profile_photo(text) from public;
grant execute on function convalor_private.can_manage_profile_photo(text) to authenticated;

create policy profile_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'profile-photos'
    and ((select convalor_private.actor_role()) = 'admin'
      or exists (select from public.profiles where active and photo_path = name)));
create policy profile_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'profile-photos' and convalor_private.can_manage_profile_photo(name));
create policy profile_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'profile-photos' and convalor_private.can_manage_profile_photo(name)
    and not exists (select from public.profiles where photo_path = name));

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  reference text not null check (char_length(reference) between 1 and 120),
  cedente text not null check (char_length(cedente) between 1 and 160),
  status text not null default 'solicitado'
    check (status in ('solicitado', 'recebido', 'valido', 'invalido', 'baixado')),
  created_by uuid not null references public.profiles,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  revision integer not null default 1 check (revision >= 1)
);
create unique index receipts_reference_per_cedente_idx on public.receipts (lower(cedente), lower(reference));
create index receipts_queue_idx on public.receipts (status, updated_at desc, id desc);

create table public.receipt_events (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts,
  status text not null
    check (status in ('solicitado', 'recebido', 'valido', 'invalido', 'baixado')),
  notes text not null check (char_length(notes) <= 1000),
  actor_id uuid not null references public.profiles,
  actor_name text not null,
  created_at timestamptz not null default clock_timestamp()
);
create index receipt_events_history_idx on public.receipt_events (receipt_id, created_at desc, id desc);
create index receipt_events_report_idx on public.receipt_events (status, created_at, id);

alter table public.receipts enable row level security;
alter table public.receipt_events enable row level security;
revoke all on public.receipts, public.receipt_events from public, anon, authenticated;
grant select on public.receipts, public.receipt_events to authenticated;
create policy receipts_read on public.receipts for select to authenticated
  using ((select convalor_private.actor_role()) is not null);
create policy receipts_events_read on public.receipt_events for select to authenticated
  using ((select convalor_private.actor_role()) is not null);

create function public.create_receipt(p_reference text, p_cedente text, p_notes text)
returns public.receipts
language plpgsql security definer set search_path = '' as $$
declare
  writer public.profiles%rowtype;
  receipt public.receipts%rowtype;
  clean_reference text := btrim(coalesce(p_reference, ''));
  clean_cedente text := btrim(coalesce(p_cedente, ''));
  clean_notes text := btrim(coalesce(p_notes, ''));
begin
  select * into writer from public.profiles
  where id = auth.uid() and active and role in ('admin', 'manager', 'member');
  if not found then
    raise exception using errcode = '42501', message = 'Sem acesso para registrar canhotos.';
  end if;
  if char_length(clean_reference) not between 1 and 120
    or char_length(clean_cedente) not between 1 and 160
    or char_length(clean_notes) > 1000 then
    raise exception using errcode = '22023', message = 'Confira a referência, o cedente e a observação.';
  end if;

  insert into public.receipts (reference, cedente, created_by)
  values (clean_reference, clean_cedente, writer.id)
  returning * into receipt;

  insert into public.receipt_events (receipt_id, status, notes, actor_id, actor_name)
  values (receipt.id, receipt.status, clean_notes, writer.id, writer.display_name);
  return receipt;
end
$$;

create function public.advance_receipt(
  p_receipt_id uuid, p_expected_revision integer, p_status text, p_notes text
) returns public.receipts
language plpgsql security definer set search_path = '' as $$
declare
  writer public.profiles%rowtype;
  receipt public.receipts%rowtype;
  clean_notes text := btrim(coalesce(p_notes, ''));
begin
  select * into writer from public.profiles
  where id = auth.uid() and active and role in ('admin', 'manager', 'member');
  if not found then
    raise exception using errcode = '42501', message = 'Sem acesso para movimentar canhotos.';
  end if;
  select * into receipt from public.receipts where id = p_receipt_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Canhoto não encontrado.';
  end if;
  if receipt.revision is distinct from p_expected_revision then
    raise exception using errcode = '40001', message = 'Canhoto atualizado por outra pessoa. Consulte o registro e tente novamente.';
  end if;
  if p_status is null or not (
    (receipt.status = 'solicitado' and p_status = 'recebido')
    or (receipt.status = 'recebido' and p_status in ('valido', 'invalido'))
    or (receipt.status = 'invalido' and p_status in ('recebido', 'solicitado'))
    or (receipt.status = 'valido' and p_status = 'baixado')
  ) then
    raise exception using errcode = '22023', message = 'Esta movimentação não está disponível para o canhoto.';
  end if;
  if char_length(clean_notes) > 1000 or (p_status = 'invalido' and clean_notes = '') then
    raise exception using errcode = '22023', message = 'Confira a observação. Informe o motivo para canhotos inválidos.';
  end if;

  update public.receipts
     set status = p_status, revision = revision + 1, updated_at = clock_timestamp()
   where id = receipt.id
   returning * into receipt;
  insert into public.receipt_events (receipt_id, status, notes, actor_id, actor_name)
  values (receipt.id, receipt.status, clean_notes, writer.id, writer.display_name);
  return receipt;
end
$$;

create function public.receipt_report(p_start_date date, p_end_date date) returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  if convalor_private.actor_role() is null then
    raise exception using errcode = '42501', message = 'Sem acesso ao relatório de canhotos.';
  end if;
  if p_start_date is null or p_end_date is null or not isfinite(p_start_date) or not isfinite(p_end_date)
    or p_end_date - p_start_date not between 0 and 365 then
    raise exception using errcode = '22023', message = 'Selecione um período de até 366 dias.';
  end if;

  return (
    with status_totals as (
      select status, count(*) as total from public.receipts group by status
    ), status_counts as (
      select jsonb_object_agg(all_statuses.status, coalesce(status_totals.total, 0)) as counts
      from (values ('solicitado'), ('recebido'), ('valido'), ('invalido'), ('baixado')) as all_statuses(status)
      left join status_totals using (status)
    ), actor_counts as (
      select distinct on (actor_id)
        actor_id, actor_name, count(*) over (partition by actor_id) as count
      from public.receipt_events
      where status = 'baixado'
        and created_at >= p_start_date::timestamp at time zone 'America/Sao_Paulo'
        and created_at < (p_end_date + 1)::timestamp at time zone 'America/Sao_Paulo'
      order by actor_id, created_at desc, id desc
    )
    select jsonb_build_object(
      'status_counts', (select counts from status_counts),
      'by_actor', coalesce(jsonb_agg(to_jsonb(actor_counts) order by count desc, actor_name, actor_id), '[]'::jsonb),
      'total_settled', coalesce(sum(count), 0)
    )
    from actor_counts
  );
end
$$;

revoke execute on function public.create_receipt(text, text, text),
  public.advance_receipt(uuid, integer, text, text),
  public.receipt_report(date, date) from public, anon, authenticated;
grant execute on function public.create_receipt(text, text, text),
  public.advance_receipt(uuid, integer, text, text),
  public.receipt_report(date, date) to authenticated;
