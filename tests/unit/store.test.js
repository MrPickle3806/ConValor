"use strict";
const { test } = require("node:test"); const assert = require("node:assert/strict"); const { page } = require("../helpers/page");

test("JSON corrompido é guardado em cópia antes de seguir (não se perde o original)", async () => {
  const bad = '[{"id":"a","sacado":"IMPORTANTE","nota":"x"';   // truncado
  const P = await page({ storage: { credops_ret: bad } });
  const copias = P.w.CV.Store.keys().filter((k) => k.startsWith("credops_ret.corrompido."));
  assert.equal(copias.length, 1); assert.equal(P.w.localStorage.getItem(copias[0]), bad);
  assert.match(P.toasts(), /corrompidos/);
  P.set("#a_sac", "Novo"); P.set("#a_not", "nota nova"); P.click("#a_sv"); await P.sleep(30);
  assert.equal(P.w.localStorage.getItem(copias[0]), bad, "a cópia continua intacta depois de gravar dados novos");
  assert.equal(P.w.CV.Returns.items.length, 1);
  assert.equal(P.errors.length, 0); P.w.close();
});
test("no máximo 3 cópias de dados corrompidos por chave", async () => {
  const P = await page();
  const S = P.w.CV.Store; for (let i = 0; i < 5; i++) { P.w.localStorage.setItem("k", "{ruim" + i); S.json("k", null); await P.sleep(3); }
  assert.ok(S.keys().filter((k) => k.startsWith("k.corrompido.")).length <= 3); P.w.close();
});
test("setMany é tudo-ou-nada: falha no meio devolve o estado anterior", async () => {
  const P = await page(); const S = P.w.CV.Store;
  S.set("a", "1"); S.set("b", "2");
  const orig = S.adapter.set; S.adapter.set = (k, v) => { if (k === "c") throw new Error("cheio"); return orig(k, v); };
  const r = S.setMany({ a: "10", b: "20", c: "30" });
  S.adapter.set = orig;
  assert.equal(r.ok, false); assert.equal(S.get("a"), "1"); assert.equal(S.get("b"), "2"); assert.equal(S.get("c", null), null); P.w.close();
});
test("falha de gravação é informada e não deixa o item só na memória (Returns.add)", async () => {
  const P = await page(); const S = P.w.CV.Store, orig = S.adapter.set;
  S.adapter.set = () => { throw new Error("quota"); };
  const r = P.w.CV.Returns.add({ sacado: "A", nota: "n" }); S.adapter.set = orig;
  assert.equal(r.ok, false); assert.equal(P.w.CV.Returns.items.length, 0); P.w.close();
});
test("get/set não lançam quando o armazenamento está bloqueado", async () => {
  const P = await page(); const S = P.w.CV.Store;
  S.adapter = { get() { throw new Error("bloqueado"); }, set() { throw new Error("bloqueado"); }, remove() { throw new Error("x"); }, keys() { throw new Error("x"); } };
  assert.equal(S.get("x", "padrão"), "padrão"); assert.equal(S.set("x", "1"), false); assert.equal(S.keys().length, 0); assert.equal(S.json("x", 7), 7); P.w.close();
});
