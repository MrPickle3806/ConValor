(function (CV) {
  "use strict";

  const xlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  CV.SpreadsheetsController = {
    init() {
      const { $, $$, download, today } = CV.U;
      const form = $("#tranche-spreadsheet-form");
      const file = $("#tranche-spreadsheet-file");
      const date = $("#tranche-spreadsheet-date");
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
      date.addEventListener("input", clearResult);
      file.addEventListener("change", () => {
        clearResult();
        const match = file.files[0]?.name.match(/(?:^|_)(\d{4}-\d{2}-\d{2})(?=T|[_\-.]|$)/);
        if (match) {
          const previous = date.value;
          date.value = match[1];
          if (!date.validity.valid) date.value = previous;
        }
      });

      form.addEventListener("submit", async event => {
        event.preventDefault();
        if (submit.disabled || !form.reportValidity()) return;
        clearResult();
        const source = file.files[0];
        if (!/\.xlsx$/i.test(source.name)) {
          feedback("Selecione o arquivo .xlsx exportado do Metabase.", true);
          return;
        }

        const isoDate = date.value;
        const [, month, day] = isoDate.split("-");
        const filename = ["Tranche_Tomada", day, month].join("_") + ".xlsx";
        file.disabled = date.disabled = submit.disabled = true;
        feedback("Gerando a planilha…");
        try {
          const { bytes, counts } = await CV.TrancheSpreadsheet.generate(source, isoDate);
          download(filename, xlsxType, bytes);
          $$("[data-count]", summary).forEach(value => {
            value.textContent = numbers.format(counts[value.dataset.count]);
          });
          summary.hidden = false;
          feedback(filename + " pronto. Confira os downloads do navegador.");
        } catch (error) {
          feedback(error.message || "Não foi possível gerar a planilha.", true);
        } finally {
          file.disabled = date.disabled = submit.disabled = false;
        }
      });
    }
  };
})(window.CV);
