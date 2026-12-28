(function (CV) {
  "use strict";

  const inviteLink = CV.InviteLink;
  const memberAccessToken = /^[0-9a-f]{64}$/;
  const BUCKET = "profile-photos";
  const REQUEST_TIMEOUT_MS = 12000;
  const PHOTO_LIMIT = 3 * 1024 * 1024;
  const PHOTO_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  const PROFILE_FIELDS = "id,display_name,role,birthday_month,birthday_day,photo_path,active,updated_at";
  const CALLBACK_FIELDS = [
    "access_token", "refresh_token", "token_type", "expires_in", "expires_at",
    "provider_token", "provider_refresh_token", "error", "error_code", "error_description", "type"
  ];
  let client;
  let boot;
  let ready = false;
  let sessionStore;
  let pendingUser;
  let pendingKey;
  let invitation;
  let initialPassword;
  let profileRead;
  let profileVersion = 0;
  let authVersion = 0;
  let channelNumber = 0;
  const unsubscribeFunctions = new Set();

  function problem(message, status, code) {
    const error = new Error(message);
    error.status = status;
    error.code = code;
    return error;
  }

  function jwtClaims(token) {
    try {
      const chunks = token.split(".");
      if (chunks.length !== 3) return null;
      const payload = window.atob(chunks[1].replace(/-/g, "+").replace(/_/g, "/"));
      return JSON.parse(payload);
    } catch (_) {
      return null;
    }
  }

  function publicKey(key) {
    return /^sb_publishable_[A-Za-z0-9_-]+$/.test(key) || jwtClaims(key)?.role === "anon";
  }

  function configuration() {
    const urlValue = document.querySelector('meta[name="convalor-supabase-url"]')?.content.trim();
    const key = document.querySelector('meta[name="convalor-supabase-key"]')?.content.trim();
    if (!urlValue || !key || !publicKey(key)) return null;
    try {
      const url = new URL(urlValue);
      const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      if (url.protocol !== "https:" && !(loopback && url.protocol === "http:")) return null;
      if (url.pathname !== "/" || url.username || url.password || url.search || url.hash) return null;
      return { origin: url.origin, key };
    } catch (_) {
      return null;
    }
  }

  const config = configuration();

  async function timedFetch(url, options = {}) {
    const controller = new AbortController();
    const signal = options.signal;
    const abort = () => controller.abort(signal.reason);
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      return await window.fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }

  async function json(response) {
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  async function rest(path, accessToken, options = {}) {
    if (!/^(?:rpc\/)?[a-z_][a-z0-9_]*(?:\?[^#]*)?$/.test(path)) {
      throw problem("Endereço inválido para a operação.", 400);
    }
    const headers = new Headers(options.headers);
    headers.set("apikey", config.key);
    headers.set("Authorization", "Bearer " + accessToken);
    headers.set("Accept", "application/json");
    if (options.body != null) headers.set("Content-Type", "application/json");
    let response;
    try {
      response = await timedFetch(config.origin + "/rest/v1/" + path, {
        method: options.method || "GET",
        headers,
        body: options.body == null ? undefined : JSON.stringify(options.body),
        signal: options.signal,
        redirect: "error",
        cache: "no-store"
      });
    } catch (_) {
      throw problem("Não foi possível conectar ao servidor. Tente novamente.", 503);
    }
    let payload;
    try {
      payload = await json(response);
    } catch (_) {
      throw problem("O servidor devolveu uma resposta inválida.", response.status);
    }
    if (response.ok) return payload;
    const message = response.status === 401 ? "Sua sessão expirou. Entre novamente."
      : response.status === 403 ? "Seu perfil não tem permissão para esta operação."
      : "Não foi possível concluir a operação.";
    const domainError = ["22023", "40001", "P0001", "P0002"].includes(payload?.code);
    throw problem(domainError && payload.message ? payload.message : message, response.status, payload?.code);
  }

  function authProblem(error, fallback) {
    const messages = {
      invalid_credentials: "E-mail ou senha incorretos.",
      email_not_confirmed: "Confirme seu e-mail antes de entrar.",
      weak_password: "Escolha uma senha que atenda aos requisitos do projeto.",
      same_password: "Escolha uma senha diferente da anterior.",
      current_password_mismatch: "Senha atual incorreta.",
      over_email_send_rate_limit: "Aguarde um pouco antes de solicitar outro e-mail.",
      otp_expired: "O link expirou. Solicite um novo link para continuar."
    };
    return problem(messages[error?.code] || fallback, error?.status, error?.code);
  }

  function callbackInfo() {
    const url = new URL(window.location.href);
    const fragment = new URLSearchParams(url.hash.slice(1));
    if (fragment.has("acesso_convalor")) {
      return { invitation: {
        token: fragment.get("acesso_convalor"), locked: fragment.get("senha_inicial") === "1", managed: true
      } };
    }
    if (fragment.has("convite_senha")) {
      return { invitation: { token: fragment.get("convite_senha"), locked: true } };
    }
    if (fragment.has("convite_convalor")) {
      return { invitation: { token: fragment.get("convite_convalor"), locked: false } };
    }
    const fields = ["access_token", "error", "error_code", "error_description"];
    const matches = fields.some(field => fragment.has(field) || url.searchParams.has(field));
    if (!matches) return null;
    const type = fragment.get("type") || url.searchParams.get("type");
    return { password: type === "invite" || type === "recovery" };
  }

  function loadInvitation(next) {
    const valid = next.managed ? memberAccessToken.test(next.token)
      : next.locked ? inviteLink.validProtectedToken(next.token) : inviteLink.validToken(next.token);
    invitation = valid ? next : null;
    finishCallback();
    return invitation ? null : "Este link de convite é inválido.";
  }

  function finishCallback() {
    const url = new URL(window.location.href);
    CALLBACK_FIELDS.forEach(field => url.searchParams.delete(field));
    url.hash = "/conta";
    window.history.replaceState(window.history.state, "", url);
  }

  function setPending(userId) {
    pendingUser = userId;
    try {
      if (userId) sessionStore?.setItem(pendingKey, userId);
      else sessionStore?.removeItem(pendingKey);
    } catch (_) {
      // A sessão em memória continua válida quando o navegador bloqueia o armazenamento.
    }
  }

  function publish(session, error = null) {
    if (!session || api.session?.user.id !== session.user.id) {
      unsubscribeFunctions.forEach(unsubscribe => unsubscribe());
    }
    api.session = session;
    api.recoveryPending = !!session && pendingUser === session.user.id;
    api.lastError = error;
    CV.Bus.emit("team:session", session);
  }

  async function loadProfile(authSession, callbackError = null) {
    if (!authSession) {
      profileVersion++;
      profileRead = null;
      publish(null, callbackError);
      return null;
    }
    if (profileRead?.token === authSession.access_token) return profileRead.promise;
    if (api.session && api.session.user.id !== authSession.user.id) publish(null);
    const version = ++profileVersion;
    const promise = (async () => {
      const user = authSession.user;
      try {
        const subject = jwtClaims(authSession.access_token)?.sub;
        if (!subject || subject !== user?.id) throw problem("Sua sessão é inválida. Entre novamente.", 401);
        // O PostgREST valida a assinatura e usa o mesmo titular para aplicar as regras de acesso.
        const profiles = await rest("profiles?select=" + PROFILE_FIELDS + "&id=eq." + encodeURIComponent(user.id), authSession.access_token);
        if (version !== profileVersion) return null;
        const profile = profiles?.[0];
        if (!profile?.active) {
          publish(null, "Sua conta precisa de um convite ativo do administrador do ConValor.");
          return null;
        }
        const session = { user, profile };
        publish(session, callbackError);
        return session;
      } catch (error) {
        if (version === profileVersion) publish(null, error.message);
        return null;
      }
    })();
    profileRead = { token: authSession.access_token, promise };
    try {
      return await promise;
    } finally {
      if (profileRead?.promise === promise) profileRead = null;
    }
  }

  function authChanged(event, session) {
    if (!ready || event === "INITIAL_SESSION") return;
    const version = ++authVersion;
    if (event === "SIGNED_OUT") {
      initialPassword = undefined;
      setPending(null);
      void loadProfile(null);
      return;
    }
    if (event === "PASSWORD_RECOVERY" && session) setPending(session.user.id);
    if (event === "TOKEN_REFRESHED" && api.session?.user.id === session?.user.id) return;
    // O SDK mantém um lock durante a notificação. Consultas devem ocorrer fora dela.
    setTimeout(() => {
      if (version === authVersion) void loadProfile(session);
    }, 0);
  }

  async function initialize() {
    if (!api.configured()) return;
    const callback = callbackInfo();
    let callbackError = null;
    const isInvitation = callback?.invitation !== undefined;
    if (isInvitation) callbackError = loadInvitation(callback.invitation);
    window.addEventListener("hashchange", () => {
      const token = callbackInfo()?.invitation;
      if (token !== undefined) publish(api.session, loadInvitation(token));
    });
    try {
      const keyPrefix = "convalor-auth:" + new URL(config.origin).host + window.location.pathname;
      let storageKey = keyPrefix;
      try {
        sessionStore = window.sessionStorage;
        // O SDK usa esse identificador no BroadcastChannel. Sessões de abas diferentes têm chaves próprias.
        const tabKey = keyPrefix + ":tab";
        const tab = sessionStore.getItem(tabKey) || window.crypto.randomUUID();
        sessionStore.setItem(tabKey, tab);
        storageKey += ":" + tab;
        pendingKey = storageKey + ":password";
        pendingUser = sessionStore.getItem(pendingKey);
      } catch (_) {
        sessionStore = undefined;
      }
      client = window.supabase.createClient(config.origin, config.key, {
        auth: {
          storage: sessionStore,
          storageKey,
          persistSession: !!sessionStore,
          flowType: "implicit",
          detectSessionInUrl: !!callback && !isInvitation
        },
        global: { fetch: timedFetch }
      });
      client.auth.onAuthStateChange(authChanged);
      const initial = await client.auth.initialize();
      if (initial.error) {
        callbackError = authProblem(initial.error, "Este link é inválido ou expirou. Solicite um novo link.").message;
      }
      const { data, error } = await client.auth.getSession();
      if (callback?.password && !initial.error && data.session) setPending(data.session.user.id);
      if (callback && !isInvitation) finishCallback();
      await loadProfile(data?.session, callbackError || (error && authProblem(error, "Não foi possível restaurar a sessão. Entre novamente.").message));
    } catch (_) {
      if (callback && !isInvitation) finishCallback();
      publish(null, "Não foi possível iniciar a conexão com o ConValor.");
    } finally {
      ready = true;
    }
  }

  async function requireClient() {
    await api.start();
    if (!client) throw problem("A conexão da equipe precisa ser configurada pelo administrador.", 503);
    return client;
  }

  async function checkedSession(allowPasswordSetup = false) {
    const activeClient = await requireClient();
    const expectedUser = api.session?.user.id;
    if (!expectedUser || (api.recoveryPending && !allowPasswordSetup)) {
      throw problem("Entre na sua conta do ConValor para continuar.", 401);
    }
    const { data, error } = await activeClient.auth.getSession();
    if (error || data?.session?.user.id !== expectedUser || api.session?.user.id !== expectedUser) {
      throw problem("Sua sessão expirou. Entre novamente.", 401);
    }
    return data.session;
  }

  async function requireAdmin() {
    await checkedSession();
    if (api.session.profile.role !== "admin") {
      throw problem("Apenas administradores podem realizar esta operação.", 403);
    }
  }

  async function requirePhotoAccess(profileId) {
    const session = await checkedSession();
    if (session.user.id !== profileId && api.session.profile.role !== "admin") {
      throw problem("Você só pode alterar a própria foto.", 403);
    }
  }

  async function invokeAccount(body) {
    const { data, error } = await client.functions.invoke("invite-member", { body });
    if (!error) return data;
    const response = error.context;
    const payload = typeof response?.json === "function" ? await response.json().catch(() => null) : null;
    const status = response?.status;
    const message = status >= 400 && status < 500 && typeof payload?.error === "string"
      ? payload.error : "Não foi possível concluir a ação do cadastro. Tente novamente.";
    throw problem(message, status, payload?.code);
  }

  function accessUrl(data) {
    if (!memberAccessToken.test(data?.token)) throw problem("O link de acesso recebido é inválido.", 502);
    const link = new URL(api.redirectUrl());
    const params = new URLSearchParams({ acesso_convalor: data.token });
    if (data.initial_password_required) params.set("senha_inicial", "1");
    link.hash = params.toString();
    return link.href;
  }

  const api = {
    session: null,
    recoveryPending: false,
    get managementId() {
      const { user, profile } = api.session || {};
      return user?.id && profile?.id === user.id && profile.active && !api.recoveryPending && !api.invitationPending
        && ["admin", "manager"].includes(profile.role) ? user.id : null;
    },
    async requireManagement() {
      const id = api.managementId;
      // A permissão pode mudar durante uma sessão. Consulte o perfil autenticado antes de prosseguir.
      if (!id || (await api.reloadProfile())?.user.id !== id || api.managementId !== id) {
        throw problem("Acesso restrito a Gestão e Administrador.", 403);
      }
      return id;
    },
    get invitationPending() { return !!invitation; },
    get invitationLocked() { return !!invitation?.locked; },
    get memberAccessPending() { return !!invitation?.managed; },
    lastError: null,
    configured: () => !!config && typeof window.supabase?.createClient === "function",
    start() {
      if (!boot) boot = initialize();
      return boot;
    },
    redirectUrl() {
      const url = new URL(window.location.href);
      return url.origin + url.pathname;
    },
    async signIn(email, password) {
      const activeClient = await requireClient();
      const { data, error } = await activeClient.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw authProblem(error, "Não foi possível entrar. Tente novamente.");
      setPending(null);
      const session = await loadProfile(data.session);
      if (!session) throw problem(api.lastError || "Não foi possível confirmar seu acesso.", 403);
      return session;
    },
    async signOut() {
      const activeClient = await requireClient();
      const { error } = await activeClient.auth.signOut({ scope: "local" });
      if (error) throw authProblem(error, "Não foi possível sair. Tente novamente.");
      if (api.session || api.lastError) authChanged("SIGNED_OUT", null);
    },
    async requestPasswordReset(email) {
      const activeClient = await requireClient();
      const { error } = await activeClient.auth.resetPasswordForEmail(email.trim(), { redirectTo: api.redirectUrl() });
      if (error) throw authProblem(error, "Não foi possível solicitar a redefinição de senha.");
    },
    async acceptInvitation(password) {
      const activeClient = await requireClient();
      const pending = invitation;
      if (!pending) throw problem("Abra o link de convite para continuar.", 400);
      if (pending.managed) throw problem("Defina sua senha pessoal para concluir o acesso.", 400);
      const token = pending.locked ? await inviteLink.unlock(pending.token, password) : pending.token;
      if (invitation !== pending) throw problem("Abra o link de convite para continuar.", 400);
      const { data, error } = await activeClient.auth.verifyOtp({ type: "invite", token_hash: token });
      if (error) throw authProblem(error, "Não foi possível aceitar o convite. Confira o link ou solicite outro.");
      if (!data?.session) throw problem("O Supabase não retornou uma sessão para este convite.", 502);
      invitation = null;
      initialPassword = pending.locked ? password : undefined;
      setPending(data.session.user.id);
      const session = await loadProfile(data.session);
      if (!session) throw problem(api.lastError || "Não foi possível confirmar seu acesso.", 403);
    },
    async completeMemberAccess(password, initial) {
      await requireClient();
      const pending = invitation;
      if (!pending?.managed) throw problem("Abra o link de acesso para continuar.", 400);
      const access = await invokeAccount({
        action: "complete", token: pending.token, password, initial_password: initial
      });
      if (invitation !== pending) return;
      invitation = null;
      try {
        await api.signIn(access.email, password);
      } catch {
        publish(null, "Senha definida. Entre com seu e-mail e sua nova senha.");
      }
    },
    dismissInvitation() {
      invitation = null;
      publish(api.session);
    },
    async setPassword(password) {
      const session = await checkedSession(true);
      if (!api.recoveryPending) throw problem("Abra o link de convite ou de redefinição antes de cadastrar a senha.", 400);
      if (password === inviteLink.defaultPassword || password === initialPassword) {
        throw problem("Escolha uma senha diferente da senha inicial.", 400);
      }
      const { data, error } = await client.auth.updateUser({ password });
      if (error) throw authProblem(error, "Não foi possível cadastrar a senha.");
      initialPassword = undefined;
      setPending(null);
      if (api.session?.user.id === session.user.id) publish({ ...api.session, user: data.user });
    },
    async changePassword(currentPassword, password) {
      const session = await checkedSession();
      if (!currentPassword) throw problem("Informe a senha atual.", 400);
      if (password.length < 8) throw problem("Use pelo menos 8 caracteres na nova senha.", 400);
      if (password === currentPassword) throw problem("Escolha uma senha diferente da atual.", 400);
      if (password === inviteLink.defaultPassword) throw problem("Escolha uma senha diferente da senha inicial.", 400);
      const { auth: confirmation } = window.supabase.createClient(config.origin, config.key, {
        auth: {
          storageKey: "convalor-password:" + window.crypto.randomUUID(),
          persistSession: false, autoRefreshToken: false, detectSessionInUrl: false
        },
        global: { fetch: timedFetch }
      });
      const verified = await confirmation.signInWithPassword({ email: session.user.email, password: currentPassword });
      if (verified.error) {
        if (verified.error.code === "invalid_credentials") {
          throw problem("Senha atual incorreta.", verified.error.status, verified.error.code);
        }
        throw authProblem(verified.error, "Não foi possível confirmar a senha atual.");
      }
      try {
        if (verified.data?.user?.id !== session.user.id || (await checkedSession()).user.id !== session.user.id) {
          throw problem("Sua sessão mudou. Entre novamente para alterar a senha.", 401);
        }
        const { data, error } = await client.auth.updateUser({ current_password: currentPassword, password });
        if (error) throw authProblem(error, "Não foi possível alterar a senha.");
        if (api.session?.user.id === session.user.id) publish({ ...api.session, user: data.user });
      } finally {
        void confirmation.signOut({ scope: "local" }).catch(() => {});
      }
    },
    async reloadProfile() {
      const activeClient = await requireClient();
      const { data, error } = await activeClient.auth.getSession();
      if (error) throw authProblem(error, "Não foi possível atualizar seu perfil.");
      return loadProfile(data.session);
    },
    async request(path, options) {
      const session = await checkedSession();
      return rest(path, session.access_token, options);
    },
    rpc(name, body) {
      return api.request("rpc/" + name, { method: "POST", body });
    },
    async memberDirectory(page) {
      await checkedSession();
      const data = await invokeAccount({ action: "directory", page });
      return data.profiles;
    },
    async manageMember(userId, action) {
      await checkedSession();
      const data = await invokeAccount({ action, user_id: userId });
      return action === "copy" || action === "reset" ? { url: accessUrl(data) } : data;
    },
    async invite(body, password = "") {
      await requireAdmin();
      if (password && (password.length < 8 || new TextEncoder().encode(password).byteLength > 72)) {
        throw problem("Use uma senha inicial com pelo menos 8 caracteres e até 72 bytes.", 400);
      }
      if (body.delivery !== "link") return invokeAccount(body);
      const data = await invokeAccount({
        ...body, managed_link: true, initial_password: password || null
      });
      if (data?.token) return { user_id: data.user_id, display_name: body.display_name, url: accessUrl(data) };
      if (!inviteLink.validToken(data?.token_hash)) throw problem("Não foi possível gerar um link de convite válido.", 502);
      const link = new URL(api.redirectUrl());
      const params = password
        ? { convite_senha: await inviteLink.protect(data.token_hash, password) }
        : { convite_convalor: data.token_hash };
      link.hash = new URLSearchParams(params).toString();
      return { display_name: data.display_name, url: link.href };
    },
    async saveOwnPhoto(file, expectedUpdatedAt) {
      const { user } = await checkedSession();
      const profile = api.session.profile;
      const conflict = () => problem("Seu cadastro mudou. Atualize os dados e tente novamente.", 409, "40001");
      if (!expectedUpdatedAt || profile.updated_at !== expectedUpdatedAt) throw conflict();
      const previous = profile.photo_path;
      const path = file === null ? null : await api.uploadPhoto(user.id, file);
      let updatedAt;
      try {
        const current = await checkedSession();
        if (current.user.id !== user.id) throw problem("Sua sessão mudou. Entre novamente.", 401);
        updatedAt = await rest("rpc/save_own_profile_photo", current.access_token, {
          method: "POST", body: { p_photo_path: path, p_expected_updated_at: expectedUpdatedAt }
        });
        if (!updatedAt) throw conflict();
      } catch (error) {
        // A resposta pode se perder depois da gravação. Nunca remova a foto em uso.
        if (path && api.session?.user.id === user.id) {
          try {
            const [saved] = await api.request("profiles?select=photo_path&id=eq." + encodeURIComponent(user.id));
            if (saved && saved.photo_path !== path) await api.removePhoto(path);
          } catch { /* Preserve o arquivo se o estado do perfil for incerto. */ }
        }
        throw error;
      }
      const saved = { photo_path: path, updated_at: updatedAt };
      if (api.session?.user.id !== user.id) throw problem("Sua sessão mudou. Entre novamente.", 401);
      Object.assign(api.session.profile, saved);
      let cleanupFailed = false;
      if (previous && previous !== path) {
        try { await api.removePhoto(previous); }
        catch { cleanupFailed = true; }
      }
      return { ...saved, cleanupFailed };
    },
    async uploadPhoto(profileId, file) {
      await requirePhotoAccess(profileId);
      const extension = Object.hasOwn(PHOTO_TYPES, file?.type) && PHOTO_TYPES[file.type];
      if (!extension || !Number.isInteger(file.size) || file.size < 1 || file.size > PHOTO_LIMIT) {
        throw problem("Selecione uma foto JPEG, PNG ou WebP de até 3 MB.", 400);
      }
      const path = profileId + "/" + window.crypto.randomUUID() + "." + extension;
      const { error } = await client.storage.from(BUCKET).upload(path, file, {
        contentType: file.type, cacheControl: "300", upsert: false
      });
      if (error) throw problem("Não foi possível enviar a foto.", Number(error.statusCode));
      return path;
    },
    async removePhoto(path) {
      if (!path) return;
      await requirePhotoAccess(path.split("/")[0]);
      const { data, error } = await client.storage.from(BUCKET).remove([path]);
      if (error || !data?.length) throw problem("Não foi possível remover a foto.", Number(error?.statusCode || 404));
    },
    async signedPhoto(path) {
      if (!path) return null;
      await checkedSession();
      const { data, error } = await client.storage.from(BUCKET).createSignedUrl(path, 300);
      if (Number(error?.statusCode) === 404) return null;
      if (error) throw problem("Não foi possível carregar a foto.", Number(error.statusCode));
      const url = new URL(data.signedUrl);
      return url.origin === config.origin ? url.href : null;
    },
    subscribe(callback) {
      if (!client || !api.session || api.recoveryPending) return () => {};
      let listening = true;
      const notify = () => {
        if (listening) callback();
      };
      const channel = client.channel("convalor-lunch-" + ++channelNumber, {
        config: { postgres_changes_options: { wait: true } }
      }).on("postgres_changes", { event: "*", schema: "public", table: "lunch_schedules" }, notify)
        .subscribe(status => {
          if (status === "SUBSCRIBED") notify();
        });
      const unsubscribe = () => {
        if (!listening) return;
        listening = false;
        unsubscribeFunctions.delete(unsubscribe);
        void client.removeChannel(channel).catch(() => {});
      };
      unsubscribeFunctions.add(unsubscribe);
      return unsubscribe;
    }
  };

  CV.TeamApi = api;
})(window.CV);
