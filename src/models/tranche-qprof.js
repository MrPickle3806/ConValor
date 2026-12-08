(function (CV) {
  "use strict";

  function* csvRows(source) {
    const cell = /("[^"]*(?:""[^"]*)*"|[^";\r\n]*)(;|\r\n|[\r\n]|$)/gy;
    let row = [];
    while (cell.lastIndex < source.length) {
      const match = cell.exec(source);
      if (!match) throw new Error("O CSV tem campos mal formatados. Exporte o arquivo novamente pelo QPROF.");
      const [, value, separator] = match;
      row.push(value.startsWith('"') ? value.slice(1, -1).replace(/""/g, '"') : value);
      if (separator === ";") {
        if (cell.lastIndex < source.length) continue;
        row.push("");
      }
      yield row;
      row = [];
    }
  }

  function openCents(raw) {
    const input = raw.trim().replace(/^(-?)R\$\s*/i, "$1");
    const parts = /^(-?)(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(input);
    if (!parts) return NaN;
    const [, negative, reais, centavos = ""] = parts;
    const cents = Number(reais.replace(/\./g, "") + centavos.padEnd(2, "0"));
    return negative ? -cents : cents;
  }

  async function read(file) {
    if (!file?.size) throw new Error("O CSV do QPROF está vazio.");
    if (file.size > 16 * 1024 * 1024) throw new Error("Selecione um CSV do QPROF com até 16 MB.");
    const bytes = await file.arrayBuffer();
    let source;
    try {
      source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      source = new TextDecoder("windows-1252").decode(bytes);
    }

    const rows = csvRows(source);
    const header = (rows.next().value || []).map(value => value.toLowerCase().replace(/[.\s]/g, ""));
    const columns = ["cedente", "vlraberto"].map(label => header.indexOf(label));
    const [cedenteColumn, openColumn] = columns;
    if (columns.some(index => index < 0 || header.lastIndexOf(header[index]) !== index)) {
      throw new Error("Use um CSV do QPROF com as colunas Cedente e Vlr. Aberto.");
    }

    let name = "";
    let total = 0;
    let line = 1;
    for (const row of rows) {
      line++;
      if (row.every(value => !value.trim())) continue;
      if (row.length !== header.length) throw new Error("Confira as colunas na linha " + line + " do CSV.");
      const cedente = row[cedenteColumn].trim();
      if (!cedente) throw new Error("Confira o cedente na linha " + line + " do CSV.");
      if (name && cedente !== name) throw new Error("O CSV contém mais de um cedente. Exporte uma tranche por vez.");
      name = cedente;
      const cents = openCents(row[openColumn]);
      if (!Number.isSafeInteger(cents)) throw new Error("Confira Vlr. Aberto na linha " + line + " do CSV.");
      total += cents;
      if (!Number.isSafeInteger(total)) throw new Error("O total de Vlr. Aberto é grande demais.");
    }
    if (!name) throw new Error("O CSV do QPROF está sem títulos.");
    return { name, final: total / 100 };
  }

  CV.TrancheQprof = { read };
})(window.CV);
