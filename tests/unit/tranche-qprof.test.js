"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");
const path = require("node:path");

const window = { CV: {} };
const source = readFileSync(path.join(__dirname, "../../src/models/tranche-qprof.js"), "utf8");
runInNewContext(source, { window, TextDecoder });
const { read } = window.CV.TrancheQprof;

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
