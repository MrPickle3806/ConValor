# ConValor

Ferramenta de apoio operacional à confirmação de recebíveis (FIDC). HTML + CSS + JavaScript puro no navegador, com um servidor opcional (Node, sem dependências) para a IA.

> **Limites desta versão:** os dados ficam no `localStorage` do navegador (sem criptografia, sem login, sem sincronização) e o Histórico **não** é trilha de auditoria. Para uso corporativo com dados reais é preciso backend com autenticação. Veja `docs/`.

## Como usar
- **Arquivo único:** abra `dist/convalor.html` (gerado por `python3 build.py`).
- **Desenvolvimento:** abra `index.html` (carrega `src/` direto) e edite os arquivos.
- **IA (opcional):** `ANTHROPIC_API_KEY=... npm run server` e configure o endereço na Base de Conhecimento. Detalhes em `docs/SEGURANCA-IA-BACKEND.md`.
- **Testes:** `npm install && npm test` (84 testes). Resultados em `docs/TESTES.md`.

## Estrutura e separação de responsabilidades
```
ConValor/
├── index.html              estrutura da página (casca, telas, modelo da janela de notas)
├── assets/                 css/styles.css (apresentação) · img/ (logo)
├── src/
│   ├── config/             config.js — chaves, limites, endereços e PARÂMETROS DE REGRAS (origem e status)
│   ├── core/               util · storage (camada de persistência com adapter) · bus (eventos) · router
│   ├── validators/         validadores reutilizáveis (retorno, histórico, documento, parecer, backup)
│   ├── data/               dados estáticos: regras do reescritor, base de conhecimento, modelos de e-mail, dicionário
│   ├── models/             regras de negócio e dados (sem DOM): history, returns, docs, opinions, tranche, rules, speller, knowledge, assistant (só configuração)
│   ├── services/           integrações externas (rede): maps (Nominatim/OSRM), ai (servidor de IA)
│   ├── views/              só desenham a tela
│   ├── controllers/        ligam eventos da tela → modelos/serviços → views
│   └── main.js             rotas e inicialização
├── server/index.js         servidor de IA (chave só no ambiente, validação, limite, tempo limite)
├── tests/                  unit · integration · server · quality · e2e · audit
├── tools/                  gerar_dicionario.py · pdf_para_base.py
├── docs/                   AUDITORIA · PERSISTENCIA · REGRAS · SEGURANCA-IA-BACKEND · TESTES
└── build.py                gera dist/convalor.html (arquivo único)
```
Regras de dependência: **views** não conhecem modelos; **modelos** não tocam o DOM nem a rede; **serviços** isolam a rede (tempo limite, validação de resposta); **controllers** orquestram; o navegador **nunca** fala com a Anthropic.

## Pendências conhecidas
Autenticação/autorização, auditoria protegida, banco central e backups automáticos; validação documental das regras (`docs/REGRAS.md`); dividir o CSS e os modelos HTML em arquivos próprios e migrar para módulos ES; testes em navegador real e de acessibilidade. Lista completa em `docs/AUDITORIA.md`.
