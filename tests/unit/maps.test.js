"use strict";
const { test } = require("node:test"); const assert = require("node:assert/strict"); const { page } = require("../helpers/page");
const J = (obj, ok = true, status = 200) => ({ ok, status, json: async () => obj });
const hang = (u, o) => new Promise((_, rej) => o.signal.addEventListener("abort", () => rej(Object.assign(new Error("abort"), { name: "AbortError" }))));
async function mk(fetch) { const P = await page(); P.w.CV.Config.NET.geoPausaMs = 1; P.w.fetch = fetch; return P; }

test("rota válida: km, horas de caminhão (carro × 1,3) e parâmetros da configuração", async () => {
  const P = await mk(async (u) => u.includes("nominatim") ? J([{ lat: "-26.3", lon: "-48.8" }]) : J({ routes: [{ distance: 100000, duration: 3600 }] }));
  const r = await P.w.CV.Maps.estimate("A", "B", 0);
  assert.equal(Math.round(r.rt.km), 100); assert.ok(Math.abs(r.rt.h - 1.3) < 1e-9); assert.equal(r.note, ""); P.w.close();
});
test("rota inválida (sem distância / zero / texto): usa linha reta × 1,3 e avisa", async () => {
  for (const bad of [{ routes: [{ duration: 10 }] }, { routes: [{ distance: 0, duration: 5 }] }, { routes: [{ distance: "x", duration: "y" }] }, { routes: [] }, null]) {
    let n = 0; const P = await mk(async (u) => u.includes("nominatim") ? J([{ lat: String(-26 - n++ * 0.5), lon: "-48.8" }]) : J(bad));
    const r = await P.w.CV.Maps.estimate("A", "B", 0);
    assert.equal(r.rt.aprox, true); assert.ok(Number.isFinite(r.rt.km) && r.rt.km > 0 && Number.isFinite(r.rt.h)); assert.match(r.note, /linha reta/); P.w.close();
  }
});
test("endereço não encontrado ou coordenadas inválidas: sem rota e com mensagem", async () => {
  for (const geo of [[], [{ lat: "x", lon: "y" }], [{ lat: "95", lon: "0" }], null]) {
    const P = await mk(async () => J(geo)); const r = await P.w.CV.Maps.estimate("A", "B", 0);
    assert.equal(r.rt, null); assert.match(r.note, /Não foi possível/); P.w.close();
  }
});
test("serviço fora do ar (HTTP 500 / rede): não lança", async () => {
  let P = await mk(async () => J({}, false, 500)); let r = await P.w.CV.Maps.estimate("A", "B", 0); assert.equal(r.rt, null); P.w.close();
  P = await mk(async () => { throw new TypeError("rede"); }); r = await P.w.CV.Maps.estimate("A", "B", 0); assert.equal(r.rt, null); P.w.close();
});
test("tempo limite: serviço que não responde vira aviso (não trava)", async () => {
  const P = await mk(hang); P.w.CV.Config.NET.geoTimeoutMs = 40;
  const t0 = Date.now(), r = await P.w.CV.Maps.estimate("A", "B", 0);
  assert.equal(r.rt, null); assert.match(r.note, /demorou demais/); assert.ok(Date.now() - t0 < 1500); P.w.close();
});
test("distância manual: válida, inválida e limite", async () => {
  const P = await mk(async () => { throw new Error("não deve chamar a rede"); });
  const ok = await P.w.CV.Maps.estimate("", "", 300); assert.equal(ok.rt.manual, true); assert.ok(Math.abs(ok.rt.h - 5) < 1e-9);   // 300 km / 60 km/h
  const grande = await P.w.CV.Maps.estimate("", "", 99999); assert.equal(grande.rt, null); assert.match(grande.note, /inválida/);
  const nada = await P.w.CV.Maps.estimate("", "", 0); assert.equal(nada.rt, null); assert.equal(nada.note, ""); P.w.close();
});
test("consultas simultâneas são unificadas (uma só ida à rede)", async () => {
  let n = 0; const P = await mk(async (u) => { n++; return u.includes("nominatim") ? J([{ lat: "-26", lon: "-48" }]) : J({ routes: [{ distance: 1000, duration: 60 }] }); });
  const a = P.w.CV.Maps.estimate("A", "B", 0), b = P.w.CV.Maps.estimate("A", "B", 0); assert.strictEqual(a, b); await a; assert.equal(n, 3); P.w.close();
});
