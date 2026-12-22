"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { setImmediate: settle } = require("node:timers/promises");
const { use } = require("../helpers/page");

function setup(w) {
  w.TextDecoder = TextDecoder;
  w.TextEncoder = TextEncoder;
  w.Blob = Blob;
  w.ClipboardItem = class { constructor(parts) { this.parts = parts; } };
  w.navigator.clipboard.write = async ([item]) => { w.copied = item.parts; };
}

async function upload(P, selector, contents, filename = "arquivo.csv") {
  const input = P.$(selector);
  Object.defineProperty(input, "files", { configurable: true, value: [new File([contents], filename)] });
  input.dispatchEvent(new P.w.Event("change", { bubbles: true }));
  await settle();
}

function select(P, selector, value) {
  const control = P.$(selector);
  control.value = value;
  control.dispatchEvent(new P.w.Event("change", { bubbles: true }));
}

function headings(P, panel) {
  return P.$$(panel + " h2").filter(h => !h.closest("[hidden]")).map(h => h.textContent);
}

const header = "Rótulo;Espécie;Cedente;Cod.Sac;Sacado;Seu Número;Aditivo;Venc. Orig.;Vlr. Aberto;Dias Entrega;Fone;Fone 2;Celular;Sit. Adicional";
const line = (company, n, label = "8", reason = "") =>
  [label, "DM", company, String(n).padStart(5, "0"), "Nome <" + n + "> & Filhos", n, 12, "01/12/2026", "20,10", 4,
    "011 0000-0000", "", "011 90000-0000", reason].join(";");
const csv = (...rows) => [header, ...rows].join("\r\n");

test("Solicitação aceita o link antigo e mostra até 10 contatos únicos ou o anexo a partir de 11", () => use({ before: setup }, async P => {
  await P.nav("planilhas");
  assert.equal(P.w.location.hash, "#/solicitacao");
  assert.equal(P.$("#ttl").textContent, "Solicitação");
  assert.deepEqual(headings(P, "#v-spreadsheets"), ["Solicitações de Contato/Canhoto"]);
  assert.equal(P.$("#v-spreadsheets #tranche-spreadsheet-form"), null);
  const ten = Array.from({ length: 10 }, (_, i) => line("Alfa & Cia", i + 1));
  const eleven = Array.from({ length: 11 }, (_, i) => line("Beta", i + 1));
  await upload(P, "#qprof-requests-file", csv(...ten, ten[0], line("Alfa & Cia", 11, "20"), ...eleven));
  const contacts = '[data-qprof-request="contatos"]';
  assert.equal(P.$(contacts).disabled, true);
  select(P, "#qprof-requests-company", "0");
  P.click(contacts);
  assert.equal(P.$("#contact-preview").hidden, false);
  assert.equal(P.$("#contact-subject").value, "Solicitação atualizada de contatos - Alfa & Cia");
  assert.equal(P.$$("#contact-email tbody tr").length, 10);
  assert.deepEqual(P.$$("#contact-email th").map(c => c.textContent), ["Cod. Sacado", "Sacado", "Fone", "Fone 2", "Celular", "Contato.Atual"]);
  assert.ok(P.$$("#contact-email tbody tr").every(row => row.cells.length === 6 && row.cells[5].textContent === ""));
  assert.deepEqual(P.$$("#contact-email tbody tr:first-child td").map(c => c.textContent),
    ["00001", "Nome <1> & Filhos", "011 0000-0000", "", "011 90000-0000", ""]);
  const tableArea = P.$("#contact-email table").parentElement;
  assert.match(tableArea.previousElementSibling.textContent, /conforme relação abaixo\..*respectivos sacados\?$/);
  assert.match(tableArea.nextElementSibling.textContent, /^Agradecemos desde já/);
  assert.equal(P.downloads.length, 0);
  P.click("#contact-copy-subject");
  assert.equal(P.clip.text, P.$("#contact-subject").value);
  P.click("#contact-copy-email");
  await settle();
  assert.match(await P.w.copied["text/html"].text(), /conforme relação abaixo\./);
  assert.match(await P.w.copied["text/plain"].text(), /conforme relação abaixo\./);
  assert.match(await P.w.copied["text/html"].text(), /<table.*Contato\.Atual.*Nome &lt;1&gt; &amp; Filhos/);
  assert.match(await P.w.copied["text/plain"].text(), /sacados\?\n\nCod\. Sacado\tSacado.*[\s\S]*\n\nAgradecemos/);
  P.click("#contact-download");
  assert.equal(P.downloads[0]?.name, "Solicitação atualizada de contatos Alfa & Cia.xlsx");
  P.click('[data-qprof-request="canhotos"]');
  assert.equal(P.$("#contact-preview").hidden, true);
  assert.equal(P.downloads[1]?.name, "Solicitação atualizada de canhotos Alfa & Cia.xlsx");
  P.click(contacts);
  select(P, "#qprof-requests-company", "1");
  assert.equal(P.$("#contact-preview").hidden, true);
  assert.equal(P.$("#contact-email").textContent, "");
  P.click(contacts);
  assert.equal(P.downloads[2]?.name, "Solicitação atualizada de contatos Beta.xlsx");
  assert.equal(P.$("#contact-preview").hidden, false);
  assert.equal(P.$("#contact-subject").value, "Solicitação atualizada de contatos - Beta");
  assert.equal(P.$("#contact-email table"), null);
  assert.match(P.$("#contact-email").textContent, /conforme relação em anexo\./);
  assert.match(P.$("#contact-attachment").textContent, /Beta\.xlsx/);
  P.click("#contact-copy-email");
  assert.match(P.clip.text, /conforme relação em anexo\./);
  assert.doesNotMatch(P.clip.text, /Alfa|Filhos|\.xlsx/);
  assert.match(P.clip.text, /sacados\?\n\nAgradecemos/);
  await upload(P, "#qprof-requests-file", "inválido");
  assert.equal(P.$("#contact-preview").hidden, true);
  assert.equal(P.$(contacts).disabled, true);
  assert.deepEqual(P.errors, []);
}));

test("a saudação de contatos muda ao meio-dia de Brasília", () => use({}, async P => {
  const body = P.d.createElement("div");
  for (const [time, expected] of [["14:59", "bom dia"], ["15:00", "boa tarde"], ["22:00", "boa tarde"]]) {
    P.w.CV.EmailView.contactRequest(body, [["01", "Empresa", "0000", "", "", ""]], new Date("2026-12-07T" + time + ":00Z"));
    assert.ok(body.textContent.startsWith("Prezados, " + expected + "! Tudo bem?"));
  }
}));

test("Posição separa os rascunhos, os vazios e as prévias por subguia e cedente", () => use({ before: setup }, async P => {
  await P.nav("posicao");
  assert.deepEqual(headings(P, "#v-position"), ["Importar tranche do Qprof", "Informações da tranche", "Montar tabela dinâmica", "Prévia do e-mail"]);
  assert.equal(P.$("#pos-all-contacts"), null);
  await upload(P, "#pos-qprof-file", csv(line("Tranche", 1, "8", "(vazio)"), line("Tranche", 2, "14", "Não Atende")));
  P.set("#pos-initial", "100");
  P.set("#pos-limit", "10");
  assert.equal(P.$("#pos-final").value, "40,20");
  assert.equal(P.$("#pos-available").textContent, "R$ 0,00");
  assert.equal(P.$("#pos-blanks input").placeholder, "(vazio)");
  P.set("#pos-blanks input", "Retornar ao sacado");
  assert.match(P.$("#pos-email tbody:last-of-type").textContent, /Retornar ao sacado/);
  assert.match(P.$("#pos-email").textContent, /confirmação por e-mail/);
  P.set("#pos-note", "Nota avulsa.");
  assert.match(P.$("#pos-email").textContent, /100% dos contatos.*Nota avulsa/);
  P.click("#pos-daily-tab");
  assert.equal(P.w.location.hash, "#/posicao?modo=diaria");
  assert.deepEqual(headings(P, "#v-position"), ["Tranche Tomada", "Importar Tranche Tomada", "Montar tabela dinâmica"]);
  assert.equal(P.$("#pos-pivot-controls").hidden, true);
  assert.equal(P.$("#pos-email").textContent, "");
  P.w.CV.TrancheSpreadsheet.readPositions = async () => ["Alfa", "Beta"].map((name, i) => ({
    code: "000" + i, name, initial: 200, final: 20.1, limit: 100, tab: "Extrapolado", line: i + 2
  }));
  await upload(P, "#pos-file", "", "Tranche_Tomada_01_12.xlsx");
  assert.deepEqual(P.$$("#pos-tabs button").map(b => b.textContent), ["Alfa", "Beta"]);
  assert.equal(P.$("#pos-cedente-code").textContent, "0000");
  assert.match(P.$("#pos-email").textContent, /Valor baixado: R\$ 179,90/);
  assert.doesNotMatch(P.$("#pos-email").textContent, /100% dos contatos|Nota avulsa/);
  await upload(P, "#pos-pending-file", csv(line("Alfa", 1, "")), "alfa.csv");
  assert.equal(P.$$("#pos-blanks input").length, 2);
  P.set("#pos-blank-0", "8 - Ligação");
  P.set("#pos-blank-1", "Não Atende");
  assert.match(P.$("#pos-email").textContent, /100% dos contatos.*novos contatos/);
  select(P, "#pos-cedente-select", "1");
  assert.equal(P.$("#pos-cedente-code").textContent, "0001");
  assert.equal(P.$("#pos-blanks").hidden, true);
  assert.equal(P.$("#pos-email table"), null);
  await upload(P, "#pos-pending-file", csv(line("Alfa", 1)));
  assert.match(P.$("#pos-pending-file-status").textContent, /diferente/);
  assert.equal(P.$("#pos-email table"), null);
  await upload(P, "#pos-pending-file", csv(line("Beta", 1, "20"), line("Beta", 2, "8")));
  assert.doesNotMatch(P.$("#pos-email").textContent, /100% dos contatos/);
  assert.match(P.$("#pos-email").textContent, /canhotos já foram solicitados/);
  P.click("#pos-tab-0");
  assert.equal(P.$("#pos-blank-1").value, "Não Atende");
  assert.equal(P.$("#pos-pending-file-name").textContent, "alfa.csv");
  P.click("#pos-tranche-tab");
  assert.equal(P.$("#pos-note").value, "Nota avulsa.");
  assert.equal(P.$("#pos-blank-0").value, "Retornar ao sacado");
  assert.equal(P.$("#pos-subject").value, "Posição de tranche - Tranche");
  assert.equal(P.$("#pos-settled").textContent, "R$ 59,80");
  P.$("#pos-tranche-tab").dispatchEvent(new P.w.KeyboardEvent("keydown", { key: "ArrowRight" }));
  assert.equal(P.d.activeElement.id, "pos-daily-tab");
  assert.equal(P.$("#pos-subject").value, "Posição de tranche - Alfa");
  assert.equal(P.$("#pos-blank-1").value, "Não Atende");
  assert.deepEqual(P.errors, []);
}));

test("uma importação lenta em Posição Diária não altera a tranche de um grupo", () => use({ before: setup }, async P => {
  const pending = Promise.withResolvers();
  P.w.CV.TrancheSpreadsheet.readPositions = () => pending.promise;
  await P.nav("posicao?modo=diaria");
  await upload(P, "#pos-file", "", "relatorio.xlsx");
  P.click("#pos-tranche-tab");
  await upload(P, "#pos-qprof-file", csv(line("Alfa", 1), line("Beta", 2, "23")));
  P.set("#pos-name", "Meu Grupo");
  pending.resolve([{ code: "1", name: "Do Excel", initial: 20, final: 0, limit: 25 }]);
  await settle();
  assert.equal(P.$('label[for="pos-name"]').textContent, "Grupo Eco Cedente");
  assert.equal(P.$("#pos-subject").value, "Posição de tranche - Meu Grupo");
  assert.match(P.$("#pos-email").textContent, /O grupo Meu Grupo possui tranche/);
  assert.doesNotMatch(P.$("#pos-email").textContent, /100% dos contatos/);
  P.click("#pos-daily-tab");
  assert.equal(P.$("#pos-subject").value, "Posição de tranche - Do Excel");
  assert.deepEqual(P.errors, []);
}));
