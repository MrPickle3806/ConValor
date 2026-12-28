"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { setImmediate: settle } = require("node:timers/promises");
const { use } = require("../helpers/page");

function setup(w) {
  w.TextDecoder = TextDecoder;
  w.TextEncoder = TextEncoder;
  w.Blob = Blob;
  w.ClipboardItem = class { constructor(parts) { this.parts = parts; } };
  w.navigator.clipboard.write = async ([item]) => { w.copied = item.parts; };
}

async function upload(P, selector, contents, filename = "arquivo.csv") {
  const input = P.$(selector);
  Object.defineProperty(input, "files", { configurable: true, value: [new File([contents], filename)] });
  input.dispatchEvent(new P.w.Event("change", { bubbles: true }));
  await settle();
}

function select(P, selector, value) {
  const control = P.$(selector);
  control.value = value;
  control.dispatchEvent(new P.w.Event("change", { bubbles: true }));
}

function headings(P, panel) {
  return P.$$(panel + " h2").filter(h => !h.closest("[hidden]")).map(h => h.textContent);
}

const header = "Rótulo;Espécie;Cedente;Cod.Sac;Sacado;Seu Número;Aditivo;Venc. Orig.;Vlr. Aberto;Dias Entrega;Fone;Fone 2;Celular;Sit. Adicional";
const line = (company, n, label = "8", reason = "") =>
  [label, "DM", company, String(n).padStart(5, "0"), "Nome <" + n + "> & Filhos", n, 12, "01/12/2026", "20,10", 4,
    "011 0000-0000", "", "011 90000-0000", reason].join(";");
const csv = (...rows) => [header, ...rows].join("\r\n");

test("Solicitação aceita o link antigo e mostra até 10 contatos únicos ou o anexo a partir de 11", () => use({ before: setup }, async P => {
  await P.nav("planilhas");
  assert.equal(P.w.location.hash, "#/solicitacao");
  assert.equal(P.$("#ttl").textContent, "Solicitação");
  assert.deepEqual(headings(P, "#v-spreadsheets"), ["Solicitações de Contato/Canhoto"]);
  assert.equal(P.$("#v-spreadsheets #tranche-spreadsheet-form"), null);
  const ten = Array.from({ length: 10 }, (_, i) => line("Alfa & Cia", i + 1));
  const eleven = Array.from({ length: 11 }, (_, i) => line("Beta", i + 1));
  await upload(P, "#qprof-requests-file", csv(...ten, ten[0], line("Alfa & Cia", 11, "20"), ...eleven));
  const contacts = '[data-qprof-request="contatos"]';
  assert.equal(P.$(contacts).disabled, true);
  select(P, "#qprof-requests-company", "0");
  P.click(contacts);
  assert.equal(P.$("#contact-preview").hidden, false);
  assert.equal(P.$("#contact-subject").value, "Solicitação atualizada de contatos - Alfa & Cia");
  assert.equal(P.$$("#contact-email tbody tr").length, 10);
  assert.deepEqual(P.$$("#contact-email th").map(c => c.textContent), ["Cod. Sacado", "Sacado", "Fone", "Fone 2", "Celular", "Contato.Atual"]);
  assert.ok(P.$$("#contact-email tbody tr").every(row => row.cells.length === 6 && row.cells[5].textContent === ""));
  assert.deepEqual(P.$$("#contact-email tbody tr:first-child td").map(c => c.textContent),
    ["00001", "Nome <1> & Filhos", "011 0000-0000", "", "011 90000-0000", ""]);
  const tableArea = P.$("#contact-email table").parentElement;
  assert.match(tableArea.previousElementSibling.textContent, /conforme relação abaixo\..*respectivos sacados\?$/);
  assert.match(tableArea.nextElementSibling.textContent, /^Agradecemos desde já/);
  assert.equal(P.downloads.length, 0);
  P.click("#contact-copy-subject");
  assert.equal(P.clip.text, P.$("#contact-subject").value);
  P.click("#contact-copy-email");
  await settle();
  assert.match(await P.w.copied["text/html"].text(), /conforme relação abaixo\./);
  assert.match(await P.w.copied["text/plain"].text(), /conforme relação abaixo\./);
  assert.match(await P.w.copied["text/html"].text(), /<table.*Contato\.Atual.*Nome &lt;1&gt; &amp; Filhos/);
  assert.match(await P.w.copied["text/plain"].text(), /sacados\?\n\nCod\. Sacado\tSacado.*[\s\S]*\n\nAgradecemos/);
  P.click("#contact-download");
  assert.equal(P.downloads[0]?.name, "Solicitação atualizada de contatos Alfa & Cia.xlsx");
  P.click('[data-qprof-request="canhotos"]');
  assert.equal(P.$("#contact-preview").hidden, true);
  assert.equal(P.downloads[1]?.name, "Solicitação atualizada de canhotos Alfa & Cia.xlsx");
  P.click(contacts);
  select(P, "#qprof-requests-company", "1");
  assert.equal(P.$("#contact-preview").hidden, true);
  assert.equal(P.$("#contact-email").textContent, "");
  P.click(contacts);
  assert.equal(P.downloads[2]?.name, "Solicitação atualizada de contatos Beta.xlsx");
  assert.equal(P.$("#contact-preview").hidden, false);
  assert.equal(P.$("#contact-subject").value, "Solicitação atualizada de contatos - Beta");
  assert.equal(P.$("#contact-email table"), null);
  assert.match(P.$("#contact-email").textContent, /conforme relação em anexo\./);
  assert.match(P.$("#contact-attachment").textContent, /Beta\.xlsx/);
  P.click("#contact-copy-email");
  assert.match(P.clip.text, /conforme relação em anexo\./);
  assert.doesNotMatch(P.clip.text, /Alfa|Filhos|\.xlsx/);
  assert.match(P.clip.text, /sacados\?\n\nAgradecemos/);
  await upload(P, "#qprof-requests-file", "inválido");
  assert.equal(P.$("#contact-preview").hidden, true);
  assert.equal(P.$(contacts).disabled, true);
  assert.deepEqual(P.errors, []);
}));

test("a saudação de contatos muda ao meio-dia de Brasília", () => use({}, async P => {
  const body = P.d.createElement("div");
  for (const [time, expected] of [["14:59", "bom dia"], ["15:00", "boa tarde"], ["22:00", "boa tarde"]]) {
    P.w.CV.EmailView.contactRequest(body, [["01", "Empresa", "0000", "", "", ""]], new Date("2026-12-07T" + time + ":00Z"));
    assert.ok(body.textContent.startsWith("Prezados, " + expected + "! Tudo bem?"));
  }
}));

test("Posição separa os rascunhos, os vazios e as prévias por subguia e cedente", () => use({ before: setup }, async P => {
  await P.nav("posicao");
  assert.deepEqual(headings(P, "#v-position"), ["Importar tranche do Qprof", "Informações da tranche", "Montar tabela dinâmica", "Prévia do e-mail"]);
  assert.equal(P.$("#pos-all-contacts"), null);
  await upload(P, "#pos-qprof-file", csv(line("Tranche", 1, "8", "(vazio)"), line("Tranche", 2, "14", "Não Atende")));
  P.set("#pos-initial", "100");
  P.set("#pos-limit", "10");
  assert.equal(P.$("#pos-final").value, "40,20");
  assert.equal(P.$("#pos-available").textContent, "R$ 0,00");
  assert.equal(P.$("#pos-blanks input").placeholder, "(vazio)");
  P.set("#pos-blanks input", "Retornar ao sacado");
  assert.match(P.$("#pos-email tbody:last-of-type").textContent, /Retornar ao sacado/);
  assert.match(P.$("#pos-email").textContent, /confirmação por e-mail/);
  P.set("#pos-note", "Nota avulsa.");
  assert.match(P.$("#pos-email").textContent, /100% dos contatos.*Nota avulsa/);
  P.click("#pos-daily-tab");
  assert.equal(P.w.location.hash, "#/posicao?modo=diaria");
  assert.deepEqual(headings(P, "#v-position"), ["Tranche Tomada", "Importar Tranche Tomada", "Montar tabela dinâmica"]);
  assert.equal(P.$("#pos-pivot-controls").hidden, true);
  assert.equal(P.$("#pos-email").textContent, "");
  P.w.CV.TrancheSpreadsheet.readPositions = async () => ["Alfa", "Beta"].map((name, i) => ({
    code: "000" + i, name, initial: 200, final: 20.1, limit: 100, tab: "Extrapolado", line: i + 2
  }));
  await upload(P, "#pos-file", "", "Tranche_Tomada_01_12.xlsx");
  assert.deepEqual(P.$$("#pos-tabs button").map(b => b.textContent), ["Alfa", "Beta"]);
  assert.equal(P.$("#pos-cedente-code").textContent, "0000");
  assert.match(P.$("#pos-email").textContent, /Valor baixado: R\$ 179,90/);
  assert.doesNotMatch(P.$("#pos-email").textContent, /100% dos contatos|Nota avulsa/);
  await upload(P, "#pos-pending-file", csv(line("Alfa", 1, "")), "alfa.csv");
  assert.equal(P.$$("#pos-blanks input").length, 2);
  P.set("#pos-blank-0", "8 - Ligação");
  P.set("#pos-blank-1", "Não Atende");
  assert.match(P.$("#pos-email").textContent, /100% dos contatos.*novos contatos/);
  select(P, "#pos-cedente-select", "1");
  assert.equal(P.$("#pos-cedente-code").textContent, "0001");
  assert.equal(P.$("#pos-blanks").hidden, true);
  assert.equal(P.$("#pos-email table"), null);
  await upload(P, "#pos-pending-file", csv(line("Alfa", 1)));
  assert.match(P.$("#pos-pending-file-status").textContent, /diferente/);
  assert.equal(P.$("#pos-email table"), null);
  await upload(P, "#pos-pending-file", csv(line("Beta", 1, "20"), line("Beta", 2, "8")));
  assert.doesNotMatch(P.$("#pos-email").textContent, /100% dos contatos/);
  assert.match(P.$("#pos-email").textContent, /canhotos já foram solicitados/);
  P.click("#pos-tab-0");
  assert.equal(P.$("#pos-blank-1").value, "Não Atende");
  assert.equal(P.$("#pos-pending-file-name").textContent, "alfa.csv");
  P.click("#pos-tranche-tab");
  assert.equal(P.$("#pos-note").value, "Nota avulsa.");
  assert.equal(P.$("#pos-blank-0").value, "Retornar ao sacado");
  assert.equal(P.$("#pos-subject").value, "Posição de tranche - Tranche");
  assert.equal(P.$("#pos-settled").textContent, "R$ 59,80");
  P.$("#pos-tranche-tab").dispatchEvent(new P.w.KeyboardEvent("keydown", { key: "ArrowRight" }));
  assert.equal(P.d.activeElement.id, "pos-daily-tab");
  assert.equal(P.$("#pos-subject").value, "Posição de tranche - Alfa");
  assert.equal(P.$("#pos-blank-1").value, "Não Atende");
  assert.deepEqual(P.errors, []);
}));

test("uma importação lenta em Posição Diária não altera a tranche de um grupo", () => use({ before: setup }, async P => {
  const pending = Promise.withResolvers();
  P.w.CV.TrancheSpreadsheet.readPositions = () => pending.promise;
  await P.nav("posicao?modo=diaria");
  await upload(P, "#pos-file", "", "relatorio.xlsx");
  P.click("#pos-tranche-tab");
  await upload(P, "#pos-qprof-file", csv(line("Alfa", 1), line("Beta", 2, "23")));
  P.set("#pos-name", "Meu Grupo");
  pending.resolve([{ code: "1", name: "Do Excel", initial: 20, final: 0, limit: 25 }]);
  await settle();
  assert.equal(P.$('label[for="pos-name"]').textContent, "Grupo Eco Cedente");
  assert.equal(P.$("#pos-subject").value, "Posição de tranche - Meu Grupo");
  assert.match(P.$("#pos-email").textContent, /O grupo Meu Grupo possui tranche/);
  assert.doesNotMatch(P.$("#pos-email").textContent, /100% dos contatos/);
  P.click("#pos-daily-tab");
  assert.equal(P.$("#pos-subject").value, "Posição de tranche - Do Excel");
  assert.deepEqual(P.errors, []);
}));

const monitorCsv = [
  "Rótulo;Cedente;Sacado;Seu Número;Vlr. Aberto;Sit.Adicional;Emissão NFe;Merc.Exp.;Dta.Exp",
  "8;Exemplo;Loja;124001;30,45;Não Atende;10/01/2025;True;12/01/2025 18:02:10",
  "8;Exemplo;Loja;124002;20,00;Não Atende;10/01/2025;True;12/01/2025 18:02:10",
  "8;Exemplo;LOJA;125A;55,00;Retornar ao sacado;10/01/2025;True;15/01/2025",
  "8;Exemplo;Casa;135A;14,50;;10/01/2025;False;"
].join("\r\n");

function signIn(P, role, id = "user", active = true) {
  const api = P.w.CV.TeamApi;
  api.session = role ? { user: { id }, profile: { id, display_name: "Teste", active, role } } : null;
  api.reloadProfile = async () => api.session;
  P.w.CV.Bus.emit("team:session", api.session);
}

test("Monitoramento gera o resumo, as pendências e os prazos no e-mail e mantém os rascunhos separados", () => use({ before: setup }, async P => {
  signIn(P, "manager");
  await P.nav("posicao?modo=monitoramento");
  assert.equal(P.$("#pos-monitor").hidden, false);
  assert.equal(P.$("#pos-shipments").hidden, true);
  await upload(P, "#pos-qprof-file", monitorCsv, "tranche.csv");
  assert.equal(P.$("#pos-shipment-counts").textContent, "2 sacados · 3 notas fiscais · 4 títulos");
  assert.equal(P.$("#pos-shipped-value").textContent, "R$ 105,45");
  assert.equal(P.$("#pos-unshipped-value").textContent, "R$ 14,50");
  assert.equal(P.$("#pos-final").value, "119,95");
  assert.equal(P.$("#pos-copy-email").disabled, true);
  P.set("#pos-initial", "140");
  P.set("#pos-limit", "120");
  P.set("#pos-blank-0", "A confirmar");
  assert.equal(P.$("#pos-copy-email").disabled, false);
  const tables = P.$$("#pos-email table");
  assert.deepEqual(tables.map(t => t.previousElementSibling.textContent),
    ["Situação do embarque:", "Pendências na Tranche:", "Atraso no embarque:"]);
  const values = row => Array.from(row.cells, cell => cell.textContent);
  assert.deepEqual(values(tables[2].rows[0]), ["Atraso.Emb.", "Num.Sac.", "Vlr.Aber"]);
  assert.equal(tables[2].tBodies[0].rows.length, 3);
  assert.deepEqual(values(tables[2].rows[1]), ["Até 7 dias", "1", "R$ 105,45"]);
  assert.deepEqual(values(tables[2].rows[2]), ["8 a 15 dias", "0", "R$ 0,00"]);
  assert.deepEqual(values(tables[2].rows[3]), ["Acima de 15 dias", "1", "R$ 14,50"]);
  assert.deepEqual(values(tables[2].tFoot.rows[0]), ["Total Geral", "2", "R$ 119,95"]);
  assert.equal(tables[2].nextElementSibling.textContent, "Observação:");
  P.click("#pos-copy-email");
  await settle();
  const html = await P.w.copied["text/html"].text();
  assert.equal(html.match(/<table/g).length, 3);
  assert.match(html, /A confirmar.*Atraso no embarque:.*Atraso\.Emb\..*<\/table><p><strong>Observação:/);
  const plain = await P.w.copied["text/plain"].text();
  assert.match(plain, /Até 7 dias\t1\tR\$ 105,45\n8 a 15 dias\t0\tR\$ 0,00\nAcima de 15 dias\t1\tR\$ 14,50/);
  assert.match(plain, /Total Geral\t2\tR\$ 119,95\n\nObservação:/);
  assert.match(P.$("#pos-copy-status").textContent, /com as tabelas/);
  P.set("#pos-note", "Aviso do monitoramento.");
  P.click("#pos-tranche-tab");
  assert.equal(P.$("#pos-name").value, "");
  await upload(P, "#pos-qprof-file", csv(line("Outro", 1)), "outro.csv");
  assert.equal(P.$$("#pos-email table").length, 1);
  P.click("#pos-daily-tab");
  assert.equal(P.$("#pos-email").textContent, "");
  P.click("#pos-monitor-tab");
  assert.equal(P.w.location.hash, "#/posicao?modo=monitoramento");
  assert.equal(P.$("#pos-blank-0").value, "A confirmar");
  assert.equal(P.$("#pos-note").value, "Aviso do monitoramento.");
  assert.equal(P.$("#pos-qprof-file-name").textContent, "tranche.csv");
  assert.equal(P.$("#pos-settled").textContent, "R$ 20,05");
  await upload(P, "#pos-qprof-file", csv(line("Incompleto", 1)));
  assert.match(P.$("#pos-qprof-status").textContent, /Merc. Exp.*anterior foi mantida/);
  assert.equal(P.$("#pos-name").value, "Exemplo");
  await upload(P, "#pos-pending-file", monitorCsv.replace("14,50", "10,00"), "revisado.csv");
  assert.equal(P.$("#pos-unshipped-value").textContent, "R$ 10,00");
  assert.equal(P.$("#pos-final").value, "115,45");
  assert.equal(P.$("#pos-settled").textContent, "R$ 24,55");
  assert.equal(P.$("#pos-copy-email").disabled, false);
  assert.equal(P.$("#pos-qprof-file-name").textContent, "revisado.csv");
  assert.match(P.$("#pos-qprof-status").textContent, /Valor final e embarques atualizados/);
  P.set("#pos-final", "100");
  assert.equal(P.$("#pos-copy-email").disabled, true);
  assert.match(P.$("#pos-preview-status").textContent, /R\$ 115,45/);
  P.set("#pos-final", "115,45");
  assert.equal(P.$("#pos-copy-email").disabled, false);
  assert.deepEqual(P.errors, []);
}));

test("uma leitura de monitoramento em segundo plano não sobrescreve a posição tradicional", () => use({ before: setup }, async P => {
  signIn(P, "admin");
  const pending = Promise.withResolvers();
  const read = P.w.CV.TrancheQprof.read;
  P.w.CV.TrancheQprof.read = async (file, options) => {
    if (options.monitoring) await pending.promise;
    return read(file, options);
  };
  await P.nav("posicao?modo=monitoramento");
  await upload(P, "#pos-qprof-file", monitorCsv.replace("8;Exemplo;Casa", "8;Beta;Casa"), "grupo.csv");
  P.click("#pos-tranche-tab");
  await upload(P, "#pos-qprof-file", csv(line("Outro", 1)), "outro.csv");
  pending.resolve();
  await settle();
  assert.equal(P.$("#pos-name").value, "Outro");
  assert.equal(P.$("#pos-qprof-file-name").textContent, "outro.csv");
  P.$("#pos-tranche-tab").dispatchEvent(new P.w.KeyboardEvent("keydown", { key: "ArrowLeft" }));
  assert.equal(P.d.activeElement.id, "pos-monitor-tab");
  assert.equal(P.$("#pos-name").labels[0].textContent, "Grupo Eco Cedente");
  assert.equal(P.$("#pos-shipments").hidden, false);
  P.set("#pos-name", "Grupo");
  assert.equal(P.$$("#pos-email table").length, 3);
  assert.deepEqual(P.errors, []);
}));

test("a subguia de teste bloqueia menu, link, teclado e importação fora da Gestão e Administração", () => use({ before: setup }, async P => {
  for (const [role, active] of [[null, false], ["viewer", true], ["member", true], ["admin", false]]) {
    signIn(P, role, "user", active);
    await P.nav("posicao?modo=monitoramento");
    assert.equal(P.w.location.hash, "#/posicao");
    assert.equal(P.$("#pos-monitor-tab").hidden, true);
    assert.equal(P.$("#pos-monitor-tab").disabled, true);
    assert.equal(P.$("#pos-monitor").hidden, true);
    P.click("#pos-monitor-tab");
    assert.equal(P.$("#pos-tranche").hidden, false);
    P.$("#pos-tranche-tab").dispatchEvent(new P.w.KeyboardEvent("keydown", { key: "ArrowLeft" }));
    assert.equal(P.d.activeElement.id, "pos-daily-tab");
    await assert.rejects(P.w.CV.TrancheQprof.read(new Blob([monitorCsv]), { monitoring: true }), /restrito/);
  }
  P.click("#pos-tranche-tab");
  await upload(P, "#pos-qprof-file", csv(line("Posição normal", 1)));
  assert.equal(P.$("#pos-name").value, "Posição normal");
  assert.deepEqual(P.errors, []);
}));

test("trocar de conta ou perder acesso apaga o monitoramento, inclusive durante uma leitura", () => use({ before: setup }, async P => {
  signIn(P, "manager");
  await P.nav("posicao?modo=monitoramento");
  await upload(P, "#pos-qprof-file", monitorCsv, "privado.csv");
  P.set("#pos-note", "Anotação privada");
  assert.equal(P.$("#pos-shipments").hidden, false);
  signIn(P, "member");
  assert.equal(P.w.location.hash, "#/posicao");
  assert.equal(P.$("#pos-monitor-tab").hidden, true);
  assert.equal(P.$("#pos-shipped-value").textContent, "");
  assert.doesNotMatch(P.$("#v-position").textContent, /privado\.csv|Anotação privada|Exemplo/);
  signIn(P, "admin", "outro");
  P.click("#pos-monitor-tab");
  assert.equal(P.$("#pos-name").value, "");
  assert.equal(P.$("#pos-note").value, "");
  assert.equal(P.$("#pos-shipments").hidden, true);
  const pending = Promise.withResolvers();
  const api = P.w.CV.TeamApi;
  const previous = api.session;
  api.reloadProfile = () => pending.promise;
  await upload(P, "#pos-qprof-file", monitorCsv, "privado.csv");
  signIn(P, null);
  signIn(P, "manager", "terceiro");
  P.click("#pos-monitor-tab");
  pending.resolve(previous);
  await settle();
  assert.equal(P.$("#pos-name").value, "");
  assert.equal(P.$("#pos-shipments").hidden, true);
  assert.doesNotMatch(P.$("#pos-qprof-file-name").textContent, /privado/);
  api.recoveryPending = true;
  P.w.CV.Bus.emit("team:session", api.session);
  assert.equal(P.$("#pos-monitor-tab").hidden, true);
  assert.equal(P.$("#pos-monitor").hidden, true);
  assert.deepEqual(P.errors, []);
}));
