"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");
const { JSDOM } = require("jsdom");
const fflate = require("fflate");
const { ROOT } = require("../helpers/page");
const path = require("node:path");

const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const headings = ["cd_cedente", "nm_cedente", "nm_regional", "nm_agente", "tp_grau_risco",
  "vl_limite", "vl_disponivel", "qtd_sacado", "perc_dentro", "perc_extrapolado",
  "classificacao", "vl_aberto_tranche"];
const source = readFileSync(path.join(ROOT, "src/models/tranche-spreadsheet.js"), "utf8");

function fixture(records, columns = headings) {
  const cellXml = (value, address) => typeof value === "number"
    ? '<c r="' + address + '"><v>' + value + "</v></c>"
    : '<c r="' + address + '" t="inlineStr"><is><t>' + value + "</t></is></c>";
  const rows = [columns, ...records].map((row, i) =>
    '<row r="' + (i + 1) + '">' + row.map((value, j) => cellXml(value, "ABCDEFGHIJKL"[j] + (i + 1))).join("") + "</row>"
  );
  const file = fflate.zipSync({
    "xl/workbook.xml": fflate.strToU8('<workbook xmlns="' + main + '" xmlns:r="' + rel + '"><sheets><sheet name="Query result" r:id="rId1"/></sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": fflate.strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="' + rel + '/worksheet"/></Relationships>'),
    "xl/worksheets/sheet1.xml": fflate.strToU8('<worksheet xmlns="' + main + '"><sheetData>' + rows.join("") + "</sheetData></worksheet>")
  });
  return new Blob([file]);
}

function example(id, limit, open) {
  return [id, "=TEXTO", "Regional", "Agente", "Risco", limit, 0, 1, 0, 0, "Ignorar", open];
}

test("separa as tranches no limite correto e gera totais e fórmulas com os intervalos de cada aba", async () => {
  const { window } = new JSDOM();
  try {
    window.CV = {};
    window.fflate = fflate;
    runInNewContext(source, { window, TextDecoder, DOMParser: window.DOMParser });
    const { bytes, counts } = await window.CV.TrancheSpreadsheet.generate(fixture([
      example(1, 100, 100.01), example(2, 100, 100), example(3, 100, 50.01),
      example(4, 100, 50), example(5, 0, 0), example(6, 0, 0.01)
    ]), "2026-12-03");
    assert.deepEqual({ ...counts }, { extrapolated: 2, attention: 2, available: 2 });
    const files = fflate.unzipSync(bytes);
    const sheet1 = fflate.strFromU8(files["xl/worksheets/sheet1.xml"]);
    const sheet4 = fflate.strFromU8(files["xl/worksheets/sheet4.xml"]);
    assert.match(sheet1, /r="B2" s="2" t="inlineStr"><is><t xml:space="preserve">=TEXTO/);
    assert.match(sheet1, /r="M2" s="4"\/>/);
    assert.match(sheet1, /<f>IF\(ISNUMBER\(M2\)/);
    assert.match(sheet1, /<f>SUM\(L2:L3\)<\/f><v>100.02/);
    assert.match(sheet4, /COUNTIF\(&apos;Extrapolado&apos;!O2:O3/);
    assert.doesNotMatch(sheet4, /Planilha2.*O2:O/);
    const empty = await window.CV.TrancheSpreadsheet.generate(fixture([]), "2026-12-03");
    assert.deepEqual({ ...empty.counts }, { extrapolated: 0, attention: 0, available: 0 });
    await assert.rejects(window.CV.TrancheSpreadsheet.generate(fixture([], headings.slice(0, -1)), "2026-12-03"), /vl_aberto_tranche/);
    await assert.rejects(window.CV.TrancheSpreadsheet.generate(fixture([example(1, "", 10)]), "2026-12-03"), /vl_limite na linha 2/);
  } finally {
    window.close();
  }
});
