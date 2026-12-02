"use strict";
const { test } = require("node:test"); const assert = require("node:assert/strict"); const { use, page } = require("../helpers/page");

function seed(P) {
  const CV = P.w.CV;
  CV.Returns.add({ sacado: "ACME", cedente: "Cedente X", nota: "ligar amanhã", quando: "2026-11-01T09:00" });
  CV.History.add("Tranche", "ACME: 20 dia(s) · Suspeito", { nivel: "suspeito", detalhes: "d" });
  CV.Docs.add("Manual", "texto do manual interno com mais de trinta caracteres", 30);
  P.w.CV.Store.set("convalor_notepad", "bloco de notas");
}
async function restoreFile(P, content, size) {
  const f = new P.w.File([content], "backup.json", { type: "application/json" });
  if (size) Object.defineProperty(f, "size", { value: size });
  const input = P.$("#pv_file"); Object.defineProperty(input, "files", { value: [f], configurable: true });
  input.dispatchEvent(new P.w.Event("change")); await P.sleep(80);
}
const snapshot = (P) => JSON.stringify({ h: P.w.localStorage.getItem("credops_hist"), r: P.w.localStorage.getItem("credops_ret"), d: P.w.localStorage.getItem("convalor_docs"), n: P.w.localStorage.getItem("convalor_notepad"), p: P.w.localStorage.getItem("convalor_pareceres") });

test("backup v3 tem formato, versão e integridade; restaura de fato os dados (ida e volta)", () => use({}, async (P) => {
  seed(P); const b = P.w.CV.PrivacyController.build();
  assert.equal(b.formato, "convalor-backup"); assert.equal(b.versao, 3); assert.match(b.integridade, /^[0-9a-f]{8}$/);
  const json = JSON.stringify(b);
  // apaga tudo
  P.w.CV.Returns.replaceAll([]); P.w.CV.History.replaceAll([]); P.w.CV.Docs.replaceAll([]); P.w.CV.Store.set("convalor_notepad", "");
  assert.equal(P.w.CV.Returns.items.length, 0);
  await restoreFile(P, json);
  assert.equal(P.w.CV.Returns.items.length, 1); assert.equal(P.w.CV.Returns.items[0].sacado, "ACME");
  assert.equal(P.w.CV.History.items.length, 1); assert.equal(P.w.CV.Docs.items.length, 1);
  assert.equal(P.w.CV.Store.get("convalor_notepad"), "bloco de notas"); assert.match(P.toasts(), /restaurado/);
  assert.equal(P.errors.length, 0);
}));
test("restauração baixa um backup de segurança dos dados atuais antes de substituir", () => use({}, async (P) => {
  seed(P); const json = JSON.stringify(P.w.CV.PrivacyController.build());
  await restoreFile(P, json); assert.ok(P.downloads.some((d) => /antes_da_restauracao/.test(d.name)));
}));
test("o usuário vê o resumo do que será substituído e pode cancelar sem alterar nada", async () => {
  let msg = ""; const P = await page({ confirm: (m) => { msg = m; return false; } });
  try {
    seed(P); const json = JSON.stringify(P.w.CV.PrivacyController.build()); P.w.CV.Returns.add({ sacado: "Outro", nota: "extra" });
    const antes = snapshot(P); await restoreFile(P, json);
    assert.match(msg, /SUBSTITUIR/); assert.match(msg, /Retornos: 2 → 1/); assert.match(msg, /Documentos: 1 → 1/);
    assert.equal(snapshot(P), antes); assert.match(P.toasts(), /cancelada/); assert.equal(P.downloads.length, 0);
  } finally { P.w.close(); }
});
test("arquivos inválidos são recusados SEM alterar nenhum dado", () => use({}, async (P) => {
  seed(P); const good = P.w.CV.PrivacyController.build(), antes = snapshot(P);
  const casos = {
    "não é JSON": "{isso não é json", "JSON de outro tipo": JSON.stringify({ a: 1 }), "app errado": JSON.stringify({ ...good, app: "Outro" }),
    "versão futura": JSON.stringify({ ...good, versao: 9 }), "lista inválida": JSON.stringify({ ...good, retornos: "x" }),
    "item inválido (retorno sem nota)": JSON.stringify({ ...good, versao: 2, retornos: [{ id: "z", sacado: "S" }] }),
    "item inválido (histórico sem data)": JSON.stringify({ ...good, versao: 2, historico: [{ id: "h", tipo: "X" }] }),
    "adulterado (integridade)": JSON.stringify({ ...good, retornos: [{ ...good.retornos[0], nota: "ALTERADA" }] }),
    "ids duplicados": JSON.stringify({ ...good, versao: 2, retornos: [good.retornos[0], good.retornos[0]] }),
  };
  for (const [nome, conteudo] of Object.entries(casos)) {
    await restoreFile(P, conteudo);
    assert.equal(snapshot(P), antes, "alterou dados no caso: " + nome);
    assert.match(P.toasts(), /inválido|recusado/, "sem aviso no caso: " + nome);
  }
  assert.equal(P.downloads.length, 0, "não deve baixar backup de segurança quando a validação falha");
}));
test("arquivo grande demais é recusado antes de ser lido", () => use({}, async (P) => {
  seed(P); const antes = snapshot(P); await restoreFile(P, "{}", 11 * 1024 * 1024);
  assert.equal(snapshot(P), antes); assert.match(P.toasts(), /grande demais/);
}));
test("falha ao gravar no meio da restauração volta tudo ao estado anterior", () => use({}, async (P) => {
  seed(P); const b = P.w.CV.PrivacyController.build(); const json = JSON.stringify({ ...b, retornos: [], historico: [] }); b.integridade = null;
  const novo = JSON.parse(json); novo.integridade = P.w.CV.Validate.checksum(JSON.stringify({ historico: [], retornos: [], documentos: novo.documentos, pareceres: novo.pareceres, bloco: novo.bloco }));
  const antes = snapshot(P), S = P.w.CV.Store, orig = S.adapter.set;
  S.adapter.set = (k, v) => { if (k === "convalor_docs") throw new Error("quota"); return orig(k, v); };
  await restoreFile(P, JSON.stringify(novo)); S.adapter.set = orig;
  assert.equal(snapshot(P), antes); assert.match(P.toasts(), /falhou/);
  assert.equal(P.w.CV.Returns.items.length, 1, "memória continua coerente com o armazenamento");
}));
test("backup legado (v2, formato antigo) ainda pode ser restaurado", () => use({}, async (P) => {
  const legado = { app: "ConValor", versao: 2, exportado: "2026-10-01T00:00:00Z", historico: [{ id: "h1", ts: "2026-10-01T10:00:00Z", tipo: "Título", resumo: "x", cats: [], nivel: "", detalhes: "" }], retornos: [{ id: "r1", criado: "2026-10-01T10:00:00Z", feito: false, feitoEm: "", cedente: "", codigo: "1", sacado: "S", nota: "n", quando: "" }], documentos: [], bloco: "" };
  await restoreFile(P, JSON.stringify(legado)); assert.equal(P.w.CV.Returns.items.length, 1); assert.equal(P.w.CV.History.items.length, 1);
}));
test("apagar todos os dados remove chaves, cópias corrompidas e restaura pareceres padrão; tema é preservado", () => use({ storage: { credops_theme: "dark", "credops_ret.corrompido.1": "x", convalor_vocab: "{}" } }, async (P) => {
  seed(P); P.click("#pv_cl"); await P.sleep(30);
  assert.equal(P.w.CV.Returns.items.length, 0); assert.equal(P.w.localStorage.getItem("credops_theme"), "dark");
  assert.equal(P.w.localStorage.getItem("credops_ret.corrompido.1"), null); assert.equal(P.w.localStorage.getItem("convalor_vocab"), null);
  assert.equal(P.w.CV.Opinions.items.length, 5);
}));
