(function (CV) {
  "use strict";

  const api = CV.TeamApi;
  const issues = [
    { key: "missing_signature", title: "Sem assinatura", label: "Canhoto sem assinatura identificado" },
    { key: "missing_delivery_date", title: "Sem data de entrega", label: "Canhoto sem data de entrega identificado" },
    { key: "travel_time_mismatch", title: "Prazo incompatível", label: "Tempo de entrega não condiz com o tempo de trajeto" }
  ];
  // Terminologia do Manual Monitoramento das Notas Fiscais (Eventos no Sefaz).
  const sefazGroups = [
    { title: "NF-e", events: [
      { code: "nfe_authorized", label: "Autorização da NF-e" },
      { code: "nfe_cancelled", label: "Cancelamento da NF-e" }
    ] },
    { title: "Manifestação do destinatário", events: [
      { code: "operation_confirmed", label: "Confirmação da operação" },
      { code: "operation_unknown", label: "Desconhecimento da operação" },
      { code: "operation_not_performed", label: "Operação não realizada" }
    ] },
    { title: "Transporte", events: [
      { code: "cte_issued", label: "CT-e emitido" },
      { code: "cte_authorized", label: "CT-e autorizado" },
      { code: "cte_cancelled", label: "CT-e cancelado" },
      { code: "mdfe_authorized", label: "MDF-e autorizado" },
      { code: "mdfe_closed", label: "Encerramento do MDF-e" },
      { code: "passage_registered", label: "Registro de passagem" }
    ] }
  ];
  const sefazOptions = sefazGroups.flatMap(group => group.events);
  const sefazEvents = [
    ...sefazOptions,
    // Exibe os lançamentos anteriores da SUFRAMA no histórico e no relatório.
    { code: "suframa_entry", label: "Entrada de mercadoria na SUFRAMA" }
  ];
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit"
  });

  function profile() {
    const person = api.session?.profile;
    return person?.active && !api.recoveryPending && !api.invitationPending ? person : null;
  }

  function canManage(person = profile()) {
    return ["admin", "manager"].includes(person?.role);
  }

  function canWrite(person = profile()) {
    return ["admin", "manager", "member"].includes(person?.role);
  }

  function amountInCents(raw) {
    const value = raw.trim().replace(/^R\$\s*/i, "");
    const brazilian = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/;
    const plain = /^\d+(?:[,.]\d{1,2})?$/;
    if (!brazilian.test(value) && !plain.test(value)) throw new Error("Informe o valor em reais, como 1.250,50.");
    const decimal = brazilian.test(value) ? value.replace(/\./g, "").replace(",", ".") : value.replace(",", ".");
    const [reais, centavos = ""] = decimal.split(".");
    const cents = BigInt(reais + centavos.padEnd(2, "0"));
    if (cents > 99999999999999n) throw new Error("Informe um valor de até R$ 999.999.999.999,99.");
    return Number(cents);
  }

  function entry(fields) {
    const cedente = fields.cedente.value.trim();
    const invoiceRefs = fields.invoice_refs.value.trim();
    if (!cedente || cedente.length > 160) throw new Error("Informe o nome do cedente.");
    if (invoiceRefs.length > 2000) throw new Error("Use até 2.000 caracteres para listar as NF-es.");

    const problems = Object.fromEntries(issues.map(({ key }) => [key, fields[key].checked]));
    const rawDays = fields.delivery_days.value;
    const days = problems.travel_time_mismatch ? Number(rawDays) : null;
    if (problems.travel_time_mismatch && (!rawDays || !Number.isInteger(days) || days < 0 || days > 2147483647)) {
      throw new Error("Informe a quantidade de dias da entrega.");
    }
    return {
      cedente,
      invoice_refs: invoiceRefs || null,
      settled_cents: amountInCents(fields.amount.value),
      ...problems,
      delivery_days: days,
      sefaz_events: sefazOptions.filter(({ code }) => fields.namedItem(code)?.checked).map(({ code }) => code)
    };
  }

  function search(params, term, columns) {
    if (!term) return;
    const pattern = JSON.stringify(term.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"));
    params.set("or", "(" + columns.map(column => column + ".imatch." + pattern).join(",") + ")");
  }

  function period(preset) {
    const end = today.format(new Date());
    if (preset === "day") return { start: end, end };
    if (preset === "week") {
      const monday = new Date(end + "T00:00:00Z");
      monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
      return { start: monday.toISOString().slice(0, 10), end };
    }
    return { start: end.slice(0, 7) + "-01", end };
  }

  CV.ReceiptEntries = { issues, sefazGroups, sefazEvents, profile, canManage, canWrite, entry, search, period };
})(window.CV);
