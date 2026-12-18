(function (CV) {
  "use strict";

  const api = CV.TeamApi;
  const { $, esc } = CV.U;
  const roles = {
    admin: "Administrador",
    manager: "Gestão",
    member: "Equipe",
    viewer: "Consulta"
  };
  const profileFields = "id,display_name,role,birthday_month,birthday_day,photo_path,active,updated_at,password_reset_pending";
  const pageSize = 50;
  const photoTypes = ["image/jpeg", "image/png", "image/webp"];
  const status = '<p class="account-status" data-account-status role="status"></p>';
  let account;
  let administration;
  let accountKey;
  let resetMode = false;
  let resetEmail = "";
  let adminId;
  let editorKey;
  let selection;
  let listRequest = 0;
  let page = 0;
  let profiles = [];

  function roleOptions(selected) {
    return Object.entries(roles).map(([value, label]) =>
      `<option value="${value}" ${value === selected ? "selected" : ""}>${label}</option>`
    ).join("");
  }

  function profileFieldsHtml(prefix, profile = {}) {
    const { display_name, role = "member" } = profile;
    const ownProfile = profile.id === adminId && !!adminId;
    return `<div class="fg">
      <div class="fld"><label for="${prefix}-name">Nome</label>
        <input id="${prefix}-name" name="display_name" value="${esc(display_name)}" maxlength="100" required></div>
      <div class="fld"><label for="${prefix}-role">Perfil de acesso</label>
        <select id="${prefix}-role" name="role" ${ownProfile ? "disabled" : ""}>${roleOptions(role)}</select></div>
    </div>${birthdayFieldsHtml(prefix, profile)}`;
  }

  function birthdayFieldsHtml(prefix, { birthday_month, birthday_day }) {
    return `<div class="account-birthday">
      <div class="fld"><label for="${prefix}-day">Dia do aniversário</label>
        <input id="${prefix}-day" name="birthday_day" value="${esc(birthday_day)}" type="number" min="1" max="31" step="1"></div>
      <div class="fld"><label for="${prefix}-month">Mês do aniversário</label>
        <input id="${prefix}-month" name="birthday_month" value="${esc(birthday_month)}" type="number" min="1" max="12" step="1"></div>
    </div>`;
  }

  function readBirthday(data) {
    const dayValue = data.get("birthday_day");
    const monthValue = data.get("birthday_month");
    if (!dayValue && !monthValue) return { birthday_day: null, birthday_month: null };
    const day = Number(dayValue);
    const month = Number(monthValue);
    if (!Number.isInteger(month) || month < 1 || month > 12 ||
      !Number.isInteger(day) || day < 1 || day > new Date(2000, month, 0).getDate()) {
      throw new Error("Informe um dia e um mês de aniversário válidos.");
    }
    return { birthday_day: day, birthday_month: month };
  }

  function readProfile(form) {
    const data = new FormData(form);
    const name = data.get("display_name").trim();
    if (!name) throw new Error("Informe o nome da pessoa.");
    return { display_name: name, ...readBirthday(data) };
  }

  function setStatus(container, message, failed = false) {
    const feedback = $("[data-account-status]", container);
    if (!feedback) return;
    feedback.textContent = message;
    feedback.classList.toggle("account-error", failed);
  }

  function bindForm(form, submit) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (form.hasAttribute("aria-busy")) return;
      const buttons = CV.U.$$("button:not(:disabled)", form);
      buttons.forEach((button) => { button.disabled = true; });
      form.setAttribute("aria-busy", "true");
      setStatus(form, "Aguarde…");
      try {
        setStatus(form, await submit(form, event.submitter) || "");
      } catch (error) {
        setStatus(form, error.message || "Não foi possível concluir a operação.", true);
      } finally {
        buttons.forEach((button) => { button.disabled = false; });
        form.removeAttribute("aria-busy");
      }
    });
  }

  function validPhoto(file) {
    return photoTypes.includes(file.type) && file.size > 0 && file.size <= 3 * 1024 * 1024;
  }

  function bindOwnPhoto(profile) {
    const form = $("[data-own-photo]", account);
    const avatar = $(".account-avatar", form);
    const input = form.elements.photo;
    const choose = $("[data-choose-photo]", form);
    const remove = $("[data-remove-photo]", form);
    const save = $("[data-save-photo]", form);
    const cancel = $("[data-cancel-photo]", form);
    const current = () => form.isConnected && api.session?.user.id === profile.id;
    const initials = profile.display_name.trim().split(/\s+/).slice(0, 2)
      .map(part => Array.from(part)[0] || "").join("").toLocaleUpperCase("pt-BR");
    let path = profile.photo_path;
    let savedImage = null;
    let draft = null;

    function showSaved() {
      draft = null;
      input.value = "";
      avatar.replaceChildren(savedImage || initials);
      choose.textContent = path ? "Trocar foto" : "Adicionar foto";
      choose.hidden = false;
      remove.hidden = !path;
      save.hidden = cancel.hidden = true;
    }

    async function loadSaved(original) {
      try {
        const url = await api.signedPhoto(original);
        if (!url) throw new Error();
        const image = new Image();
        image.alt = "Minha foto de perfil";
        image.referrerPolicy = "no-referrer";
        image.src = url;
        await image.decode();
        if (!current() || original !== path) return;
        savedImage = image;
        if (!draft) avatar.replaceChildren(image);
      } catch {
        if (current() && original === path && !draft && !form.hasAttribute("aria-busy")) {
          setStatus(form, "Não foi possível exibir sua foto atual.", true);
        }
      }
    }

    showSaved();
    if (path) loadSaved(path);
    choose.onclick = () => input.click();
    cancel.onclick = () => {
      showSaved();
      setStatus(form, "");
      choose.focus();
    };
    input.onchange = async () => {
      const file = input.files[0];
      if (!file || !current()) return;
      if (!validPhoto(file)) {
        input.value = "";
        setStatus(form, "Selecione uma foto JPEG, PNG ou WebP de até 3 MB.", true);
        return;
      }
      choose.disabled = remove.disabled = true;
      let url;
      try {
        url = URL.createObjectURL(file);
        const image = new Image();
        image.alt = "Prévia da nova foto";
        image.src = url;
        await image.decode();
        if (!current()) return;
        draft = { file, image };
        avatar.replaceChildren(image);
        choose.hidden = remove.hidden = true;
        save.hidden = cancel.hidden = false;
        setStatus(form, "Confira a prévia antes de salvar.");
        save.focus();
      } catch {
        input.value = "";
        setStatus(form, "Não foi possível abrir esta imagem. Escolha outra foto.", true);
      } finally {
        if (url) URL.revokeObjectURL(url);
        choose.disabled = remove.disabled = false;
      }
    };
    bindForm(form, async (_form, button) => {
      if (!current()) return;
      const removing = button === remove;
      if (removing) {
        if (!path || draft || !window.confirm("Remover sua foto de perfil?")) return;
      } else if (!draft) return;
      let result;
      try {
        result = await api.saveOwnPhoto(removing ? null : draft.file, api.session.profile.updated_at);
      } catch (error) {
        if (!current() || error.status !== 409) throw error;
        await api.reloadProfile();
        if (api.session?.user.id !== profile.id) return;
        if (current()) renderAccount(true);
        const updated = $("[data-own-photo]", account);
        if (updated) setStatus(updated, "Seu perfil mudou. Confira a foto atual e tente novamente.", true);
        return;
      }
      if (!current()) return;
      path = result.photo_path;
      accountKey = viewKey("connected", api.session);
      savedImage = draft?.image || null;
      if (savedImage) savedImage.alt = "Minha foto de perfil";
      showSaved();
      const message = removing ? "Foto removida." : "Foto salva.";
      return result.cleanupFailed ? message + " A foto anterior permanece no armazenamento." : message;
    });
  }

  function viewKey(mode, session) {
    return JSON.stringify([mode, session?.user.id, session?.profile.display_name,
      session?.profile.role, session?.profile.photo_path, api.invitationLocked, api.lastError]);
  }

  function renderAccount(force = false) {
    const session = api.session;
    const mode = !api.configured() ? "off" : api.memberAccessPending ? "access" : api.invitationPending ? "invite" : api.recoveryPending ? "password" :
      session ? "connected" : resetMode ? "reset" : "login";
    const key = viewKey(mode, session);
    if (!force && accountKey === key) return;
    accountKey = key;

    if (mode === "off") {
      account.innerHTML = '<div class="card account-card"><h2>Acesso compartilhado</h2>' +
        '<p class="sub">Peça a um administrador para configurar a conexão do ConValor com o Supabase.</p></div>';
      return;
    }

    if (mode === "invite") {
      account.innerHTML = `<div class="card account-card"><h2>Convite para o ConValor</h2>
        <p class="sub">${api.invitationLocked
          ? "Informe a senha inicial que você recebeu e depois escolha sua senha pessoal."
          : "Aceite o convite para definir sua senha."}</p>
        <form class="account-stack">
          ${api.invitationLocked ? `<div class="fld"><label for="account-initial-password">Senha inicial</label>
            <input id="account-initial-password" name="initial_password" type="password"
              autocomplete="off" maxlength="128" required></div>` : ""}
          <div class="account-actions"><button type="submit" class="btn">Aceitar convite</button>
          <button type="button" class="btn sc" data-dismiss-invite>Voltar</button></div>${status}</form>
      </div>`;
      bindForm($("form", account), form => api.acceptInvitation(form.elements.initial_password?.value));
      $("[data-dismiss-invite]", account).onclick = () => api.dismissInvitation();
      return;
    }

    if (mode === "connected") {
      resetMode = false;
      resetEmail = "";
      account.innerHTML = `<div class="card account-card">
        <form data-own-photo aria-label="Foto do perfil">
          <div class="account-identity">
            <div class="account-avatar"></div>
            <div><h2>${esc(session.profile.display_name)}</h2>
              <p>${esc(session.user.email)}</p><p>${esc(roles[session.profile.role])}</p>
            </div>
          </div>
          <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" aria-label="Foto do perfil" hidden>
          <div class="account-actions">
            <button type="button" class="btn" data-choose-photo aria-describedby="account-photo-note">Adicionar foto</button>
            <button type="submit" class="btn sc" data-remove-photo hidden>Remover foto</button>
            <button type="submit" class="btn" data-save-photo hidden>Salvar foto</button>
            <button type="button" class="btn sc" data-cancel-photo hidden>Cancelar</button>
          </div>
          <p id="account-photo-note" class="mu">JPEG, PNG ou WebP de até 3 MB. A equipe verá a foto em Aniversários.</p>
          ${status}
        </form>
        <form data-sign-out>
          <div class="account-actions">
            <button type="submit" class="btn sc">Sair da conta</button>
            <button type="button" class="btn sc" data-change-password aria-expanded="false"
              aria-controls="account-change-password">Alterar senha</button>
          </div>
          ${status}
        </form>
        <form id="account-change-password" class="account-stack account-password-change" hidden>
          <div class="fld"><label for="account-current-password">Senha atual</label>
            <input id="account-current-password" name="current_password" type="password"
              autocomplete="current-password" required></div>
          <div class="fld"><label for="account-changed-password">Nova senha</label>
            <input id="account-changed-password" name="password" type="password"
              autocomplete="new-password" minlength="8" required></div>
          <p class="mu">Use pelo menos 8 caracteres.</p>
          <div class="account-actions">
            <button type="submit" class="btn">Salvar senha</button>
            <button type="button" class="btn sc" data-cancel-password>Cancelar</button>
          </div>
          ${status}
        </form>
      </div>`;
      bindOwnPhoto(session.profile);
      const signOut = $("[data-sign-out]", account);
      const toggle = $("[data-change-password]", account);
      const change = $("#account-change-password", account);
      function showChange(open) {
        change.reset();
        setStatus(change, "");
        change.hidden = !open;
        toggle.setAttribute("aria-expanded", String(open));
        (open ? change.elements.current_password : toggle).focus();
      }
      toggle.onclick = () => {
        if (!change.hasAttribute("aria-busy")) showChange(change.hidden);
      };
      $("[data-cancel-password]", change).onclick = () => showChange(false);
      bindForm(signOut, () => api.signOut());
      bindForm(change, async form => {
        const { current_password, password } = form.elements;
        await api.changePassword(current_password.value, password.value);
        if (!form.isConnected) return;
        showChange(false);
        setStatus(signOut, "Senha alterada.");
      });
      return;
    }

    if (mode === "password" || mode === "access") {
      const managed = mode === "access";
      account.innerHTML = `<div class="card account-card"><h2>Definir senha</h2>
        <form class="account-stack">
          ${managed && api.invitationLocked ? `<div class="fld"><label for="account-access-initial">Senha inicial</label>
            <input id="account-access-initial" name="initial_password" type="password"
              autocomplete="off" maxlength="72" required></div>` : ""}
          <div class="fld"><label for="account-new-password">Nova senha</label>
            <input id="account-new-password" name="password" type="password" autocomplete="new-password" minlength="8" required></div>
          <div class="fld"><label for="account-confirm-password">Confirme a senha</label>
            <input id="account-confirm-password" name="confirm" type="password" autocomplete="new-password" minlength="8" required></div>
          <p class="mu">Use pelo menos 8 caracteres.</p>
          <div class="account-actions"><button type="submit" class="btn">Salvar senha</button>
            ${managed ? '<button type="button" class="btn sc" data-dismiss-access>Voltar</button>' : ""}</div>
          ${status}
        </form></div>`;
      bindForm($("form", account), async (form) => {
        const data = new FormData(form);
        if (data.get("password") !== data.get("confirm")) throw new Error("As senhas devem ser iguais.");
        if (managed) await api.completeMemberAccess(data.get("password"), data.get("initial_password"));
        else await api.setPassword(data.get("password"));
        CV.Bus.emit("toast", "Senha definida.");
      });
      if (managed) $("[data-dismiss-access]", account).onclick = () => api.dismissInvitation();
      setStatus(account, api.lastError || "", !!api.lastError);
      return;
    }

    const isReset = mode === "reset";
    account.innerHTML = `<div class="card account-card">
      <h2>${isReset ? "Redefinir senha" : "Entrar"}</h2>
      <form class="account-stack">
        <div class="fld"><label for="account-email">E-mail</label>
          <input id="account-email" name="email" type="email" autocomplete="username" maxlength="254"
            value="${esc(resetEmail)}" required></div>
        ${isReset ? "" : `<div class="fld"><label for="account-password">Senha</label>
          <input id="account-password" name="password" type="password" autocomplete="current-password" required></div>`}
        <div class="account-actions">
          <button type="submit" class="btn">${isReset ? "Enviar link" : "Entrar"}</button>
          <button type="button" class="btn sc" data-account-reset>${isReset ? "Voltar" : "Esqueci a senha"}</button>
        </div>
        ${status}
      </form>
    </div>`;
    $("[data-account-reset]", account).onclick = () => {
      resetEmail = $("#account-email", account).value;
      resetMode = !isReset;
      renderAccount(true);
      $("#account-email", account).focus();
    };
    bindForm($("form", account), async (form) => {
      const data = new FormData(form);
      const email = data.get("email").trim();
      if (isReset) {
        await api.requestPasswordReset(email);
        return "Se houver uma conta para esse e-mail, você receberá um link para redefinir a senha.";
      }
      const entry = window.location.hash;
      await api.signIn(email, data.get("password"));
      if (window.location.hash === entry && new URLSearchParams(entry.split("?", 2)[1]).get("voltar") === "dashboard") {
        CV.Router.go("dash");
      }
    });
    setStatus(account, api.lastError || "", !!api.lastError);
  }

  function profileQuery(filters) {
    return "profiles?" + new URLSearchParams({ select: profileFields, ...filters });
  }

  async function loadProfiles(nextPage, selectedId) {
    const request = ++listRequest;
    const results = $(".account-profiles", administration);
    if (!results) return;
    setStatus(results, "Carregando cadastros…");
    try {
      const rows = await api.memberDirectory(nextPage);
      if (request !== listRequest) return;
      if (!rows.length && nextPage > 0) return loadProfiles(nextPage - 1, selectedId);
      page = nextPage;
      profiles = rows.slice(0, pageSize);
      const table = profiles.map((profile) => `<tr>
        <td><strong>${esc(profile.display_name)}</strong></td>
        <td>${esc(roles[profile.role])}</td>
        <td>${profile.password_reset_pending ? "Redefinição pendente" : profile.active ? "Ativo" : "Inativo"}</td>
        <td><button type="button" class="btn sc" data-profile-id="${esc(profile.id)}"
          aria-label="Abrir cadastro de ${esc(profile.display_name)}">Abrir</button></td>
      </tr>`).join("");
      $(".account-profile-table", results).innerHTML = profiles.length ? `<div class="tw">
        <table><thead><tr><th scope="col">Pessoa</th><th scope="col">Acesso</th>
          <th scope="col">Situação</th><th scope="col">Cadastro</th></tr></thead>
          <tbody>${table}</tbody></table></div>`
        : '<p class="mu">Nenhum cadastro nesta página.</p>';
      $("[data-previous]", results).disabled = page === 0;
      $("[data-next]", results).disabled = rows.length <= pageSize;
      setStatus(results, "");
      if (selectedId) {
        const selected = profiles.find((profile) => profile.id === selectedId);
        if (selected) renderEditor(selected);
      }
    } catch (error) {
      if (request === listRequest) setStatus(results, error.message, true);
    }
  }

  async function saveProfile(form, original) {
    const changes = readProfile(form);
    const actor = adminId;
    if (original.id !== actor) {
      changes.role = form.elements.role.value;
      if (!original.password_reset_pending) changes.active = form.elements.active.checked;
    }
    const file = form.elements.photo.files[0];
    const remove = form.elements.remove_photo?.checked;
    if (file && remove) throw new Error("Escolha uma ação para a foto.");
    if (file && !validPhoto(file)) {
      throw new Error("Selecione um arquivo JPEG, PNG ou WebP de até 3 MB.");
    }
    if (file) changes.photo_path = await api.uploadPhoto(original.id, file);
    if (remove) changes.photo_path = null;
    if (actor !== adminId) return;

    const sameProfile = { id: "eq." + original.id };
    let latest;
    try {
      const [saved] = await api.request(profileQuery({
        ...sameProfile, updated_at: "eq." + original.updated_at
      }), { method: "PATCH", body: changes, headers: { Prefer: "return=representation" } });
      if (!saved) throw new Error("O cadastro foi alterado em outra sessão. Atualize a lista e abra o cadastro novamente.");
      latest = saved;
    } catch (error) {
      if (file && actor === adminId) {
        // A confirmação da gravação pode se perder na rede. Consulte o cadastro antes de excluir a imagem.
        try {
          const [current] = await api.request(profileQuery(sameProfile));
          if (current && current.photo_path !== changes.photo_path) await api.removePhoto(changes.photo_path);
        } catch {
          // Mantenha a imagem se não for possível confirmar qual arquivo o cadastro usa.
        }
      }
      throw error;
    }

    let message = "Cadastro atualizado.";
    if (actor !== adminId) return;
    if ((file || remove) && original.photo_path && original.photo_path !== latest.photo_path) {
      try {
        await api.removePhoto(original.photo_path);
      } catch {
        message = "Cadastro atualizado. A foto anterior permanece no armazenamento.";
      }
    }
    if (actor !== adminId) return;
    if (original.id === actor) await api.reloadProfile();
    if (actor === adminId && selection === original.id && form.isConnected) {
      renderEditor(latest);
      setStatus($(".account-editor", administration), message);
      await loadProfiles(page);
    }
  }

  function renderEditor(profile) {
    selection = profile.id;
    const editor = $(".account-editor", administration);
    editor.hidden = false;
    if (!adminId) {
      const actor = editorKey;
      editor.innerHTML = `<h2 id="account-editor-title" tabindex="-1">Cadastro de ${esc(profile.display_name)}</h2>
        <form>${birthdayFieldsHtml("edit-profile", profile)}
          <div class="account-actions">
            <button type="submit" class="btn" ${profile.active ? "" : "disabled"}>Salvar aniversário</button>
            <button type="button" class="btn sc" data-close-profile>Fechar</button>
          </div>${status}
        </form>`;
      bindForm($("form", editor), async (form) => {
        const fields = readBirthday(new FormData(form));
        const updatedAt = await api.rpc("save_profile_birthday", {
          p_user_id: profile.id, p_birthday_day: fields.birthday_day,
          p_birthday_month: fields.birthday_month, p_expected_updated_at: profile.updated_at
        });
        if (editorKey !== actor || selection !== profile.id || !form.isConnected) return;
        if (!updatedAt) throw new Error("O cadastro mudou. Atualize a lista e tente novamente.");
        renderEditor({ ...profile, ...fields, updated_at: updatedAt });
        setStatus(editor, "Aniversário salvo.");
        await loadProfiles(page);
      });
      bindMemberActions(editor, profile);
      bindCloseEditor(editor, profile.id);
      return;
    }
    editor.innerHTML = `<h2 id="account-editor-title" tabindex="-1">Editar cadastro</h2>
      <form>
        ${profileFieldsHtml("edit-profile", profile)}
        <div class="account-stack">
          <label class="chk"><input type="checkbox" name="active" ${profile.active ? "checked" : ""}
            ${profile.id === adminId || profile.password_reset_pending ? "disabled" : ""}> Conta ativa</label>
          <div class="account-photo">
            <div data-profile-photo class="account-avatar">${esc(profile.display_name.charAt(0).toUpperCase())}</div>
            <div class="fld"><label for="edit-profile-photo">Foto do perfil</label>
              <input type="file" id="edit-profile-photo" name="photo" accept="image/jpeg,image/png,image/webp">
              <small class="mu">JPEG, PNG ou WebP de até 3 MB.</small>
            </div>
          </div>
          ${profile.photo_path ? '<label class="chk"><input type="checkbox" name="remove_photo"> Remover a foto atual</label>' : ""}
          <div class="account-actions">
            <button type="submit" class="btn">Salvar cadastro</button>
            <button type="button" class="btn sc" data-close-profile>Fechar</button>
          </div>
          ${status}
        </div>
      </form>`;
    if (profile.photo_path) {
      const avatar = $("[data-profile-photo]", editor);
      api.signedPhoto(profile.photo_path).then((url) => {
        if (!url || !avatar.isConnected) return;
        const img = document.createElement("img");
        img.alt = "Foto de " + profile.display_name;
        img.src = url;
        img.onload = () => avatar.replaceChildren(img);
      }).catch(() => {});
    }
    bindForm($("form", editor), (form) => saveProfile(form, profile));
    bindMemberActions(editor, profile);
    bindCloseEditor(editor, profile.id);
  }

  function bindCloseEditor(editor, profileId) {
    $("[data-close-profile]", editor).onclick = () => {
      selection = null;
      editor.hidden = true;
      CV.U.$$("[data-profile-id]", administration)
        .find((button) => button.dataset.profileId === profileId)?.focus();
    };
    $("#account-editor-title", editor).focus();
  }

  async function copyLink(input) {
    try {
      await navigator.clipboard.writeText(input.value);
      return "Link copiado.";
    } catch {
      input.focus();
      input.select();
      return "O link está selecionado para você copiar.";
    }
  }

  function bindMemberActions(editor, profile) {
    const actor = api.session?.profile;
    if (!actor || actor.id === profile.id ||
      (actor.role !== "admin" && (actor.role !== "manager" || !["member", "viewer"].includes(profile.role)))) return;

    editor.insertAdjacentHTML("beforeend", `<form class="account-member-actions">
      <div class="account-actions">
        <button type="submit" class="btn sc" value="copy" hidden>Copiar link</button>
        <button type="submit" class="btn sc" value="reset" ${profile.active ? "" : "hidden"}>Resetar senha</button>
        <button type="submit" class="btn sc account-delete" value="archive">Excluir cadastro</button>
      </div>
      <div class="account-invite-link" data-member-link hidden>
        <div class="fld"><label for="member-access-link">Link de acesso</label>
          <input id="member-access-link" type="text" readonly autocomplete="off" spellcheck="false"></div>
      </div>
      ${status}
    </form>`);
    const form = $(".account-member-actions", editor);
    const copy = $('button[value="copy"]', form);
    const reset = $('button[value="reset"]', form);
    const currentEditor = () => form.isConnected && selection === profile.id;
    api.manageMember(profile.id, "status").then(state => {
      if (!currentEditor() || form.hasAttribute("aria-busy")) return;
      copy.hidden = !state.invite_pending && !state.reset_pending;
      copy.textContent = state.reset_pending ? "Copiar link de redefinição" : "Copiar link de convite";
    }).catch(error => {
      if (currentEditor()) setStatus(form, error.message, true);
    });

    bindForm(form, async (_form, submitter) => {
      const action = submitter?.value;
      if (!action) return;
      if (action === "archive" && !window.confirm(`Excluir o cadastro de ${profile.display_name}? A senha e os links antigos perderão a validade. O e-mail poderá ser usado em uma nova conta. O histórico ficará vinculado ao cadastro excluído.`)) return;
      if (action === "reset" && !window.confirm(`Resetar a senha de ${profile.display_name}? O acesso será suspenso até a pessoa definir uma nova senha pelo link individual.`)) return;
      const result = await api.manageMember(profile.id, action);
      if (!currentEditor()) return;
      if (action === "archive") {
        selection = null;
        editor.hidden = true;
        editor.replaceChildren();
        const invitation = $("[data-invite-result]", administration);
        if (invitation?.dataset.invitedUser === profile.id) {
          invitation.hidden = true;
          delete invitation.dataset.invitedUser;
          $("#invite-link", invitation).value = "";
          setStatus($(".account-invite form", administration), "");
        }
        await loadProfiles(page);
        const pending = result.email_released !== true;
        setStatus($(".account-profiles", administration), pending
          ? "Cadastro excluído. A liberação do e-mail ficou pendente e poderá ser concluída no próximo convite."
          : "Cadastro excluído. O e-mail já pode receber um novo convite.", pending);
        $("[data-refresh]", administration).focus();
        return;
      }
      const link = $("#member-access-link", form);
      $("[data-member-link]", form).hidden = false;
      link.value = result.url;
      const message = await copyLink(link);
      if (action === "reset") {
        reset.hidden = true;
        copy.hidden = false;
        copy.textContent = "Copiar link de redefinição";
        const active = $('input[name="active"]', editor);
        if (active) {
          active.checked = false;
          active.disabled = true;
        }
        const saveBirthday = adminId ? null : $('form:not(.account-member-actions) button[type="submit"]', editor);
        if (saveBirthday) saveBirthday.disabled = true;
        await loadProfiles(page);
        const updated = profiles.find(item => item.id === profile.id);
        if (updated) Object.assign(profile, updated);
        return "Redefinição iniciada. " + message;
      }
      return message;
    });
  }

  function renderAdministration() {
    const session = api.session;
    const person = session?.profile;
    const canManage = !api.recoveryPending && person?.active && ["admin", "manager"].includes(person.role);
    const id = canManage ? person.id : null;
    const key = id ? person.role + ":" + id : null;
    if (key === editorKey) return;
    editorKey = key;
    adminId = id && person.role === "admin" ? id : null;
    selection = null;
    listRequest++;
    if (!id) {
      administration.innerHTML = '<div class="card"><h2>Administração</h2>' +
        '<p class="sub">Entre com um perfil de Gestão ou Administrador para acessar os cadastros.</p>' +
        '<a class="btn" href="#/conta">Ir para minha conta</a></div>';
      return;
    }

    administration.innerHTML = (adminId ? `<details class="card account-invite">
      <summary>Convidar pessoa</summary>
      <form>
        <div class="fld"><label for="invite-email">E-mail</label>
          <input id="invite-email" name="email" type="email" maxlength="254" required></div>
        ${profileFieldsHtml("invite-profile")}
        <label class="chk"><input type="checkbox" name="use_initial_password"> Usar senha inicial no convite por link</label>
        <div data-initial-password hidden>
          <div class="fld"><label for="invite-initial-password">Senha inicial</label>
            <input id="invite-initial-password" name="initial_password" type="text" autocomplete="off"
              value="${esc(CV.InviteLink.defaultPassword)}" minlength="8" maxlength="72" required disabled></div>
          <p class="mu">A pessoa abre o link com a senha inicial e escolhe a própria senha no primeiro acesso.</p>
        </div>
        <div class="account-actions">
          <button type="submit" class="btn" value="link">Gerar link de convite</button>
          <button type="submit" class="btn sc" value="email">Enviar convite por e-mail</button>
        </div>
        ${status}
      </form>
      <div class="account-invite-link" data-invite-result hidden>
        <div class="fld"><label for="invite-link">Link de convite</label>
          <input id="invite-link" type="text" readonly autocomplete="off" spellcheck="false"></div>
        <p class="mu">Compartilhe em particular. O link fica disponível até a pessoa definir a senha pessoal.</p>
        <div class="account-actions"><button type="button" class="btn sc" data-copy-invite>Copiar link</button></div>
      </div>
    </details>` : "") + `
    <div class="card account-profiles">
      <div class="account-toolbar"><h2>Cadastros</h2><button type="button" class="btn sc" data-refresh>Atualizar</button></div>
      <div class="account-profile-table"></div>
      <div class="account-actions" aria-label="Páginas dos cadastros">
        <button type="button" class="btn sc" data-previous disabled>Anterior</button>
        <button type="button" class="btn sc" data-next disabled>Próxima</button>
      </div>
      ${status}
    </div>
    <div class="card account-editor" hidden></div>`;

    const inviteForm = $(".account-invite form", administration);
    if (inviteForm) bindInvitationForm(inviteForm, id);
    $("[data-refresh]", administration).onclick = () => loadProfiles(page, selection);
    $("[data-previous]", administration).onclick = () => loadProfiles(page - 1);
    $("[data-next]", administration).onclick = () => loadProfiles(page + 1);
    $(".account-profile-table", administration).onclick = (event) => {
      if ($(".account-editor form[aria-busy]", administration)) return;
      const button = event.target.closest("[data-profile-id]");
      const profile = profiles.find((item) => item.id === button?.dataset.profileId);
      if (profile) renderEditor(profile);
    };
    loadProfiles(0);
  }

  function bindInvitationForm(inviteForm, id) {
    const result = $("[data-invite-result]", inviteForm.parentElement);
    const link = $("#invite-link", result);
    const { use_initial_password, initial_password } = inviteForm.elements;
    const passwordFields = $("[data-initial-password]", inviteForm);
    const sendEmail = $('button[value="email"]', inviteForm);
    function syncInitialPassword() {
      passwordFields.hidden = !use_initial_password.checked;
      initial_password.disabled = !use_initial_password.checked;
      sendEmail.disabled = use_initial_password.checked;
    }
    use_initial_password.onchange = syncInitialPassword;
    $("[data-copy-invite]", result).onclick = async () => setStatus(inviteForm, await copyLink(link));

    bindForm(inviteForm, async (form, submitter) => {
      const delivery = submitter?.value === "email" ? "email" : "link";
      const password = delivery === "link" && use_initial_password.checked ? initial_password.value : "";
      const details = {
        ...readProfile(form),
        email: form.elements.email.value.trim(),
        role: form.elements.role.value,
        delivery
      };
      result.hidden = true;
      delete result.dataset.invitedUser;
      link.value = "";
      let invitation;
      try {
        invitation = await api.invite(details, password);
      } catch (error) {
        if (error.status !== 409 || error.code !== "archived_email") throw error;
        if (id !== adminId || !form.isConnected) return;
        if (!window.confirm(`O e-mail ${details.email} está vinculado a um cadastro excluído. Invalidar a senha e os links antigos e criar uma nova conta? O histórico ficará no cadastro anterior.`)) {
          return "Convite cancelado. O cadastro anterior continua excluído.";
        }
        invitation = await api.invite({ ...details, reuse_archived_email: true }, password);
      }
      if (id !== adminId || !form.isConnected) return;
      form.reset();
      syncInitialPassword();
      result.hidden = delivery !== "link";
      if (invitation?.user_id) result.dataset.invitedUser = invitation.user_id;
      link.value = invitation?.url || "";
      $("label", result).textContent = invitation?.display_name
        ? "Link de convite para " + invitation.display_name : "Link de convite";
      await loadProfiles(0);
      return delivery === "link" ? "Link de convite pronto para copiar." : "Convite enviado por e-mail.";
    });
  }

  CV.AccountController = {
    init() {
      account = $("#v-account");
      administration = $("#v-administration");
      CV.Bus.on("route:account", () => renderAccount());
      CV.Bus.on("route:administration", renderAdministration);
      CV.Bus.on("team:session", () => {
        renderAccount();
        if (!administration.hidden || editorKey) renderAdministration();
      });
    }
  };
})(window.CV);
