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

async function account(t, { role = "member", hash = "", signedIn = true, action, invite, storage } = {}) {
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
    }, storage, functions: {
      async invoke(name, options) {
        calls.invites.push({ name, body: options.body });
        if (options.body.action === "directory" && !action) return { data: { profiles: [] } };
        if (options.body.action && action) return { data: action(options.body) };
        if (invite) return invite(options.body);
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

test("a API envia a foto na pasta da sessão e só limpa o arquivo anterior após salvar", async t => {
  const operations = [];
  const storage = { from(bucket) {
    assert.equal(bucket, "profile-photos");
    return {
      async upload(path, _file, options) {
        assert.equal(options.upsert, false);
        operations.push(["upload", path]);
        return {};
      },
      async remove([path]) {
        operations.push(["remove", path]);
        return { data: [{ name: path }] };
      }
    };
  } };
  const { window } = await account(t, { role: "viewer", storage });
  const api = window.CV.TeamApi;
  const profile = api.session.profile;
  Object.assign(profile, { updated_at: "v1", photo_path: "person/old.jpg" });
  window.fetch = async (url, options) => {
    assert.match(url, /\/rpc\/save_own_profile_photo$/);
    const body = JSON.parse(options.body);
    assert.deepEqual(Object.keys(body).sort(), ["p_expected_updated_at", "p_photo_path"]);
    assert.equal(body.p_expected_updated_at, profile.updated_at);
    operations.push(["save", body.p_photo_path]);
    return Response.json(body.p_photo_path ? "v2" : "v3");
  };
  const file = new window.File(["png"], "personal-information.png", { type: "image/png" });
  await assert.rejects(api.uploadPhoto("other", file), { status: 403 });
  await assert.rejects(api.removePhoto("other/img.png"), { status: 403 });
  await assert.rejects(api.saveOwnPhoto(file, "stale"), { status: 409 });
  assert.equal(operations.length, 0);
  const saved = await api.saveOwnPhoto(file, "v1");
  assert.match(saved.photo_path, /^person\/[\da-f-]{36}\.png$/);
  assert.equal(profile.photo_path, saved.photo_path);
  assert.equal(profile.updated_at, "v2");
  await api.saveOwnPhoto(null, "v2");
  assert.equal(profile.photo_path, null);
  assert.deepEqual(operations, [
    ["upload", saved.photo_path], ["save", saved.photo_path], ["remove", "person/old.jpg"],
    ["save", null], ["remove", saved.photo_path]
  ]);
});

test("falha na resposta da foto preserva o arquivo em uso e limpa somente uploads descartados", async t => {
  let path;
  const removed = [];
  const { window } = await account(t, { storage: { from: () => ({
    async upload(newPath) { path = newPath; return {}; },
    async remove([name]) { removed.push(name); return { data: [{ name }] }; }
  }) } });
  const api = window.CV.TeamApi;
  api.session.profile.updated_at = "v1";
  const file = new window.File(["png"], "photo.png", { type: "image/png" });
  window.fetch = async (_url, options) => {
    if (options.method === "POST") throw new Error("Sem conexão");
    return Response.json([{ photo_path: path }]);
  };
  await assert.rejects(api.saveOwnPhoto(file, "v1"), { status: 503 });
  assert.deepEqual(removed, []);
  window.fetch = async (_url, options) => Response.json(options.method === "POST" ? null : [{ photo_path: "person/peer.png" }]);
  await assert.rejects(api.saveOwnPhoto(file, "v1"), { status: 409 });
  assert.deepEqual(removed, [path]);
});

function photoPicker({ window, find }) {
  const api = window.CV.TeamApi;
  const revoked = [];
  window.URL.createObjectURL = file => "blob:" + file.name;
  window.URL.revokeObjectURL = url => revoked.push(url);
  window.HTMLImageElement.prototype.decode = async function () {
    if (this.src === "blob:broken.png") throw new Error("Corrompido");
  };
  function select(name, type = "image/png", size = 16) {
    const file = new window.File([new Uint8Array(size)], name, { type });
    const input = find("[data-own-photo] input");
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    input.dispatchEvent(new window.Event("change"));
    return file;
  }
  return { api, select, revoked, feedback: () => find("[data-own-photo] [role=status]").textContent };
}

test("Minha conta mostra a prévia, permite cancelar, salvar, trocar e remover a própria foto", async t => {
  const page = await account(t);
  const { find, window } = page;
  const { api, select, revoked, feedback } = photoPicker(page);
  const calls = [];
  api.session.profile.updated_at = "v0";
  api.saveOwnPhoto = async (file, version) => {
    calls.push([file, version]);
    const result = { photo_path: file ? "person/" + file.name : null, updated_at: "v" + calls.length };
    Object.assign(api.session.profile, result);
    return result;
  };
  assert.equal(find(".account-avatar").textContent, "PD");
  assert.equal(find("[data-remove-photo]").hidden, true);
  select("cancel.png");
  await until(() => !find("[data-save-photo]").hidden);
  assert.equal(find(".account-avatar img").alt, "Prévia da nova foto");
  find("[data-cancel-photo]").click();
  assert.equal(find(".account-avatar").textContent, "PD");
  assert.equal(calls.length, 0);
  for (const [name, type] of [["first.jpg", "image/jpeg"], ["second.webp", "image/webp"]]) {
    const expected = api.session.profile.updated_at;
    const file = select(name, type);
    await until(() => !find("[data-save-photo]").hidden);
    find("[data-save-photo]").click();
    await until(() => feedback() === "Foto salva.");
    assert.deepEqual(calls.at(-1), [file, expected]);
    assert.equal(find("[data-choose-photo]").textContent, "Trocar foto");
    assert.equal(find(".account-avatar img").src, "blob:" + name);
  }
  assert.deepEqual(revoked, ["blob:cancel.png", "blob:first.jpg", "blob:second.webp"]);
  window.confirm = () => false;
  find("[data-remove-photo]").click();
  await until(() => !find("[data-own-photo]").hasAttribute("aria-busy"));
  assert.equal(calls.length, 2);
  window.confirm = () => true;
  find("[data-remove-photo]").click();
  await until(() => feedback() === "Foto removida.");
  assert.deepEqual(calls[2], [null, "v2"]);
  assert.equal(find(".account-avatar").textContent, "PD");
  assert.equal(find("[data-remove-photo]").hidden, true);
});

test("a foto atual é preservada após arquivo inválido ou erro de gravação e o conflito recarrega o perfil", async t => {
  const page = await account(t, { role: "viewer" });
  const { window, find } = page;
  const { api, select, feedback } = photoPicker(page);
  api.signedPhoto = async path => "https://project.example.invalid/" + path;
  api.session.profile.photo_path = "person/photo.jpg";
  window.CV.Bus.emit("route:account");
  await until(() => find(".account-avatar img"));
  for (const [type, size] of [["image/svg+xml", 16], ["image/png", 0], ["image/jpeg", 3145729]]) {
    select("invalid", type, size);
    assert.match(feedback(), /3 MB/);
    assert.equal(find("[data-save-photo]").hidden, true);
  }
  select("broken.png");
  await until(() => /abrir esta imagem/.test(feedback()));
  assert.match(find(".account-avatar img").src, /person\/photo.jpg$/);
  select("new.png");
  await until(() => !find("[data-save-photo]").hidden);
  api.saveOwnPhoto = async () => { throw new Error("Falha ao salvar."); };
  find("[data-save-photo]").click();
  await until(() => feedback() === "Falha ao salvar.");
  assert.equal(find("[data-save-photo]").hidden, false);
  assert.equal(api.session.profile.photo_path, "person/photo.jpg");
  api.saveOwnPhoto = async () => { throw Object.assign(new Error("Conflito"), { status: 409 }); };
  api.reloadProfile = async () => { api.session.profile.photo_path = "person/newer.jpg"; };
  find("[data-save-photo]").click();
  await until(() => /Seu perfil mudou/.test(feedback()));
  assert.match(find(".account-avatar img").src, /person\/newer.jpg$/);
});

test("uma troca de sessão impede que a foto ou a confirmação apareça na conta seguinte", async t => {
  const page = await account(t);
  const { window, find } = page;
  const { api, select, feedback } = photoPicker(page);
  const pending = Promise.withResolvers();
  api.saveOwnPhoto = () => pending.promise;
  select("file.png");
  await until(() => !find("[data-save-photo]").hidden);
  find("[data-save-photo]").click();
  api.session = { user: { id: "second" }, profile: { id: "second", role: "member", display_name: "Outra pessoa" } };
  window.CV.Bus.emit("team:session");
  pending.resolve({ photo_path: "person/file.png" });
  await pause(0);
  assert.equal(find(".account-avatar").textContent, "OP");
  assert.equal(feedback(), "");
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

for (const delivery of ["email", "link"]) {
  test(`o convite por ${delivery} só libera o e-mail legado após confirmação e mantém os dados escolhidos`, async t => {
    const requests = [];
    const admin = await account(t, { role: "admin", invite(body) {
      requests.push(body);
      if (body.reuse_archived_email) return { data: { token: "a".repeat(64) } };
      return { error: { context: Response.json({ code: "archived_email", error: "Cadastro excluído." }, { status: 409 }) } };
    } });
    admin.window.CV.Bus.emit("route:administration");
    const form = admin.find(".account-invite form");
    form.elements.email.value = "reused@example.invalid";
    form.elements.display_name.value = "Nova pessoa";
    form.elements.role.value = "viewer";
    if (delivery === "link") form.elements.use_initial_password.click();
    const button = form.querySelector(`button[value="${delivery}"]`);
    const feedback = form.querySelector("[role=status]");
    admin.window.confirm = () => false;
    form.requestSubmit(button);
    await until(() => /Convite cancelado/.test(feedback.textContent));
    assert.equal(requests.length, 1);
    assert.equal(form.elements.email.value, "reused@example.invalid");
    assert.equal(requests[0].reuse_archived_email, undefined);
    admin.window.confirm = text => text.includes("reused@example.invalid");
    form.requestSubmit(button);
    await until(() => /Link de convite pronto|Convite enviado/.test(feedback.textContent));
    assert.equal(requests.length, 3);
    assert.equal(requests[2].role, "viewer");
    assert.equal(requests[2].display_name, "Nova pessoa");
    assert.equal(requests[2].delivery, delivery);
    assert.equal(requests[2].initial_password, delivery === "link" ? "Mudar@123" : undefined);
    assert.deepEqual({ ...requests[2] }, { ...requests[0], reuse_archived_email: true });
    assert.equal(admin.find("[data-invite-result]").hidden, delivery !== "link");
  });
}

test("um conflito comum de cadastro não sugere encerrar o login", async t => {
  const admin = await account(t, { role: "admin", invite: () => ({
    error: { context: Response.json({ error: "Conta em uso." }, { status: 409 }) }
  }) });
  let confirmations = 0;
  admin.window.confirm = () => { confirmations++; return true; };
  admin.window.CV.Bus.emit("route:administration");
  const form = admin.find(".account-invite form");
  form.elements.email.value = "active@example.invalid";
  form.elements.display_name.value = "Ativo";
  form.requestSubmit(form.querySelector('button[value="link"]'));
  await until(() => /Conta em uso/.test(form.textContent));
  assert.equal(confirmations, 0);
  assert.equal(admin.calls.invites.filter(call => call.body.delivery).length, 1);
});

test("excluir um convite limpa o link antigo e avisa se o e-mail ainda precisa ser liberado", async t => {
  const person = { id: "invited", display_name: "Convidada", role: "member", active: true };
  let archived = false;
  const admin = await account(t, { role: "admin",
    invite: () => ({ data: { token: "d".repeat(64), user_id: person.id } }),
    action(body) {
      if (body.action === "directory") return { profiles: archived ? [] : [person] };
      if (body.action === "status") return { invite_pending: true };
      assert.equal(body.action, "archive");
      archived = true;
      return { archived: true, email_released: false };
    }
  });
  admin.window.CV.Bus.emit("route:administration");
  const form = admin.find(".account-invite form");
  form.elements.email.value = "invited@example.invalid";
  form.elements.display_name.value = person.display_name;
  form.requestSubmit(form.querySelector('button[value="link"]'));
  await until(() => admin.find("#invite-link").value && admin.find('[data-profile-id="invited"]'));
  admin.find('[data-profile-id="invited"]').click();
  admin.find('.account-member-actions button[value="archive"]').click();
  await until(() => /liberação do e-mail ficou pendente/.test(admin.find(".account-profiles [role=status]").textContent));
  assert.equal(admin.find("#invite-link").value, "");
  assert.equal(admin.find("[data-invite-result]").hidden, true);
  assert.equal(admin.find('[data-profile-id="invited"]'), null);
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
      return { archived: true, email_released: true };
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
  await until(() => /Cadastro excluído. O e-mail já pode/.test(management.find(".account-profiles [role=status]").textContent));
  assert.equal(management.find('[data-profile-id="member"]'), null);
});

test("a permissão de gestão é conferida no perfil do Supabase a cada importação", async t => {
  const { window } = await account(t, { role: "manager" });
  const api = window.CV.TeamApi;
  assert.equal(await api.requireManagement(), user.id);
  window.fetch = async url => {
    assert.match(url, /\/rest\/v1\/profiles\?.*id=eq.person$/);
    return new Response(JSON.stringify([{ id: user.id, display_name: "Teste", active: true, role: "member" }]));
  };
  await assert.rejects(api.requireManagement(), { status: 403 });
  assert.equal(api.session.profile.role, "member");
  assert.equal(api.managementId, null);
});
