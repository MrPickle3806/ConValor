# Banco compartilhado do ConValor

O Supabase armazena perfis, horários de almoço, férias, fotos e os registros de canhotos. O repositório GitHub contém o código e o build do painel. Os registros da equipe ficam no projeto Supabase.

O projeto **ConValor**, na organização **Confirmação**, hospeda o banco compartilhado e a função de convite. Aplique as migrações de canhotos e de eventos da Sefaz antes de publicar a interface com a seção Gestão. Para habilitar o primeiro acesso da equipe, configure o Auth e o administrador seguindo os passos 1, 2 e 4. [Projeto ConValor](https://supabase.com/dashboard/project/ovxyaofxnecadbmhnrmi)

## Configurar o projeto

1. Crie ou selecione o projeto Supabase da equipe. Em **Authentication → Sign In / Providers**, desative **Allow new users to sign up** para trabalhar com convites.
2. Em **Authentication → URL Configuration**, configure a **Site URL** com a URL completa do painel. Para este repositório, use `https://mrpickle3806.github.io/ConValor/`. Cadastre URLs adicionais exatas em **Redirect URLs** quando usar outros ambientes.
3. Aplique as migrações e publique a função de convite.

   ```sh
   supabase link --project-ref ID_DO_PROJETO
   supabase db push
   supabase functions deploy invite-member --no-verify-jwt
   ```

   Os convites por e-mail usam a Site URL. Para indicar outro destino permitido pelo Auth, configure a variável de ambiente `CONVALOR_REDIRECT_URL` na função. O cliente envia o token da sessão, que a função verifica no Auth antes de autorizar a criação do convite. As credenciais do servidor são fornecidas pelo Supabase à função.

4. Envie o primeiro convite pela tela **Authentication → Users** do Supabase. Copie o UUID da conta criada e execute no SQL Editor, substituindo os valores de exemplo.

   ```sql
   insert into public.profiles (id, display_name, role)
   values ('ID_DA_CONTA', 'Nome do administrador', 'admin');
   ```

   Depois de entrar com essa conta, use **Acesso → Usuários e permissões** no ConValor para convidar a equipe. **Gerar link de convite** registra o perfil e cria um link que pode ser compartilhado em particular. Enquanto a senha pessoal estiver pendente, abra o cadastro e clique em **Copiar link de convite** para compartilhar de novo. O link perde a validade quando a senha pessoal é gravada. **Enviar convite por e-mail** usa o serviço de envio do Supabase Auth e segue os limites desse serviço.

   Marque **Usar senha inicial no convite por link** para abrir o convite com a senha definida no cadastro. O campo começa preenchido com `Mudar@123`. No primeiro acesso, a pessoa usa essa senha para abrir o link e o ConValor pede que ela escolha uma senha pessoal.

5. Gere o painel com a URL e a chave **publishable** (ou a chave legada **anon**). `--publish` atualiza o `index.html` da raiz para o GitHub Pages.

   ```sh
   npm ci
   npm run build -- --supabase-url https://ID_DO_PROJETO.supabase.co --supabase-key sb_publishable_EXEMPLO --publish
   ```

   Mantenha a chave `service_role` no ambiente do servidor.

## Permissões e registros

Em **Minha conta → Alterar senha**, informe a senha atual e a nova senha. O ConValor confirma a senha atual no Supabase Auth antes de salvar a nova.

Todas as pessoas com conta ativa, inclusive de Consulta, podem atualizar os próprios dados de aniversário e foto.

- Em **Aniversários → Meu aniversário**, escolha dia e mês e clique em **Salvar aniversário**. O calendário abre no mês salvo. O sistema não solicita o ano de nascimento.
- Em **Minha conta → Adicionar foto**, selecione um JPEG, PNG ou WebP de até 3 MB, confira a prévia e clique em **Salvar foto**. A equipe verá essa foto no calendário. Use **Trocar foto** ou **Remover foto** para atualizá-la.

Antes de publicar a interface, aplique a migração `self_service_profiles`. O banco confere a identidade da sessão e a versão do cadastro ao salvar. O armazenamento mantém as fotos em pastas individuais dentro do bucket privado `profile-photos`.

| Perfil | Permissões |
| --- | --- |
| Administrador | Convida e administra perfis, aniversários e fotos. Edita a grade e as férias da equipe, registra canhotos e consulta o relatório de canhotos. |
| Gestão | Exclui cadastros, redefine senhas e copia convites pendentes de Equipe e Consulta. Edita a grade e as férias da equipe, cadastra aniversários, registra canhotos e consulta o relatório de canhotos. |
| Equipe | Edita os próprios horários e férias, registra canhotos e consulta os próprios registros. |
| Consulta | Consulta a grade, as férias, os aniversários e o histórico anterior de canhotos. |

Em **Usuários e permissões**, **Excluir cadastro** arquiva o perfil e encerra o login com a exclusão lógica do Supabase Auth. A senha e os links antigos perdem a validade. O histórico operacional continua ligado ao identificador anterior. Um administrador pode convidar outra vez o mesmo e-mail em **Convidar pessoa**. A nova conta recebe outro identificador e o perfil escolhido no novo convite.

Se uma exclusão anterior tiver deixado o e-mail reservado, o painel pede confirmação antes de encerrar o login antigo e gerar o novo convite. Contas apenas desativadas ou em redefinição de senha mantêm o e-mail reservado. Aplique a migração `find_archived_member_for_invite` antes de publicar a função `invite-member` e o painel.

**Resetar senha** suspende o acesso até a pessoa abrir o link individual, informar `Mudar@123` e salvar uma senha pessoal. O armazenamento das fotos é privado e o painel usa links assinados temporários para exibi-las.

Cada registro de baixa guarda o cedente, o valor em centavos, as NF-es opcionais, os problemas encontrados, os retornos da Sefaz selecionados, a pessoa que salvou e o horário do registro. Em **Gestão → Relatório de canhotos**, a lista de problemas mostra a proporção dos registros com cada problema. O gráfico mostra a participação de cada tipo sobre o total de marcações escolhido. Os totais por cedente reúnem nomes que diferem em maiúsculas ou espaços. O período segue o horário de São Paulo. O histórico anterior conserva as movimentações por canhoto e fica disponível para consulta na própria guia.

## Verificar em ambiente local

Na raiz do projeto, com Supabase CLI e Docker disponíveis, execute `supabase start` e `supabase test db`. O comando `supabase status` indica a URL e a chave pública do serviço local. O Studio local fica em `http://127.0.0.1:54323` e a caixa de e-mail de teste em `http://127.0.0.1:54324`.

Configure o painel local com a chave pública e a URL local informadas pela CLI. Use a porta `3000` ou adicione a URL de desenvolvimento ao Auth. Com duas contas em navegadores ou perfis distintos, deixe a grade aberta nos dois e altere um horário. Depois, confirme que a segunda sessão recebe a atualização, que o acesso de consulta apenas lê e que a conta da equipe pode editar seu horário e suas férias.

O backup Git protege a versão do código. Para recuperar registros operacionais depois da ativação, configure backups e retenção no projeto Supabase.
