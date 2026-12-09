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
    assert.match(sheet1, /<f>IF\(ISNUMBER\(M2\),ROUND\(L2-M2,2\)/);
    assert.match(sheet1, /<f>SUM\(L2:L3\)<\/f><v>100.02/);
    assert.match(sheet1, /r="O2"[^>]*t="str"><f>IF\(IF\(ISNUMBER\(M2\),M2,L2\).*?<\/f><v>Extrapolado<\/v>/);
    assert.match(sheet1, /&quot;Extrapolado&quot;,&quot;Desestrapolado&quot;/);
    assert.match(sheet4, /COUNTIFS\(&apos;Extrapolado&apos;!O2:O3,&quot;Desestrapolado&quot;\)/);
    const sumPositive = ["Extrapolado", "Atenção", "Disponivel"].map(tab => {
      const difference = "&apos;" + tab + "&apos;!N2:N3";
      return "SUMIFS(" + difference + "," + difference + ",&quot;&gt;0&quot;)";
    }).join("+");
    assert.ok(sheet4.includes("<f>" + sumPositive + "</f>"));
    assert.match(sheet4, /mergeCell ref="C3:G3"/);
    assert.match(sheet4, /r="C6"[^>]*><is><t[^>]*>TOTAL</);
    assert.doesNotMatch(sheet4, /<row r="[7-9]/);
    const empty = await window.CV.TrancheSpreadsheet.generate(fixture([]), "2026-12-03");
    assert.deepEqual({ ...empty.counts }, { extrapolated: 0, attention: 0, available: 0 });
    await assert.rejects(window.CV.TrancheSpreadsheet.generate(fixture([], headings.slice(0, -1)), "2026-12-03"), /vl_aberto_tranche/);
    await assert.rejects(window.CV.TrancheSpreadsheet.generate(fixture([example(1, "", 10)]), "2026-12-03"), /vl_limite na linha 2/);
  } finally {
    window.close();
  }
});

test("consolida diferenças por dia e gera um ZIP sem colisões de nome", async () => {
  const { window } = new JSDOM();
  const attach = (records, name) => Object.assign(fixture(records), { name });
  try {
    window.CV = {};
    window.fflate = fflate;
    runInNewContext(source, { window, TextDecoder, DOMParser: window.DOMParser });
    const items = [
      { file: attach([example(10, 100, 200), example(11, 100, 20)], "exportação & 1.xlsx"), date: "2026-12-07" },
      { file: attach([example(12, 100, 300), example(13, 100, 70)], "exportação 2.xlsx"), date: "2026-12-07" }
    ];
    const model = window.CV.TrancheSpreadsheet;
    const combined = await model.generateBatch(items, "consolidated");
    assert.equal(combined.filename, "Tranche_Tomada_07_12_Consolidado.xlsx");
    assert.deepEqual({ ...combined.counts }, { extrapolated: 2, attention: 1, available: 1 });
    const book = fflate.unzipSync(combined.bytes);
    const styles = fflate.strFromU8(book["xl/styles.xml"]);
    const daily = fflate.strFromU8(book["xl/worksheets/sheet4.xml"]);
    assert.doesNotMatch(styles, /<dxfs|&quot;Arquivo &quot;0/);
    assert.doesNotMatch(daily, /origem|exportação|r="H[1-9]/i);
    assert.match(daily, /G5.*SUMIFS\(&apos;Extrapolado&apos;!N2:N3,&apos;Extrapolado&apos;!N2:N3,&quot;&gt;0&quot;\)/);
    assert.match(daily, /G6.*SUM\(G5:G5\)/);
    assert.doesNotMatch(daily, /<row r="[7-9]/);

    const anotherDay = { file: attach([example(14, 100, 400)], "exportação 3.xlsx"), date: "2026-12-08" };
    const mixed = await model.generateBatch([items[0], anotherDay, items[1]], "consolidated");
    const mixedBook = fflate.unzipSync(mixed.bytes);
    const mixedDaily = fflate.strFromU8(mixedBook["xl/worksheets/sheet4.xml"]);
    const mixedDetails = [1, 2, 3].map(i => fflate.strFromU8(mixedBook["xl/worksheets/sheet" + i + ".xml"]));
    const firstDate = (Date.UTC(2026, 11, 7) - Date.UTC(1899, 11, 30)) / 86400000;
    const secondDate = firstDate + 1;
    for (const [index, detail] of mixedDetails.entries()) {
      const hiddenColumn = index === 2 ? 15 : 16;
      assert.match(detail, new RegExp('<col min="' + hiddenColumn + '" max="' + hiddenColumn + '"[^>]+hidden="1"'));
      assert.doesNotMatch(detail, /Origem|conditionalFormatting/);
    }
    assert.ok(mixedDetails[0].includes('r="P2" s="0"><v>' + firstDate + '</v>'));
    assert.ok(mixedDetails[0].includes('r="P3" s="0"><v>' + secondDate + '</v>'));
    assert.ok(mixedDetails[0].includes('r="P4" s="0"><v>' + firstDate + '</v>'));
    const dailySettled = "SUMIFS(&apos;Extrapolado&apos;!N2:N4,&apos;Extrapolado&apos;!N2:N4,&quot;&gt;0&quot;,&apos;Extrapolado&apos;!P2:P4,";
    assert.ok(mixedDaily.includes(dailySettled + firstDate + ")"));
    assert.ok(mixedDaily.includes(dailySettled + secondDate + ")"));
    assert.match(mixedDaily, /G7.*SUM\(G5:G6\)/);
    assert.doesNotMatch(mixedDaily, /<row r="[89]/);

    const separate = await model.generateBatch(items, "separate");
    assert.equal(separate.filename, "Tranche_Tomada_07_12_Separadas.zip");
    assert.equal(separate.mime, "application/zip");
    const workbooks = fflate.unzipSync(separate.bytes);
    assert.deepEqual(Object.keys(workbooks), ["Tranche_Tomada_07_12.xlsx", "Tranche_Tomada_07_12_2.xlsx"]);
    const second = fflate.strFromU8(fflate.unzipSync(workbooks["Tranche_Tomada_07_12_2.xlsx"])["xl/worksheets/sheet1.xml"]);
    assert.match(second, /r="A2" s="3"><v>12<\/v>/);
    assert.doesNotMatch(second, /Origem|r="A3" s="3"/);
  } finally {
    window.close();
  }
});

test("gera a lista de cedentes e importa somente baixas a partir dos saldos editados", async () => {
  const { window } = new JSDOM();
  try {
    window.CV = {};
    window.fflate = fflate;
    runInNewContext(source, { window, TextDecoder, DOMParser: window.DOMParser });
    const model = window.CV.TrancheSpreadsheet;
    assert.deepEqual({ ...model.positionBalance(200, 135, 100) }, { difference: 65, available: 0 });
    assert.equal(model.positionBalance(200, 100, 100).available, 0);
    assert.equal(model.positionBalance(200, 75.25, 100).available, 24.75);
    assert.ok(Number.isNaN(model.positionBalance(200, NaN, 100).available));
    const { bytes } = await model.generate(fixture([
      example(1, 100, 200), example(2, 100, 150), example(3, 100, 80),
      example(4, 100, 50), example(5, 100, 20)
    ]), "2026-12-07");
    const parts = fflate.unzipSync(bytes);
    const workbook = fflate.strFromU8(parts["xl/workbook.xml"]);
    assert.match(workbook, /name="Detalhamento diário" sheetId="4".*name="Cedentes para posição" sheetId="5"/);
    const positions = fflate.strFromU8(parts["xl/worksheets/sheet5.xml"]);
    assert.match(positions, /IF\(MAX\(&apos;Extrapolado&apos;!N2,0\)&gt;0,6,0\)/);
    assert.match(positions, /IF\(MAX\(&apos;Disponivel&apos;!N3,0\)&gt;0,6,0\)/);
    assert.match(positions, /MATCH\(6,\$G\$1:\$G\$6,1\)/);
    assert.match(positions, /r="F2"[^>]*><f>IF\(\$H2=0,&quot;&quot;,MAX\(0,ROUND\(E2-C2,2\)\)\)<\/f>/);
    assert.equal((await model.readPositions(new Blob([bytes]))).length, 0);

    function setFinals(sheet, finals) {
      const path = "xl/worksheets/sheet" + sheet + ".xml";
      let xml = fflate.strFromU8(parts[path]);
      for (const [row, value] of finals) {
        const cell = '<c r="M' + row + '" s="4"';
        xml = xml.replace(cell + "/>", cell + "><v>" + value + "</v></c>");
      }
      parts[path] = fflate.strToU8(xml);
    }

    setFinals(1, [[2, 135], [3, 150]]);
    setFinals(2, [[2, 85]]);
    setFinals(3, [[2, 0]]);
    // O Excel pode salvar o saldo final antes de o cache da aba calculada ser atualizado.
    const edited = new Blob([fflate.zipSync(parts)]);
    const imported = await model.readPositions(edited);
    assert.deepEqual(Array.from(imported, ({ code, initial, final, limit, difference }) => [code, initial, final, limit, difference]),
      [["1", 200, 135, 100, 65], ["4", 50, 0, 100, 50]]);
    await assert.rejects(model.readPositions(fixture([])), /Tranche Tomada/);
  } finally {
    window.close();
  }
});
