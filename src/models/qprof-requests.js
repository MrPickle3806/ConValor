(function (CV) {
  "use strict";

  const excludedContacts = new Set([20, 23, 26]);
  const byName = new Intl.Collator("pt-BR");
  const receiptStatus = "Aguardando cedente enviar canhoto";
  const sacadoCode = { key: "codsacado", title: "Cod. Sacado", width: 14 };
  const sacadoName = { key: "sacado", title: "Sacado", width: 43 };
  const contactFields = [
    sacadoCode,
    sacadoName,
    { key: "fone", title: "Fone", width: 16 },
    { key: "fone2", title: "Fone 2", width: 16 },
    { key: "celular", title: "Celular", width: 16 }
  ];
  // Campo de resposta do cedente, presente apenas na saída.
  const contacts = [...contactFields, { title: "Contato.Atual", format: "textInput", minWidth: 20 }];
  const receipts = [
    { key: "rotulo", title: "Rótulo", width: 36 },
    { key: "especie", title: "Espécie", width: 12 },
    { key: "cedente", title: "Cedente", width: 38 },
    sacadoCode,
    sacadoName,
    { key: "seunumero", title: "Seu Número", width: 17 },
    { key: "aditivo", title: "Aditivo", width: 16 },
    { key: "vencorig", title: "Venc. Orig.", width: 15, format: "date" },
    { key: "vlraberto", title: "Vlr. Aberto", width: 20, format: "currency" },
    { key: "diasentrega", title: "Dias Entrega", width: 15 }
  ];

  async function read(file) {
    const { header, rows } = await CV.TrancheQprof.readCsv(file);
    const columns = new Set([...contactFields, ...receipts]);
    const indexes = new Map();
    const missing = [];
    for (const { key, title } of columns) {
      // The wide QPROF export also has a later Fone column unrelated to the sacado's contacts.
      const found = header.indexOf(key);
      const index = found >= 0 || key !== "codsacado" ? found : header.indexOf("codsac");
      if (index < 0) missing.push(title);
      indexes.set(key, index);
    }
    if (missing.length) throw new Error("Colunas ausentes no CSV do QPROF: " + missing.join(", ") + ".");

    const cedentes = new Map();
    for (const { row, line } of rows) {
      const get = key => row[indexes.get(key)].trim();
      const name = get("cedente");
      if (!name) throw new Error("Confira o cedente na linha " + line + " do CSV.");
      const code = CV.TrancheQprof.labelCode(get("rotulo"));
      const cedente = cedentes.get(name) || { name, contatos: new Map(), canhotos: [] };
      if (!excludedContacts.has(code)) {
        const fields = contactFields.map(({ key }) => get(key));
        cedente.contatos.set(JSON.stringify(fields), [...fields, ""]);
      }
      if (CV.TrancheQprof.requiresReceipt(code)) {
        cedente.canhotos.push({ values: receipts.map(({ key }) => get(key)), line });
      }
      cedentes.set(name, cedente);
    }
    if (!cedentes.size) throw new Error("O CSV do QPROF está sem títulos.");
    return Array.from(cedentes.values(), cedente => ({
      ...cedente, contatos: Array.from(cedente.contatos.values())
    })).sort((a, b) => byName.compare(a.name, b.name));
  }

  function receiptValues({ values, line }) {
    return [...receipts.map(({ key, format }, index) => {
      const value = values[index];
      if (format === "currency" && value) {
        const cents = CV.TrancheQprof.openCents(value);
        if (!Number.isSafeInteger(cents)) throw new Error("Confira Vlr. Aberto na linha " + line + " do CSV.");
        return cents / 100;
      }
      if (key === "diasentrega" && /^-?\d+$/.test(value) && Number.isSafeInteger(Number(value))) return Number(value);
      return value;
    }), receiptStatus];
  }

  function generate(cedente, kind) {
    const forContacts = kind === "contatos";
    const columns = forContacts ? contacts : [...receipts, { title: "Status Confirmação", width: 42 }];
    const rows = forContacts ? cedente.contatos : cedente.canhotos.map(receiptValues);
    const book = CV.TrancheSpreadsheet.writeTable(forContacts ? "Contatos" : "Canhotos", columns, rows);
    const name = cedente.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 190);
    return { ...book, filename: "Solicitação atualizada de " + kind + " " + name + ".xlsx" };
  }

  CV.QprofRequests = { read, generate, contactHeaders: contacts.map(column => column.title) };
})(window.CV);
