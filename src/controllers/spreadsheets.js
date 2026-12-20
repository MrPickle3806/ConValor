(function (CV) {
  "use strict";

  const xlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const maxFiles = 12;

  function prefillDate(control, filename, fallback) {
    const match = filename?.match(/(?:^|_)(\d{4}-\d{2}-\d{2})(?=T|[_\-.]|$)/);
    control.value = match?.[1] || fallback;
    if (!control.value || control.value < control.min || control.value > control.max) control.value = fallback;
  }

  function initQprofRequests() {
    const { $, $$, download } = CV.U;
    const card = $("#qprof-requests");
    const file = $("#qprof-requests-file", card);
    const select = $("#qprof-requests-company", card);
    const status = $("#qprof-requests-status", card);
    const buttons = $$("[data-qprof-request]", card);
    const preview = $("#contact-preview");
    const subject = $("#contact-subject");
    const body = $("#contact-email");
    const attachment = $("#contact-attachment");
    const copyStatus = $("#contact-copy-status");
    const format = new Intl.NumberFormat("pt-BR");
    const lineCount = count => format.format(count) + (count === 1 ? " linha" : " linhas");
    let reports = [];
    let request = 0;

    function feedback(message, error = false) {
      status.textContent = message;
      status.classList.toggle("spreadsheet-error", error);
    }

    function clearPreview() {
      preview.hidden = true;
      subject.value = "";
      body.replaceChildren();
      attachment.hidden = true;
      attachment.textContent = copyStatus.textContent = "";
    }

    function showSelection() {
      clearPreview();
      const report = reports[select.value];
      for (const button of buttons) button.disabled = !report?.[button.dataset.qprofRequest].length;
      feedback(report ? lineCount(report.contatos.length) + " de contatos e " +
        lineCount(report.canhotos.length) + " de canhotos." : "");
    }

    file.addEventListener("change", async () => {
      const current = ++request;
      const source = file.files[0];
      reports = [];
      select.replaceChildren(new Option("Selecione um cedente", ""));
      select.disabled = true;
      showSelection();
      if (!source) return;
      if (!/\.csv$/i.test(source.name)) {
        feedback("Selecione um arquivo .csv exportado pelo QPROF.", true);
        return;
      }

      feedback("Lendo o CSV do QPROF…");
      try {
        const results = await CV.QprofRequests.read(source);
        if (current !== request) return;
        reports = results;
        reports.forEach(({ name }, index) => select.add(new Option(name, index)));
        select.disabled = false;
        if (reports.length === 1) select.value = "0";
        showSelection();
        if (reports.length > 1) feedback(format.format(reports.length) + " cedentes encontrados. Selecione um para continuar.");
      } catch (error) {
        if (current === request) feedback(error.message || "Não foi possível ler o CSV do QPROF.", true);
      }
    });

    function downloadReport(kind) {
      const report = reports[select.value];
      if (!report?.[kind].length) return;
      try {
        const { filename, mime, bytes } = CV.QprofRequests.generate(report, kind);
        download(filename, mime, bytes);
        feedback("Planilha de " + kind + " pronta. Confira os downloads do navegador.");
        if (kind === "contatos" && !body.querySelector("table")) {
          attachment.textContent = "Mais de 10 contatos. Anexe ao e-mail o arquivo “" + filename + "”.";
          attachment.hidden = false;
        }
      } catch (error) {
        feedback(error.message || "Não foi possível gerar a planilha.", true);
      }
    }

    select.addEventListener("change", showSelection);
    $("#contact-copy-subject").addEventListener("click", () => CV.U.copy(subject.value));
    $("#contact-copy-email").addEventListener("click", () => CV.EmailView.copyBody(body, copyStatus));
    $("#contact-download").addEventListener("click", () => downloadReport("contatos"));
    for (const button of buttons) {
      button.addEventListener("click", () => {
        const report = reports[select.value];
        const kind = button.dataset.qprofRequest;
        if (!report?.[kind].length) return;
        clearPreview();
        if (kind === "canhotos") return downloadReport(kind);
        subject.value = "Solicitação atualizada de contatos - " + report.name;
        const inline = CV.EmailView.contactRequest(body, report.contatos);
        preview.hidden = false;
        if (inline) feedback("A prévia inclui a tabela de contatos. Você também pode baixar a planilha.");
        else downloadReport(kind);
      });
    }
  }

  CV.SpreadsheetsController = {
    init() {
      initQprofRequests();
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
