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
    ["Cod. Sacado", "Sacado", "Fone", "Fone 2", "Celular", "Contato.Atual"],
    ["00123", "Sacado & Exemplo", "011 55550000", "", "011 900000000", ""],
    ["00200", "Sacado & Exemplo", "=TEXTO(1)", "", "011 900000000", ""],
    ["00123", "Sacado & Exemplo", "011 55550001", "", "011 900000000", ""]
  ]);
  assert.equal(xml.match(/<c r="F[234]" s="20"\/>/g).length, 3);
  assert.match(xml, /<col min="6" max="6" width="20"/);
  assert.doesNotMatch(xml, /<f>|Status Confirmação/);
});

test("exporta canhotos dos rótulos 15, 20, 23 e 26 com status, data e valor", async () => {
  const labels = ["15 - Especial", "Rótulo 020 - Comissárias", "23 — Escrow", "26 - Especial"];
  const rows = [...labels.map(label => record(label)), record("8 - Normal"), record("260 - Normal")];
  const [report] = await model.read(csv(rows, header, "utf8"));
  const book = model.generate(report, "canhotos");
  assert.equal(book.filename, "Solicitação atualizada de canhotos Árvore Azul.xlsx");
  const { rows: output, xml } = sheetFile(book);
  assert.deepEqual(output[0], ["Rótulo", "Espécie", "Cedente", "Cod. Sacado", "Sacado", "Seu Número", "Aditivo",
    "Venc. Orig.", "Vlr. Aberto", "Dias Entrega", "Status Confirmação"]);
  assert.deepEqual(output.slice(1).map(row => row[0]), labels);
  assert.ok(output.slice(1).every(row => row.at(-1) === "Aguardando cedente enviar canhoto"));
  assert.deepEqual(output[1].slice(5, 9), ["00009", "00017", "46364", "1234.56"]);
  assert.match(xml, /r="I2" s="18"><v>1234\.56<\/v>/);
  assert.match(xml, /r="J2" s="17"><v>-2<\/v>/);
  assert.doesNotMatch(xml, /Autorizada|Manter fora da planilha|<f>/);
});

test("importa o CSV mesmo quando a coluna Retorno NFe está ausente", async () => {
  const retorno = header.indexOf("Retorno NFe");
  const withoutRetorno = row => row.filter((_, index) => index !== retorno);
  const [report] = await model.read(csv([withoutRetorno(record("15 - Especial"))], withoutRetorno(header)));
  assert.equal(report.canhotos.length, 1);
  assert.equal(report.contatos.length, 1);
});

test("explica CSV incompleto, vazio ou com cedente ausente", async () => {
  await assert.rejects(model.read(csv([], ["Cedente", "Sacado"])), /Colunas ausentes.*Cod\. Sacado.*Fone/);
  await assert.rejects(model.read(csv([])), /sem títulos/);
  await assert.rejects(model.read(csv([record("15", { cedente: "" })])), /cedente na linha 2/);
});

test("dimensiona as colunas e amplia as linhas com texto quebrado nos dois relatórios", async () => {
  const short = record("15 - Especial");
  const long = record("15 - Especial", { title: "00010" });
  long[4] = "Empresa com nome longo para testar a quebra de texto nas células\nSegunda linha no nome do sacado";
  long[9] = "9.999.999.999.999,90";
  const [shortReport] = await model.read(csv([short]));
  const [longReport] = await model.read(csv([short, long]));
  const elements = (bytes, file, tag, attributes) => {
    const xml = fflate.strFromU8(fflate.unzipSync(bytes)[file]);
    const { window } = new JSDOM(xml, { contentType: "application/xml" });
    try {
      return Array.from(window.document.querySelectorAll(tag), element =>
        attributes.map(attribute => element.getAttribute(attribute)));
    } finally {
      window.close();
    }
  };
  const sheet = "xl/worksheets/sheet1.xml";
  for (const [kind, sacadoColumn] of [["contatos", 1], ["canhotos", 4]]) {
    const base = model.generate(shortReport, kind).bytes;
    const { bytes } = model.generate(longReport, kind);
    const widths = elements(bytes, sheet, "col", ["width"]);
    const baseWidths = elements(base, sheet, "col", ["width"]);
    assert.ok(Number(widths[sacadoColumn][0]) > Number(baseWidths[sacadoColumn][0]));
    assert.equal(widths[sacadoColumn][0], "43");
    if (kind === "canhotos") assert.ok(Number(widths[8][0]) > Number(baseWidths[8][0]));
    const rows = elements(bytes, sheet, "row", ["r", "ht", "customHeight"]);
    assert.deepEqual(rows[1], ["2", null, null]);
    assert.ok(Number(rows[2][1]) >= 49.5);
    assert.equal(rows[2][2], "1");
    const formats = elements(bytes, "xl/styles.xml", "cellXfs > xf", ["applyAlignment"]);
    const wraps = elements(bytes, "xl/styles.xml", "cellXfs > xf > alignment", ["wrapText"]);
    assert.deepEqual(formats.slice(16), [["1"], ["1"], ["1"], ["1"], ["1"]]);
    assert.deepEqual(wraps.slice(-5), [["1"], ["1"], ["1"], ["1"], ["1"]]);
  }
});
