(function (CV) {
  "use strict";

  const { $, $$, copy } = CV.U;
  const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 0 });
  const inputValue = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const hour = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" });
  const rowFields = [["Rótulo", "label"], ["Sit.Adicional", "situation"], ["Vlr.Aberto (R$)", "amount"]];
  const imageTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
  const groupedInteger = /^-?\d{1,3}(?:\.\d{3})+$/;
  const allContactsSentence = "100% dos contatos foram realizados por telefone, whatsapp e e-mail.";
  const groupLabel = "Grupo Eco Cedente";

  function parseMoney(raw) {
    let value = raw.trim().replace(/[\u00a0\u202f ]/g, "").replace(/^(-?)R\$/i, "$1");
    if (/^-?(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,12}$/.test(value)) {
      value = value.replace(/\./g, "").replace(",", ".");
    } else if (groupedInteger.test(value)) {
      value = value.replace(/\./g, "");
    } else if (!/^-?\d+(?:\.\d{1,12})?$/.test(value)) {
      return NaN;
    }
    const amount = Number(value);
    return Number.isSafeInteger(Math.round(amount * 100)) ? amount : NaN;
  }

  function formatMoney(amount) {
    return money.format(Object.is(amount, -0) ? 0 : amount).replace(/\u00a0/g, " ");
  }

  function groupAmountInput(input, event) {
    if (event.isComposing) return;
    const { value, selectionStart, selectionEnd, selectionDirection } = input;
    let text = value;
    if (event.data === "." && value[selectionStart - 1] === "." && !value.includes(",")) {
      text = value.slice(0, selectionStart - 1) + "," + value.slice(selectionStart);
    } else if (event.data === value && /^-?\d+\.\d{1,12}$/.test(value) && !groupedInteger.test(value)) {
      text = value.replace(".", ",");
    }
    const parts = /^(-?)(\d*)(,\d*)?$/.exec(text.replaceAll(".", ""));
    if (!parts) return;
    const [, sign, whole, fraction = ""] = parts;
    const grouped = sign + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + fraction;
    if (grouped === value) return;

    // Keep each end of the selection next to the same digit or decimal separator.
    function caret(index) {
      let characters = text.slice(0, index).replaceAll(".", "").length;
      let offset = 0;
      while (characters > 0) {
        if (grouped[offset++] !== ".") characters--;
      }
      return text[index - 1] === "." && grouped[offset] === "." ? offset + 1 : offset;
    }
    input.value = grouped;
    input.setSelectionRange(caret(selectionStart), caret(selectionEnd), selectionDirection);
  }

  function greeting() {
    const currentHour = Number(hour.format(new Date()));
    if (currentHour < 12) return "bom dia";
    return currentHour < 18 ? "boa tarde" : "boa noite";
  }

  function addPending(container, id, values = []) {
    const row = document.createElement("div");
    row.className = "position-pending";
    row.innerHTML = rowFields.map(([label, key]) => {
      const fieldId = "pos-pending-" + id + "-" + key;
      return '<div class="fld"><label for="' + fieldId + '">' + label + '</label><input id="' + fieldId +
        '" name="' + key + '"' + (key === "amount" ? ' inputmode="decimal" maxlength="28"' : ' maxlength="200"') + "></div>";
    }).join("") + '<button class="ib" type="button" data-pos-remove aria-label="Remover pendência">' +
      '<svg class="i" aria-hidden="true"><use href="#trash"/></svg></button>';
    container.append(row);
    $$("input", row).forEach((input, index) => { input.value = values[index] || ""; });
    return row;
  }

  function pendingRows(container) {
    return $$(".position-pending", container).map(row => $$("input", row).map(input => input.value));
  }

  function formatPending(rows) {
    return rows.flatMap(values => {
      const [label, situation, amount] = values.map(value => value.trim());
      if (!label && !situation && !amount) return [];
      const open = parseMoney(amount);
      if (!label || !Number.isFinite(open)) {
        throw new Error("Preencha Rótulo e Vlr.Aberto em cada pendência.");
      }
      return [label + " | " + (situation || "—") + " | " + formatMoney(open)];
    });
  }

  async function readImage(file) {
    if (!file || !imageTypes.has(file.type) || !file.size || file.size > 8 * 1024 * 1024) {
      throw new Error("Selecione uma imagem PNG, JPG ou WebP de até 8 MB.");
    }
    const url = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
      reader.readAsDataURL(file);
    });
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error("Não foi possível abrir a imagem. Confira o arquivo e tente novamente.");
    }
    return url;
  }

  function makeDraft(values = []) {
    return {
      values, importedAmounts: [], note: null, allContacts: false, pending: [], pivot: null,
      pendingJob: 0, pendingFileName: "", pendingStatus: "", pendingError: false,
      image: "", imageJob: 0, imageStatus: "", imageError: false
    };
  }

  function importedDrafts(positions) {
    const names = new Map();
    positions.forEach(({ name }) => names.set(name, (names.get(name) || 0) + 1));
    return positions.map(position => {
      const { name, code, tab, line, initial, final, limit } = position;
      const location = names.get(name) > 1 ? " (" + tab + ", linha " + line + ")" : "";
      const tabLabel = name + (location && name !== code ? " · " + code : "") + location;
      const importedAmounts = [initial, final, limit];
      const draft = makeDraft([name, ...importedAmounts.map(value => inputValue.format(value))]);
      return { ...draft, importedAmounts, code, tabLabel, importedName: name };
    });
  }

  function displayMoney(amount) {
    return Number.isFinite(amount) ? formatMoney(amount) : "—";
  }

  function renderPivot({ groups, totalCents }) {
    const table = document.createElement("table");
    table.setAttribute("aria-label", "Tabela dinâmica das pendências na tranche");
    table.style.cssText = "width:100%;max-width:760px;table-layout:fixed;border-collapse:collapse;margin:0 0 12px;font-size:13px;color:#132a3b";
    const header = table.createTHead().insertRow();
    function appendCell(row, value, scope = "") {
      const cell = document.createElement(scope ? "th" : "td");
      cell.textContent = value;
      cell.style.cssText = "border:1px solid #81a9bd;padding:5px 8px;overflow-wrap:anywhere;text-transform:none;letter-spacing:normal;font-size:inherit;color:inherit";
      cell.style.textAlign = row.cells.length ? "right" : "left";
      if (scope) cell.scope = scope;
      row.append(cell);
      return cell;
    }
    ["Rótulos de Linha", "Soma de Vlr. Aberto", "% da tranche"].forEach((label, index) => {
      appendCell(header, label, "col").style.width = ["52%", "30%", "18%"][index];
    });
    header.style.backgroundColor = "#59bddf";

    function addRow(section, label, cents, scope = "") {
      const row = section.insertRow();
      const first = appendCell(row, label || "(vazio)", scope);
      if (!scope) first.style.paddingLeft = "18px";
      appendCell(row, formatMoney(cents / 100));
      appendCell(row, totalCents ? percent.format(cents / totalCents) : "—");
      row.style.backgroundColor = scope ? "#e4f4fb" : "#fff";
      if (scope) row.style.fontWeight = "bold";
      return row;
    }
    for (const group of groups) {
      const section = table.createTBody();
      addRow(section, group.label, group.cents, "rowgroup");
      for (const situation of group.situations) addRow(section, situation.name, situation.cents);
    }
    addRow(table.createTFoot(), "Total Geral", totalCents, "row").style.backgroundColor = "#59bddf";
    return table;
  }

  function renderEmail(body, { cedente, nameLabel, starting, settled, taken, available, records, image, pivot, observation, special }) {
    body.replaceChildren();
    function paragraph(lines, bold = false) {
      const p = document.createElement("p");
      const text = bold ? document.createElement("strong") : p;
      lines.forEach((line, index) => {
        if (index) text.append(document.createElement("br"));
        text.append(line);
      });
      if (bold) p.append(text);
      body.append(p);
    }
    paragraph(["Olá, " + greeting() + "!"]);
    paragraph(["Segue posição da tranche:"], true);
    paragraph([nameLabel + ": " + cedente]);
    paragraph([
      "Valor inicial: " + displayMoney(starting),
      "Valor baixado: " + displayMoney(settled),
      "Valor tomado: " + displayMoney(taken),
      "Valor disponível: " + displayMoney(available)
    ]);
    paragraph(["Pendências na Tranche:"], true);
    if (image) {
      const img = document.createElement("img");
      img.alt = "Tabela dinâmica das pendências de " + cedente;
      img.style.cssText = "display:block;max-width:100%;height:auto";
      img.src = image;
      body.append(img);
    } else if (pivot) {
      body.append(renderPivot(pivot));
    }
    if (records.length) paragraph(["Rótulo | Sit.Adicional | Vlr.Aberto", ...records]);
    paragraph(["Observação:"], true);
    const specialText = special?.join("");
    for (const text of observation.split(/\n[ \t]*\n+/).filter(Boolean)) {
      if (text === specialText) {
        const [prefix, company, connector, labels, suffix] = special;
        const p = document.createElement("p");
        const companyName = document.createElement("strong");
        companyName.textContent = company;
        const labelNames = document.createElement("strong");
        labelNames.textContent = labels;
        p.append(prefix, companyName, connector, labelNames, suffix);
        body.append(p);
      } else {
        paragraph(text.split("\n"));
      }
    }
  }

  function init() {
    const view = $("#v-position");
    const file = $("#pos-file");
    const importStatus = $("#pos-import-status");
    const qprofFile = $("#pos-qprof-file");
    const qprofStatus = $("#pos-qprof-status");
    const chooser = $("#pos-choose");
    const select = $("#pos-cedente-select");
    const codeField = $("#pos-cedente-code");
    const copyCode = $("#pos-copy-code");
    const name = $("#pos-name");
    const amountFields = [$("#pos-initial"), $("#pos-final"), $("#pos-limit")];
    const fields = [name, ...amountFields];
    const metrics = [$("#pos-settled"), $("#pos-taken"), $("#pos-available")];
    const pending = $("#pos-pending");
    const pendingFile = $("#pos-pending-file");
    const pendingFileName = $("#pos-pending-file-name");
    const pendingStatus = $("#pos-pending-file-status");
    const manualPending = $("#pos-manual-pending");
    const add = $("#pos-add-pending");
    const note = $("#pos-note");
    const allContacts = $("#pos-all-contacts");
    const restoreNoteActions = $("#pos-restore-note-actions");
    const imageFile = $("#pos-image-file");
    const pasteArea = $("#pos-paste-image");
    const imageFeedback = $("#pos-image-status");
    const imageActions = $("#pos-image-actions");
    const tabs = $("#pos-tabs");
    const panel = $("#pos-preview-panel");
    const preview = $("#pos-preview");
    const previewStatus = $("#pos-preview-status");
    const subject = $("#pos-subject");
    const body = $("#pos-email");
    const copyEmail = $("#pos-copy-email");
    const copyStatus = $("#pos-copy-status");
    let drafts = [makeDraft()];
    let spreadsheetDrafts = [];
    let trancheDraft = null;
    let active = 0;
    let upload = 0;
    let qprofUpload = 0;
    let nextPending = 0;

    function status(element, message, failed = false) {
      element.textContent = message;
      element.classList.toggle("position-error", failed);
    }

    function renderPendingFile(draft) {
      pendingFileName.textContent = draft.pendingFileName || "Nenhum arquivo escolhido";
      status(pendingStatus, draft.pendingStatus, draft.pendingError);
    }

    function render() {
      const draft = drafts[active];
      const cedente = name.value.trim();
      const isGroup = Boolean(draft.groupCedentes);
      const nameLabel = isGroup ? groupLabel : "Cedente";
      const { text: suggestion, special } = CV.TrancheQprof.observation(cedente, draft.pivot, isGroup);
      const noteText = draft.note ?? (cedente ? suggestion : "");
      if (note.value !== noteText) note.value = noteText;
      restoreNoteActions.hidden = draft.note === null || !cedente;
      pendingFile.disabled = !cedente;
      const observation = [draft.allContacts ? allContactsSentence : "", noteText.trim()].filter(Boolean).join("\n\n");
      const [starting, taken, ceiling] = amountFields.map((input, index) => {
        const displayed = parseMoney(input.value);
        // Preserve the Excel difference when rounding the values for display.
        return Number.isFinite(displayed) ? draft.importedAmounts[index] ?? displayed : displayed;
      });
      const validNumbers = [starting, taken, ceiling].every(Number.isFinite);
      const { difference, available } = CV.TrancheSpreadsheet.positionBalance(starting, taken, ceiling);
      const settled = Math.max(0, difference);
      [settled, taken, available].forEach((value, index) => {
        metrics[index].textContent = displayMoney(value);
      });

      copyStatus.textContent = "";
      preview.hidden = !cedente;
      subject.value = cedente ? "Posição de tranche - " + cedente : "";
      let message = "";
      let records = [];
      try {
        records = formatPending(pendingRows(pending));
      } catch (error) {
        message = error.message;
      }
      if (!cedente || !validNumbers) message = isGroup ? "Preencha o nome do grupo e os valores para copiar o e-mail."
        : "Preencha o cedente e os valores para copiar o e-mail.";
      previewStatus.textContent = message;
      previewStatus.hidden = !message;
      copyEmail.disabled = Boolean(message);
      if (cedente) renderEmail(body, {
        cedente, nameLabel, starting, settled, taken, available, records, image: draft.image, pivot: draft.pivot, observation, special
      });
      else body.replaceChildren();
    }

    function renderImageFeedback() {
      const draft = drafts[active];
      imageFeedback.textContent = draft.imageStatus;
      imageFeedback.classList.toggle("position-error", draft.imageError);
      imageActions.hidden = !draft.image;
    }

    function showDraft() {
      const draft = drafts[active];
      fields.forEach((input, index) => { input.value = draft.values[index] || ""; });
      name.labels[0].textContent = draft.groupCedentes ? groupLabel : "Cedente";
      allContacts.checked = draft.allContacts;
      pending.replaceChildren();
      draft.pending.forEach(row => addPending(pending, ++nextPending, row));
      manualPending.open = draft.pending.length > 0;
      imageFile.value = "";
      pendingFile.value = "";
      renderPendingFile(draft);
      select.value = String(active);
      codeField.textContent = draft.code || (draft === trancheDraft ? "—" : "");
      copyCode.disabled = !draft.code;
      const previous = tabs.querySelector('[aria-selected="true"]');
      if (previous) {
        previous.setAttribute("aria-selected", "false");
        previous.tabIndex = -1;
      }
      const tab = tabs.children[active];
      if (tab) {
        tab.setAttribute("aria-selected", "true");
        tab.tabIndex = 0;
        panel.setAttribute("aria-labelledby", tab.id);
        panel.setAttribute("role", "tabpanel");
        const rect = tab.getBoundingClientRect();
        const bounds = tabs.getBoundingClientRect();
        if (rect.left < bounds.left) tabs.scrollLeft += rect.left - bounds.left - 2;
        else if (rect.right > bounds.right) tabs.scrollLeft += rect.right - bounds.right + 2;
      } else {
        panel.removeAttribute("aria-labelledby");
        panel.removeAttribute("role");
      }
      renderImageFeedback();
      render();
    }

    function saveDraft() {
      const draft = drafts[active];
      draft.values = fields.map(input => input.value);
      draft.pending = pendingRows(pending);
    }

    function activate(index) {
      if (index === active || !drafts[index]) return;
      saveDraft();
      active = index;
      showDraft();
    }

    function showImports(selected) {
      const imported = trancheDraft ? [...spreadsheetDrafts, trancheDraft] : spreadsheetDrafts;
      drafts = imported.length ? imported : [makeDraft()];
      active = Math.max(0, imported.indexOf(selected));
      const buttons = document.createDocumentFragment();
      const options = document.createDocumentFragment();
      const sharedName = trancheDraft && spreadsheetDrafts.some(draft => draft.importedName === trancheDraft.importedName);
      imported.forEach((draft, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.id = "pos-tab-" + index;
        button.className = "chip";
        button.dataset.position = String(index);
        button.setAttribute("role", "tab");
        button.setAttribute("aria-controls", panel.id);
        button.setAttribute("aria-selected", "false");
        button.tabIndex = -1;
        button.textContent = sharedName && draft === trancheDraft ? draft.tabLabel + " · QPROF" : draft.tabLabel;
        buttons.append(button);
        options.append(new Option(draft.groupCedentes ? draft.tabLabel : draft.importedName, index));
      });
      tabs.replaceChildren(buttons);
      select.replaceChildren(options);
      tabs.hidden = chooser.hidden = !imported.length;
      showDraft();
    }

    async function attachImage(file) {
      const draft = drafts[active];
      const job = ++draft.imageJob;
      draft.imageStatus = "Lendo a imagem…";
      draft.imageError = false;
      renderImageFeedback();
      try {
        const url = await readImage(file);
        if (job !== draft.imageJob) return;
        draft.image = url;
        draft.imageStatus = "Imagem adicionada à prévia do cedente.";
      } catch (error) {
        if (job !== draft.imageJob) return;
        draft.imageStatus = error.message;
        draft.imageError = true;
      }
      if (draft !== drafts[active]) return;
      renderImageFeedback();
      render();
    }

    file.addEventListener("change", async () => {
      const request = ++upload;
      const source = file.files[0];
      if (!source) {
        status(importStatus, "");
        return;
      }
      if (!/\.xlsx$/i.test(source.name)) {
        status(importStatus, "Selecione o arquivo .xlsx da Tranche Tomada.", true);
        return;
      }

      status(importStatus, "Lendo os cedentes da planilha…");
      try {
        const records = await CV.TrancheSpreadsheet.readPositions(source);
        if (request !== upload) return;
        saveDraft();
        spreadsheetDrafts = importedDrafts(records);
        showImports(spreadsheetDrafts[0] || trancheDraft);
        if (!records.length) {
          status(importStatus, "Nenhum cedente com diferença positiva na planilha.");
          return;
        }
        status(importStatus, records.length === 1 ? "1 prévia de cedente disponível." : records.length + " prévias de cedentes disponíveis.");
      } catch (error) {
        if (request === upload) status(importStatus, error.message, true);
      }
    });

    qprofFile.addEventListener("change", async () => {
      const source = qprofFile.files[0];
      if (!source) return;
      const request = ++qprofUpload;
      qprofFile.value = "";
      if (!/\.csv$/i.test(source.name)) {
        status(qprofStatus, "Selecione o arquivo .csv exportado pelo QPROF.", true);
        return;
      }

      status(qprofStatus, "Lendo o CSV do QPROF…");
      try {
        const { name, final, pivot, groupCedentes } = await CV.TrancheQprof.read(source, { allowGroup: true });
        if (request !== qprofUpload) return;
        saveDraft();
        trancheDraft = {
          ...makeDraft([name, "", inputValue.format(final), ""]),
          importedName: name,
          tabLabel: groupCedentes ? groupLabel : name,
          groupCedentes,
          pivot,
          pendingFileName: pivot ? source.name : "",
          pendingStatus: pivot ? "Tabela de pendências gerada na prévia."
            : "Para gerar a tabela, importe um CSV com Rótulo e Sit. Adicional."
        };
        showImports(trancheDraft);
        status(qprofStatus, groupCedentes
          ? "Valores consolidados. Informe o nome do Grupo Eco Cedente, o valor inicial e o valor limite."
          : "Valor final preenchido. Informe o valor inicial e o valor limite.");
      } catch (error) {
        if (request === qprofUpload) status(qprofStatus, error.message, true);
      }
    });

    pendingFile.addEventListener("change", async () => {
      const source = pendingFile.files[0];
      if (!source) return;
      const draft = drafts[active];
      const job = ++draft.pendingJob;
      pendingFile.value = "";
      function feedback(message, error = false) {
        draft.pendingStatus = message;
        draft.pendingError = error;
        if (draft === drafts[active]) renderPendingFile(draft);
      }
      if (!/\.csv$/i.test(source.name)) {
        feedback("Selecione o arquivo .csv exportado pelo QPROF.", true);
        return;
      }

      feedback("Lendo o CSV de pendências…");
      try {
        const report = await CV.TrancheQprof.read(source, { requireDetails: true, allowGroup: Boolean(draft.groupCedentes) });
        if (job !== draft.pendingJob) return;
        const expected = draft.importedName || (draft === drafts[active] ? name.value : draft.values[0]) || "";
        const normalizeCompany = company => CV.U.norm(company.trim()).replace(/\s+/g, " ");
        const selected = new Set((draft.groupCedentes || [expected]).map(normalizeCompany));
        const fromFile = (report.groupCedentes || [report.name]).map(normalizeCompany);
        if (selected.size !== fromFile.length || fromFile.some(company => !selected.has(company))) {
          throw new Error(draft.groupCedentes ? "O CSV precisa conter os mesmos cedentes do grupo selecionado."
            : "O cedente do CSV é diferente do selecionado. Confira o arquivo.");
        }
        draft.pivot = report.pivot;
        draft.pendingFileName = source.name;
        feedback(draft.note === null ? "Tabela de pendências atualizada na prévia."
          : "Tabela atualizada. Use Restaurar observação automática para gerar um novo texto.");
        if (draft === drafts[active]) render();
      } catch (error) {
        if (job === draft.pendingJob) feedback(error.message, true);
      }
    });

    select.addEventListener("change", () => activate(Number(select.value)));
    copyCode.addEventListener("click", () => {
      const { code } = drafts[active];
      if (code) copy(code);
    });
    tabs.addEventListener("click", event => {
      const tab = event.target.closest("[data-position]");
      if (tab) activate(Number(tab.dataset.position));
    });
    tabs.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const last = drafts.length - 1;
      let index = event.key === "Home" ? 0 : last;
      if (event.key === "ArrowLeft") index = active ? active - 1 : last;
      if (event.key === "ArrowRight") index = active === last ? 0 : active + 1;
      activate(index);
      tabs.children[index].focus();
    });
    imageFile.addEventListener("change", () => {
      const selected = imageFile.files[0];
      imageFile.value = "";
      if (selected) attachImage(selected);
    });
    pasteArea.addEventListener("paste", event => {
      event.preventDefault();
      const clipboard = event.clipboardData;
      const image = Array.from(clipboard?.files || []).find(file => file.type.startsWith("image/")) ||
        Array.from(clipboard?.items || []).find(item => item.kind === "file" && item.type.startsWith("image/"))?.getAsFile();
      attachImage(image);
    });
    $("#pos-remove-image").addEventListener("click", () => {
      const draft = drafts[active];
      draft.imageJob++;
      draft.image = "";
      draft.imageStatus = "Imagem removida.";
      draft.imageError = false;
      renderImageFeedback();
      render();
      pasteArea.focus();
    });
    add.addEventListener("click", () => $("input", addPending(pending, ++nextPending)).focus());
    pending.addEventListener("click", event => {
      const remove = event.target.closest("[data-pos-remove]");
      if (!remove) return;
      remove.closest(".position-pending").remove();
      add.focus();
      render();
    });
    view.addEventListener("beforeinput", event => {
      const input = event.target;
      if (!amountFields.includes(input) || event.isComposing) return;
      const { value, selectionStart: cursor, selectionEnd } = input;
      if (cursor !== selectionEnd) return;
      if (event.inputType === "deleteContentBackward" && value[cursor - 1] === ".") {
        input.setSelectionRange(cursor - 2, cursor);
      } else if (event.inputType === "deleteContentForward" && value[cursor] === ".") {
        input.setSelectionRange(cursor, cursor + 2);
      }
    });
    view.addEventListener("input", event => {
      const draft = drafts[active];
      if (event.target === name && draft.groupCedentes) {
        draft.tabLabel = name.value.trim() || groupLabel;
        tabs.children[active].textContent = draft.tabLabel;
        select.selectedOptions[0].textContent = draft.tabLabel;
      }
      if (event.target === note) draft.note = note.value;
      const index = amountFields.indexOf(event.target);
      if (index !== -1) {
        draft.importedAmounts[index] = undefined;
        groupAmountInput(event.target, event);
      }
      if (fields.includes(event.target) || event.target === note || pending.contains(event.target)) render();
    });
    view.addEventListener("change", event => {
      const input = event.target;
      if (!amountFields.includes(input)) return;
      const amount = parseMoney(input.value);
      if (Number.isFinite(amount)) {
        input.value = inputValue.format(amount);
        render();
      }
    });
    allContacts.addEventListener("change", () => {
      drafts[active].allContacts = allContacts.checked;
      render();
    });
    $("#pos-restore-note").addEventListener("click", () => {
      drafts[active].note = null;
      render();
      note.focus();
    });
    $("#pos-copy-subject").addEventListener("click", () => { if (subject.value) copy(subject.value); });
    copyEmail.addEventListener("click", async () => {
      if (copyEmail.disabled) return;
      const draft = drafts[active];
      const text = body.innerText;
      if (!draft.image && !draft.pivot) {
        copy(text);
        return;
      }
      try {
        const item = new ClipboardItem({
          "text/html": new Blob([body.innerHTML], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" })
        });
        await navigator.clipboard.write([item]);
        if (draft === drafts[active]) copyStatus.textContent = draft.image ? "Corpo do e-mail copiado com a imagem."
          : "Corpo do e-mail copiado com a tabela.";
      } catch {
        if (draft !== drafts[active]) return;
        window.getSelection()?.selectAllChildren(body);
        copyStatus.textContent = "A prévia foi selecionada. Use Ctrl+C ou ⌘+C para copiar com a formatação.";
      }
    });
    showDraft();
  }

  CV.PositionController = { init };
})(window.CV);
