"use strict";
const { test } = require("node:test"); const assert = require("node:assert/strict"); const { use } = require("../helpers/page");
const J = (obj, status = 200) => ({ ok: status < 400, status, json: async () => obj });
const EP = "http://127.0.0.1:8787";
const enable = (P) => P.w.CV.Assistant.saveCfg({ endpoint: EP, on: true });
const res = [{ doc: { titulo: "MDF-e", texto: "texto do trecho", fonte: { nome: "SEFAZ" } }, score: 5 }];

test("ask: chama SOMENTE o servidor do ConValor, sem chave de API, e valida a resposta", () => use({}, async (P) => {
  enable(P); const calls = [];
  P.w.fetch = async (u, o) => { calls.push({ u, o }); return J({ texto: "  Resposta [1]  " }); };
  assert.equal(await P.w.CV.AiService.ask("o que é mdf-e", res), "Resposta [1]");
  assert.equal(calls[0].u, EP + "/api/ai/ask");
  const h = calls[0].o.headers; assert.equal(h["x-api-key"], undefined); assert.equal(h.authorization, undefined);
  assert.doesNotMatch(calls[0].u, /anthropic/); const body = JSON.parse(calls[0].o.body);
  assert.equal(body.pergunta, "o que é mdf-e"); assert.equal(body.trechos[0].titulo, "MDF-e"); assert.equal(body.system, undefined, "o prompt de sistema não é controlado pelo navegador");
}));
test("token de acesso vai no cabeçalho, só da memória (nunca no armazenamento)", () => use({}, async (P) => {
  enable(P); P.w.CV.Assistant.token = "tok-secreto-123"; let h;
  P.w.fetch = async (u, o) => { h = o.headers; return J({ texto: "ok" }); };
  await P.w.CV.AiService.ask("q", res); assert.equal(h.authorization, "Bearer tok-secreto-123");
  const tudo = JSON.stringify(Object.assign({}, P.w.localStorage)); assert.doesNotMatch(tudo, /tok-secreto-123/);
}));
test("erros HTTP viram mensagens compreensíveis", () => use({}, async (P) => {
  enable(P);
  for (const [st, re] of [[401, /token/], [403, /token/], [429, /muitas solicitações/], [400, /recusou o pedido/], [503, /não está configurada/], [504, /demorou/], [500, /não conseguiu responder/]]) {
    P.w.fetch = async () => J({}, st);
    await assert.rejects(P.w.CV.AiService.ask("q", res), (e) => re.test(e.message) && e.friendly === true, "status " + st);
  }
}));
test("rede fora do ar e tempo limite", () => use({}, async (P) => {
  enable(P); P.w.fetch = async () => { throw new TypeError("rede"); };
  await assert.rejects(P.w.CV.AiService.ask("q", res), /não foi possível conectar/);
  P.w.CV.Config.AI.timeoutMs = 40; P.w.fetch = (u, o) => new Promise((_, rej) => o.signal.addEventListener("abort", () => rej(Object.assign(new Error("a"), { name: "AbortError" }))));
  await assert.rejects(P.w.CV.AiService.ask("q", res), /demorou mais de/);
}));
test("resposta fora do formato é recusada (JSON inválido, sem texto, texto vazio)", () => use({}, async (P) => {
  enable(P);
  P.w.fetch = async () => ({ ok: true, status: 200, json: async () => { throw new Error("x"); } }); await assert.rejects(P.w.CV.AiService.ask("q", res), /fora do formato/);
  for (const bad of [{}, { texto: 5 }, { texto: "   " }, null]) { P.w.fetch = async () => J(bad); await assert.rejects(P.w.CV.AiService.ask("q", res), /fora do formato/); }
}));
test("chamadas duplicadas da mesma operação são bloqueadas enquanto a primeira não termina", () => use({}, async (P) => {
  enable(P); let n = 0, free; P.w.fetch = () => { n++; return new Promise((r) => { free = () => r(J({ texto: "ok" })); }); };
  const a = P.w.CV.AiService.ask("q", res); await P.sleep(10);
  await assert.rejects(P.w.CV.AiService.ask("q", res), /já existe uma solicitação/); free(); await a; assert.equal(n, 1);
  P.w.fetch = async () => J({ texto: "de novo" }); assert.equal(await P.w.CV.AiService.ask("q", res), "de novo");   // libera depois
}));
test("refine: exige texto; título e corrigido são opcionais", () => use({}, async (P) => {
  enable(P); P.w.fetch = async () => J({ texto: "T", titulo: "X - Y" });
  const r = await P.w.CV.AiService.refine("relato", "ctx"); assert.equal(r.texto, "T"); assert.equal(r.titulo, "X - Y"); assert.equal(r.corrigido, "");
  P.w.fetch = async () => J({ titulo: "só título" }); await assert.rejects(P.w.CV.AiService.refine("r", "c"), /fora do formato/);
}));
test("IA desativada: nenhuma chamada é feita", () => use({}, async (P) => {
  let n = 0; P.w.fetch = async () => { n++; return J({ texto: "x" }); };
  await assert.rejects(P.w.CV.AiService.ask("q", res), /não está ativada/); assert.equal(n, 0);
}));
test("configuração: endereço inválido é recusado e a chave nunca é gravada", () => use({}, async (P) => {
  const A = P.w.CV.Assistant;
  for (const u of ["", "ftp://x", "javascript:alert(1)", "http://user:pw@host", "não é url"]) assert.equal(A.saveCfg({ endpoint: u, on: true }), false, u);
  assert.equal(A.saveCfg({ endpoint: "https://ia.empresa.com.br/", on: true, key: "sk-ant-123", model: "x" }), true);
  const salvo = P.w.localStorage.getItem("convalor_ai"); assert.doesNotMatch(salvo, /sk-ant|key|model/); assert.match(salvo, /ia\.empresa\.com\.br"/);
}));
