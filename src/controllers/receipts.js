(function (CV) {
  "use strict";

  const { U, Bus, ReceiptEntries: Entries, ReceiptsView: View } = CV;
  const api = CV.TeamApi;
  const pageSize = 20;
  let root;
  let popupForm;

  function accessMessage() {
    if (!api.configured()) return "Configure o acesso compartilhado para registrar canhotos.";
    if (api.recoveryPending || api.invitationPending) return "Conclua o acesso à sua conta para registrar canhotos.";
    return "Entre com uma conta da equipe para acessar os canhotos.";
  }

  function readError(error, fallback) {
    if (error.status === 401 || error.status === 403 || error.code === "42501") {
      return "Confira sua sessão e seu perfil de acesso em Minha conta.";
    }
    return fallback;
  }

  function bindEntry(form, owner) {
    if (!form) return;
    const fields = form.elements;
    const status = U.$("[data-receipt-entry-status]", form);
    const days = U.$("[data-receipt-days]", form);
    let pending;

    function syncDays() {
      const show = fields.travel_time_mismatch.checked;
      days.hidden = !show;
      fields.delivery_days.required = show;
      fields.delivery_days.disabled = !show;
    }

    fields.travel_time_mismatch.addEventListener("change", syncDays);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (form.hasAttribute("aria-busy")) return;
      const person = Entries.profile();
      if (!Entries.canWrite(person) || person.id !== owner) {
        status.textContent = "Confira seu acesso no painel do ConValor.";
        return;
      }

      let data;
      try {
        data = Entries.entry(fields);
      } catch (error) {
        status.textContent = error.message;
        return;
      }

      const signature = JSON.stringify(data);
      if (pending?.signature !== signature) pending = { id: window.crypto.randomUUID(), signature };
      const editable = Array.from(fields).filter(field => !field.disabled && field.matches("input, textarea, button"));
      form.setAttribute("aria-busy", "true");
      editable.forEach(field => { field.disabled = true; });
      status.textContent = "Salvando registro…";
      try {
        await api.request("receipt_entries", {
          method: "POST",
          body: { id: pending.id, ...data },
          headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }
        });
        if (!form.isConnected) return;
        pending = null;
        form.reset();
        status.textContent = "Registro salvo em Canhotos.";
        Bus.emit("receipts:recorded", owner);
      } catch (error) {
        if (form.isConnected) status.textContent = readError(error, "Não foi possível confirmar o registro. Tente salvar novamente.");
      } finally {
        editable.forEach(field => { field.disabled = false; });
        form.removeAttribute("aria-busy");
        syncDays();
      }
    });
  }

  function renderQuickForms() {
    const popupWindow = popupForm?.ownerDocument.defaultView;
    if (popupForm && (!popupWindow || popupWindow.closed || !popupForm.isConnected)) popupForm = null;
    const person = Entries.profile();
    const canWrite = Entries.canWrite(person);
    const key = person ? person.id + ":" + person.role : accessMessage();
    for (const panel of [U.$("#postit-receipts"), popupForm].filter(Boolean)) {
      if (panel.dataset.receiptSession === key) continue;
      panel.dataset.receiptSession = key;
      if (canWrite) {
        panel.innerHTML = View.form(panel.id + "-entry");
        bindEntry(U.$("form", panel), person.id);
      } else {
        const hint = panel.ownerDocument.createElement("p");
        hint.textContent = person ? "Seu perfil permite consultar os canhotos no ConValor." : accessMessage();
        panel.replaceChildren(hint);
      }
    }
  }

  function mountPopup(panel) {
    popupForm = panel;
    renderQuickForms();
  }

  function pageParams(page, columns, order) {
    return new URLSearchParams({ select: columns, order, limit: pageSize + 1, offset: pageSize * page });
  }

  function init() {
    root = U.$("#v-receipts");
    const find = selector => U.$(selector, root);
    let requestedManager = false;
    let sessionKey;
    let entrySearch = "";
    let legacySearch = "";
    let entryRequest = 0;
    let legacyRequest = 0;
    let detailRequest = 0;
    let reportRequest = 0;
    let selectedId;
    let detailOpener;
    let reportRange;

    async function loadEntries(page = 0) {
      const person = Entries.profile();
      const output = find("#receipt-entries-result");
      const feedback = find("#receipt-entries-status");
      if (!person || !output) return;

      const ticket = ++entryRequest;
      const params = pageParams(page, "id,cedente,invoice_refs,settled_cents,missing_signature,missing_delivery_date,travel_time_mismatch,delivery_days,created_at", "created_at.desc,id.desc");
      params.set("created_by", "eq." + person.id);
      Entries.search(params, entrySearch, ["cedente", "invoice_refs"]);
      output.textContent = "";
      feedback.textContent = "Carregando registros…";
      try {
        const rows = await api.request("receipt_entries?" + params);
        if (ticket !== entryRequest || !output.isConnected) return;
        if (!rows.length && page > 0) return loadEntries(page - 1);
        feedback.textContent = rows.length
          ? (entrySearch ? "Registros encontrados para a busca." : "")
          : (entrySearch ? "Nenhum registro encontrado para a busca." : "Nenhum registro de baixa por aqui.");
        output.innerHTML = View.entries(rows.slice(0, pageSize), page, rows.length > pageSize);
      } catch (error) {
        if (ticket === entryRequest && output.isConnected) feedback.textContent =
          readError(error, "Não foi possível carregar os registros. Use Buscar para atualizar.");
      }
    }

    async function loadLegacy(page = 0) {
      if (!find("#receipt-legacy")?.open) return;
      const output = find("#receipt-legacy-result");
      const status = find("#receipt-legacy-status").value;
      const ticket = ++legacyRequest;
      const params = pageParams(page, "id,reference,cedente,status,updated_at", "updated_at.desc,id.desc");
      if (status !== "all") params.set("status", "eq." + status);
      Entries.search(params, legacySearch, ["reference", "cedente"]);
      output.textContent = "Carregando histórico…";
      try {
        const rows = await api.request("receipts?" + params);
        if (ticket !== legacyRequest || !output.isConnected) return;
        if (!rows.length && page > 0) return loadLegacy(page - 1);
        output.innerHTML = View.legacyRows(rows.slice(0, pageSize), page, rows.length > pageSize);
      } catch (error) {
        if (ticket === legacyRequest && output.isConnected) output.textContent =
          readError(error, "Não foi possível carregar o histórico. Use Buscar para atualizar.");
      }
    }

    async function loadDetail(id, page = 0) {
      const output = find("#receipt-detail");
      const ticket = ++detailRequest;
      selectedId = id;
      output.hidden = false;
      output.innerHTML = '<p role="status">Carregando movimentações…</p><button class="ib" type="button" data-receipt-close>Fechar</button>';
      const params = pageParams(page, "status,notes,actor_name,created_at", "created_at.desc,id.desc");
      params.set("receipt_id", "eq." + id);
      try {
        const [rows, events] = await Promise.all([
          api.request("receipts?select=id,reference,cedente,status&id=eq." + encodeURIComponent(id) + "&limit=1"),
          api.request("receipt_events?" + params)
        ]);
        if (ticket !== detailRequest || !output.isConnected) return;
        if (!rows.length) {
          output.querySelector("p").textContent = "Canhoto indisponível.";
          return;
        }
        output.innerHTML = View.detail(rows[0], events.slice(0, pageSize), page, events.length > pageSize);
        find("#receipt-detail-title").focus();
      } catch (error) {
        if (ticket === detailRequest && output.isConnected) output.querySelector("p").textContent =
          readError(error, "Não foi possível carregar as movimentações. Abra o registro novamente.");
      }
    }

    async function loadReport() {
      const output = find("#receipt-report-result");
      if (!output || !Entries.canManage() || !reportRange) return;
      const { start, end } = reportRange;
      const ticket = ++reportRequest;
      output.textContent = "Calculando relatório…";
      try {
        const data = await api.rpc("receipt_entries_report", { p_start_date: start, p_end_date: end });
        if (ticket !== reportRequest || !output.isConnected) return;
        output.innerHTML = View.report(data, start, end);
      } catch (error) {
        if (ticket === reportRequest && output.isConnected) output.textContent =
          readError(error, "Não foi possível carregar o relatório. Consulte o período novamente.");
      }
    }

    function consultPeriod(form) {
      const { start, end } = form.elements;
      if (!start.valueAsDate || !end.valueAsDate || end.valueAsNumber < start.valueAsNumber ||
          start.value.length !== 10 || end.value.length !== 10) {
        reportRequest++;
        find("#receipt-report-result").textContent = "Escolha datas válidas, com o fim igual ou posterior ao início.";
        return;
      }
      reportRange = { start: start.value, end: end.value };
      loadReport();
    }

    function syncPreset(form) {
      const { preset, start, end } = form.elements;
      const custom = preset.value === "custom";
      start.readOnly = end.readOnly = !custom;
      if (!custom) {
        const period = Entries.period(preset.value);
        start.value = period.start;
        end.value = period.end;
        consultPeriod(form);
      }
    }

    function openRoute() {
      const person = Entries.profile();
      const key = person ? person.id + ":" + person.role : accessMessage();
      if (key !== sessionKey) {
        sessionKey = key;
        entrySearch = "";
        legacySearch = "";
        selectedId = null;
        detailOpener = null;
        reportRange = Entries.period("month");
        if (!person) {
          root.innerHTML = '<div class="card"><h2>Canhotos de entrega</h2><p>' + key +
            '</p><a class="btn sc" href="#/conta">Abrir conta</a></div>';
          return;
        }
        root.innerHTML = View.shell(Entries.canWrite(person), Entries.canManage(person), reportRange.start, reportRange.end);
        bindEntry(find(".receipt-entry-form"), person.id);
        find("#receipt-legacy").addEventListener("toggle", event => {
          if (event.target.open) loadLegacy();
        });
      }
      if (!person) return;

      const showReport = requestedManager && Entries.canManage(person);
      find("#receipt-records").hidden = showReport;
      const panel = find("#receipt-manager");
      if (panel) {
        panel.hidden = !showReport;
        for (const link of U.$$("[data-receipt-tab]", root)) {
          const selected = link.dataset.receiptTab === (showReport ? "manager" : "records");
          link.classList.toggle("on", selected);
          if (selected) link.setAttribute("aria-current", "page");
          else link.removeAttribute("aria-current");
        }
      }
      if (showReport) {
        const form = find("#receipt-period");
        if (form.elements.preset.value === "custom") loadReport();
        else syncPreset(form);
      } else {
        loadEntries();
        loadLegacy();
      }
    }

    root.addEventListener("submit", event => {
      const form = event.target;
      if (form.classList.contains("receipt-entry-form")) return;
      event.preventDefault();
      if (form.id === "receipt-period") consultPeriod(form);
      if (form.id === "receipt-entry-filter") {
        entrySearch = form.elements.search.value.trim();
        loadEntries();
      }
      if (form.id === "receipt-legacy-filter") {
        legacySearch = form.elements.search.value.trim();
        loadLegacy();
      }
    });

    root.addEventListener("change", event => {
      if (event.target.id === "receipt-preset") syncPreset(event.target.form);
      if (event.target.id === "receipt-legacy-status") loadLegacy();
    });

    root.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.hasAttribute("data-receipt-close")) {
        detailRequest++;
        selectedId = null;
        const output = find("#receipt-detail");
        output.hidden = true;
        output.textContent = "";
        (detailOpener?.isConnected ? detailOpener : find("#receipt-legacy-search")).focus();
        return;
      }
      if (button.dataset.receiptId) {
        detailOpener = button;
        loadDetail(button.dataset.receiptId);
        return;
      }
      const page = Number(button.dataset.page);
      if (button.dataset.receiptPage === "entries") loadEntries(page);
      if (button.dataset.receiptPage === "legacy") loadLegacy(page);
      if (button.dataset.receiptPage === "detail" && selectedId) loadDetail(selectedId, page);
    });

    Bus.on("route:receipts", route => {
      requestedManager = route?.params?.get("aba") === "gestor";
      openRoute();
    });
    Bus.on("team:session", () => {
      renderQuickForms();
      if (!root.hidden) openRoute();
      else if (sessionKey) {
        const person = Entries.profile();
        if (!person || sessionKey !== person.id + ":" + person.role) {
          sessionKey = null;
          root.replaceChildren();
        }
      }
    });
    Bus.on("receipts:recorded", owner => {
      if (root.hidden || Entries.profile()?.id !== owner) return;
      if (requestedManager && Entries.canManage()) loadReport();
      else loadEntries();
    });
    renderQuickForms();
  }

  CV.ReceiptsController = { init, mountPopup };
})(window.CV);
