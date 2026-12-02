"use strict";
const { test } = require("node:test"); const assert = require("node:assert/strict"); const { use } = require("../helpers/page");

test("chave de API guardada por versões antigas é removida na inicialização e o usuário é avisado", () =>
  use({ storage: { convalor_ai: JSON.stringify({ key: "sk-ant-ANTIGA-1234567890", model: "claude-x", on: true }) } }, async (P) => {
    const salvo = P.w.localStorage.getItem("convalor_ai");
    assert.doesNotMatch(salvo, /sk-ant|ANTIGA/); assert.equal(P.w.CV.Assistant.ready(), false, "a IA volta desativada até nova configuração");
    await P.sleep(900); assert.match(P.toasts(), /revogue-a/);
    assert.doesNotMatch(Object.values(Object.assign({}, P.w.localStorage)).join(" "), /sk-ant/);
  }));
test("o código entregue ao navegador não contém chamada direta à Anthropic nem cabeçalho de acesso direto", () =>
  use({}, async (P) => {
    const fs = require("fs"), path = require("path"), root = path.resolve(__dirname, "../..");
    const skip = new Set(["node_modules", "dist", "tests", "server", "docs", ".git"]);
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (skip.has(e.name) ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
    const achados = walk(root).filter((f) => /\.(js|html|css)$/.test(f)).filter((f) => /api\.anthropic\.com|anthropic-dangerous-direct-browser-access|x-api-key/i.test(fs.readFileSync(f, "utf8")));
    assert.equal(achados.length, 0, "arquivos com referência: " + achados.join(", "));
    assert.doesNotMatch(P.$("meta[http-equiv='Content-Security-Policy']").content, /anthropic/);
  }));
