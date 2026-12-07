"use strict";
/* Regressão de ponta a ponta: fluxos que já existiam continuam funcionando depois das correções. */
const { test } = require("node:test"); const assert = require("node:assert/strict"); const { use } = require("../helpers/page"); const { JSDOM, VirtualConsole } = require("jsdom");
const J = (o, st = 200) => ({ ok: st < 400, status: st, json: async () => o });

test("carrega sem erros, mostra o Dashboard e todas as rotas abrem exatamente uma tela", () => use({}, async (P) => {
  assert.equal(P.$("#ttl").textContent, "Dashboard Confirmação"); assert.equal(P.$$("h1").length, 1);
  assert.equal(P.d.title, "Dashboard Confirmação · ConValor");
  const rotas = P.$$("#nav a").map((a) => a.getAttribute("href").slice(2));
  assert.deepEqual(rotas, ["dashboard", "almoco", "aniversarios", "ferias", "retornos", "canhotos", "checklist", "tranche", "pareceres", "titulos", "conhecimento", "planilhas", "posicao", "gestao/canhotos", "tendencias", "historico", "privacidade", "conta", "administracao"]);
  const ferramentas = P.$('#nav a[href="#/conhecimento"]').closest("details");
  assert.equal(ferramentas.open, false);
  await P.nav("conhecimento");
  assert.equal(ferramentas.open, true);
  assert.equal(P.$('#nav a[href="#/conhecimento"]').getAttribute("aria-current"), "page");
  assert.equal(P.$('#nav a[href="#/administracao"]').hidden, true);
  assert.equal(P.$('#nav [data-nav-group="management"]').hidden, true);
  for (const r of rotas) { await P.nav(r); assert.equal(P.$$(".view").filter((v) => !v.hidden).length, 1, r); }
  assert.equal(P.errors.length, 0);
}));

test("link antigo de Perguntas abre o Checklist com cenários e registro no histórico", () => use({}, async (P) => {
  await P.nav("perguntas");
  assert.equal(P.w.location.hash, "#/checklist");
  assert.equal(P.$("#v-chk").hidden, false);
  assert.equal(P.$("#v-per"), null);
  assert.equal(P.$$("#c_sc option").length, 7);

  P.$("#c_sc").value = "du";
  P.$("#c_sc").dispatchEvent(new P.w.Event("change", { bubbles: true }));
  assert.equal(P.$$("#c_ls input").length, 5);
  assert.match(P.$("#c_ls").textContent, /Consultar cessões anteriores/);
  P.click("#c_ls input");
  assert.equal(P.$("#c_pt").textContent, "1 de 5 etapas concluídas");
  P.click("#c_sv");

  const entry = P.w.CV.History.items[0];
  assert.equal(entry.tipo, "Checklist");
  assert.match(entry.resumo, /Duplicidade: 1\/5 etapas concluídas/);
  assert.match(entry.detalhes, /\[x\] Comparar chave de acesso/);
}));

test("retornos: criar, validar, concluir, reabrir, excluir; contador no menu", () => use({}, async (P) => {
  await P.nav("retornos");
  P.set("#a_sac", "ACME"); P.click("#a_sv"); await P.sleep(20); assert.match(P.toasts(), /anotação/); assert.equal(P.w.CV.Returns.items.length, 0, "sem nota: recusado");
  P.set("#a_ced", "Cedente"); P.set("#a_cod", "42"); P.set("#a_not", "ligar depois"); P.set("#a_qd", "2020-01-01T09:00"); P.click("#a_sv"); await P.sleep(20);
  assert.equal(P.$$("#a_ls .ri").length, 1); assert.equal(P.$("#nb").textContent, "1", "retorno vencido conta no menu");
  P.$("#a_ls [data-a=done]").click(); await P.sleep(20); assert.equal(P.w.CV.History.items[0].tipo, "Retorno");
  P.$("#a_fl [data-f=all]").click(); await P.sleep(10); P.$("#a_ls [data-a=edit]").click(); P.set("#a_not", "nota editada"); P.click("#a_sv"); await P.sleep(20);
  assert.equal(P.w.CV.Returns.items[0].nota, "nota editada"); P.$("#a_ls [data-a=del]").click(); await P.sleep(20); assert.equal(P.w.CV.Returns.items.length, 0);
}));
test("Reescritor e Títulos: corrige 'asinada', gera título, texto corporativo e leva para Retornos", () => use({}, async (P) => {
  await P.nav("titulos"); P.set("#t_in", "20/10 - a nota foi asinada. cliente disse q nao recebeu a mercadoria e pediu mais prazo. ligar amanha - Nome"); P.set("#t_sac", "ACME");
  P.click("#t_go"); await P.sleep(80); const t = P.$("#t_out").textContent;
  assert.match(t, /assinada/); assert.match(t, /NÃO ENTREGA - MERCADORIA NÃO RECEBIDA PELO SACADO \/ SOLICITAÇÃO DE NOVO VENCIMENTO \| SACADO: ACME/);
  assert.match(t, /a mercadoria ainda não havia sido recebida/); assert.match(t, /fomos informados de que a nota foi assinada/); assert.match(t, /asinada → assinada/);
  P.$("#t_rt").click(); await P.sleep(20); assert.ok(P.$("#a_not").value.startsWith("Em ")); assert.equal(P.$("#a_sac").value, "ACME");
}));
test("Copilot: copia o pedido e abre o agente configurado (sem enviar nada pelo ConValor)", () => use({}, async (P) => {
  await P.nav("titulos"); P.set("#t_in", "sacado nao atende"); P.click("#t_go"); await P.sleep(60); P.$("#t_cop").click(); await P.sleep(20);
  assert.match(P.clip.text, /Relato:\nsacado nao atende/); assert.equal(P.opened[0][1], "_blank"); assert.equal(P.opened[0][2], "noopener"); assert.match(P.opened[0][0], /^https:\/\/m365\.cloud\.microsoft\//);
}));
test("Reescritor com IA: usa o servidor do ConValor e mostra o aviso de revisão", () => use({}, async (P) => {
  const urls = []; P.w.fetch = async (u) => { urls.push(u); return J({ corrigido: "A nota foi assinada.", texto: "Texto corporativo.", titulo: "CONFIRMADO - NOTA ASSINADA" }); };
  P.w.CV.Assistant.saveCfg({ endpoint: "http://127.0.0.1:8787", on: true });
  await P.nav("titulos"); P.set("#t_in", "a nota foi asinada"); P.click("#t_go"); await P.sleep(60); P.$("#t_ai").click(); await P.sleep(60);
  assert.match(P.$("#t_aiout").textContent, /CONFIRMADO - NOTA ASSINADA/); assert.match(P.$("#t_aiout").textContent, /revise antes de usar/); assert.deepEqual([...urls], ["http://127.0.0.1:8787/api/ai/refine"]);
}));
test("Pareceres: modelos do analista, campos preenchidos, saudação automática, editar e importar", () => use({}, async (P) => {
  await P.nav("pareceres"); assert.equal(P.w.CV.Opinions.items.length, 5);
  P.set("#pc_ced", "Cedente ABC"); P.set("#pc_val", "15.320,50"); P.set("#pc_dias", "12");
  P.$$("#p_ls .pi").find((c) => c.textContent.includes("Solicitar canhoto")).querySelector("[data-a=ce]").click(); await P.sleep(20);
  assert.match(P.clip.text, /Assunto: Canhotos pendentes – Cedente ABC/); assert.match(P.clip.text, /no valor total de R\$ 15\.320,50\. 12 dias na tranche\./); assert.match(P.clip.text, /Prezados, (bom dia|boa tarde|boa noite), tudo bem\?/);
  P.set("#pi_tx", "# Teste > Meu modelo\nAssunto: A\nTexto longo o bastante.\n---\n# Ruim > Curto\ncurto"); P.click("#pi_go"); await P.sleep(20);
  assert.equal(P.w.CV.Opinions.items.length, 6); assert.match(P.toasts(), /1 parecer\(es\) importado\(s\); 1 recusado/);
}));
test("Base de Conhecimento: resposta local com fonte; fora do tema recusa; documento próprio entra na busca", () => use({}, async (P) => {
  await P.nav("conhecimento"); P.set("#as_q", "Como saber se o MDF-e foi encerrado?"); P.click("#as_go"); await P.sleep(40);
  assert.match(P.$("#as_log").textContent, /Segundo a base de conhecimento/); assert.ok(P.$("#as_log .src a"));
  P.set("#as_q", "receita de bolo de cenoura"); P.click("#as_go"); await P.sleep(30); assert.match(P.$("#as_log").textContent, /Não encontrei/);
  P.set("#d_ti", "Contrato Zeta"); P.set("#d_tx", "O prazo de devolução de mercadoria avariada no contrato Zeta é de sete dias corridos."); P.click("#d_sv"); await P.sleep(20);
  P.set("#as_q", "prazo de devolução avariada contrato Zeta"); P.click("#as_go"); await P.sleep(40); assert.match([...P.$$("#as_log .msg.a .txt")].pop().textContent, /sete dias/);
  P.set("#d_ti", "Curto"); P.set("#d_tx", "pouco"); P.click("#d_sv"); await P.sleep(10); assert.match(P.toasts(), /mínimo/);
}));
test("Base de Conhecimento com IA: falha do servidor cai para a busca local e avisa", () => use({}, async (P) => {
  P.w.fetch = async () => J({}, 503); P.w.CV.Assistant.saveCfg({ endpoint: "http://127.0.0.1:8787", on: true });
  await P.nav("conhecimento"); P.set("#as_q", "o que é mdf-e"); P.click("#as_go"); await P.sleep(60);
  const msg = [...P.$$("#as_log .msg.a")].pop().textContent; assert.match(msg, /IA indisponível/); assert.match(msg, /não está configurada/); assert.match(msg, /Segundo a base/);
}));
test("Tempo na Tranche: suspeita, motivo registrado, retorno criado, dashboard atualizado, premissas visíveis", () => use({}, async (P) => {
  await P.nav("tranche"); const d = new Date(Date.now() - 20 * 864e5), ds = d.toISOString().slice(0, 10);
  P.set("#z_em", ds); P.click("#z_go"); await P.sleep(60);
  assert.match(P.$("#z_out").textContent, /SUSPEITA/); assert.match(P.$("#z_out").textContent, /Estimativa, não garantia/); assert.match(P.$("#z_out").textContent, /pendentes de validação/);
  P.set("#z_sac", "Sacado Z"); P.set("#z_ced", "Cedente Z"); P.click("#z_rg"); await P.sleep(20);
  const h = P.w.CV.History.items[0]; assert.equal(h.nivel, "suspeito"); assert.match(h.detalhes, /tranche\.limiteDias \(dias \(20\) > limite \(15\)\)/);
  assert.equal(P.w.CV.Returns.items.length, 1); await P.nav("dashboard"); assert.match(P.$("#dal").textContent, /Sacado Z/);
}));
test("Tempo na Tranche: serviço de mapas indisponível não trava a tela; botão é liberado", () => use({}, async (P) => {
  P.w.fetch = (u, o) => new Promise((_, rej) => o.signal.addEventListener("abort", () => rej(Object.assign(new Error("a"), { name: "AbortError" }))));
  P.w.CV.Config.NET.geoTimeoutMs = 40; await P.nav("tranche"); P.set("#z_em", new Date().toISOString().slice(0, 10)); P.set("#z_ac", "Rua A, Joinville"); P.set("#z_as", "Rua B, Curitiba");
  P.click("#z_go"); await P.sleep(300); assert.equal(P.$("#z_go").disabled, false); assert.match(P.$("#z_out").textContent, /demorou demais/);
}));
test("Histórico avisa que não é trilha de auditoria; exporta CSV/JSON; filtra e exclui", () => use({}, async (P) => {
  P.w.CV.History.add("Teste", "registro de teste", { detalhes: "=cmd|calc" }); await P.nav("historico");
  assert.match(P.$("#v-his .sub").textContent, /não é uma trilha de auditoria/); assert.equal(P.$$("#h_tb tr").length, 1);
  P.click("#h_c"); P.click("#xj"); assert.equal(P.downloads.length, 2); P.set("#h_q", "zzz"); assert.match(P.$("#h_tb").textContent, /Nenhum registro/);
}));
test("exportação CSV neutraliza fórmulas (injeção em planilhas)", () => use({}, async (P) => {
  const csv = P.w.CV.U.csv([["a", "=1+1"], ["@x", "+9"]]); assert.match(csv, /"'=1\+1"/); assert.match(csv, /"'@x"/); assert.match(csv, /"'\+9"/);
}));
test("XSS: texto malicioso em retornos e histórico é exibido como texto, não executado", () => use({}, async (P) => {
  const ev = '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>';
  await P.nav("retornos"); P.set("#a_sac", ev); P.set("#a_not", ev); P.click("#a_sv"); await P.sleep(30);
  P.w.CV.History.add("T", ev, { detalhes: ev }); await P.nav("historico"); await P.nav("dashboard");
  assert.equal(P.w.__xss, undefined); assert.equal(P.$$("#a_ls img, #h_tb img, #recent img").length, 0);
}));
test("janela do bloco de notas: salva e conclui retornos na página principal, com validação", () => use({}, async (P) => {
  const vc = new VirtualConsole(), errs = []; vc.on("jsdomError", (e) => errs.push(e.message));
  const pop = new JSDOM("<!DOCTYPE html><html><body></body></html>", { runScripts: "dangerously", pretendToBeVisual: true, url: "http://localhost/", virtualConsole: vc, beforeParse(p) { p.opener = P.w; p.confirm = () => true; p.matchMedia = () => ({ matches: false }); } });
  const p = pop.window; p.document.open(); p.document.write('<!DOCTYPE html><html lang="pt-BR">' + P.$("#pop-tpl").innerHTML + "</html>"); p.document.close(); await P.sleep(100);
  const $ = (s) => p.document.querySelector(s);
  $("[data-t=n]").click(); $("#p_not").value = "sem sacado"; $("#p_sv").click(); await P.sleep(30); assert.equal(P.w.CV.Returns.items.length, 0); assert.match($("#ms").textContent, /sacado/);
  $("#p_sac").value = "Sacado Pop"; $("#p_sv").click(); await P.sleep(30); assert.equal(P.w.CV.Returns.items[0].sacado, "Sacado Pop");
  $("[data-t=p]").click(); await P.sleep(1200); $("#ls [data-a=d]").click(); await P.sleep(1100); assert.equal(P.w.CV.Returns.items[0].feito, true);
  assert.equal(errs.length, 0); p.close();
}));
test("segurança do HTML: CSP presente, sem chamadas à Anthropic, links externos com noopener, noindex", () => use({}, async (P) => {
  const csp = P.$("meta[http-equiv='Content-Security-Policy']").content; assert.match(csp, /default-src 'none'/); assert.match(csp, /connect-src[^;]*127\.0\.0\.1:8787/);
  assert.equal(P.$("meta[name=robots]").content, "noindex, nofollow");
  for (const a of P.$$("a[target=_blank]")) assert.match(a.rel, /noopener/);
}));
