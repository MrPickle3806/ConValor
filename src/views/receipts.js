(function (CV) {
  "use strict";

  const { esc, fd, parseDate } = CV.U;
  const { issues, sefazGroups, sefazEvents } = CV.ReceiptEntries;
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
  const pieColors = ["#2b6fe0", "#cb4e67", "#16815f", "#8058c7", "#c76c24", "#387a98",
    "#ad8731", "#945473", "#477cbd", "#767f32", "#188a94", "#624ba8"];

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
      <details class="receipt-sefaz">
        <summary>Retornos da Sefaz <small class="mu">Opcional</small></summary>
        ${sefazGroups.map(({ title, events }) => `<fieldset>
          <legend>${title}</legend>
          ${events.map(({ code, label }) => `<label class="receipt-check">
            <input name="${code}" type="checkbox"> <span>${label}</span>
          </label>`).join("")}
        </fieldset>`).join("")}
      </details>
      <button class="btn" type="submit">Salvar registro</button>
      <p class="receipt-entry-status" role="status" data-receipt-entry-status></p>
    </form>`;
  }

  function shell(canWrite) {
    return `${canWrite ? `<div class="card">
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
      </details>`;
  }

  function management(firstDay, today) {
    return `<div class="card">
      <form id="receipt-period" class="receipt-period">
        <div class="fld"><label for="receipt-preset">Período</label>
          <select id="receipt-preset" name="preset">
            <option value="month">Este mês</option>
            <option value="week">Esta semana</option>
            <option value="day">Hoje</option>
            <option value="custom">Personalizado</option>
          </select></div>
        <div id="receipt-period-dates" hidden>
          <div class="fld"><label for="receipt-start">Início</label>
            <input id="receipt-start" name="start" type="date" required value="${firstDay}" readonly></div>
          <div class="fld"><label for="receipt-end">Fim</label>
            <input id="receipt-end" name="end" type="date" required value="${today}" readonly></div>
        </div>
        <button class="btn" type="submit">Consultar período</button>
      </form>
    </div>
    <p id="receipt-report-status" class="receipt-result mu" role="status"></p>
    <div id="receipt-report-result"></div>`;
  }

  function entries(rows, page, hasNext) {
    const list = rows.length ? `<ul class="receipt-list">
      ${rows.map(row => {
        const tags = issues.filter(({ key }) => row[key]).map(({ key, title }) =>
          `<li class="bd wn">${title}${key === "travel_time_mismatch" ? " · " + number.format(row.delivery_days) + " dia(s)" : ""}</li>`
        ).join("");
        const events = sefazEvents.filter(({ code }) => row.sefaz_events?.includes(code))
          .map(({ label }) => `<li class="bd in">${label}</li>`).join("");
        return `<li class="receipt-item">
          <div class="receipt-heading"><strong>${esc(row.cedente)}</strong><b>${money(row.settled_cents)}</b></div>
          <div class="mu">${dateTime(row.created_at)}</div>
          ${row.invoice_refs ? `<p class="receipt-invoices"><strong>NF-es</strong> ${esc(row.invoice_refs)}</p>` : ""}
          ${tags ? `<ul class="receipt-tags" aria-label="Problemas encontrados">${tags}</ul>` : ""}
          ${events ? `<div class="receipt-entry-events"><strong>Sefaz</strong>
            <ul class="receipt-tags" aria-label="Retornos da Sefaz">${events}</ul></div>` : ""}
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

  function pie(data, kind) {
    const isIssues = kind === "issues";
    const options = isIssues ? issues : sefazEvents;
    const counts = isIssues ? data : data.sefaz_counts || {};
    const slices = options.map((option, index) => ({
      label: isIssues ? option.title : option.label,
      count: Number(counts[isIssues ? option.key : option.code] || 0),
      color: pieColors[index]
    })).filter(slice => slice.count > 0);
    const total = slices.reduce((sum, slice) => sum + slice.count, 0);
    if (!total) return `<p class="mu">${isIssues ? "Nenhum problema" : "Nenhum retorno da Sefaz"} registrado no período.</p>`;

    let end = 0;
    const stops = slices.map(({ color, count }, index) => {
      const start = end;
      end += count;
      return color + " " + (start / total * 100) + "% " + (index === slices.length - 1 ? 100 : end / total * 100) + "%";
    });
    return `<p class="mu">${number.format(total)} ${isIssues
      ? (total === 1 ? "problema marcado" : "problemas marcados")
      : (total === 1 ? "retorno marcado" : "retornos marcados")} no período. Cada fatia mostra a participação no total.</p>
    <div class="receipt-pie-layout">
      <div class="receipt-pie" aria-hidden="true" style="background-image:conic-gradient(${stops.join(",")})"></div>
      <ul class="receipt-pie-legend" aria-label="Distribuição por tipo">${slices.map(({ label, count, color }) => `<li>
        <span class="receipt-pie-label"><i aria-hidden="true" style="background-color:${color}"></i>${label}</span>
        <span>${number.format(count)} · ${percentage.format(count / total)}</span>
      </li>`).join("")}</ul>
    </div>`;
  }

  function byCedente(rows) {
    if (!rows.length) return '<p class="mu">Nenhum registro de cedente no período.</p>';
    return `<table class="receipt-cedentes" aria-label="Valor baixado por cedente">
      <thead><tr><th scope="col">Cedente</th><th scope="col">Valor baixado</th></tr></thead>
      <tbody>${rows.map(row => `<tr>
        <th scope="row">${esc(row.cedente)}</th><td>${money(row.total_cents)}</td>
      </tr>`).join("")}</tbody>
    </table>`;
  }

  function report(data, start, end, chartKind) {
    const total = Number(data.record_count);
    const range = start === end ? fd(parseDate(start)) : fd(parseDate(start)) + " a " + fd(parseDate(end));
    return `<div class="card">
    <div class="receipt-report-head">
      <p class="mu">${esc(range)}</p>
      <p>Total baixado <strong>${money(data.total_cents)}</strong></p>
      <p>${number.format(total)} ${total === 1 ? "registro" : "registros"}</p>
    </div>
    <h2>Problemas encontrados</h2>
    ${total ? '<p class="mu">Percentuais sobre os registros do período. Um registro pode conter mais de um problema.</p>'
      : '<p class="mu">Nenhum registro neste período.</p>'}
    <ul class="receipt-report-issues" aria-label="Ocorrências no período">${issues.map(({ key, title }) => {
      const count = Number(data[key]);
      return `<li><strong>${title}</strong><span>${number.format(count)} · ${total ? percentage.format(count / total) : "—"}</span></li>`;
    }).join("")}</ul></div>
    <section class="card" aria-labelledby="receipt-pie-title">
      <h2 id="receipt-pie-title">Distribuição por tipo</h2>
      <div class="fld receipt-chart-filter">
        <label for="receipt-chart-kind">Mostrar no gráfico</label>
        <select id="receipt-chart-kind">
          <option value="sefaz" ${chartKind === "sefaz" ? "selected" : ""}>Retornos da Sefaz</option>
          <option value="issues" ${chartKind === "issues" ? "selected" : ""}>Problemas encontrados</option>
        </select>
      </div>
      <div id="receipt-pie-output" aria-live="polite">${pie(data, chartKind)}</div>
    </section>
    <section class="card" aria-labelledby="receipt-cedente-title">
      <h2 id="receipt-cedente-title">Valor baixado por cedente</h2>
      ${byCedente(data.by_cedente || [])}
    </section>`;
  }

  CV.ReceiptsView = { form, shell, management, entries, legacyRows, detail, report, pie };
})(window.CV);
