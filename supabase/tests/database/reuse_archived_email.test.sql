begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

select set_config('test.admin_id', 'ed000000-0000-0000-0000-000000000001', true);
select set_config('test.manager_id', 'ed000000-0000-0000-0000-000000000002', true);
select set_config('test.old_id', 'ed000000-0000-0000-0000-000000000003', true);
select set_config('test.new_id', 'ed000000-0000-0000-0000-000000000004', true);

insert into auth.users (id, email) values
  (current_setting('test.admin_id')::uuid, 'admin-reuse@example.invalid'),
  (current_setting('test.manager_id')::uuid, 'manager-reuse@example.invalid'),
  (current_setting('test.old_id')::uuid, 'reuse@example.invalid');
insert into public.profiles (id, display_name, role) values
  (current_setting('test.admin_id')::uuid, 'Administrador', 'admin'),
  (current_setting('test.manager_id')::uuid, 'Gestão', 'manager'),
  (current_setting('test.old_id')::uuid, 'Cadastro anterior', 'member');
insert into public.receipt_entries (id, created_by, cedente, settled_cents)
  values (gen_random_uuid(), current_setting('test.old_id')::uuid, 'Teste de histórico', 100);

select ok(not has_function_privilege('anon', 'public.find_archived_member_for_invite(uuid,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.find_archived_member_for_invite(uuid,text)', 'execute')
  and not has_function_privilege('authenticated', 'convalor_private.find_archived_member_for_invite(uuid,text)', 'execute'),
  'A consulta a logins arquivados só está disponível ao servidor');

select is(find_archived_member_for_invite(current_setting('test.admin_id')::uuid, 'reuse@example.invalid'),
  null::uuid, 'Cadastro ativo fica protegido');
update public.profiles set active = false where id = current_setting('test.old_id')::uuid;
select is(find_archived_member_for_invite(current_setting('test.admin_id')::uuid, 'reuse@example.invalid'),
  null::uuid, 'Desativação simples não libera o e-mail');
update public.profiles set password_reset_pending = true where id = current_setting('test.old_id')::uuid;
select is(find_archived_member_for_invite(current_setting('test.admin_id')::uuid, 'reuse@example.invalid'),
  null::uuid, 'Redefinição pendente não libera o e-mail');

set local role service_role;
select manage_member_access(current_setting('test.manager_id')::uuid, current_setting('test.old_id')::uuid, 'archive');
select throws_ok($$select find_archived_member_for_invite(current_setting('test.manager_id')::uuid, 'reuse@example.invalid')$$,
  '42501', null, 'Gestão pode excluir a conta de Equipe, mas só um administrador pode convidar');
select is(find_archived_member_for_invite(current_setting('test.admin_id')::uuid, ' REUSE@EXAMPLE.INVALID '),
  current_setting('test.old_id')::uuid, 'Somente o login arquivado do e-mail exato pode ser encerrado');
select is(find_archived_member_for_invite(current_setting('test.admin_id')::uuid, 'another@example.invalid'),
  null::uuid, 'Endereço diferente não identifica o cadastro anterior');

-- Model the Auth soft delete in this isolated transaction.
reset role;
update auth.users set email = 'obfuscated@example.invalid', deleted_at = now() where id = current_setting('test.old_id')::uuid;
set local role service_role;
select is(find_archived_member_for_invite(current_setting('test.admin_id')::uuid, 'obfuscated@example.invalid'),
  null::uuid, 'Um login já encerrado não é processado de novo');
select set_config('test.invite', reserve_member_invite(current_setting('test.admin_id')::uuid,
  'reuse@example.invalid', 'Pessoa nova', 'viewer', null, null)::text, true);
select throws_ok($$select reserve_member_invite(current_setting('test.admin_id')::uuid,
  'REUSE@example.invalid', 'Outra pessoa', 'admin', null, null)$$,
  '23505', null, 'Somente um convite pode reservar o e-mail');
reset role;
insert into auth.users (id, email, invited_at, raw_user_meta_data)
  values (current_setting('test.new_id')::uuid, 'reuse@example.invalid', now(),
    jsonb_build_object('convalor_invite_token', current_setting('test.invite')));
select ok(exists(select from public.profiles where id = current_setting('test.new_id')::uuid
  and display_name = 'Pessoa nova' and role = 'viewer' and active), 'Novo perfil usa os dados do novo convite');
select is(find_archived_member_for_invite(current_setting('test.admin_id')::uuid, 'reuse@example.invalid'),
  null::uuid, 'O novo convite pendente permanece protegido');
select ok(exists(select from public.receipt_entries r join public.profiles p on p.id = r.created_by
  where p.id = current_setting('test.old_id')::uuid and p.archived_at is not null and not p.active),
  'O canhoto permanece vinculado ao cadastro excluído');
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.new_id'), true);
select is((select count(*) from public.receipt_entries where created_by = current_setting('test.old_id')::uuid),
  0::bigint, 'A nova conta de Consulta não herda acesso aos canhotos pessoais');
select * from finish();
rollback;
