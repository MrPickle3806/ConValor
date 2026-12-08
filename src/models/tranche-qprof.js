(function (CV) {
  "use strict";

  const byName = new Intl.Collator("pt-BR", { sensitivity: "base" });
  const specialLabels = { 20: "rótulo 20 (comissárias)", 23: "rótulo 23 (Escrow)" };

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

  function normalized(value) {
    return CV.U.norm(value.trim()).replace(/\s+/g, " ");
  }

  function labelCode(label) {
    const code = normalized(label).match(/^(?:rotulo\s+)?(\d+)(?=$|[\s:.-]|[–—])/)?.[1];
    return code === undefined ? null : Number(code);
  }

  function sortLabels(rows, field) {
    return Array.from(rows).sort((a, b) => {
      const first = a[field];
      const second = b[field];
      return Number(!first) - Number(!second) || byName.compare(first, second);
    });
  }

  function addCents(total, amount) {
    const sum = total + amount;
    if (!Number.isSafeInteger(sum)) throw new Error("O total de Vlr. Aberto é grande demais.");
    return sum;
  }

  function addPending(groups, label, situation, cents) {
    const key = normalized(label);
    const situationKey = normalized(situation);
    const group = groups.get(key) || { label, cents: 0, situations: new Map() };
    const entry = group.situations.get(situationKey) || { name: situation, cents: 0 };
    group.cents = addCents(group.cents, cents);
    entry.cents = addCents(entry.cents, cents);
    group.situations.set(situationKey, entry);
    groups.set(key, group);
  }

  async function readCsv(file) {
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
    const header = (rows.next().value || []).map(value => normalized(value).replace(/[.\s]/g, ""));
    function* records() {
      let line = 1;
      for (const row of rows) {
        line++;
        if (row.every(value => !value.trim())) continue;
        if (row.length !== header.length) throw new Error("Confira as colunas na linha " + line + " do CSV.");
        yield { row, line };
      }
    }
    return { header, rows: records() };
  }

  async function read(file, { requireDetails = false, allowGroup = false } = {}) {
    const { header, rows } = await readCsv(file);
    const [cedenteColumn, openColumn, labelColumn, situationColumn] = ["cedente", "vlraberto", "rotulo", "sitadicional"]
      .map(label => {
        const index = header.indexOf(label);
        return index === header.lastIndexOf(label) ? index : -1;
      });
    if (cedenteColumn < 0 || openColumn < 0) {
      throw new Error("Use um CSV do QPROF com as colunas Cedente e Vlr. Aberto.");
    }
    const groups = labelColumn >= 0 && situationColumn >= 0 ? new Map() : null;
    if (!groups && requireDetails) throw new Error("Use um CSV do QPROF com as colunas Rótulo e Sit. Adicional.");

    const cedentes = new Map();
    let total = 0;
    for (const { row, line } of rows) {
      const cedente = row[cedenteColumn].trim();
      if (!cedente) throw new Error("Confira o cedente na linha " + line + " do CSV.");
      const key = normalized(cedente);
      if (!cedentes.has(key)) cedentes.set(key, cedente);
      if (!allowGroup && cedentes.size > 1) throw new Error("O CSV contém mais de um cedente. Exporte uma tranche por vez.");
      const cents = openCents(row[openColumn]);
      if (!Number.isSafeInteger(cents)) throw new Error("Confira Vlr. Aberto na linha " + line + " do CSV.");
      total = addCents(total, cents);
      if (groups) addPending(groups, row[labelColumn].trim(), row[situationColumn].trim(), cents);
    }
    if (!cedentes.size) throw new Error("O CSV do QPROF está sem títulos.");
    const result = { name: cedentes.size === 1 ? cedentes.values().next().value : "", final: total / 100 };
    if (cedentes.size > 1) result.groupCedentes = Array.from(cedentes.values());
    if (groups) {
      result.pivot = {
        totalCents: total,
        groups: sortLabels(groups.values(), "label").map(group => ({
          ...group, situations: sortLabels(group.situations.values(), "name")
        }))
      };
    }
    return result;
  }

  function observation(name, pivot, isGroup = false) {
    const groups = pivot?.groups || [];
    const codes = groups.map(({ label }) => labelCode(label));
    const onlySpecialLabels = codes.length > 0 && codes.every(code => Object.hasOwn(specialLabels, code));
    const labels = Object.keys(specialLabels).filter(code => codes.includes(Number(code))).map(code => specialLabels[code]);
    const situations = new Set(groups.flatMap(group => group.situations.map(({ name }) => normalized(name))));
    const paragraphs = [];
    let special = null;
    if (labels.length) {
      const composition = onlySpecialLabels ? " possui tranche composta integralmente por operações de "
        : " possui tranche com operações de ";
      special = [isGroup ? "O grupo " : "O cedente ", name, composition, labels.join(" e "),
        ". Os canhotos já foram solicitados, porém solicito apoio no acompanhamento e reforço da cobrança dos mesmos."];
      paragraphs.push(special.join(""));
    }
    if (situations.has("nao atende")) paragraphs.push('Referente ao "Não Atende", foi solicitado ao cedente novos contatos.');
    if (situations.has("retornar ao sacado")) {
      paragraphs.push('Referente ao "Retornar ao sacado", o mesmo nos solicitou confirmação por e-mail, aguardamos o retorno.');
    }
    if (!onlySpecialLabels) paragraphs.push("Após novos contatos, atualizaremos a posição da tranche.");
    paragraphs.push("Dúvidas permanecemos a disposição.");
    return { text: paragraphs.join("\n\n"), special };
  }

  CV.TrancheQprof = { read, observation, readCsv, openCents, labelCode };
})(window.CV);
