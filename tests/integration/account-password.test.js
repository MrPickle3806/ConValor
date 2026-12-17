"use strict";

const assert = require("node:assert/strict");
const { webcrypto } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { setTimeout: pause } = require("node:timers/promises");
const { test } = require("node:test");
const { JSDOM } = require("jsdom");

const user = { id: "person", email: "person@example.invalid" };
const session = { user, access_token: "header." + Buffer.from('{"sub":"person"}').toString("base64url") + ".signature" };
const otp = "proof_of_test_invitation_00000000000000000";
const currentPassword = "Current-test-password";
const newPassword = "Personal-test-password";

async function account(t, { role = "member", hash = "", signedIn = true, action } = {}) {
  const { window } = new JSDOM(`<meta name="convalor-supabase-url" content="https://project.example.invalid">
    <meta name="convalor-supabase-key" content="sb_publishable_test">
    <section id="v-account"></section><section id="v-administration" hidden></section>`,
  { url: "https://app.example.invalid/" + hash, runScripts: "outside-only" });
  t.after(() => window.close());
  Object.defineProperty(window, "crypto", { value: webcrypto });
  Object.assign(window, { TextEncoder, TextDecoder, Headers, AbortController, CV: {} });
  window.confirm = () => true;
  const calls = { updates: [], identities: [], signIns: [], signOuts: [], invites: [] };
  let activeSession = signedIn ? session : null;
  window.fetch = async () => new Response(JSON.stringify([
    { id: user.id, display_name: "Pessoa de teste", role, active: true }
  ]));
  window.supabase = { createClient(_origin, _key, { auth }) {
    if (auth.storageKey.startsWith("convalor-password:")) {
      assert.equal(auth.persistSession, false);
      return { auth: {
        async signInWithPassword(credentials) {
          calls.signIns.push(credentials);
          return credentials.password === currentPassword
            ? { data: { user } }
            : { error: { code: "invalid_credentials", status: 400 } };
        },
        async signOut(options) { calls.signOuts.push(options); }
      } };
    }
    return { auth: {
      initialize: async () => ({}),
      getSession: async () => ({ data: { session: activeSession } }),
      onAuthStateChange() {},
      async signInWithPassword(credentials) {
        calls.signIns.push(credentials);
        activeSession = session;
        return { data: { session } };
      },
      async verifyOtp(credentials) {
        calls.identities.push(credentials);
        activeSession = session;
        return { data: { session } };
      },
      async updateUser(attributes) {
        calls.updates.push(attributes);
        return { data: { user } };
      }
    }, functions: {
      async invoke(name, options) {
        calls.invites.push({ name, body: options.body });
        if (options.body.action === "directory" && !action) return { data: { profiles: [] } };
        if (options.body.action && action) return { data: action(options.body) };
        return { data: { token_hash: otp, display_name: "Pessoa convidada" } };
      }
    } };
  } };
  for (const file of ["core/util", "core/bus", "services/invite-link", "services/team-api", "controllers/account"]) {
    window.eval(readFileSync(path.join(__dirname, "../../src", file + ".js"), "utf8"));
  }
  window.CV.AccountController.init();
  await window.CV.TeamApi.start();
  window.CV.Bus.emit("route:account");
  return { window, calls, find: selector => window.document.querySelector(selector) };
}

async function until(isReady) {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (isReady()) return;
    await pause(15);
  }
  assert.fail("A operação não concluiu.");
}

test("Minha conta confirma a senha atual no Auth antes de alterar a senha", async t => {
  const { calls, find } = await account(t);
  const toggle = find("[data-change-password]");
  assert.equal(toggle.previousElementSibling.textContent, "Sair da conta");
  toggle.click();
  const form = find("#account-change-password");
  assert.equal(form.hidden, false);
  form.elements.current_password.value = "Incorrect-test-password";
  form.elements.password.value = newPassword;
  form.requestSubmit();
  await until(() => find("#account-change-password [role=status]").textContent === "Senha atual incorreta.");
  assert.equal(calls.updates.length, 0);

  form.elements.current_password.value = currentPassword;
  form.requestSubmit();
  await until(() => find("[data-sign-out] [role=status]").textContent === "Senha alterada.");
  assert.equal(calls.signIns[1].email, user.email);
  assert.equal(calls.updates[0].current_password, currentPassword);
  assert.equal(calls.updates[0].password, newPassword);
  assert.equal(calls.signOuts[0].scope, "local");
  assert.equal(form.elements.current_password.value, "");
  assert.equal(form.hidden, true);
});

test("o convite por link usa a senha inicial só para abrir o convite", async t => {
  const admin = await account(t, { role: "admin" });
  admin.window.CV.Bus.emit("route:administration");
  const form = admin.find(".account-invite form");
  form.elements.email.value = "invited@example.invalid";
  form.elements.display_name.value = "Pessoa convidada";
  form.elements.use_initial_password.click();
  const password = form.elements.initial_password.value;
  assert.equal(password, "Mudar@123");
  form.requestSubmit(form.querySelector('[value="link"]'));
  await until(() => admin.find("#invite-link").value);
  const { hash } = new URL(admin.find("#invite-link").value);
  assert.match(hash, /^#convite_senha=/);
  assert.ok(!hash.includes(otp));
  const sent = admin.calls.invites.find(call => call.body.delivery === "link").body;
  assert.equal(sent.initial_password, password);

  const invited = await account(t, { hash, signedIn: false });
  let inviteForm = invited.find("#v-account form");
  inviteForm.elements.initial_password.value = "Incorrect-test-password";
  inviteForm.requestSubmit();
  await until(() => /Senha inicial incorreta/.test(inviteForm.textContent));
  assert.equal(invited.calls.identities.length, 0);
  inviteForm.elements.initial_password.value = password;
  inviteForm.requestSubmit();
  await until(() => invited.find("#account-new-password"));
  assert.equal(invited.calls.identities[0].token_hash, otp);
  inviteForm = invited.find("#v-account form");
  inviteForm.elements.password.value = password;
  inviteForm.elements.confirm.value = password;
  inviteForm.requestSubmit();
  await until(() => /diferente da senha inicial/.test(inviteForm.textContent));
  assert.equal(invited.calls.updates.length, 0);
  inviteForm.elements.password.value = newPassword;
  inviteForm.elements.confirm.value = newPassword;
  inviteForm.requestSubmit();
  await until(() => invited.find("[data-change-password]"));
  assert.equal(invited.calls.updates[0].password, newPassword);
});

test("Gestão pode copiar o convite pendente e administrar o acesso de Equipe", async t => {
  const token = "8".repeat(64);
  const member = { id: "member", display_name: "Pessoa de Equipe", role: "member", active: true };
  const administrator = { id: "administrator", display_name: "Administrador", role: "admin", active: true };
  let archived = false;
  let reset = false;
  const management = await account(t, { role: "manager", action(body) {
    if (body.action === "directory") return { profiles: archived ? [administrator] : [administrator, member] };
    assert.equal(body.user_id, member.id);
    if (body.action === "status") return { invite_pending: !reset, reset_pending: reset };
    if (body.action === "reset") {
      reset = true;
      member.active = false;
      member.password_reset_pending = true;
    }
    if (body.action === "archive") {
      archived = true;
      return { archived: true };
    }
    return { token, initial_password_required: true };
  } });
  assert.match(management.find("#v-account").textContent, /Gestão/);
  management.window.CV.Bus.emit("route:administration");
  await until(() => management.find('[data-profile-id="administrator"]'));
  management.find('[data-profile-id="administrator"]').click();
  assert.equal(management.find(".account-member-actions"), null);
  management.find('[data-profile-id="member"]').click();
  const copy = management.find('.account-member-actions button[value="copy"]');
  await until(() => !copy.hidden);
  copy.click();
  await until(() => management.find("#member-access-link").value);
  const url = management.find("#member-access-link").value;
  assert.match(url, /#acesso_convalor=/);
  assert.equal(new URLSearchParams(new URL(url).hash.slice(1)).get("acesso_convalor"), token);

  const { hash } = new URL(url);
  const invited = await account(t, { hash, signedIn: false, action(body) {
    assert.equal(body.action, "complete");
    assert.equal(body.token, token);
    assert.equal(body.initial_password, "Mudar@123");
    assert.equal(body.password, newPassword);
    return { email: user.email };
  } });
  assert.equal(invited.calls.invites.length, 0);
  const form = invited.find("#v-account form");
  form.elements.initial_password.value = "Mudar@123";
  form.elements.password.value = newPassword;
  form.elements.confirm.value = newPassword;
  form.requestSubmit();
  await until(() => invited.find("[data-change-password]"));
  assert.equal(invited.calls.signIns[0].password, newPassword);

  management.find('.account-member-actions button[value="reset"]').click();
  await until(() => /Redefinição iniciada/.test(management.find(".account-member-actions").textContent));
  assert.match(copy.textContent, /redefinição/);
  management.find('.account-member-actions button[value="archive"]').click();
  await until(() => management.find(".account-profiles [role=status]").textContent === "Cadastro excluído.");
  assert.equal(management.find('[data-profile-id="member"]'), null);
});
