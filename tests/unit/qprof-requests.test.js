"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const { createContext, runInContext } = require("node:vm");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const fflate = require("fflate");

const window = { CV: {}, fflate };
const context = createContext({ window, TextDecoder });
for (const name of ["core/util", "models/tranche-spreadsheet", "models/tranche-qprof", "models/qprof-requests"]) {
  runInContext(readFileSync(path.join(__dirname, "../../src", name + ".js"), "utf8"), context);
}
const model = window.CV.QprofRequests;
const header = ["Rótulo", "Espécie", "Cedente", "Cod. Sac.", "Sacado", "Seu Número", "Aditivo", "Retorno NFe", "Venc. Orig.",
  "Vlr. Aberto", "Dias Entrega", "Fone", "Fone 2", "Celular", "Obs. Conf.", "Fone", ""];

function record(label, { cedente = "Árvore Azul", code = "00123", phone = "011 55550000", title = "00009" } = {}) {
  return [label, "DM", cedente, code, "Sacado & Exemplo", title, "00017", "Autorizada", "08/12/2026",
    "1.234,56", "-2", phone, "", "011 900000000", "Manter fora da planilha", "999999", ""];
}

function csv(rows, columns = header, encoding = "latin1") {
  const content = [columns, ...rows].map(row => row.map(value => '"' + value.replaceAll('"', '""') + '"').join(";")).join("\r\n");
  return new Blob([Buffer.from(content, encoding)]);
}

function sheetFile(book) {
  const files = fflate.unzipSync(book.bytes);
  const xml = fflate.strFromU8(files["xl/worksheets/sheet1.xml"]);
  const { window } = new JSDOM(xml, { contentType: "application/xml" });
  try {
    const rows = Array.from(window.document.querySelectorAll("row"), row => Array.from(row.children, cell => cell.textContent));
    return { xml, rows };
  } finally {
    window.close();
  }
}

test("exporta contatos sem duplicatas, mantendo o rótulo 15 e separando os cedentes", async () => {
  const cedentes = await model.read(csv([
    record("8 - Antecipação"), record("8 - Antecipação", { title: "00010" }),
    record("15 - Rótulo especial", { code: "00200", phone: "=TEXTO(1)" }),
    record("20 - Comissárias", { code: "00020" }), record("23 - Escrow", { code: "00023" }), record("26 - Especial", { code: "00026" }),
    record("200 - Normal", { phone: "011 55550001" }), record("8 - Antecipação", { cedente: "Outro cedente", code: "99999" })
  ]));
  assert.deepEqual(Array.from(cedentes, report => [report.name, report.contatos.length, report.canhotos.length]), [
    ["Árvore Azul", 3, 4], ["Outro cedente", 1, 0]
  ]);
  const book = model.generate(cedentes[0], "contatos");
  assert.equal(book.filename, "Solicitação atualizada de contatos Árvore Azul.xlsx");
  const { xml, rows } = sheetFile(book);
  assert.deepEqual(rows, [
    ["Cod. Sacado", "Sacado", "Fone", "Fone 2", "Celular"],
    ["00123", "Sacado & Exemplo", "011 55550000", "", "011 900000000"],
    ["00200", "Sacado & Exemplo", "=TEXTO(1)", "", "011 900000000"],
    ["00123", "Sacado & Exemplo", "011 55550001", "", "011 900000000"]
  ]);
  assert.doesNotMatch(xml, /<f>|Status Confirmação/);
});

test("exporta canhotos dos rótulos 15, 20, 23 e 26 com status, data e valor", async () => {
  const labels = ["15 - Especial", "Rótulo 020 - Comissárias", "23 — Escrow", "26 - Especial"];
  const rows = [...labels.map(label => record(label)), record("8 - Normal"), record("260 - Normal")];
  const [report] = await model.read(csv(rows, header, "utf8"));
  const book = model.generate(report, "canhotos");
  assert.equal(book.filename, "Solicitação atualizada de canhotos Árvore Azul.xlsx");
  const { rows: output, xml } = sheetFile(book);
  assert.deepEqual(output[0], ["Rótulo", "Espécie", "Cedente", "Cod. Sacado", "Sacado", "Seu Número", "Aditivo", "Retorno NFe",
    "Venc. Orig.", "Vlr. Aberto", "Dias Entrega", "Status Confirmação"]);
  assert.deepEqual(output.slice(1).map(row => row[0]), labels);
  assert.ok(output.slice(1).every(row => row[11] === "Aguardando cedente enviar canhoto"));
  assert.deepEqual(output[1].slice(5, 10), ["00009", "00017", "Autorizada", "46364", "1234.56"]);
  assert.match(xml, /r="J2" s="18"><v>1234\.56<\/v>/);
  assert.match(xml, /r="K2" s="17"><v>-2<\/v>/);
  assert.doesNotMatch(xml, /Manter fora da planilha|<f>/);
});

test("explica CSV incompleto, vazio ou com cedente ausente", async () => {
  await assert.rejects(model.read(csv([], ["Cedente", "Sacado"])), /Colunas ausentes.*Cod\. Sacado.*Fone/);
  await assert.rejects(model.read(csv([])), /sem títulos/);
  await assert.rejects(model.read(csv([record("15", { cedente: "" })])), /cedente na linha 2/);
});
