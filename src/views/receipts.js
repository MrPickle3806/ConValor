(function (CV) {
  "use strict";

  const {esc} = CV.U;
  const statuses = {
    solicitado: {label: "Aguardando canhoto", action: "Solicitação ao cedente", style: "in"},
    recebido: {label: "Em conferência", action: "Recebimento do canhoto", style: "wn"},
    valido: {label: "Apto para baixa", action: "Conferência aprovada", style: "ok"},
    invalido: {label: "Com pendência", action: "Pendência na conferência", style: "rd"},
    baixado: {label: "Baixado", action: "Baixa registrada", style: "ok"}
  };
  const steps = {
    solicitado: [["recebido", "Registrar recebimento"]],
    recebido: [["valido", "Validar canhoto"], ["invalido", "Registrar pendência"]],
    invalido: [["recebido", "Registrar novo recebimento"], ["solicitado", "Registrar nova solicitação"]],
    valido: [["baixado", "Registrar baixa"]],
    baixado: []
  };
  const formatter = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short"
  });
  const dateTime = value => formatter.format(new Date(value));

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

  function shell(canWrite, firstDay, today) {
    return `<div class="card">
      <h2>Relatório de baixas</h2>
      <form id="receipt-period">
        <div class="fg">
          <div class="fld"><label for="receipt-start">Início do período</label>
            <input id="receipt-start" name="start" type="date" required value="${firstDay}"></div>
          <div class="fld"><label for="receipt-end">Fim do período</label>
            <input id="receipt-end" name="end" type="date" required value="${today}"></div>
        </div>
        <button type="submit" class="btn sc">Consultar período</button>
      </form>
      <div class="receipt-result" id="receipt-report-result" aria-live="polite"></div>
    </div>
    ${canWrite ? `<div class="card">
      <h2>Registrar solicitação ao cedente</h2>
      <form id="receipt-create">
        <div class="fg">
          <div class="fld"><label for="receipt-cedente">Cedente</label>
            <input id="receipt-cedente" name="cedente" maxlength="160" required></div>
          <div class="fld"><label for="receipt-reference">Referência do título ou NF-e</label>
            <input id="receipt-reference" name="reference" maxlength="120" required></div>
        </div>
        <div class="fld"><label for="receipt-initial-note">Observação (opcional)</label>
          <textarea id="receipt-initial-note" name="note" rows="2" maxlength="1000"></textarea></div>
        <div class="receipt-actions"><button class="btn" type="submit">Registrar solicitação</button></div>
        <div class="receipt-result" id="receipt-create-result" role="status"></div>
      </form>
    </div>` : ""}
    <div class="card">
      <h2>Acompanhamento de canhotos</h2>
      <div id="receipt-status-counts" class="chips"></div>
      <form id="receipt-filter" class="receipt-filter">
        <div class="fld"><label for="receipt-status">Situação</label>
          <select id="receipt-status" name="status">
            <option value="open">Em andamento</option>
            <option value="all">Todos</option>
            ${Object.entries(statuses).map(([status, item]) => `<option value="${status}">${item.label}</option>`).join("")}
          </select>
        </div>
        <button type="submit" class="btn sc">Atualizar lista</button>
      </form>
      <div class="receipt-result" id="receipt-queue-result"></div>
    </div>
    <div class="card" id="receipt-detail" hidden></div>`;
  }

  function queue(rows, page, hasNext) {
    const list = rows.length ? `<div class="tw">
      <table aria-label="Canhotos por situação">
        <thead><tr><th scope="col">Referência</th><th scope="col">Cedente</th><th scope="col">Situação</th><th scope="col">Atualização</th><th scope="col">Detalhes</th></tr></thead>
        <tbody>${rows.map(row => `<tr>
          <th scope="row" class="receipt-reference">${esc(row.reference)}</th>
          <td>${esc(row.cedente)}</td>
          <td>${badge(row.status)}</td>
          <td><time datetime="${esc(row.updated_at)}">${dateTime(row.updated_at)}</time></td>
          <td><button class="ib" type="button" data-receipt-id="${esc(row.id)}" aria-label="Abrir canhoto ${esc(row.reference)}">Abrir</button></td>
        </tr>`).join("")}</tbody>
      </table>
    </div>` : '<p class="em">Nenhum canhoto nesta página.</p>';
    return list + pager("queue", page, hasNext);
  }

  function detail(row, events, page, hasNext, canWrite, note) {
    const options = steps[row.status];
    const history = events.length ? `<ol class="receipt-history">${events.map(event => `<li>
      <strong>${statuses[event.status].action}</strong>
      <div class="mu">${esc(event.actor_name)} · <time datetime="${esc(event.created_at)}">${dateTime(event.created_at)}</time></div>
      ${event.notes ? `<p>${esc(event.notes)}</p>` : ""}
    </li>`).join("")}</ol>` : '<p class="mu">Sem movimentações nesta página.</p>';
    return `<div class="receipt-heading">
      <div><h2 id="receipt-detail-title" tabindex="-1">${esc(row.reference)}</h2><p class="mu">${esc(row.cedente)}</p></div>
      <div class="receipt-actions">${badge(row.status)} <button class="ib" type="button" data-receipt-close>Fechar</button></div>
    </div>
    ${canWrite && options.length ? `<form id="receipt-advance" data-id="${esc(row.id)}" data-revision="${Number(row.revision)}">
      <div class="fg"><div class="fld"><label for="receipt-action">Próxima ação</label>
        <select id="receipt-action" name="action" required>
          <option value="">Selecione</option>
          ${options.map(([next, label]) => `<option value="${next}">${label}</option>`).join("")}
        </select>
      </div></div>
      <div class="fld"><label for="receipt-note">Observação (opcional)</label>
        <textarea id="receipt-note" name="note" rows="2" maxlength="1000">${esc(note)}</textarea></div>
      <div class="receipt-actions"><button type="submit" class="btn">Salvar movimentação</button></div>
      <div id="receipt-advance-result" class="receipt-result" role="status"></div>
    </form>` : ""}
    <h3>Movimentações</h3>
    ${history}${pager("detail", page, hasNext)}`;
  }

  function report(data, start, end) {
    const period = start.split("-").reverse().join("/") + " a " + end.split("-").reverse().join("/");
    const total = Number(data.total_settled);
    const totals = `<p><strong>${total} ${total === 1 ? "baixa" : "baixas"}</strong> de ${esc(period)}</p>`;
    const byActor = data.by_actor.length ? `<div class="tw">
      <table aria-label="Baixas por responsável">
        <thead><tr><th scope="col">Responsável pela baixa</th><th scope="col">Baixas</th></tr></thead>
        <tbody>${data.by_actor.map(actor => `<tr><td>${esc(actor.actor_name)}</td><td>${Number(actor.count)}</td></tr>`).join("")}</tbody>
      </table>
    </div>` : "";
    return totals + byActor;
  }

  function counts(data) {
    return Object.entries(statuses).map(([status, item]) =>
      `<span class="bd ${item.style}">${item.label} <strong>${Number(data[status] || 0)}</strong></span>`
    ).join("");
  }

  CV.ReceiptsView = {shell, queue, detail, report, counts};
})(window.CV);
