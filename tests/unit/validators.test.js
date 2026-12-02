"use strict";
const { test } = require("node:test"); const assert = require("node:assert/strict"); const { page } = require("../helpers/page");
let P, V;
test.before(async () => { P = await page(); V = P.w.CV.Validate; });
test.after(() => P.w.close());

test("retorno: aceita dado válido e normaliza", () => {
  const r = V.retorno({ sacado: "  ACME ", nota: "ligar amanhã", quando: "2026-10-30T09:00" });
  assert.equal(r.ok, true); assert.equal(r.value.sacado, "ACME"); assert.equal(r.value.feito, false); assert.ok(r.value.id);
});
test("retorno: rejeita sem sacado/código, sem nota, datas inválidas e tipos errados", () => {
  assert.equal(V.retorno({ nota: "x" }).ok, false);
  assert.equal(V.retorno({ sacado: "A" }).ok, false);
  assert.equal(V.retorno({ sacado: "A", nota: "x", quando: "amanhã" }).ok, false);
  assert.equal(V.retorno({ sacado: "A", nota: "x", criado: "lixo" }).ok, false);
  assert.equal(V.retorno({ sacado: "A", nota: "x", feito: "sim" }).ok, false);
  assert.equal(V.retorno({ sacado: { x: 1 }, nota: "x" }).ok, false);
  assert.equal(V.retorno(null).ok, false);
});
test("retorno: limites de tamanho", () => {
  assert.equal(V.retorno({ sacado: "A", nota: "x".repeat(20001) }).ok, false);
  assert.equal(V.retorno({ sacado: "A".repeat(201), nota: "x" }).ok, false);
});
test("histórico: exige tipo e data válidos; nível dentro do conjunto permitido", () => {
  const ok = { ts: new Date().toISOString(), tipo: "Tranche", resumo: "r", nivel: "suspeito", cats: ["Não entrega"] };
  assert.equal(V.historico(ok).ok, true);
  assert.equal(V.historico({ ...ok, ts: "x" }).ok, false);
  assert.equal(V.historico({ ...ok, tipo: "" }).ok, false);
  assert.equal(V.historico({ ...ok, nivel: "ultra" }).ok, false);
  assert.equal(V.historico({ tipo: "X" }).ok, false);
});
test("documento e parecer: obrigatórios, mínimos e limites", () => {
  assert.equal(V.documento({ titulo: "T", texto: "corpo" }).ok, true);
  assert.equal(V.documento({ titulo: "", texto: "corpo" }).ok, false);
  assert.equal(V.documento({ titulo: "T", texto: "curto" }, "", 30).ok, false);
  assert.equal(V.parecer({ titulo: "T", corpo: "texto suficiente" }).value.cat, "Outros");
  assert.equal(V.parecer({ titulo: "T", corpo: "curto" }).ok, false);
});
test("backup v3: checksum correto é aceito; alterado é recusado", () => {
  const p = { historico: [], retornos: [{ id: "a", sacado: "S", nota: "n", criado: "2026-01-01T00:00:00Z" }], documentos: [], pareceres: null, bloco: "x" };
  const b = { app: "ConValor", versao: 3, ...p, integridade: V.checksum(JSON.stringify(p)) };
  assert.equal(V.backup(b).ok, true);
  const adulterado = JSON.parse(JSON.stringify(b)); adulterado.retornos[0].nota = "outra";
  const r = V.backup(adulterado); assert.equal(r.ok, false); assert.match(r.errors.join(" "), /integridade/);
});
test("backup: versão desconhecida, app errado, estrutura inválida e ids duplicados", () => {
  assert.match(V.backup({ app: "ConValor", versao: 9 }).errors[0], /versão/);
  assert.match(V.backup({ app: "Outro", versao: 3 }).errors[0], /não é um backup/);
  assert.equal(V.backup([]).ok, false); assert.equal(V.backup(null).ok, false);
  const dup = { app: "ConValor", versao: 2, historico: [], retornos: [{ id: "a", sacado: "S", nota: "n" }, { id: "a", sacado: "S", nota: "n" }] };
  assert.match(V.backup(dup).errors.join(" "), /duplicado/);
  assert.equal(V.backup({ app: "ConValor", versao: 2, historico: "x", retornos: [] }).ok, false);
});
test("backup legado v2 válido é aceito", () => {
  assert.equal(V.backup({ app: "ConValor", versao: 2, historico: [], retornos: [], documentos: [] }).ok, true);
});
