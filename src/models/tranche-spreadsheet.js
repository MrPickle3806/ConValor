(function (CV) {
  "use strict";

  const headers = ["cd_cedente", "nm_cedente", "nm_regional", "nm_agente", "tp_grau_risco",
    "vl_limite", "vl_disponivel", "qtd_sacado", "perc_dentro", "perc_extrapolado",
    "classificacao", "vl_aberto_tranche"];
  const categories = [
    { key: "extrapolated", tab: "Extrapolado", label: "Extrapolado" },
    { key: "attention", tab: "Atenção", label: "Atenção" },
    { key: "available", tab: "Disponivel", label: "Disponível" }
  ];
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const relNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const packageNS = "http://schemas.openxmlformats.org/package/2006/relationships";
  const documentHeader = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const fileLimit = 16 * 1024 * 1024;
  const batchLimit = 48 * 1024 * 1024;
  const extractedLimit = 32 * 1024 * 1024;
  const rowLimit = 30000;
  const numericColumns = [5, 6, 7, 8, 9, 11];
  const detailStyles = [3, 2, 2, 2, 2, 4, 4, 3, 5, 5, 2, 4];
  const xlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  function readXml(data) {
    if (!data) throw new Error("Não foi possível ler a estrutura da planilha.");
    const source = new TextDecoder("utf-8", { fatal: true }).decode(data);
    if (/<!DOCTYPE/i.test(source)) throw new Error("Use a exportação .xlsx do Metabase.");
    const xml = new DOMParser().parseFromString(source, "application/xml");
    if (xml.getElementsByTagName("parsererror").length) throw new Error("A planilha está danificada.");
    return xml;
  }

  function unpack(bytes) {
    let originalSize = 0;
    const accepted = new Set();
    try {
      return window.fflate.unzipSync(bytes, {
        filter(entry) {
          if (!/^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[\w.-]+\.xml)$/.test(entry.name)) return false;
          if (accepted.has(entry.name)) throw new Error();
          accepted.add(entry.name);
          originalSize += entry.originalSize;
          if (originalSize > extractedLimit) throw new Error();
          return true;
        }
      });
    } catch {
      throw new Error("Não foi possível abrir o arquivo. Confira se é um .xlsx do Metabase e se o conteúdo é menor que 32 MB.");
    }
  }

  function elements(xml, name) {
    return Array.from(xml.getElementsByTagNameNS(ns, name));
  }

  function richText(node) {
    return elements(node, "t").filter(text => text.parentNode.localName !== "rPh")
      .map(text => text.textContent).join("");
  }

  function worksheet(parts) {
    const sheets = elements(readXml(parts["xl/workbook.xml"]), "sheet");
    const sheet = sheets.find(item => item.getAttribute("name") === "Query result") || sheets[0];
    const relationship = sheet?.getAttributeNS(relNS, "id");
    const relations = readXml(parts["xl/_rels/workbook.xml.rels"]).getElementsByTagNameNS(packageNS, "Relationship");
    const target = Array.from(relations).find(item => relationship && item.getAttribute("Id") === relationship &&
      item.getAttribute("Type") === relNS + "/worksheet" && item.getAttribute("TargetMode") !== "External");
    const path = target?.getAttribute("Target");
    return readXml(parts[path?.startsWith("/") ? path.slice(1) : "xl/" + path]);
  }

  function rowValues(row, shared) {
    const values = new Map();
    for (const cell of elements(row, "c")) {
      const column = cell.getAttribute("r")?.match(/^[A-Z]+(?=[1-9]\d*$)/)?.[0];
      if (!column) continue;
      const type = cell.getAttribute("t");
      const value = elements(cell, "v")[0]?.textContent;
      if (type === "s" && value !== undefined) values.set(column, shared[Number(value)]);
      else if (type === "inlineStr") values.set(column, richText(cell));
      else if (value === undefined || value === "") values.set(column, null);
      else if (type === "b" || type === "e") values.set(column, null);
      else if (type === "str" || type === "d") values.set(column, value);
      else values.set(column, Number(value));
    }
    return values;
  }

  function numeric(value) {
    if (typeof value === "number") return value;
    const input = String(value ?? "").trim();
    if (/^-?\d{1,3}(?:\.\d{3})*,\d+$/.test(input) || /^-?\d+,\d+$/.test(input)) {
      return Number(input.replace(/\./g, "").replace(",", "."));
    }
    return /^-?\d+(?:\.\d+)?$/.test(input) ? Number(input) : NaN;
  }

  function readRows(parts) {
    const shared = parts["xl/sharedStrings.xml"] ? elements(readXml(parts["xl/sharedStrings.xml"]), "si").map(richText) : [];
    const rows = elements(worksheet(parts), "row");
    if (rows.length > rowLimit + 1) throw new Error("Use uma exportação com até 30.000 linhas de dados.");
    if (!rows.length) throw new Error("A planilha não contém o cabeçalho da exportação do Metabase.");
    const columns = new Map();
    for (const [key, value] of rowValues(rows[0], shared)) {
      if (typeof value === "string") columns.set(value.trim().toLowerCase(), key);
    }
    const missing = headers.filter(header => !columns.has(header));
    if (missing.length) throw new Error("Colunas ausentes no arquivo do Metabase: " + missing.join(", ") + ".");
    const positions = headers.map(header => columns.get(header));

    return rows.slice(1).flatMap((row, index) => {
      const cells = rowValues(row, shared);
      const values = positions.map(position => cells.get(position));
      if (values.every(value => value == null || value === "")) return [];
      const line = Number(row.getAttribute("r")) || index + 2;
      if (!String(values[0] ?? "").trim()) throw new Error("Código do cedente ausente na linha " + line + ".");
      for (const column of numericColumns) {
        if (column !== 5 && column !== 11 && (values[column] == null || values[column] === "")) continue;
        values[column] = numeric(values[column]);
        if (!Number.isFinite(values[column])) {
          throw new Error("Valor inválido em " + headers[column] + " na linha " + line + ".");
        }
      }
      const limit = values[5];
      const open = values[11];
      if (limit < 0) throw new Error("O limite não pode ser negativo na linha " + line + ".");
      // Com limite zero, um saldo positivo extrapola e um saldo zerado fica disponível.
      const category = open > limit ? categories[0] : open > limit / 2 ? categories[1] : categories[2];
      values[10] = category.label;
      return [{ category: category.key, values }];
    });
  }

  function escapeXml(value) {
    return String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\uFFFE\uFFFF]/g, "")
      .replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[char]);
  }

  function cell(address, value, style, formula) {
    const open = '<c r="' + address + '" s="' + style + '"';
    if (formula) {
      const type = typeof value === "string" ? ' t="str"' : "";
      return open + type + "><f>" + escapeXml(formula) + "</f><v>" + escapeXml(value) + "</v></c>";
    }
    if (value == null || value === "") return open + "/>";
    if (typeof value === "number") return open + "><v>" + value + "</v></c>";
    return open + ' t="inlineStr"><is><t xml:space="preserve">' + escapeXml(value) + "</t></is></c>";
  }

  function columnName(index) {
    return "ABCDEFGHIJKLMNOP"[index];
  }

  function sheetXml(rows, widths, { filter = "", merge = "", conditional = "" } = {}) {
    const views = filter ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : "";
    const columns = widths.map((width, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + width + '" customWidth="1"/>').join("");
    return '<worksheet xmlns="' + ns + '">' + views + "<cols>" + columns + "</cols><sheetData>" + rows.join("") + "</sheetData>" +
      (filter ? '<autoFilter ref="' + filter + '"/>' : "") +
      (merge ? '<mergeCells count="1"><mergeCell ref="' + merge + '"/></mergeCells>' : "") + conditional + "</worksheet>";
  }

  function rowXml(line, cells, height) {
    const size = height ? ' ht="' + height + '" customHeight="1"' : "";
    return '<row r="' + line + '"' + size + ">" + cells.join("") + "</row>";
  }

  function detailSheet(data, category, consolidated) {
    const hasFinalStatus = category.key !== "available";
    const labels = [...headers, "Vlr.Final", "Diferença"];
    if (hasFinalStatus) labels.push("Classificação.Fin");
    if (consolidated) labels.push("Origem");
    const lastColumn = columnName(labels.length - 1);
    const rows = [rowXml(1, labels.map((label, i) => cell(columnName(i) + "1", label, 1)))];
    let openTotal = 0;
    data.forEach(({ values, source }, i) => {
      const line = i + 2;
      openTotal += values[11];
      const cells = values.map((value, column) => cell(columnName(column) + line, value, detailStyles[column]));
      cells.push(cell("M" + line, null, 4));
      cells.push(cell("N" + line, "", 4, 'IF(ISNUMBER(M' + line + '),ROUND(L' + line + '-M' + line + ',2),"")'));
      if (hasFinalStatus) {
        const final = "IF(ISNUMBER(M" + line + "),M" + line + ",L" + line + ")";
        const next = category.key === "extrapolated" ? '"Desextrapolado"'
          : 'IF(' + final + '>F' + line + '/2,"Atenção","Disponível")';
        const formula = 'IF(' + final + '>F' + line + ',"Extrapolado",' + next + ')';
        cells.push(cell("O" + line, category.label, 6, formula));
      }
      if (consolidated) cells.push(cell(lastColumn + line, source, 16));
      rows.push(rowXml(line, cells));
    });
    const last = data.length + 1;
    const total = last + 1;
    const aggregate = (column, initial) => cell(column + total, initial, 8, data.length ? "SUM(" + column + "2:" + column + last + ")" : undefined);
    rows.push(rowXml(total, [cell("K" + total, "TOTAL:", 7), aggregate("L", Math.round(openTotal * 100) / 100),
      aggregate("M", 0), aggregate("N", 0)]));
    const conditional = hasFinalStatus && data.length
      ? '<conditionalFormatting sqref="O2:O' + last + '"><cfRule type="cellIs" dxfId="0" priority="1" operator="equal"><formula>"Extrapolado"</formula></cfRule>' +
        '<cfRule type="cellIs" dxfId="1" priority="2" operator="equal"><formula>"Desextrapolado"</formula></cfRule></conditionalFormatting>'
      : "";
    const widths = [17, 50, 18, 17, 19, 18, 19, 15, 16, 22, 19, 23, 19, 19, 19].slice(0, labels.length);
    if (consolidated) widths[widths.length - 1] = 14;
    return sheetXml(rows, widths,
      { filter: "A1:" + lastColumn + last, conditional });
  }

  function detailSummary(sources, groups) {
    const consolidated = sources.length > 1;
    const labels = ["Data", "Cedentes retirados do extrapolado", "Cedentes com tranche zerada", "Qntidade sacados", "Total baixado (R$)"];
    if (consolidated) labels.push("Arquivo de origem");
    const rows = [
      rowXml(3, [cell("C3", "Detalhamento diário", 9)], 26),
      rowXml(4, labels.map((label, i) => cell(columnName(i + 2) + "4", label, 10)), 36)
    ];
    const sumAcross = expression => categories.map(category => expression(category, groups[category.key].length + 1)).join("+");
    sources.forEach(({ date, name }, index) => {
      const line = index + 5;
      const sourceId = index + 1;
      const range = (category, column, last) => "'" + category.tab + "'!" + column + "2:" + column + last;
      const matchSource = (category, last) => consolidated
        ? "," + range(category, category.key === "available" ? "O" : "P", last) + "," + sourceId : "";
      const extrapolated = categories[0];
      const last = groups.extrapolated.length + 1;
      const outOfLimit = last > 1 ? "COUNTIFS(" + range(extrapolated, "O", last) + ',"Desextrapolado"' +
        matchSource(extrapolated, last) + ")" : "0";
      const zeroed = sumAcross((category, lastRow) => {
        if (lastRow < 2) return "0";
        const final = range(category, "M", lastRow);
        return 'COUNTIFS(' + final + ',0,' + final + ',"<>"' + matchSource(category, lastRow) + ')';
      });
      const settled = sumAcross((category, lastRow) => {
        if (!consolidated) return "'" + category.tab + "'!N" + (lastRow + 1);
        return lastRow > 1 ? "SUMIFS(" + range(category, "N", lastRow) + matchSource(category, lastRow) + ")" : "0";
      });
      const cells = [cell("C" + line, date, 11), cell("D" + line, 0, 13, outOfLimit), cell("E" + line, 0, 13, zeroed),
        cell("F" + line, null, 13), cell("G" + line, 0, 14, settled)];
      if (consolidated) cells.push(cell("H" + line, "Arquivo " + sourceId + " · " + name, 15));
      rows.push(rowXml(line, cells, 18));
    });
    const total = Math.max(sources.length, 3) + 5;
    for (let line = sources.length + 5; line < total; line++) {
      rows.push(rowXml(line, [cell("C" + line, null, 11)], 18));
    }
    const end = total - 1;
    rows.push(rowXml(total, [cell("C" + total, "TOTAL", 10), cell("D" + total, 0, 10, "SUM(D5:D" + end + ")"),
      cell("E" + total, 0, 10, "SUM(E5:E" + end + ")"), cell("F" + total, "", 10,
        'IF(COUNT(F5:F' + end + '),SUM(F5:F' + end + '),"")'), cell("G" + total, 0, 12, "SUM(G5:G" + end + ")")], 18));
    return sheetXml(rows, [9, 9, 15, 29, 31, 22, 25, ...(consolidated ? [53] : [])], { merge: "C3:G3" });
  }

  function stylesXml() {
    const formats = [
      [0,0,0,0], [1,0,0,1], [0,0,0,0], [0,0,3,0], [0,0,164,0], [0,0,10,0], [0,0,0,1],
      [1,0,0,0], [1,0,164,0], [2,2,0,0], [3,3,0,1], [3,3,165,1], [3,3,164,1],
      [0,0,0,1], [0,0,164,1], [0,0,0,0], [0,0,166,1]
    ];
    const xfs = formats.map(([font, fill, format, center], i) =>
      '<xf numFmtId="' + format + '" fontId="' + font + '" fillId="' + fill + '" borderId="' + (i && (i < 13 || i === 16) ? 1 : 0) +
      '" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"' +
      (center ? ' applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' : "/>")).join("");
    const font = (size, bold, white) => '<font><sz val="' + size + '"/><name val="Aptos Display"/>' +
      (bold ? "<b/>" : "") + (white ? '<color rgb="FFFFFFFF"/>' : "") + "</font>";
    const fill = color => '<fill><patternFill patternType="solid"><fgColor rgb="' + color + '"/><bgColor indexed="64"/></patternFill></fill>';
    const border = ["left", "right", "top", "bottom"].map(side => "<" + side + ' style="thin"><color auto="1"/></' + side + ">").join("");
    const dx = (background, text) => '<dxf><font><color rgb="' + text + '"/></font>' + fill(background) + "</dxf>";
    return '<styleSheet xmlns="' + ns + '"><numFmts count="3">' +
      '<numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00;[Red]-&quot;R$&quot; #,##0.00"/>' +
      '<numFmt numFmtId="165" formatCode="dd/mm/yyyy"/><numFmt numFmtId="166" formatCode="&quot;Arquivo &quot;0"/></numFmts><fonts count="4">' +
      font(11, false, false) + font(11, true, false) + font(20, true, true) + font(14, true, true) +
      '</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      fill("FF17365D") + fill("FF1F4E78") + '</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
      "<border>" + border + '<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="' + formats.length + '">' + xfs + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '<dxfs count="2">' + dx("FFFFC7CE", "FF9C0006") + dx("FFC6EFCE", "FF006100") + "</dxfs></styleSheet>";
  }

  function downloadBytes(sources) {
    const names = [...categories.map(category => category.tab), "Detalhamento diário"];
    const groups = Object.fromEntries(categories.map(({ key }) => [key, []]));
    sources.forEach(({ rows }, index) => {
      for (const row of rows) groups[row.category].push({ values: row.values, source: index + 1 });
    });
    const files = {};
    const write = (name, xml) => { files[name] = window.fflate.strToU8(documentHeader + xml); };
    const part = type => "application/vnd.openxmlformats-officedocument.spreadsheetml." + type + "+xml";
    const override = (path, type) => '<Override PartName="/xl/' + path + '" ContentType="' + part(type) + '"/>';
    const rel = (id, type, target) => '<Relationship Id="rId' + id + '" Type="' + relNS + "/" + type + '" Target="' + target + '"/>';
    const rels = inner => '<Relationships xmlns="' + packageNS + '">' + inner + "</Relationships>";
    const sheetParts = names.map((_, i) => "worksheets/sheet" + (i + 1) + ".xml");
    write("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' + override("workbook.xml", "sheet.main") +
      override("styles.xml", "styles") + sheetParts.map(path => override(path, "worksheet")).join("") + "</Types>");
    write("_rels/.rels", rels(rel(1, "officeDocument", "xl/workbook.xml")));
    write("xl/_rels/workbook.xml.rels", rels(sheetParts.map((path, i) => rel(i + 1, "worksheet", path)).join("") +
      rel(names.length + 1, "styles", "styles.xml")));
    write("xl/workbook.xml", '<workbook xmlns="' + ns + '" xmlns:r="' + relNS + '"><bookViews><workbookView/></bookViews><sheets>' +
      names.map((name, i) => '<sheet name="' + escapeXml(name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join("") +
      '</sheets><calcPr calcMode="auto" fullCalcOnLoad="1"/></workbook>');
    write("xl/styles.xml", stylesXml());
    categories.forEach((category, index) => write("xl/" + sheetParts[index],
      detailSheet(groups[category.key], category, sources.length > 1)));
    write("xl/" + sheetParts[3], detailSummary(sources, groups));
    return {
      bytes: window.fflate.zipSync(files, { level: 4 }),
      counts: Object.fromEntries(categories.map(({ key }) => [key, groups[key].length]))
    };
  }

  async function loadSource(file, isoDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate) || isoDate < "1900-01-01") throw new Error("Informe uma data de relatório válida.");
    const date = new Date(isoDate + "T00:00:00Z");
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== isoDate) throw new Error("Informe uma data de relatório válida.");
    if (!file?.size || file.size > fileLimit) throw new Error("Selecione uma planilha .xlsx com até 16 MB.");
    if (!window.fflate) throw new Error("O leitor de planilhas não carregou. Atualize o ConValor e tente novamente.");
    const parts = unpack(new Uint8Array(await file.arrayBuffer()));
    let rows;
    try {
      rows = readRows(parts);
    } catch (error) {
      if (error instanceof TypeError) throw new Error("Não foi possível ler a estrutura da planilha.");
      throw error;
    }
    const epoch = Date.UTC(1899, 11, 31);
    const serial = (date - epoch) / 86400000 + (isoDate >= "1900-03-01" ? 1 : 0);
    return { rows, date: serial, name: file.name || "", basename: "Tranche_Tomada_" + isoDate.slice(8) + "_" + isoDate.slice(5, 7) };
  }

  async function generate(file, isoDate) {
    return downloadBytes([await loadSource(file, isoDate)]);
  }

  async function generateBatch(items, mode) {
    if (!items.length || items.length > 12) throw new Error("Selecione de 1 a 12 planilhas.");
    if (items.reduce((size, { file }) => size + file.size, 0) > batchLimit) {
      throw new Error("Selecione arquivos que somem até 48 MB.");
    }
    const consolidated = items.length === 1 || mode === "consolidated";
    const sources = [];
    const files = {};
    const counts = Object.fromEntries(categories.map(({ key }) => [key, 0]));
    let first;
    let lines = 0;
    for (const [index, { file, date }] of items.entries()) {
      let source;
      try {
        source = await loadSource(file, date);
      } catch (error) {
        throw new Error("Arquivo " + (index + 1) + ": " + error.message);
      }
      first ??= source.basename;
      if (consolidated) {
        lines += source.rows.length;
        if (lines > rowLimit) {
          throw new Error("O relatório consolidado aceita até 30.000 linhas. Escolha gerar planilhas separadas.");
        }
        sources.push(source);
        continue;
      }
      const report = downloadBytes([source]);
      let name = source.basename + ".xlsx";
      for (let suffix = 2; Object.hasOwn(files, name); suffix++) name = source.basename + "_" + suffix + ".xlsx";
      files[name] = report.bytes;
      for (const { key } of categories) counts[key] += report.counts[key];
    }
    if (consolidated) {
      const suffix = sources.length > 1 ? "_Consolidado.xlsx" : ".xlsx";
      return { ...downloadBytes(sources), filename: first + suffix, mime: xlsxType };
    }
    return { bytes: window.fflate.zipSync(files, { level: 0 }), counts, filename: first + "_Separadas.zip", mime: "application/zip" };
  }

  CV.TrancheSpreadsheet = { generate, generateBatch };
})(window.CV);
