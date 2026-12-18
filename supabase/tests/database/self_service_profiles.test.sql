begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email)
  select ('fe000000-0000-0000-0000-00000000000' || n)::uuid, 'self' || n || '@example.invalid'
  from generate_series(1,5) n;
insert into profiles (id, display_name, role, active) values
  ('fe000000-0000-0000-0000-000000000001', 'Membro', 'member', true),
  ('fe000000-0000-0000-0000-000000000002', 'Consulta', 'viewer', true),
  ('fe000000-0000-0000-0000-000000000003', 'Gestão', 'manager', true),
  ('fe000000-0000-0000-0000-000000000004', 'Administrador', 'admin', true),
  ('fe000000-0000-0000-0000-000000000005', 'Inativo', 'member', false);
select set_config('test.member', 'fe000000-0000-0000-0000-000000000001', true);
select set_config('test.viewer', 'fe000000-0000-0000-0000-000000000002', true);
select set_config('test.photo', current_setting('test.member') || '/self.jpg', true);
select set_config('test.version', (select updated_at::text from profiles where id=current_setting('test.member')::uuid), true);
select ok(not has_function_privilege('anon', 'public.save_own_profile_photo(text,timestamptz)', 'execute'),
  'Visitante não grava foto');

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.member'), true);
select ok(save_profile_birthday(auth.uid(), 29, 2, current_setting('test.version')::timestamptz) is not null,
  'Equipe pode cadastrar 29 de fevereiro');
select is(save_profile_birthday(auth.uid(), 1, 1, current_setting('test.version')::timestamptz),
  null::timestamptz, 'Uma edição desatualizada não sobrescreve o aniversário');
select throws_ok($$select save_profile_birthday(auth.uid(), 31, 4,
  (select updated_at from profiles where id=auth.uid()))$$, '23514', null, 'O banco rejeita datas impossíveis');
select throws_ok($$select save_profile_birthday(current_setting('test.viewer')::uuid, 1, 2, now())$$,
  '42501', null, 'Equipe não edita data de outra pessoa');
select is_empty($$update profiles set role='admin',display_name='Alterado' where id=auth.uid() returning id$$,
  'A permissão não permite alterações diretas no perfil');
select throws_ok($$insert into storage.objects(bucket_id,name) values
  ('profile-photos', current_setting('test.viewer')||'/other.jpg')$$,
  '42501', null, 'Não permite envio na pasta de outra pessoa');
select throws_ok($$insert into storage.objects(bucket_id,name) values
  ('profile-photos', auth.uid()||'/bad.svg')$$, '42501', null, 'Rejeita outra extensão');
select throws_ok($$select save_own_profile_photo(current_setting('test.photo'),now())$$,
  '22023', null, 'Arquivo precisa existir antes da vinculação');
select lives_ok($$insert into storage.objects(bucket_id,name,metadata) values
  ('profile-photos', current_setting('test.photo'), '{"size":123,"mimetype":"image/jpeg"}')$$,
  'Equipe pode enviar sua foto');
select is(save_own_profile_photo(current_setting('test.photo'), current_setting('test.version')::timestamptz),
  null::timestamptz, 'Foto desatualizada não sobrescreve outra edição');
select set_config('request.jwt.claim.sub', current_setting('test.viewer'), true);
select is_empty($$select name from storage.objects where name=current_setting('test.photo')$$,
  'Foto de outra pessoa ainda não publicada é privada');
select throws_ok($$select save_own_profile_photo(current_setting('test.photo'),now())$$,
  '42501', null, 'Consulta não assume o arquivo de outra pessoa');
select ok(save_profile_birthday(auth.uid(), 10, 9, (select updated_at from profiles where id=auth.uid())) is not null,
  'Consulta edita seu próprio aniversário');
select set_config('request.jwt.claim.sub', current_setting('test.member'), true);
select ok(save_own_profile_photo(current_setting('test.photo'), (select updated_at from profiles where id=auth.uid())) is not null,
  'Vincula a imagem somente ao próprio perfil');
select ok((select photo_path=current_setting('test.photo') and birthday_day=29 and birthday_month=2 and role='member'
  from profiles where id=auth.uid()), 'Foto salva preserva aniversário e permissões');
select is_empty($$delete from storage.objects where name=current_setting('test.photo') returning name$$,
  'Arquivo vinculado fica protegido contra exclusão');
set local request.jwt.claim.sub='fe000000-0000-0000-0000-000000000003';
select isnt_empty($$select name from storage.objects where name=current_setting('test.photo')$$,
  'Equipe pode ver a foto publicada');
select ok(save_profile_birthday(current_setting('test.member')::uuid, 18, 5,
  (select updated_at from profiles where id=current_setting('test.member')::uuid)) is not null,
  'Gestão conserva permissão sobre aniversários da equipe');
select set_config('request.jwt.claim.sub', current_setting('test.member'), true);
select ok(save_own_profile_photo(null, (select updated_at from profiles where id=auth.uid())) is not null,
  'Usuário pode desvincular sua foto');
select isnt_empty($$delete from storage.objects where name=current_setting('test.photo') returning name$$,
  'Após desvincular, o dono pode limpar a foto antiga');
set local request.jwt.claim.sub='fe000000-0000-0000-0000-000000000005';
select throws_ok($$select save_profile_birthday(auth.uid(),1,1,now())$$, '42501', null,
  'Conta suspensa não altera aniversário');
select throws_ok($$select save_own_profile_photo(null,now())$$, '42501', null,
  'Conta suspensa não altera foto');
select throws_ok($$insert into storage.objects(bucket_id,name) values
  ('profile-photos', auth.uid()||'/inactive.jpg')$$, '42501', null, 'Conta suspensa não faz upload');
reset role;
select * from finish();
rollback;
