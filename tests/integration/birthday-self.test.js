"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { setImmediate: settle } = require("node:timers/promises");
const { JSDOM } = require("jsdom");

async function setup(t, role = "member") {
  const { window } = new JSDOM(
    '<section id="v-lunch"></section><section id="v-birthdays"></section><section id="v-vacations"></section>',
    { runScripts: "outside-only" }
  );
  t.after(() => window.close());
  const run = file => window.eval(readFileSync(path.join(__dirname, "../../src", file + ".js"), "utf8"));
  run("core/util");
  run("core/bus");
  const me = { id: "self", display_name: "Ana", birthday_month: null, birthday_day: null, updated_at: "v1" };
  const peer = { id: "other", display_name: "Bia", birthday_month: 2, birthday_day: 14, updated_at: "v2" };
  const calls = [];
  const api = window.CV.TeamApi = {
    configured: () => true,
    session: { user: { id: me.id }, profile: { ...me, role, active: true } },
    async request(query) {
      assert.match(query, /^profiles\?select=.*updated_at/);
      return structuredClone([peer, me]);
    },
    async rpc(name, body) {
      calls.push({ name, ...body });
      return "v3";
    }
  };
  run("controllers/team");
  window.CV.TeamController.init();
  window.CV.Bus.emit("route", { key: "birthdays" });
  await settle();
  const $ = selector => window.document.querySelector(selector);
  const form = $("#birthday-self form");
  return { window, api, me, peer, calls, $, form, submit(day, month) {
    form.elements.birthday_day.value = day;
    form.elements.birthday_month.value = month;
    form.requestSubmit();
  } };
}

test("Meu aniversário cadastra e edita a data do próprio usuário e atualiza o mês no calendário", async t => {
  const { $, calls, form, submit, api } = await setup(t);
  assert.equal($("#birthday-calendar").hidden, false);
  assert.equal($("#birthday-self").hidden, true);
  $("#birthday-self-tab").click();
  assert.equal($("#birthday-calendar").hidden, true);
  assert.equal(form.elements.birthday_day.value, "");
  assert.equal(form.elements.birthday_month.value, "");
  assert.equal(form.querySelector('[name="user_id"]'), null);
  submit(31, 4);
  assert.match($("#birthday-self [role=status]").textContent, /Confira/);
  assert.equal(calls.length, 0);
  submit(29, 2);
  await settle();
  assert.deepEqual(calls, [{ name: "save_profile_birthday", p_user_id: "self",
    p_birthday_day: 29, p_birthday_month: 2, p_expected_updated_at: "v1" }]);
  assert.equal($("#birthday-self").hidden, true);
  assert.equal($('[data-month="1"]').getAttribute("aria-pressed"), "true");
  assert.match($("[data-birthday-days]").textContent, /Ana/);
  assert.match($("[data-birthday-days]").textContent, /Bia/);
  $("#birthday-self-tab").click();
  assert.equal(form.elements.birthday_day.value, "29");
  assert.equal(form.elements.birthday_month.value, "2");
  submit(31, 12);
  await settle();
  assert.equal(calls[1].p_expected_updated_at, "v3");
  assert.equal(api.session.profile.birthday_month, 12);
  assert.equal($('[data-month="11"]').getAttribute("aria-pressed"), "true");
  assert.match($("[data-birthday-days]").textContent, /Ana/);
  assert.doesNotMatch($("[data-birthday-days]").textContent, /Bia/);
});

test("todas as funções podem acessar a própria data pelo teclado e cancelar sem gravar", async t => {
  for (const role of ["viewer", "manager", "admin"]) {
    const { $, calls, form, window } = await setup(t, role);
    $("#birthday-calendar-tab").dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight" }));
    assert.equal(window.document.activeElement, $("#birthday-self-tab"));
    assert.equal($("#birthday-self-tab").getAttribute("aria-selected"), "true");
    form.elements.birthday_day.value = "28";
    $("[data-birthday-cancel]").click();
    assert.equal(window.document.activeElement, $("#birthday-calendar-tab"));
    $("#birthday-self-tab").click();
    assert.equal(form.elements.birthday_day.value, "");
    assert.equal(calls.length, 0);
  }
});

test("o aniversário alterado em outra sessão é recarregado sem sobrescrever a versão nova", async t => {
  const { $, api, me, form, submit } = await setup(t);
  api.rpc = async () => {
    Object.assign(me, { birthday_month: 8, birthday_day: 5, updated_at: "v4" });
    return null;
  };
  $("#birthday-self-tab").click();
  submit(6, 9);
  await settle();
  assert.match($("#birthday-calendar [data-team-status]").textContent, /outra sessão/);
  $("#birthday-self-tab").click();
  assert.equal(form.elements.birthday_day.value, "5");
  assert.equal(form.elements.birthday_month.value, "8");
});

test("o envio é único e a resposta de uma sessão anterior não altera a conta seguinte", async t => {
  const { $, api, peer, window, submit, form } = await setup(t);
  const pending = Promise.withResolvers();
  let writes = 0;
  api.rpc = () => { writes++; return pending.promise; };
  $("#birthday-self-tab").click();
  submit(23, 7);
  form.requestSubmit();
  assert.equal(writes, 1);
  api.session = { user: { id: peer.id }, profile: { ...peer, active: true, role: "member" } };
  window.CV.Bus.emit("team:session");
  pending.resolve("v5");
  await settle();
  $("#birthday-self-tab").click();
  assert.equal($("#birthday-self-day").value, "14");
  assert.equal(api.session.profile.updated_at, "v2");
  assert.doesNotMatch($("#birthday-calendar").textContent, /Aniversário salvo/);
});

test("só a abertura de Aniversários comemora a data de hoje, uma vez para toda a equipe", async t => {
  const { window, me, $, api } = await setup(t);
  const { CV } = window;
  let plays = 0;
  let active = false;
  CV.BirthdayCelebration = {
    play() { plays++; active = true; },
    stop() { active = false; }
  };
  const navigate = key => CV.Bus.emit("route", { key });
  CV.U.today = () => "2028-02-13";
  navigate("birthdays");
  await settle();
  $('[data-month="1"]').click();
  assert.equal(plays, 0);
  assert.equal($(".team-birthday-wish"), null);

  CV.U.today = () => "2028-02-14";
  Object.assign(me, { birthday_month: 2, birthday_day: 14 });
  navigate("dash");
  navigate("birthdays");
  await settle();
  assert.equal(plays, 1);
  assert.equal(active, true);
  const wishes = window.document.querySelectorAll(".team-birthday-wish");
  assert.equal(wishes.length, 2);
  assert.match(wishes[0].textContent, /Feliz aniversário, Bia!/);
  assert.match(wishes[1].textContent, /Feliz aniversário, Ana!/);
  $('[data-month="5"]').click();
  $("[data-birthday-refresh]").click();
  await settle();
  assert.equal(plays, 1);
  navigate("dash");
  navigate("birthdays");
  await settle();
  assert.equal(plays, 2);
  assert.equal(active, true);
  $("#birthday-self-tab").click();
  assert.equal(active, false);
  $("#birthday-calendar-tab").click();
  assert.equal(plays, 2);
  navigate("birthdays");
  await settle();
  assert.equal(plays, 3);
  api.session = null;
  CV.Bus.emit("team:session");
  assert.equal(active, false);
});

test("uma resposta atrasada não comemora em outra guia nem substitui a abertura mais recente", async t => {
  const { window, api, peer } = await setup(t);
  const { CV } = window;
  CV.U.today = () => "2028-02-14";
  let plays = 0;
  CV.BirthdayCelebration = { play() { plays++; }, stop() {} };
  for (const reopen of [false, true]) {
    const pending = Promise.withResolvers();
    api.request = () => pending.promise;
    CV.Bus.emit("route", { key: "birthdays" });
    CV.Bus.emit("route", { key: "dash" });
    if (reopen) {
      api.request = async () => [];
      CV.Bus.emit("route", { key: "birthdays" });
    }
    pending.resolve([peer]);
    await settle();
    assert.equal(plays, 0);
  }
});
