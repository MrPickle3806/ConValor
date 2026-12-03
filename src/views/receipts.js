(function (CV) {
  "use strict";

  const { esc, fd, parseDate } = CV.U;
  const { issues } = CV.ReceiptEntries;
  const statuses = {
    solicitado: { label: "Aguardando canhoto", action: "Solicitação ao cedente", style: "in" },
    recebido: { label: "Em conferência", action: "Recebimento do canhoto", style: "wn" },
    valido: { label: "Apto para baixa", action: "Conferência aprovada", style: "ok" },
    invalido: { label: "Com pendência", action: "Pendência na conferência", style: "rd" },
    baixado: { label: "Baixado", action: "Baixa registrada", style: "ok" }
  };
  const dates = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short"
  });
  const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const percentage = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
  const number = new Intl.NumberFormat("pt-BR");

  function money(cents) {
    const value = BigInt(cents);
    const fraction = String(value % 100n).padStart(2, "0");
    return currency.formatToParts(value / 100n).map(part => part.type === "fraction" ? fraction : part.value).join("");
  }

  function dateTime(value) {
    return `<time datetime="${esc(value)}">${dates.format(new Date(value))}</time>`;
  }

  function badge(status) {
    const item = statuses[status];
    return `<span class="bd ${item.style}">${item.label}</span>`;
  }

  function pager(section, page, hasNext) {
    if (!page && !hasNext) return "";
    return `<div class="receipt-actions" aria-label="Paginação">
      <button class="ib" type="button" data-receipt-page="${section}" data-page="${page - 1}" ${page ? "" : "disabled"}>Anterior</button>
      <span>Página ${page + 1}</span>
      <button class="ib" type="button" data-receipt-page="${section}" data-page="${page + 1}" ${hasNext ? "" : "disabled"}>Próxima</button>
    </div>`;
  }

  function form(prefix) {
    return `<form class="receipt-entry-form">
      <div class="receipt-entry-fields">
        <div class="fld"><label for="${prefix}-cedente">Cedente</label>
          <input id="${prefix}-cedente" name="cedente" maxlength="160" required></div>
        <div class="fld"><label for="${prefix}-amount">Valor total baixado (R$)</label>
          <input id="${prefix}-amount" name="amount" inputmode="decimal" placeholder="0,00" maxlength="24" required></div>
      </div>
      <div class="fld"><label for="${prefix}-invoices">NF-es baixadas (opcional)</label>
        <textarea id="${prefix}-invoices" name="invoice_refs" rows="2" maxlength="2000" placeholder="Ex.: 12345, 12346"></textarea></div>
      <fieldset class="receipt-issues">
        <legend>Problemas encontrados</legend>
        ${issues.map(({ key, label }) => `<label class="receipt-check">
          <input name="${key}" type="checkbox"> <span>${label}</span>
        </label>`).join("")}
        <div class="fld receipt-days" data-receipt-days hidden>
          <label for="${prefix}-days">Quantos dias levou a entrega?</label>
          <input id="${prefix}-days" name="delivery_days" type="number" inputmode="numeric" min="0" max="2147483647" step="1" disabled>
        </div>
      </fieldset>
      <button class="btn" type="submit">Salvar registro</button>
      <p class="receipt-entry-status" role="status" data-receipt-entry-status></p>
    </form>`;
  }

  function shell(canWrite, canManage, firstDay, today) {
    return `${canManage ? `<nav class="receipt-tabs" aria-label="Canhotos de entrega">
      <a class="chip" href="#/canhotos" data-receipt-tab="records">Registros</a>
      <a class="chip" href="#/canhotos?aba=gestor" data-receipt-tab="manager">Gestor</a>
    </nav>` : ""}
    <div id="receipt-records">
      ${canWrite ? `<div class="card">
        <h2>Registrar baixa de canhotos</h2>
        ${form("receipt-entry")}
      </div>` : ""}
      <section class="card" aria-labelledby="receipt-entries-title">
        <h2 id="receipt-entries-title">Meus registros</h2>
        <form id="receipt-entry-filter" class="receipt-filter">
          <div class="fld"><label for="receipt-entry-search">Buscar registros</label>
            <input id="receipt-entry-search" name="search" type="search" placeholder="NF-e ou cedente" maxlength="160"></div>
          <button class="ib" type="submit">Buscar</button>
        </form>
        <p id="receipt-entries-status" class="mu receipt-result" role="status"></p>
        <div id="receipt-entries-result"></div>
      </section>
      <details class="card receipt-legacy" id="receipt-legacy">
        <summary>Histórico anterior de canhotos</summary>
        <form id="receipt-legacy-filter" class="receipt-filter">
          <div class="fld"><label for="receipt-legacy-search">Buscar canhotos anteriores</label>
            <input id="receipt-legacy-search" name="search" type="search" placeholder="NF-e ou cedente" maxlength="160"></div>
          <div class="fld"><label for="receipt-legacy-status">Situação</label>
            <select id="receipt-legacy-status" name="status">
              <option value="all">Todas</option>
              ${Object.entries(statuses).map(([status, item]) => `<option value="${status}">${item.label}</option>`).join("")}
            </select></div>
          <button class="ib" type="submit">Buscar</button>
        </form>
        <div class="receipt-result" id="receipt-legacy-result"></div>
        <section class="receipt-legacy-detail" id="receipt-detail" hidden></section>
      </details>
    </div>
    ${canManage ? `<section class="card" id="receipt-manager" aria-labelledby="receipt-manager-title" hidden>
      <h2 id="receipt-manager-title">Relatório de canhotos</h2>
      <form id="receipt-period">
        <div class="fg">
          <div class="fld"><label for="receipt-preset">Período</label>
            <select id="receipt-preset" name="preset">
              <option value="month">Este mês</option>
              <option value="week">Esta semana</option>
              <option value="day">Hoje</option>
              <option value="custom">Personalizado</option>
            </select></div>
          <div class="fld"><label for="receipt-start">Início</label>
            <input id="receipt-start" name="start" type="date" required value="${firstDay}" readonly></div>
          <div class="fld"><label for="receipt-end">Fim</label>
            <input id="receipt-end" name="end" type="date" required value="${today}" readonly></div>
        </div>
        <button class="btn" type="submit">Consultar período</button>
      </form>
      <div class="receipt-result" id="receipt-report-result" aria-live="polite"></div>
    </section>` : ""}`;
  }

  function entries(rows, page, hasNext) {
    const list = rows.length ? `<ul class="receipt-list">
      ${rows.map(row => {
        const tags = issues.filter(({ key }) => row[key]).map(({ key, title }) =>
          `<li class="bd wn">${title}${key === "travel_time_mismatch" ? " · " + number.format(row.delivery_days) + " dia(s)" : ""}</li>`
        ).join("");
        return `<li class="receipt-item">
          <div class="receipt-heading"><strong>${esc(row.cedente)}</strong><b>${money(row.settled_cents)}</b></div>
          <div class="mu">${dateTime(row.created_at)}</div>
          ${row.invoice_refs ? `<p class="receipt-invoices"><strong>NF-es</strong> ${esc(row.invoice_refs)}</p>` : ""}
          ${tags ? `<ul class="receipt-tags" aria-label="Problemas encontrados">${tags}</ul>` : ""}
        </li>`;
      }).join("")}
    </ul>` : "";
    return list + pager("entries", page, hasNext);
  }

  function legacyRows(rows, page, hasNext) {
    const list = rows.length ? `<ul class="receipt-list">
      ${rows.map(row => `<li class="receipt-item receipt-heading">
        <div><strong>${esc(row.reference)}</strong><p>${esc(row.cedente)}</p>
          ${badge(row.status)} <span class="mu">${dateTime(row.updated_at)}</span></div>
        <button class="ib" type="button" data-receipt-id="${esc(row.id)}" aria-label="Abrir canhoto ${esc(row.reference)}">Abrir</button>
      </li>`).join("")}
    </ul>` : '<p class="em">Nenhum canhoto anterior encontrado.</p>';
    return list + pager("legacy", page, hasNext);
  }

  function detail(row, events, page, hasNext) {
    const history = events.length ? `<ol class="receipt-history">${events.map(event => `<li>
      <strong>${statuses[event.status].action}</strong>
      <div class="mu">${esc(event.actor_name)} · ${dateTime(event.created_at)}</div>
      ${event.notes ? `<p>${esc(event.notes)}</p>` : ""}
    </li>`).join("")}</ol>` : '<p class="mu">Sem movimentações nesta página.</p>';
    return `<div class="receipt-heading">
      <div><h3 id="receipt-detail-title" tabindex="-1">${esc(row.reference)}</h3><p class="mu">${esc(row.cedente)}</p></div>
      <div class="receipt-heading">${badge(row.status)} <button class="ib" type="button" data-receipt-close>Fechar</button></div>
    </div>
    <h3>Movimentações</h3>
    ${history}${pager("detail", page, hasNext)}`;
  }

  function report(data, start, end) {
    const total = Number(data.record_count);
    const range = start === end ? fd(parseDate(start)) : fd(parseDate(start)) + " a " + fd(parseDate(end));
    return `<div class="receipt-report-head">
      <p class="mu">${esc(range)}</p>
      <p>Total baixado <strong>${money(data.total_cents)}</strong></p>
      <p>${number.format(total)} ${total === 1 ? "registro" : "registros"}</p>
    </div>
    ${total ? '<p class="mu">Percentuais sobre os registros do período. Um registro pode conter mais de um problema.</p>'
      : '<p class="mu">Nenhum registro neste período.</p>'}
    <ul class="receipt-report-issues" aria-label="Ocorrências no período">${issues.map(({ key, title }) => {
      const count = Number(data[key]);
      return `<li><strong>${title}</strong><span>${number.format(count)} · ${total ? percentage.format(count / total) : "—"}</span></li>`;
    }).join("")}</ul>`;
  }

  CV.ReceiptsView = { form, shell, entries, legacyRows, detail, report };
})(window.CV);
