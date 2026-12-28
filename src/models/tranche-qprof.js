(function (CV) {
  "use strict";

  const byName = new Intl.Collator("pt-BR", { sensitivity: "base" });
  const specialLabels = { 20: "rótulo 20 (comissárias)", 23: "rótulo 23 (Escrow)" };
  const receiptLabels = new Set([15, 20, 23, 26]);
  const allContactsSentence = "100% dos contatos foram realizados por telefone, whatsapp e e-mail.";

  function requiresReceipt(code) {
    return receiptLabels.has(code);
  }

  function normalCall(code) {
    return code !== null && !requiresReceipt(code);
  }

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
    if (normalized(label) === "(vazio)") label = "";
    if (normalized(situation) === "(vazio)") situation = "";
    const key = normalized(label);
    const situationKey = normalized(situation);
    const group = groups.get(key) || { label, cents: 0, situations: new Map() };
    const entry = group.situations.get(situationKey) || { name: situation, cents: 0 };
    group.cents = addCents(group.cents, cents);
    entry.cents = addCents(entry.cents, cents);
    group.situations.set(situationKey, entry);
    groups.set(key, group);
  }

  function pivotTable(groups, totalCents) {
    return {
      totalCents,
      groups: sortLabels(groups.values(), "label").map(group => ({
        ...group, situations: sortLabels(group.situations.values(), "name")
      }))
    };
  }

  // As substituições pertencem às linhas originais, mesmo se o novo texto unir dois grupos.
  function fillBlanks(pivot, edits) {
    const groups = new Map();
    for (const group of pivot.groups) {
      for (const item of group.situations) {
        addPending(groups, group.label || edits.get(group) || "", item.name || edits.get(item) || "", item.cents);
      }
    }
    return pivotTable(groups, pivot.totalCents);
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

  const brazilDate = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit"
  });

  function calendarDay(raw, field, line) {
    // O Qprof também envia a hora da expedição. A diferença é entre datas civis.
    const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)?$/.exec(raw);
    if (parts) {
      const [, day, month, year] = parts.map(Number);
      const date = new Date(Date.UTC(year, month - 1, day));
      if (date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === day) {
        return date.getTime() / 86400000;
      }
    }
    throw new Error("Confira " + field + " na linha " + line + ". Use uma data válida no formato dia/mês/ano.");
  }

  function invoiceBase(number) {
    const value = number.trim().toUpperCase();
    // Exemplos: 451001, 451002, 451-A e 451B pertencem à NF 451.
    const parts = /^(.*\d)[ ./-]?([A-Z]|\d{3})$/.exec(value);
    return parts && parts[2] !== "000" ? parts[1] : value;
  }

  function delayRanges(delays) {
    const ranges = [
      { label: "Até 7 dias", count: 0, cents: 0 },
      { label: "8 a 15 dias", count: 0, cents: 0 },
      { label: "Acima de 15 dias", count: 0, cents: 0 }
    ];
    for (const { days, count, cents } of delays) {
      const range = ranges[days <= 7 ? 0 : days <= 15 ? 1 : 2];
      // A contagem por dia já atribuiu cada sacado apenas ao maior atraso.
      range.count += count;
      range.cents = addCents(range.cents, cents);
    }
    return ranges;
  }

  function shipmentTracker(header, now) {
    const columns = ["Sacado", "Seu Número", "Merc. Exp.", "Emissão NFe", "Dta. Exp."];
    const indexes = columns.map(field => {
      const key = normalized(field).replace(/[.\s]/g, "");
      const index = header.indexOf(key);
      if (index < 0 || index !== header.lastIndexOf(key)) {
        throw new Error("Para o monitoramento, confira a coluna " + field + " no CSV do Qprof.");
      }
      return index;
    });
    const reference = brazilDate.format(now);
    const today = calendarDay(reference, "data de referência", 1);
    const invoices = new Map();
    const bucket = () => ({ names: new Set(), cents: 0 });
    const shipped = bucket(), pending = bucket(), total = bucket();
    let titles = 0, missingDates = 0, conflictingFlags = 0;

    function accumulate(group, payer, cents) {
      group.names.add(payer);
      group.cents = addCents(group.cents, cents);
    }

    function add(row, line, company, cents) {
      const [name, number, rawFlag, emission, dispatch] = indexes.map(index => row[index].trim());
      const payer = normalized(name);
      if (!payer || !number) throw new Error("Confira Sacado e Seu Número na linha " + line + " do CSV.");
      const flag = normalized(rawFlag);
      const sent = ["true", "verdadeiro", "1"].includes(flag);
      if (!sent && !["false", "falso", "0"].includes(flag)) {
        throw new Error("Confira Merc. Exp. na linha " + line + ". Informe True ou False.");
      }
      const issued = calendarDay(emission, "Emissão NFe", line);
      const dispatched = dispatch ? calendarDay(dispatch, "Dta. Exp.", line) : today;
      const days = dispatched - issued;
      if (days < 0) throw new Error("A data de embarque ou de referência é anterior à emissão da NF na linha " + line + ".");
      if (!dispatch) missingDates++;
      if (sent !== Boolean(dispatch)) conflictingFlags++;
      titles++;
      accumulate(sent ? shipped : pending, payer, cents);
      accumulate(total, payer, cents);

      // Cedentes de um grupo podem emitir notas de mesmo número. As parcelas
      // somam por NF e prazo, sem perder valores se houver expedições parciais.
      const key = JSON.stringify([company, payer, invoiceBase(number), issued]);
      const invoice = invoices.get(key) || { payer, delays: new Map() };
      invoice.delays.set(days, addCents(invoice.delays.get(days) || 0, cents));
      invoices.set(key, invoice);
    }

    function summary() {
      const byDelay = new Map();
      const longestDelay = new Map();
      for (const { payer, delays } of invoices.values()) {
        for (const [days, cents] of delays) {
          const group = byDelay.get(days) || { days, count: 0, cents: 0 };
          group.cents = addCents(group.cents, cents);
          byDelay.set(days, group);
          longestDelay.set(payer, Math.max(longestDelay.get(payer) ?? 0, days));
        }
      }
      // Cada título mantém o próprio prazo. Cada sacado soma uma vez, no maior atraso.
      for (const days of longestDelay.values()) byDelay.get(days).count++;
      const totals = group => ({ count: group.names.size, cents: group.cents });
      return {
        reference, titles, invoices: invoices.size, missingDates, conflictingFlags,
        shipped: totals(shipped), pending: totals(pending), total: totals(total),
        delays: Array.from(byDelay.values()).sort((a, b) => a.days - b.days)
      };
    }
    return { add, summary };
  }

  async function read(file, { requireDetails = false, allowGroup = false, monitoring = false, now = new Date() } = {}) {
    const owner = monitoring ? await CV.TeamApi.requireManagement() : null;
    const { header, rows } = await readCsv(file);
    if (monitoring && owner !== CV.TeamApi.managementId) throw new Error("Sua sessão mudou. Importe o arquivo novamente.");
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

    const shipments = monitoring ? shipmentTracker(header, now) : null;
    const cedentes = new Map();
    let onlyNormal = labelColumn >= 0;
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
      shipments?.add(row, line, key, cents);
      if (groups) addPending(groups, row[labelColumn].trim(), row[situationColumn].trim(), cents);
      else if (onlyNormal) onlyNormal = normalCall(labelCode(row[labelColumn]));
    }
    if (!cedentes.size) throw new Error("O CSV do QPROF está sem títulos.");
    const result = { name: cedentes.size === 1 ? cedentes.values().next().value : "", final: total / 100 };
    if (cedentes.size > 1) result.groupCedentes = Array.from(cedentes.values());
    if (shipments) result.shipments = shipments.summary();
    if (groups) result.pivot = pivotTable(groups, total);
    else if (onlyNormal) result.onlyNormal = true;
    return result;
  }

  function observation(name, pivot, isGroup = false, { note = null, onlyNormal = false } = {}) {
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
    const editable = note ?? paragraphs.join("\n\n");
    const includeContacts = pivot ? codes.length > 0 && codes.every(normalCall) : onlyNormal;
    const text = includeContacts
      ? [allContactsSentence, editable.replaceAll(allContactsSentence, "").trim()].filter(Boolean).join("\n\n")
      : editable.trim();
    return { text, editable, special };
  }

  CV.TrancheQprof = { read, observation, readCsv, openCents, labelCode, requiresReceipt, fillBlanks, delayRanges };
})(window.CV);
