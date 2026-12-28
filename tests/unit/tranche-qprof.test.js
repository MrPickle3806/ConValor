"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");
const path = require("node:path");

const window = { CV: { TeamApi: { managementId: "test", requireManagement: async () => "test" } } };
const util = readFileSync(path.join(__dirname, "../../src/core/util.js"), "utf8");
const source = readFileSync(path.join(__dirname, "../../src/models/tranche-qprof.js"), "utf8");
runInNewContext(util, { window });
runInNewContext(source, { window, TextDecoder });
const { read, observation } = window.CV.TrancheQprof;

const columns = '"Cedente";"Vlr. Aberto";"Vlr. Face";"Obs. Ent.";';

test("soma Vlr. Aberto em centavos, com campos entre aspas e observações de várias linhas", async () => {
  const content = [
    "\uFEFF" + columns,
    '"Empresa ""Exemplo""";"1.000,10";"7.000,00";"Entrega; manhã\r\nRetorno amanhã";',
    '"Empresa ""Exemplo""";"24,09";"30,00";"";',
    '"Empresa ""Exemplo""";"0,01";"40,00";"";'
  ].join("\r\n");
  assert.deepEqual({ ...await read(new Blob([content])) }, { name: 'Empresa "Exemplo"', final: 1024.2 });
});

test("aceita a codificação do QPROF e um saldo final zerado", async () => {
  const content = '"Cedente";"Vlr. Aberto"\r\n"Fábrica São Luís";"0,00"\r\n';
  const file = new Blob([Buffer.from(content, "latin1")]);
  assert.deepEqual({ ...await read(file) }, { name: "Fábrica São Luís", final: 0 });
});

test("recusa cedentes misturados, coluna incorreta e valores inválidos", async () => {
  await assert.rejects(read(new Blob(["Cedente;Vlr. Face\nExemplo;10,00"])), /Cedente e Vlr\. Aberto/);
  await assert.rejects(read(new Blob(["Cedente;Vlr. Aberto\nExemplo A;10,00\nExemplo B;20,00"])), /mais de um cedente/);
  await assert.rejects(read(new Blob(["Cedente;Vlr. Aberto\nExemplo;10,00\nExemplo;inválido"])), /Vlr\. Aberto na linha 3/);
  await assert.rejects(read(new Blob(['Cedente;Vlr. Aberto\n"Exemplo;10,00'])), /campos mal formatados/);
  await assert.rejects(read(new Blob(["Cedente;Vlr. Aberto\r\n"])), /sem títulos/);
});

function details(rows) {
  return new Blob([["Cedente;Rótulo;Sit. Adicional;Vlr. Aberto", ...rows].join("\n")]);
}

test("consolida cedentes do grupo sem atribuir a posição ao primeiro", async () => {
  const { name, groupCedentes, final, pivot } = await read(details([
    "Empresa Á;20 - Comissárias;Não Atende;20,25",
    "EMPRESA A;20 - Comissárias;Não Atende;3,00",
    "Empresa B;20 - Comissárias;Não Atende;10,25",
    "Empresa B;23 - Escrow;Retornar ao sacado;6,50"
  ]), { allowGroup: true });
  assert.equal(name, "");
  assert.deepEqual(Array.from(groupCedentes), ["Empresa Á", "Empresa B"]);
  assert.equal(final, 40);
  assert.equal(pivot.totalCents, 4000);
  assert.equal(pivot.groups[0].situations[0].cents, 3350);
  const note = observation("Grupo de exemplo", pivot, true).text;
  assert.match(note, /^O grupo Grupo de exemplo possui tranche composta integralmente/);
  assert.doesNotMatch(note, /Após novos contatos/);
});

test("agrupa as pendências por rótulo e situação e mantém a soma em centavos", async () => {
  const { pivot, final } = await read(details([
    "Exemplo;8 - Antecipação;Não Atende;25,10",
    "Exemplo;8 - Antecipação;NAO   ATENDE;14,90",
    "Exemplo;8 - Antecipação;;5,00",
    "Exemplo;20 - Comissárias;Retornar ao sacado;55,00"
  ]), { requireDetails: true });
  assert.equal(final, 100);
  assert.equal(pivot.totalCents, 10000);
  assert.deepEqual(Array.from(pivot.groups, group => [group.label, group.cents, Array.from(group.situations, situation =>
    [situation.name, situation.cents])]), [
    ["20 - Comissárias", 5500, [["Retornar ao sacado", 5500]]],
    ["8 - Antecipação", 4500, [["Não Atende", 4000], ["", 500]]]
  ]);
  await assert.rejects(read(new Blob(["Cedente;Vlr. Aberto\nExemplo;1,00"]), { requireDetails: true }), /Rótulo e Sit\. Adicional/);
});

test("gera a observação por situação sem a frase de novos contatos quando a tranche é toda especial", async () => {
  for (const label of ["20 - Comissárias", "23 - Escrow"]) {
    const { name, pivot } = await read(details(["Exemplo;" + label + ";;5,00"]));
    const note = observation(name, pivot).text;
    assert.match(note, /tranche composta integralmente/);
    assert.doesNotMatch(note, /Após novos contatos/);
    assert.match(note, /\n\nDúvidas permanecemos a disposição\.$/);
  }

  const { name, pivot } = await read(details([
    "Exemplo;Rótulo 20 - Comissárias;Não Atende;5,00",
    "Exemplo;23 — Escrow;Nao Atende;10,00",
    "Exemplo;23 — Escrow;Retornar ao sacado;3,00"
  ]));
  const result = observation(name, pivot);
  assert.deepEqual(result.text.split("\n\n"), [
    "O cedente Exemplo possui tranche composta integralmente por operações de rótulo 20 (comissárias) e rótulo 23 (Escrow). Os canhotos já foram solicitados, porém solicito apoio no acompanhamento e reforço da cobrança dos mesmos.",
    'Referente ao "Não Atende", foi solicitado ao cedente novos contatos.',
    'Referente ao "Retornar ao sacado", o mesmo nos solicitou confirmação por e-mail, aguardamos o retorno.',
    "Dúvidas permanecemos a disposição."
  ]);

  const mixed = await read(details(["Exemplo;23 - Escrow;;8,00", "Exemplo;201 - Outro;;0,00"]));
  const note = observation(mixed.name, mixed.pivot).text;
  assert.match(note, /O cedente Exemplo possui tranche com operações de rótulo 23 \(Escrow\)/);
  assert.match(note, /Após novos contatos, atualizaremos a posição da tranche\./);
  assert.doesNotMatch(note, /integralmente|rótulo 20 \(|Não Atende|Retornar ao sacado/);

  const regular = await read(details(["Exemplo;200 - Outro;Não Atendeu por telefone;0,00"]));
  assert.equal(observation(regular.name, regular.pivot).text,
    "100% dos contatos foram realizados por telefone, whatsapp e e-mail.\n\n" +
    "Após novos contatos, atualizaremos a posição da tranche.\n\nDúvidas permanecemos a disposição.");
});

test("confirma 100% apenas quando todos os rótulos são de ligação, inclusive após edição da observação", async () => {
  const phrase = "100% dos contatos foram realizados por telefone, whatsapp e e-mail.";
  const editable = "Texto editado.";
  for (const label of ["15", "020 - Especial", "Rótulo 23", "26", "", "(vazio)", "Sem código", "8", "14 - Intercompany", "200"]) {
    const report = await read(details(["Exemplo;8 - Normal;Não Atende;9,00", "Exemplo;" + label + ";;1,00"]));
    const { text } = observation(report.name, report.pivot, false, { note: editable });
    assert.equal(text, ["8", "14 - Intercompany", "200"].includes(label) ? phrase + "\n\n" + editable : editable, label);
  }
  const normal = await read(new Blob(["Cedente;Vlr. Aberto;Rótulo\nExemplo;10;8"]));
  assert.equal(observation(normal.name, normal.pivot, false, normal).text.split("\n")[0], phrase);
  assert.doesNotMatch(observation("Sem CSV").text, /100%/);
  const mixed = await read(new Blob(["Cedente;Vlr. Aberto;Rótulo\nExemplo;10;8\nExemplo;1;23"]));
  assert.doesNotMatch(observation(mixed.name, mixed.pivot, false, mixed).text, /100%/);
});

test("corrigir os vazios combina grupos iguais sem perder centavos nem alterar a tabela de origem", async () => {
  const { pivot } = await read(details([
    "Exemplo;8;Não Atende;0,01", "Exemplo;8;(vazio);0,02", "Exemplo;(VAZIO);;0,04"
  ]));
  const [regular, blank] = pivot.groups;
  const edits = new Map([[blank, "8"], [blank.situations[0], "Não Atende"], [regular.situations[1], "Não Atende"]]);
  const edited = window.CV.TrancheQprof.fillBlanks(pivot, edits);
  assert.equal(edited.totalCents, 7);
  assert.equal(edited.groups.length, 1);
  assert.equal(edited.groups[0].situations.length, 1);
  assert.equal(edited.groups[0].situations[0].cents, 7);
  assert.match(observation("Exemplo", edited).text, /^100%/);
  assert.equal(blank.label, "");
  assert.equal(regular.situations[1].name, "");
  assert.doesNotMatch(observation("Exemplo", pivot).text, /100%/);
});

const shipmentFields = "Cedente;Cod.Sacado;Sacado;Seu Número;Vlr. Aberto;Merc. Exp.;Emissão NFe;Dta. Exp.;Rótulo;Sit. Adicional";
const monitoring = { monitoring: true, now: new Date("2026-01-03T02:45:00Z") };
const shipmentFile = (...rows) => new Blob([[shipmentFields, ...rows].join("\r\n")]);

test("monitoramento agrupa parcelas por NF, soma por prazo e conta o nome uma só vez, no maior atraso", async () => {
  const { shipments, pivot, final } = await read(shipmentFile(
    "Alfa;1;Fábrica Sul;451001;10,15;True;28/12/2025;30/12/2025 23:59:00;8;Não Atende",
    "Alfa;2;FABRICA  SUL;451002;15,05;TRUE;28/12/2025;30/12/2025;8;Não Atende",
    "Alfa;1;Fábrica Sul;452A;40,30;False;28/12/2025;;20;",
    "Alfa;1;Fábrica Sul;452-B;10,50;false;28/12/2025;;20;",
    "Alfa;3;Loja;45/001;1.000,00;True;01/01/2026;01/01/2026;8;"
  ), monitoring);
  assert.equal(final, 1076);
  assert.equal(pivot.totalCents, shipments.total.cents);
  assert.deepEqual(structuredClone(shipments), {
    reference: "02/01/2026", titles: 5, invoices: 3, missingDates: 2, conflictingFlags: 0,
    shipped: { count: 2, cents: 102520 }, pending: { count: 1, cents: 5080 }, total: { count: 2, cents: 107600 },
    delays: [{ days: 0, count: 1, cents: 100000 }, { days: 2, count: 0, cents: 2520 }, { days: 5, count: 1, cents: 5080 }]
  });
});

test("monitoramento preserva expedições parciais e notas de diferentes cedentes com o mesmo número", async () => {
  const data = [
    shipmentFields.replace("Merc. Exp.", "Merc.Exp.").replace("Dta. Exp.", "Dta.Exp"),
    "Alfa;1;Loja;101001;1,00;True;28/02/2024;29/02/2024;8;",
    "Alfa;1;Loja;101002;2,00;True;28/02/2024;01/03/2024;8;",
    "Beta;2;Loja;101A;3,00;True;28/02/2024;01/03/2024;8;",
    "Beta;3;Casa;101A;4,00;True;28/02/2024;01/03/2024;8;"
  ].join("\n");
  const { shipments } = await read(new Blob([Buffer.from(data, "latin1")]), { ...monitoring, allowGroup: true });
  assert.equal(shipments.invoices, 3);
  assert.equal(shipments.shipped.count, 2);
  assert.deepEqual(structuredClone(shipments.delays), [{ days: 1, count: 0, cents: 100 }, { days: 2, count: 2, cents: 900 }]);
});

test("Merc.Exp. classifica o valor e Dta.Exp. define o prazo, mesmo quando há divergências", async () => {
  const { shipments } = await read(shipmentFile(
    "Alfa;1;Loja;101A;5,00;True;01/01/2026;;8;",
    "Alfa;1;Casa;102A;0,01;False;28/12/2025;31/12/2025;8;"
  ), monitoring);
  assert.equal(shipments.conflictingFlags, 2);
  assert.equal(shipments.shipped.cents, 500);
  assert.equal(shipments.pending.cents, 1);
  assert.deepEqual(structuredClone(shipments.delays), [{ days: 1, count: 1, cents: 500 }, { days: 3, count: 1, cents: 1 }]);
});

test("validação das colunas e datas de embarque é exclusiva do monitoramento", async () => {
  const simple = details(["Alfa;8;Não Atende;1,00"]);
  assert.equal((await read(simple)).shipments, undefined);
  await assert.rejects(read(simple, monitoring), /coluna Sacado/);
  const row = "Alfa;1;Loja;123A;1,00;True;01/01/2026;02/01/2026;8;";
  for (const [from, to, reason] of [
    ["Loja", " ", /Sacado e Seu Número.*linha 2/], ["123A", "", /Sacado e Seu Número.*linha 2/],
    ["True", "?", /Merc. Exp.*linha 2/], ["01/01/2026", "29/02/2025", /Emissão NFe.*linha 2/],
    ["02/01/2026", "31/02/2026", /Dta. Exp.*linha 2/], ["02/01/2026", "31/12/2025", /anterior.*linha 2/]
  ]) {
    await assert.rejects(read(shipmentFile(row.replace(from, to)), monitoring), reason);
  }
});

test("as faixas incluem 0 e 7, 8 e 15, e a partir de 16 sem duplicar valores nem sacados", async () => {
  const { shipments } = await read(shipmentFile(
    "Alfa;1;Loja;101001;0,01;True;01/01/2026;01/01/2026;8;",
    "Alfa;2;Casa;102A;7,00;True;01/01/2026;08/01/2026;8;",
    "Alfa;3;Loja;103001;8,00;True;01/01/2026;09/01/2026;8;",
    "Alfa;4;Mercado;104A;15,00;True;01/01/2026;16/01/2026;8;",
    "Alfa;4;Mercado;104B;0,02;True;01/01/2026;16/01/2026;8;",
    "Alfa;1;LOJA;105A;16,00;False;01/01/2026;;8;"
  ), { monitoring: true, now: new Date("2026-01-17T12:00:00Z") });
  const ranges = window.CV.TrancheQprof.delayRanges(shipments.delays);
  assert.deepEqual(structuredClone(ranges), [
    { label: "Até 7 dias", count: 1, cents: 701 },
    { label: "8 a 15 dias", count: 1, cents: 2302 },
    { label: "Acima de 15 dias", count: 1, cents: 1600 }
  ]);
  assert.equal(ranges.reduce((sum, range) => sum + range.count, 0), shipments.total.count);
  assert.equal(ranges.reduce((sum, range) => sum + range.cents, 0), shipments.total.cents);
});
