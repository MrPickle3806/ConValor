"use strict";
/* Carrega o ConValor a partir dos arquivos-fonte num DOM simulado. */
const { JSDOM, requestInterceptor, VirtualConsole } = require("jsdom");
const path = require("path"), fs = require("fs");
const ROOT = path.resolve(__dirname, "../..");
const TYPES = { ".js": "application/javascript", ".css": "text/css", ".webp": "image/webp", ".html": "text/html" };
/* serve http://localhost/<arquivo> a partir da pasta do projeto */
const loader = requestInterceptor((request) => {
  const u = new URL(request.url); if (u.origin !== "http://localhost") return undefined;
  const f = path.join(ROOT, decodeURIComponent(u.pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) return new Response("não encontrado", { status: 404 });
  return new Response(fs.readFileSync(f), { headers: { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" } });
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function page(opt = {}) {
  const errors = [], vc = new VirtualConsole();
  vc.on("jsdomError", (e) => errors.push(String((e.detail && e.detail.stack) || e.message)));
  const downloads = [], clip = { text: "" }, opened = [];
  const dom = await JSDOM.fromFile(path.join(ROOT, "app.html"), {
    url: "http://localhost/app.html", runScripts: "dangerously", resources: { interceptors: [loader] }, pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.matchMedia = () => ({ matches: false }); w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {};
      w.confirm = opt.confirm || (() => true);
      w.Response = Response; w.DecompressionStream = DecompressionStream;
      w.navigator.clipboard = { writeText: async (t) => { clip.text = t; } };
      w.URL.createObjectURL = () => "blob:x"; w.URL.revokeObjectURL = () => {};
      w.HTMLAnchorElement.prototype.click = function () { downloads.push({ name: this.download, href: this.href }); };
      w.open = opt.open || ((u, t, f) => { opened.push([u, t, f]); return null; });
      w.fetch = opt.fetch || (async () => { throw new TypeError("offline"); });
      if (opt.storage) for (const k of Object.keys(opt.storage)) w.localStorage.setItem(k, opt.storage[k]);
      if (opt.before) opt.before(w);
    },
  });
  const w = dom.window, d = w.document;
  if (d.readyState !== "complete") await new Promise((r) => w.addEventListener("load", r));
  await sleep(40); if (w.CV.Speller && w.CV.Speller.ready) await w.CV.Speller.ready;
  const $ = (s) => d.querySelector(s), $$ = (s) => [...d.querySelectorAll(s)];
  return {
    dom, w, d, $, $$, errors, downloads, clip, opened, sleep,
    set(s, v) { $(s).value = v; $(s).dispatchEvent(new w.Event("input", { bubbles: true })); },
    click(s) { $(s).click(); },
    async nav(slug) { w.location.hash = "#/" + slug; await sleep(30); },
    toasts() { return $("#toast").textContent; },
  };
}
/* abre a página, roda o teste e SEMPRE fecha a janela (evita processos presos por timers) */
async function use(opt, fn) { const P = await page(opt); try { return await fn(P); } finally { P.w.close(); } }
module.exports = { page, use, sleep, ROOT };
