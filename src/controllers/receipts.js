(function (CV) {
  "use strict";

  const {U, Bus, ReceiptsView: View} = CV;
  const pageSize = 20;
  const allowedRoles = ["admin", "manager", "member", "viewer"];
  const statusFilters = ["open", "all", "solicitado", "recebido", "valido", "invalido", "baixado"];
  const dateFormatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit"
  });

  function pageQuery(page) {
    return "&limit=" + (pageSize + 1) + "&offset=" + page * pageSize;
  }

  function reportError(error, fallback) {
    if (error.status === 401 || error.status === 403 || error.code === "42501") {
      return "A sessão venceu ou seu perfil perdeu acesso. Confira o acesso em Conta.";
    }
    if (error.code === "23505") {
      return "Esta referência já está cadastrada para o cedente. Consulte o registro no acompanhamento.";
    }
    return fallback;
  }

  function init() {
    const root = U.$("#v-receipts");
    const api = CV.TeamApi;
    const find = selector => U.$(selector, root);
    let renderedSession;
    let selectedReceipt = null;
    let returnFocus = null;
    let queuePage = 0;
    let range = null;
    let queueRequest = 0;
    let reportRequest = 0;
    let detailRequest = 0;

    function profile() {
      const account = api.session && api.session.profile;
      return !api.recoveryPending && account && account.active && allowedRoles.includes(account.role) ? account : null;
    }

    function canWrite() {
      const account = profile();
      return account && account.role !== "viewer";
    }

    async function loadQueue(page) {
      const output = find("#receipt-queue-result");
      const status = find("#receipt-status").value;
      if (!statusFilters.includes(status)) return;
      const filter = status === "open" ? "&status=neq.baixado" : status === "all" ? "" : "&status=eq." + status;
      const request = ++queueRequest;
      output.textContent = "Carregando canhotos…";
      try {
        const rows = await api.request("receipts?select=id,reference,cedente,status,updated_at&order=updated_at.desc,id.desc" +
          filter + pageQuery(page));
        if (request !== queueRequest || !output.isConnected) return;
        if (!rows.length && page > 0) {
          await loadQueue(page - 1);
          return;
        }
        queuePage = page;
        output.innerHTML = View.queue(rows.slice(0, pageSize), page, rows.length > pageSize);
      } catch (error) {
        if (request !== queueRequest || !output.isConnected) return;
        output.textContent = reportError(error, "Não foi possível carregar os canhotos. Use Atualizar lista para tentar novamente.");
      }
    }

    async function loadReport() {
      const output = find("#receipt-report-result");
      const counts = find("#receipt-status-counts");
      const {start, end} = range;
      const request = ++reportRequest;
      output.textContent = "Calculando baixas…";
      try {
        const data = await api.rpc("receipt_report", {p_start_date: start, p_end_date: end});
        if (request !== reportRequest || !output.isConnected) return;
        output.innerHTML = View.report(data, start, end);
        counts.innerHTML = View.counts(data.status_counts);
      } catch (error) {
        if (request !== reportRequest || !output.isConnected) return;
        output.textContent = reportError(error, "Não foi possível calcular as baixas. Consulte o período novamente.");
        counts.textContent = "";
      }
    }

    async function loadDetail(receiptId, page, options = {}) {
      const output = find("#receipt-detail");
      const request = ++detailRequest;
      selectedReceipt = receiptId;
      output.hidden = false;
      output.innerHTML = '<p role="status">Carregando movimentações…</p><button class="ib" type="button" data-receipt-close>Fechar</button>';
      const id = encodeURIComponent(receiptId);
      try {
        const [rows, events] = await Promise.all([
          api.request("receipts?select=id,reference,cedente,status,revision&id=eq." + id + "&limit=1"),
          api.request("receipt_events?select=status,notes,actor_name,created_at&receipt_id=eq." + id +
            "&order=created_at.desc,id.desc" + pageQuery(page))
        ]);
        if (request !== detailRequest || !output.isConnected) return;
        if (!rows.length) {
          output.querySelector("p").textContent = "Canhoto indisponível.";
          return;
        }
        output.innerHTML = View.detail(rows[0], events.slice(0, pageSize), page, events.length > pageSize,
          canWrite(), options.note || "");
        const result = find("#receipt-advance-result");
        if (result && options.message) result.textContent = options.message;
        if (options.focus) find("#receipt-detail-title").focus();
      } catch (error) {
        if (request !== detailRequest || !output.isConnected) return;
        output.querySelector("p").textContent = reportError(error, "Não foi possível carregar as movimentações. Abra o registro novamente.");
      }
    }

    function openRoute() {
      const account = profile();
      const key = account ? account.id + ":" + account.role :
        api.recoveryPending ? "password-pending" : api.configured() ? "signed-out" : "unconfigured";
      if (renderedSession === key && root.childElementCount) {
        if (account) {
          loadQueue(0);
          loadReport();
        }
        return;
      }
      renderedSession = key;
      selectedReceipt = null;
      returnFocus = null;
      queuePage = 0;
      if (!account) {
        const message = key === "password-pending" ? "Defina sua senha em Conta para continuar."
          : key === "signed-out" ? "Entre com uma conta da equipe para acessar os canhotos."
          : "Configure a conexão compartilhada para acessar os canhotos.";
        root.innerHTML = '<div class="card"><h2>Canhotos de entrega</h2><p>' + message +
          '</p><a class="btn sc" href="#/conta">Abrir Conta</a></div>';
        return;
      }
      const today = dateFormatter.format(new Date());
      range = {start: today.slice(0, 7) + "-01", end: today};
      root.innerHTML = View.shell(canWrite(), range.start, range.end);
      loadQueue(0);
      loadReport();
    }

    async function registerRequest(form) {
      if (!canWrite()) return;
      const fields = form.elements;
      const cedente = fields.namedItem("cedente").value.trim();
      const reference = fields.namedItem("reference").value.trim();
      const notes = fields.namedItem("note").value.trim();
      const result = find("#receipt-create-result");
      if (!cedente || !reference) {
        result.textContent = "Informe o cedente e a referência do título ou NF-e.";
        return;
      }
      const button = U.$("button[type=submit]", form);
      if (button.disabled) return;
      button.disabled = true;
      result.textContent = "Salvando solicitação…";
      try {
        await api.rpc("create_receipt", {p_reference: reference, p_cedente: cedente, p_notes: notes});
        if (!form.isConnected) return;
        form.reset();
        result.textContent = "Solicitação registrada.";
        find("#receipt-status").value = "open";
        loadQueue(0);
        loadReport();
      } catch (error) {
        result.textContent = reportError(error, "Não foi possível confirmar o registro. Atualize a lista antes de tentar novamente.");
      } finally {
        button.disabled = false;
      }
    }

    async function advance(form) {
      if (!canWrite()) return;
      const fields = form.elements;
      const status = fields.namedItem("action").value;
      const note = fields.namedItem("note").value.trim();
      const result = find("#receipt-advance-result");
      if (status === "invalido" && !note) {
        result.textContent = "Descreva a pendência encontrada.";
        fields.namedItem("note").focus();
        return;
      }
      const id = form.dataset.id;
      const button = U.$("button[type=submit]", form);
      const session = renderedSession;
      if (button.disabled) return;
      button.disabled = true;
      result.textContent = "Salvando movimentação…";
      try {
        await api.rpc("advance_receipt", {
          p_receipt_id: id, p_expected_revision: Number(form.dataset.revision), p_status: status, p_notes: note
        });
        if (session !== renderedSession || !profile()) return;
        if (selectedReceipt === id) loadDetail(id, 0, {focus: true});
        loadQueue(queuePage);
        loadReport();
        Bus.emit("toast", "Movimentação registrada.");
      } catch (error) {
        if (!form.isConnected) return;
        if (error.code === "40001") {
          const message = "O canhoto foi atualizado. Revise a situação atual antes de salvar a movimentação.";
          Bus.emit("toast", message);
          loadDetail(id, 0, {focus: true, note, message});
          loadQueue(queuePage);
          loadReport();
        } else {
          result.textContent = reportError(error, "Não foi possível confirmar a movimentação. Abra o registro novamente antes de tentar.");
        }
      } finally {
        button.disabled = false;
      }
    }

    function onSubmit(event) {
      const form = event.target;
      event.preventDefault();
      if (form.id === "receipt-period") {
        const start = find("#receipt-start").value;
        const end = find("#receipt-end").value;
        const days = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
        if (!Number.isFinite(days) || days < 1 || days > 366) {
          find("#receipt-report-result").textContent = "Escolha um período válido de até 366 dias.";
          return;
        }
        range = {start, end};
        loadReport();
      }
      if (form.id === "receipt-filter") {
        loadQueue(0);
        loadReport();
      }
      if (form.id === "receipt-create") registerRequest(form);
      if (form.id === "receipt-advance") advance(form);
    }

    function onClick(event) {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.hasAttribute("data-receipt-close")) {
        detailRequest++;
        selectedReceipt = null;
        const output = find("#receipt-detail");
        output.hidden = true;
        output.textContent = "";
        const target = returnFocus && returnFocus.isConnected ? returnFocus : find("#receipt-status");
        if (target) target.focus();
        return;
      }
      if (button.dataset.receiptId) {
        returnFocus = button;
        loadDetail(button.dataset.receiptId, 0, {focus: true});
        return;
      }
      const page = Number(button.dataset.page);
      if (button.dataset.receiptPage === "queue") loadQueue(page);
      if (button.dataset.receiptPage === "detail" && selectedReceipt) {
        const note = find("#receipt-note");
        loadDetail(selectedReceipt, page, {focus: true, note: note && note.value});
      }
    }

    root.addEventListener("submit", onSubmit);
    root.addEventListener("click", onClick);
    root.addEventListener("change", event => {
      if (event.target.id === "receipt-status") loadQueue(0);
      if (event.target.id === "receipt-action") {
        const pending = event.target.value === "invalido";
        find("#receipt-note").required = pending;
        find('label[for="receipt-note"]').textContent = pending ? "Motivo da pendência" : "Observação (opcional)";
      }
    });
    Bus.on("route:receipts", openRoute);
    Bus.on("team:session", () => {
      if (!root.hidden) openRoute();
      else {
        renderedSession = null;
        root.textContent = "";
      }
    });
  }

  CV.ReceiptsController = {init};
})(window.CV);
