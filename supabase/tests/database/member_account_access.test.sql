begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email, invited_at, email_confirmed_at, encrypted_password) values
  ('ab000000-0000-0000-0000-000000000001', 'administrator@example.invalid', null, now(), 'stored-password-fixture'),
  ('ab000000-0000-0000-0000-000000000002', 'management@example.invalid', null, now(), 'stored-password-fixture'),
  ('ab000000-0000-0000-0000-000000000003', 'invited@example.invalid', now(), null, ''),
  ('ab000000-0000-0000-0000-000000000004', 'operator@example.invalid', null, now(), 'stored-password-fixture');

insert into public.profiles (id, display_name, role) values
  ('ab000000-0000-0000-0000-000000000001', 'Administrador teste', 'admin'),
  ('ab000000-0000-0000-0000-000000000002', 'Gestão teste', 'manager'),
  ('ab000000-0000-0000-0000-000000000003', 'Convite teste', 'member'),
  ('ab000000-0000-0000-0000-000000000004', 'Equipe teste', 'member');

select ok(not has_function_privilege('authenticated', 'public.manage_member_access(uuid,uuid,text,text)', 'execute'),
  'A API de cadastros só está disponível ao servidor');
select ok(not has_function_privilege('anon', 'public.use_member_access_link(text,uuid,text,text)', 'execute'),
  'O token só pode ser verificado pela função de servidor');
select ok(not has_table_privilege('authenticated', 'convalor_private.member_access_links', 'select'),
  'Os tokens ficam em uma tabela privada');

select set_config('convalor_test.manager', 'ab000000-0000-0000-0000-000000000002', true);
select set_config('convalor_test.invited', 'ab000000-0000-0000-0000-000000000003', true);
select set_config('convalor_test.member', 'ab000000-0000-0000-0000-000000000004', true);
select set_config('convalor_test.attempt', 'ab000000-0000-0000-0000-000000000111', true);

set local role service_role;
select throws_ok(
  $$select manage_member_access(current_setting('convalor_test.manager')::uuid,
    'ab000000-0000-0000-0000-000000000001', 'reset', 'temporary-fixture')$$,
  '42501', null, 'Gestão não pode redefinir Administrador'
);
select set_config('convalor_test.token', manage_member_access(current_setting('convalor_test.manager')::uuid,
  current_setting('convalor_test.invited')::uuid, 'copy', 'temporary-fixture')->>'token', true);
select is(manage_member_access(current_setting('convalor_test.manager')::uuid,
  current_setting('convalor_test.invited')::uuid, 'copy')->>'token',
  current_setting('convalor_test.token'), 'Copiar o convite retorna o mesmo link');
select throws_ok(
  $$select use_member_access_link(current_setting('convalor_test.token'),
    current_setting('convalor_test.attempt')::uuid, 'claim', 'incorrect-fixture')$$,
  '22023', null, 'A senha inicial é conferida no servidor'
);
select lives_ok(
  $$select use_member_access_link(current_setting('convalor_test.token'),
    current_setting('convalor_test.attempt')::uuid, 'claim', 'temporary-fixture')$$,
  'O link pode iniciar a gravação da senha'
);
select throws_ok(
  $$select use_member_access_link(current_setting('convalor_test.token'),
    current_setting('convalor_test.attempt')::uuid, 'complete')$$,
  '40001', null, 'O convite só pode ser concluído depois da senha confirmada no Auth'
);

reset role;
select throws_ok(
  $$update public.profiles set role = 'admin' where id = current_setting('convalor_test.invited')::uuid$$,
  '40001', null, 'O perfil fica protegido de mudança concorrente durante a troca de senha'
);
update auth.users set encrypted_password = 'new-password-fixture', email_confirmed_at = now()
  where id = current_setting('convalor_test.invited')::uuid;
set local role service_role;
select lives_ok(
  $$select use_member_access_link(current_setting('convalor_test.token'),
    current_setting('convalor_test.attempt')::uuid, 'complete')$$,
  'O convite é concluído quando a senha pessoal foi gravada'
);
select throws_ok(
  $$select use_member_access_link(current_setting('convalor_test.token'),
    current_setting('convalor_test.attempt')::uuid, 'claim', 'temporary-fixture')$$,
  'P0002', null, 'O link concluído perde a validade'
);

select set_config('convalor_test.token', manage_member_access(current_setting('convalor_test.manager')::uuid,
  current_setting('convalor_test.member')::uuid, 'reset', 'temporary-fixture')->>'token', true);
reset role;
select ok((select not active and password_reset_pending from public.profiles
  where id = current_setting('convalor_test.member')::uuid), 'Reset suspende o acesso anterior');

set local role service_role;
select is(manage_member_access(current_setting('convalor_test.manager')::uuid,
  current_setting('convalor_test.member')::uuid, 'copy')->>'token',
  current_setting('convalor_test.token'), 'Link da redefinição fica disponível para copiar de novo');
select lives_ok(
  $$select use_member_access_link(current_setting('convalor_test.token'),
    current_setting('convalor_test.attempt')::uuid, 'claim', 'temporary-fixture')$$,
  'Link de redefinição aceita a senha inicial'
);
reset role;
update auth.users set encrypted_password = 'reset-password-fixture'
  where id = current_setting('convalor_test.member')::uuid;
set local role service_role;
select lives_ok(
  $$select use_member_access_link(current_setting('convalor_test.token'),
    current_setting('convalor_test.attempt')::uuid, 'complete')$$,
  'A nova senha conclui a redefinição'
);
reset role;
select ok((select active and not password_reset_pending from public.profiles
  where id = current_setting('convalor_test.member')::uuid), 'A nova senha restabelece o acesso');
insert into public.receipt_entries (id, created_by, cedente, settled_cents) values
  ('ab000000-0000-0000-0000-000000000123', current_setting('convalor_test.member')::uuid, 'Cedente teste', 1000);
set local role service_role;
select lives_ok(
  $$select manage_member_access(current_setting('convalor_test.manager')::uuid,
    current_setting('convalor_test.member')::uuid, 'archive')$$,
  'Gestão pode excluir um cadastro de Equipe'
);
reset role;
select ok((select archived_at is not null and not active from public.profiles
  where id = current_setting('convalor_test.member')::uuid), 'A exclusão remove o acesso da conta');
select ok(exists(select from public.receipt_entries where id = 'ab000000-0000-0000-0000-000000000123'),
  'Os canhotos históricos são preservados');

select * from finish();
rollback;
