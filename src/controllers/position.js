(function (CV) {
  "use strict";

  const { $, $$, copy } = CV.U;
  const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const inputValue = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 12 });
  const hour = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" });
  const rowFields = [["Rótulo", "label"], ["Sit.Adicional", "situation"], ["Vlr.Aberto (R$)", "amount"]];

  function parseMoney(raw) {
    let value = raw.trim().replace(/[\u00a0\u202f ]/g, "").replace(/^(-?)R\$/i, "$1");
    if (/^-?(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,12}$/.test(value)) {
      value = value.replace(/\./g, "").replace(",", ".");
    } else if (/^-?\d{1,3}(?:\.\d{3})+$/.test(value)) {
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

  function greeting() {
    const currentHour = Number(hour.format(new Date()));
    if (currentHour < 12) return "bom dia";
    return currentHour < 18 ? "boa tarde" : "boa noite";
  }

  function addPending(container, id) {
    const row = document.createElement("div");
    row.className = "position-pending";
    row.innerHTML = rowFields.map(([label, key]) => {
      const fieldId = "pos-pending-" + id + "-" + key;
      return '<div class="fld"><label for="' + fieldId + '">' + label + '</label><input id="' + fieldId +
        '" name="' + key + '"' + (key === "amount" ? ' inputmode="decimal" maxlength="28"' : ' maxlength="200"') + "></div>";
    }).join("") + '<button class="ib" type="button" data-pos-remove aria-label="Remover pendência">' +
      '<svg class="i" aria-hidden="true"><use href="#trash"/></svg></button>';
    container.append(row);
    $("input", row).focus();
  }

  function readPending(container) {
    return $$(".position-pending", container).flatMap(row => {
      const [label, situation, amount] = $$("input", row).map(input => input.value.trim());
      if (!label && !situation && !amount) return [];
      const open = parseMoney(amount);
      if (!label || !Number.isFinite(open)) {
        throw new Error("Preencha Rótulo e Vlr.Aberto em cada pendência.");
      }
      return [label + " | " + (situation || "—") + " | " + formatMoney(open)];
    });
  }

  function init() {
    const view = $("#v-position");
    const file = $("#pos-file");
    const importStatus = $("#pos-import-status");
    const chooser = $("#pos-choose");
    const select = $("#pos-cedente-select");
    const name = $("#pos-name");
    const initial = $("#pos-initial");
    const final = $("#pos-final");
    const limit = $("#pos-limit");
    const values = [$("#pos-settled"), $("#pos-taken"), $("#pos-available")];
    const pending = $("#pos-pending");
    const add = $("#pos-add-pending");
    const note = $("#pos-note");
    const preview = $("#pos-preview");
    const previewStatus = $("#pos-preview-status");
    const subject = $("#pos-subject");
    const body = $("#pos-email");
    let positions = [];
    let upload = 0;
    let nextPending = 0;

    function status(message, failed = false) {
      importStatus.textContent = message;
      importStatus.classList.toggle("position-error", failed);
    }

    function render() {
      const cedente = name.value.trim();
      const starting = parseMoney(initial.value);
      const taken = parseMoney(final.value);
      const ceiling = parseMoney(limit.value);
      const validNumbers = [starting, taken, ceiling].every(Number.isFinite);
      const { difference, available } = CV.TrancheSpreadsheet.positionBalance(starting, taken, ceiling);
      const settled = Math.max(0, difference);
      [settled, taken, available].forEach((value, index) => {
        values[index].textContent = Number.isFinite(value) ? formatMoney(value) : "—";
      });

      preview.hidden = true;
      previewStatus.hidden = false;
      subject.value = body.value = "";
      if (!cedente || !validNumbers) {
        previewStatus.textContent = "Preencha o cedente e informe valores válidos para montar o e-mail.";
        return;
      }
      let records;
      try {
        records = readPending(pending);
      } catch (error) {
        previewStatus.textContent = error.message;
        return;
      }

      subject.value = "Posição de tranche - " + cedente;
      const lines = [
        "Olá, " + greeting() + "!", "", "Segue posição da tranche:", "", "Cedente: " + cedente, "",
        "Valor inicial: " + formatMoney(starting),
        "Valor baixado: " + formatMoney(settled),
        "Valor tomado: " + formatMoney(taken),
        "Valor disponível: " + formatMoney(available)
      ];
      const observation = note.value.trim();
      if (records.length || observation) {
        lines.push("", "Pendências na tranche:");
        if (records.length) lines.push("", "Rótulo | Sit.Adicional | Vlr.Aberto", ...records);
        if (observation) lines.push("", observation);
      }
      body.value = lines.join("\n");
      preview.hidden = false;
      previewStatus.hidden = true;
    }

    function usePosition(position) {
      if (!position) return;
      name.value = position.name;
      initial.value = inputValue.format(position.initial);
      final.value = inputValue.format(position.final);
      limit.value = inputValue.format(position.limit);
      pending.replaceChildren();
      note.value = "";
      render();
    }

    file.addEventListener("change", async () => {
      const request = ++upload;
      positions = [];
      chooser.hidden = true;
      select.replaceChildren();
      const source = file.files[0];
      if (!source) {
        status("");
        return;
      }
      if (!/\.xlsx$/i.test(source.name)) {
        status("Selecione o arquivo .xlsx da Tranche Tomada.", true);
        return;
      }

      status("Lendo os cedentes com baixa…");
      try {
        const records = await CV.TrancheSpreadsheet.readPositions(source);
        if (request !== upload) return;
        positions = records;
        if (!records.length) {
          status("Nenhuma diferença positiva encontrada. Confira se a coluna Vlr.Final está preenchida no arquivo salvo.");
          return;
        }

        const options = document.createDocumentFragment();
        options.append(new Option("Selecione um cedente", ""));
        records.forEach((position, index) => {
          const label = position.name + " · " + position.code + " · " + formatMoney(position.difference) +
            " baixados (" + position.tab + ", linha " + position.line + ")";
          options.append(new Option(label, index));
        });
        select.replaceChildren(options);
        chooser.hidden = false;
        if (records.length === 1) {
          select.value = "0";
          usePosition(records[0]);
        }
        status(records.length === 1 ? "1 posição com baixa encontrada." : records.length + " posições com baixa encontradas.");
      } catch (error) {
        if (request === upload) status(error.message, true);
      }
    });

    select.addEventListener("change", () => usePosition(positions[select.value]));
    add.addEventListener("click", () => addPending(pending, ++nextPending));
    pending.addEventListener("click", event => {
      const remove = event.target.closest("[data-pos-remove]");
      if (!remove) return;
      remove.closest(".position-pending").remove();
      add.focus();
      render();
    });
    view.addEventListener("input", event => {
      if ([name, initial, final, limit, note].includes(event.target) || pending.contains(event.target)) render();
    });
    $("#pos-copy-subject").addEventListener("click", () => { if (subject.value) copy(subject.value); });
    $("#pos-copy-email").addEventListener("click", () => { if (body.value) copy(body.value); });
  }

  CV.PositionController = { init };
})(window.CV);
