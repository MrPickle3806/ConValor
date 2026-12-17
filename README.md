# ConValor

Ferramenta de apoio operacional à confirmação de recebíveis (FIDC). O menu lateral reúne Equipe, Operação, Ferramentas, Acompanhamento e Acesso.

## Desenvolvimento e publicação

1. Instale Node.js 24.15 ou posterior da série 24 e Python 3. Execute `npm ci`.
2. Para trabalhar a partir do código-fonte, execute `python3 -m http.server 3000` e abra `http://localhost:3000/app.html`.
3. Execute `npm test`. O build com `npm run build` gera os arquivos autossuficientes `dist/index.html` e `dist/convalor.html`.
4. Para atualizar o HTML da raiz servido pelo GitHub Pages, gere-o com `npm run build -- --publish` usando a configuração da área compartilhada abaixo. Inclua `index.html` no commit.

O servidor opcional de IA é iniciado com `npm run server` e usa `ANTHROPIC_API_KEY` no ambiente do servidor. O build aceita `--ai-origin` para liberar a origem desse servidor.

## Área compartilhada

A grade de almoço recebe mudanças em tempo real. A equipe também consulta aniversários, registra férias e lança baixas, problemas e retornos da Sefaz na guia Canhotos ou no bloco de notas. O menu **Gestão** reúne o relatório de canhotos para os perfis de Gestão e Administrador. As contas são criadas por convite. A configuração do Supabase e do primeiro administrador está em [supabase/README.md](supabase/README.md).

Ao gerar o HTML para um projeto Supabase configurado, forneça `CONVALOR_SUPABASE_URL` e `CONVALOR_SUPABASE_PUBLISHABLE_KEY` ao build. Use a chave pública do projeto. O HTML gerado sem essa configuração exibe a instrução de ativação nas guias compartilhadas.

O arquivo `app.html` define as telas. `assets/` contém o estilo e os recursos visuais. `src/` separa modelos, serviços, views e controllers. `supabase/` contém as migrações e a função de convite. `index.html` é o resultado do build para publicação.

## Voltar à versão anterior

A versão publicada antes dos retornos da Sefaz e da seção Gestão está disponível no GitHub. [Backup da versão anterior](https://github.com/MrPickle3806/ConValor/tree/backup/antes-sefaz-gestao-2026-12-03)

A branch [backup/antes-ajustes-usabilidade-2026-12-02](https://github.com/MrPickle3806/ConValor/tree/backup/antes-ajustes-usabilidade-2026-12-02) guarda a versão publicada antes dos ajustes de usabilidade e do novo formulário de canhotos.

A branch [backup/antes-guias-2026-12-02](https://github.com/MrPickle3806/ConValor/tree/backup/antes-guias-2026-12-02) preserva a versão anterior no commit `1cbce822dd3594c0d841136d2f7f9aed30416cba`. Se a atualização já tiver sido integrada, reverta o pull request no GitHub ou restaure o `index.html` dessa branch em um novo commit para republicar a interface anterior.

A cópia no GitHub protege o código. A guia **Privacidade e Dados** exporta os dados do navegador em JSON. As cópias dos dados da área compartilhada são feitas no Supabase.
