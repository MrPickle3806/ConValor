"use strict";
/* Conjunto de perguntas e respostas esperadas da base de conhecimento (qualidade da busca e honestidade da resposta). */
const { test } = require("node:test"); const assert = require("node:assert/strict"); const { page } = require("../helpers/page");
let P, K, KB;
test.before(async () => { P = await page(); K = P.w.CV.Knowledge; KB = P.w.CV.Data.KB; });
test.after(() => P.w.close());

const CASOS = [
  ["Como saber se o MDF-e foi encerrado?", "mdfe-enc"], ["O que é a chave de acesso?", "chave"], ["O sacado não reconhece o pedido, o que verifico?", "pedido"],
  ["O que significa desconhecimento da operação?", "manifestacao"], ["Qual a diferença entre nota fiscal e conhecimento de transporte?", "nfe-cte"],
  ["Quantos dias é aceitável na tranche?", "regra15"], ["Canhoto assinado vale como comprovante?", "comprovante"], ["O que é um FIDC?", "fidc"],
  ["DANFE substitui a nota?", "danfe"], ["A nota pode ser cancelada?", "cancelamento"], ["O que mudou no CT-e 4.0?", "cte4"], ["O que é CC-e?", "cce"],
  ["O que é prorrogação?", "prorrogacao"], ["O que é borderô?", "bordero"], ["Mercadoria não entregue, o que fazer?", "nao-entregue"],
];
test("a busca traz o artigo esperado em 1º lugar em pelo menos 85% das perguntas e no top 3 em todas", () => {
  let top1 = 0; const falhas = [];
  for (const [q, id] of CASOS) { const r = K.search(q, 3).map((x) => x.doc.id); if (r[0] === id) top1++; if (!r.includes(id)) falhas.push(q + " → " + r.join(",")); }
  assert.deepEqual([...falhas], [], "fora do top 3"); assert.ok(top1 / CASOS.length >= 0.85, `top1 = ${top1}/${CASOS.length}`);
});
test("assuntos fora da base: sem resposta (o sistema informa a limitação em vez de inventar)", () => {
  for (const q of ["receita de bolo de cenoura", "qual a capital da França", "resultado do jogo de ontem", "como instalar o windows", "previsão do tempo amanhã"]) assert.equal(K.answer(q, K.search(q, 5)), null, q);
});
test("a resposta local é extrativa: só contém frases dos artigos citados (nada inventado)", () => {
  for (const [q] of CASOS) {
    const res = K.search(q, 5), ans = K.answer(q, res); assert.ok(ans, q);
    const corpo = ans.slice(("Segundo a base de conhecimento (" + res[0].doc.titulo + "): ").length).split("\n\n")[0];
    const texto = res[0].doc.texto.replace(/\s+/g, " "); for (const frase of corpo.split(/(?<=[.!?])\s+/).filter(Boolean)) assert.ok(texto.includes(frase.trim()), "frase fora da fonte em: " + q + " | " + frase);
  }
});
test("todo artigo tem fonte e nível de confiança; só 'oficial' aponta para página da Fazenda efetivamente consultada", () => {
  const niveis = new Set(["oficial", "secundaria", "conferir", "interno"]);
  for (const k of KB) { assert.ok(niveis.has(k.nivel), k.id); assert.ok(k.fonte && k.fonte.nome, k.id); assert.ok(k.texto.length > 40, k.id); if (k.nivel !== "interno") assert.match(k.fonte.url, /^https:\/\//, k.id); }
  assert.deepEqual(new Set(KB.map((k) => k.id)).size, KB.length, "ids duplicados");
  const oficiais = KB.filter((k) => k.nivel === "oficial").map((k) => k.id).sort(); assert.deepEqual([...oficiais], ["cte", "mdfe"]);
});
test("documento do usuário é indexado e citado como 'Documento próprio'", async () => {
  P.w.CV.Docs.add("Contrato Zeta", "O prazo de devolução de mercadoria avariada no contrato Zeta é de sete dias corridos.", 30);
  const r = K.search("prazo devolução avariada contrato Zeta", 3); assert.match(r[0].doc.fonte.nome, /Documento próprio: Contrato Zeta/);
});
