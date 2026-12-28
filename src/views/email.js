(function (CV) {
  "use strict";

  const hour = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" });

  function greeting(date = new Date(), evening = true) {
    const currentHour = Number(hour.format(date));
    if (currentHour < 12) return "bom dia";
    return evening && currentHour >= 18 ? "boa noite" : "boa tarde";
  }

  // O estilo vai junto do HTML copiado para o cliente de e-mail.
  function tableWithHeaders(label, headers, widths) {
    const table = document.createElement("table");
    table.setAttribute("aria-label", label);
    table.style.cssText = "width:100%;max-width:760px;table-layout:fixed;border-collapse:collapse;margin:0 0 12px;font-size:13px;color:#132a3b";
    const header = table.createTHead().insertRow();
    header.style.backgroundColor = "#59bddf";
    headers.forEach((title, index) => {
      const cell = appendCell(header, title, "col");
      cell.style.width = widths[index] + "%";
    });
    return table;
  }

  function appendCell(row, value, scope = "") {
    const cell = document.createElement(scope ? "th" : "td");
    cell.textContent = value;
    cell.style.cssText = "border:1px solid #81a9bd;padding:5px 8px;overflow-wrap:anywhere;text-transform:none;letter-spacing:normal;font-size:inherit;color:inherit";
    cell.style.textAlign = row.cells.length ? "right" : "left";
    if (scope) cell.scope = scope;
    row.append(cell);
    return cell;
  }

  function contactRequest(body, rows, date = new Date()) {
    const inline = rows.length <= 10;
    const reference = inline ? "relação abaixo" : "relação em anexo";
    const intro = document.createElement("p");
    intro.style.margin = "0 0 1.5em";
    intro.append(
      "Prezados, " + greeting(date, false) + "! Tudo bem?", document.createElement("br"),
      "Esperamos que estejam bem. Durante as tratativas de confirmação, notamos que alguns dos telefones cadastrados parecem estar incorretos ou desatualizados, conforme " + reference + ".",
      document.createElement("br"),
      "Para que possamos dar continuidade às validações e apoiar o processo de baixa das tranches, poderiam, por gentileza, nos enviar os telefones e contatos atualizados dos respectivos sacados?"
    );
    body.replaceChildren(intro);
    if (inline) {
      const table = tableWithHeaders("Contatos dos sacados", CV.QprofRequests.contactHeaders, [13, 26, 14, 14, 15, 18]);
      table.style.margin = "0 0 1.5em";
      for (const cell of table.tHead.rows[0].cells) cell.style.textAlign = "center";
      const section = table.createTBody();
      for (const values of rows) {
        const row = section.insertRow();
        row.style.backgroundColor = row.rowIndex % 2 ? "#fff" : "#eff8fc";
        values.forEach((value, index) => {
          const cell = appendCell(row, value);
          cell.style.textAlign = index === 1 ? "left" : "center";
        });
      }
      const scroll = document.createElement("div");
      scroll.className = "contact-table";
      scroll.tabIndex = 0;
      scroll.setAttribute("role", "region");
      scroll.setAttribute("aria-label", "Tabela de contatos dos sacados");
      scroll.append(table);
      body.append(scroll);
    }
    const closing = document.createElement("p");
    closing.style.margin = "0";
    closing.textContent = "Agradecemos desde já pela parceria e pela atenção de sempre. Ficamos à disposição para qualquer dúvida!";
    body.append(closing);
    return inline;
  }

  async function copyBody(body, status) {
    const first = body.firstChild;
    const blocks = Array.from(body.children, block => block.querySelector("table") || block);
    const content = blocks.map(block => {
      if (block.tagName === "TABLE") {
        return Array.from(block.rows, row => Array.from(row.cells, cell => cell.textContent).join("\t")).join("\n");
      }
      if (block.tagName === "IMG") return block.alt;
      return Array.from(block.childNodes, node => node.nodeName === "BR" ? "\n" : node.textContent).join("");
    }).join("\n\n");
    const image = body.querySelector("img");
    const tables = body.querySelectorAll("table").length;
    if (!image && !tables) {
      CV.U.copy(content);
      return;
    }
    try {
      const item = new ClipboardItem({
        "text/html": new Blob(blocks.map(block => block.outerHTML), { type: "text/html" }),
        "text/plain": new Blob([content], { type: "text/plain" })
      });
      await navigator.clipboard.write([item]);
      if (first === body.firstChild) {
        const parts = [];
        if (image) parts.push("a imagem");
        if (tables) parts.push(tables === 1 ? "a tabela" : "as tabelas");
        status.textContent = "Corpo do e-mail copiado com " + parts.join(" e ") + ".";
      }
    } catch {
      if (first !== body.firstChild || body.closest("[hidden]")) return;
      window.getSelection()?.selectAllChildren(body);
      status.textContent = "A prévia foi selecionada. Use Ctrl+C ou ⌘+C para copiar com a formatação.";
    }
  }

  CV.EmailView = { greeting, tableWithHeaders, appendCell, contactRequest, copyBody };
})(window.CV);
