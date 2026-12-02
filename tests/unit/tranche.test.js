"use strict";
const { test } = require("node:test"); const assert = require("node:assert/strict"); const { page } = require("../helpers/page");
let P, T, C;
test.before(async () => { P = await page(); T = P.w.CV.Tranche; C = P.w.CV.Config; });
test.after(() => P.w.close());

test("parâmetros de regra têm origem e status (nada é apresentado como política aprovada)", () => {
  const todos = [...Object.values(C.RULES.tranche), ...Object.values(C.RULES.transporte)];
  assert.ok(todos.length >= 6);
  for (const r of todos) { assert.ok(r.origem && r.status && r.responsavel && r.unidade); assert.match(r.status, /pendente/); }
  assert.equal(C.RULES.tranche.limiteDias.valor, 15);   // valor atual preservado: não foi alterado
});
test("classify: limites sem rota (limite 15, antecedência 3)", () => {
  for (const [dias, nv] of [[0, "normal"], [11, "normal"], [12, "atencao"], [15, "atencao"], [16, "suspeito"], [40, "suspeito"]]) assert.equal(T.classify(dias, 15, null).nv, nv, "dias=" + dias);
});
test("classify: limite personalizado", () => {
  assert.equal(T.classify(8, 10, null).nv, "atencao"); assert.equal(T.classify(6, 10, null).nv, "normal"); assert.equal(T.classify(7, 10, null).nv, "atencao"); assert.equal(T.classify(11, 10, null).nv, "suspeito");
});
test("classify: rota curta e longa (viagem = ceil(h / 10); esperado = viagem + 2)", () => {
  const curta = { km: 100, h: 1.3 }, longa = { km: 3000, h: 41 };
  let c = T.classify(3, 15, curta); assert.equal(c.via, 1); assert.equal(c.esp, 3); assert.equal(c.nv, "normal");
  c = T.classify(4, 15, curta); assert.equal(c.nv, "atencao"); assert.equal(c.regras[0].id, "transporte.prazoEsperado");
  c = T.classify(4, 15, longa); assert.equal(c.via, 5); assert.equal(c.esp, 7); assert.equal(c.nv, "normal");
  c = T.classify(8, 15, longa); assert.equal(c.nv, "atencao");
});
test("classify registra o MOTIVO (regra acionada e a condição com valores)", () => {
  const c = T.classify(20, 15, null); assert.equal(c.regras[0].id, "tranche.limiteDias"); assert.match(c.regras[0].condicao, /20.*15/);
  assert.equal(T.classify(2, 15, null).regras.length, 0);
});
test("viagem: ignora rota inválida (NaN, zero, negativa, ausente)", () => {
  for (const rt of [null, { h: NaN }, { h: 0 }, { h: -3 }, {}, { h: Infinity }]) assert.equal(T.viagem(rt), null);
});
test("diff: datas válidas e inválidas", () => {
  assert.equal(T.diff("2026-10-01", "2026-10-16"), 15); assert.equal(T.diff("2026-10-16", "2026-10-01"), -15);
  assert.ok(Number.isNaN(T.diff("", "2026-10-01"))); assert.ok(Number.isNaN(T.diff("lixo", "2026-10-01")));
});
