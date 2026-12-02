"use strict";
const { test } = require("node:test"); const assert = require("node:assert/strict"); const { page } = require("../helpers/page");
let P, R;
test.before(async () => { P = await page(); R = P.w.CV.Rules; });
test.after(() => P.w.close());

test("autocorreção: erros de digitação, acentos, abreviações e siglas", () => {
  const T = [["a nota foi asinada pelo cliente", "a nota foi assinada pelo cliente"], ["ele nao recebeu o recebimeto", "ele não recebeu o recebimento"], ["mercadora entregue ontem", "mercadoria entregue ontem"],
    ["ja fizemos a confirmacao", "já fizemos a confirmação"], ["o pagamneto sera feito amanha", "o pagamento será feito amanhã"], ["transportadroa nao atende", "transportadora não atende"], ["enviei email e whats", "enviei e-mail e whatsapp"]];
  for (const [i, o] of T) assert.equal(R.corrigir(i).replace(/\.$/, "").toLowerCase(), o);
});
test("não altera nomes próprios, siglas, termos do domínio nem números", () => {
  const c = R.corrigir("Falei com Dicarlo da ACME sobre o Qprof, a tranche e o borderô da NF 12345 do cedente Zeta Ltda.");
  for (const t of ["Dicarlo", "ACME", "Qprof", "tranche", "borderô", "12345", "Zeta"]) assert.ok(c.includes(t), t);
});
test("não gera falsos positivos nos textos corretos da base e dos modelos de e-mail", () => {
  const D = P.w.CV.Data, textos = [...D.KB.map((k) => k.texto), ...D.PAR.map((p) => p.corpo.replace(/\{\w+\}/g, "x"))]; const mudou = new Set();
  for (const t of textos) { const m = []; R.corrigir(t, m); m.forEach((x) => mudou.add(x.join("->"))); }
  assert.equal(mudou.size, 0, "alterações indevidas: " + [...mudou].join(" | "));
});
test("'manter original' grava no vocabulário e impede nova correção", () => {
  P.w.CV.Speller.addWord("asinada"); assert.match(R.corrigir("a nota asinada"), /asinada/); assert.match(P.w.localStorage.getItem("convalor_vocab"), /asinada/);
});
test("process: título, texto corporativo, temas e correções", () => {
  const r = R.process("20/10 - cliente disse q nao recebeu e pediu mais prazo. ligar amanha - Nome", { cn: "telefone", sac: "ACME" });
  assert.match(r.main, /^NÃO ENTREGA - /); assert.match(r.full, /SOLICITAÇÃO DE NOVO VENCIMENTO \| SACADO: ACME/); assert.ok(r.cats.includes("Não entrega") && r.cats.includes("Prorrogação")); assert.ok(r.mudancas.length >= 2);
});
