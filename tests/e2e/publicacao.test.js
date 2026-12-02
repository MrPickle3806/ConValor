"use strict";
/* Publicação: o arquivo único funciona sozinho; a versão de desenvolvimento avisa quando faltam as pastas. */
const { test } = require("node:test"); const assert = require("node:assert/strict");
const http = require("http"), fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const { JSDOM, VirtualConsole } = require("jsdom"); const ROOT = path.resolve(__dirname, "../..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const build = spawnSync("python3", ["build.py"], { cwd: ROOT, encoding: "utf8" });
const pronto = build.status === 0;

async function abrir(arquivo) {
  const srv = http.createServer((q, res) => { if (q.url.split("?")[0] !== "/") { res.writeHead(404); return res.end("nf"); } res.writeHead(200, { "content-type": "text/html" }); res.end(fs.readFileSync(arquivo)); });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const vc = new VirtualConsole();
  const dom = await JSDOM.fromURL("http://127.0.0.1:" + srv.address().port + "/", { runScripts: "dangerously", resources: "usable", pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) { w.matchMedia = () => ({ matches: false }); w.scrollTo = () => {}; w.Response = Response; w.DecompressionStream = DecompressionStream; } });
  await new Promise((r) => dom.window.addEventListener("load", r)); await sleep(400);
  return { w: dom.window, d: dom.window.document, fechar: () => { dom.window.close(); srv.close(); srv.closeAllConnections && srv.closeAllConnections(); } };
}
test("dist/index.html é autossuficiente: sem referências a outros arquivos", { skip: !pronto }, () => {
  const h = fs.readFileSync(path.join(ROOT, "dist/index.html"), "utf8");
  assert.doesNotMatch(h, /<link[^>]+rel="stylesheet"/); assert.doesNotMatch(h, /<script[^>]+src=/); assert.doesNotMatch(h, /src="assets\//);
  assert.equal(h, fs.readFileSync(path.join(ROOT, "dist/convalor.html"), "utf8"));
});
test("publicando SÓ o dist/index.html (como no GitHub Pages) a aplicação carrega com menu, estilo e logo", { skip: !pronto }, async () => {
  const P = await abrir(path.join(ROOT, "dist/index.html"));
  try {
    assert.ok(P.w.CV && P.w.CV.App); assert.equal(P.d.querySelectorAll("#nav details").length, 5); assert.ok(P.d.querySelector("style")); assert.match(P.d.querySelector(".logo").src, /^data:image\/webp;base64,/);
    assert.equal(P.d.querySelector("#aviso-arquivos"), null);
  } finally { P.fechar(); }
});
test("publicando SÓ o app.html de desenvolvimento: aparece o aviso explicando a causa", async () => {
  const P = await abrir(path.join(ROOT, "app.html"));
  try { assert.ok(!(P.w.CV && P.w.CV.App)); const a = P.d.querySelector("#aviso-arquivos"); assert.ok(a); assert.match(a.textContent, /assets\/.*src\/.*dist\/index\.html/s); } finally { P.fechar(); }
});
