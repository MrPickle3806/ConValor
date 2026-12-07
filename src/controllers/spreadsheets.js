(function (CV) {
  "use strict";

  const xlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const maxFiles = 12;

  function prefillDate(control, filename, fallback) {
    const match = filename?.match(/(?:^|_)(\d{4}-\d{2}-\d{2})(?=T|[_\-.]|$)/);
    control.value = match?.[1] || fallback;
    if (!control.value || control.value < control.min || control.value > control.max) control.value = fallback;
  }

  CV.SpreadsheetsController = {
    init() {
      const { $, $$, download, today } = CV.U;
      const form = $("#tranche-spreadsheet-form");
      const file = $("#tranche-spreadsheet-file");
      const date = $("#tranche-spreadsheet-date");
      const single = $("#tranche-spreadsheet-single");
      const batch = $("#tranche-spreadsheet-batch");
      const batchDates = $("#tranche-spreadsheet-batch-dates");
      const mode = $("#tranche-spreadsheet-mode");
      const submit = $("button", form);
      const status = $("#tranche-spreadsheet-status");
      const summary = $("#tranche-spreadsheet-counts");
      const numbers = new Intl.NumberFormat("pt-BR");

      function feedback(message, error = false) {
        status.textContent = message;
        status.classList.toggle("spreadsheet-error", error);
      }

      function clearResult() {
        feedback("");
        summary.hidden = true;
      }

      date.value = today();
      form.addEventListener("input", event => {
        if (event.target !== file) clearResult();
      });
      file.addEventListener("change", () => {
        clearResult();
        const sources = Array.from(file.files);
        const tooMany = sources.length > maxFiles;
        const multiple = sources.length > 1;
        submit.disabled = tooMany;
        single.hidden = date.disabled = multiple;
        batch.hidden = mode.disabled = !multiple || tooMany;
        batchDates.replaceChildren();
        if (tooMany) {
          feedback("Selecione até " + maxFiles + " arquivos por vez.", true);
          return;
        }

        const fallback = date.value || today();
        if (!multiple) {
          prefillDate(date, sources[0]?.name, fallback);
          return;
        }

        sources.forEach((source, index) => {
          const field = document.createElement("div");
          field.className = "fld";
          const label = document.createElement("label");
          const input = document.createElement("input");
          input.id = "tranche-spreadsheet-batch-date-" + index;
          input.type = "date";
          input.min = date.min;
          input.max = date.max;
          input.required = true;
          prefillDate(input, source.name, fallback);
          label.htmlFor = input.id;
          label.textContent = "Data de " + source.name;
          label.className = "spreadsheet-batch-file";
          field.append(label, input);
          batchDates.append(field);
        });
      });

      form.addEventListener("submit", async event => {
        event.preventDefault();
        if (submit.disabled || !form.reportValidity()) return;
        clearResult();
        const sources = Array.from(file.files);
        if (sources.some(source => !/\.xlsx$/i.test(source.name))) {
          feedback("Selecione apenas arquivos .xlsx exportados do Metabase.", true);
          return;
        }

        const multiple = sources.length > 1;
        const batchMode = mode.value;
        const dates = multiple ? $$("input", batchDates).map(input => input.value) : [date.value];
        const editable = $$("input:enabled, select:enabled, button:enabled", form);
        editable.forEach(control => { control.disabled = true; });
        feedback(multiple ? "Gerando o relatório dos arquivos…" : "Gerando a planilha…");
        try {
          const model = CV.TrancheSpreadsheet;
          let result;
          if (multiple) {
            const items = sources.map((source, index) => ({ file: source, date: dates[index] }));
            result = await model.generateBatch(items, batchMode);
          } else {
            const [, month, day] = dates[0].split("-");
            result = await model.generate(sources[0], dates[0]);
            result = { ...result, filename: "Tranche_Tomada_" + day + "_" + month + ".xlsx", mime: xlsxType };
          }
          download(result.filename, result.mime, result.bytes);
          $$("[data-count]", summary).forEach(value => {
            value.textContent = numbers.format(result.counts[value.dataset.count]);
          });
          summary.hidden = false;
          feedback(result.filename + " pronto. Confira os downloads do navegador.");
        } catch (error) {
          feedback(error.message || "Não foi possível gerar o relatório.", true);
        } finally {
          editable.forEach(control => { control.disabled = false; });
        }
      });
    }
  };
})(window.CV);
