import { createClient } from "npm:@supabase/supabase-js@2.108.2";
import { accountAction, completeAccess, manageAccess, releaseArchivedEmail, validPassword } from "./account-access.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: object, status: number) {
  return Response.json(body, { status, headers: { ...corsHeaders, "Cache-Control": "no-store" } });
}

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const buffer = new Uint8Array(4096);
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, length)));
      if (length + value.byteLength > buffer.byteLength) {
        await reader.cancel();
        return null;
      }
      buffer.set(value, length);
      length += value.byteLength;
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function readInvitation(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const body = input as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const name = typeof body.display_name === "string" ? body.display_name.trim() : "";
  const role = typeof body.role === "string" ? body.role : "";
  const delivery = body.delivery ?? "email";
  const managedLink = body.managed_link === true && delivery === "link";
  const initialPassword = managedLink ? body.initial_password ?? null : null;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || !name || name.length > 100 || !["admin", "manager", "member", "viewer"].includes(role)
    || (delivery !== "email" && delivery !== "link")
    || (initialPassword !== null && !validPassword(initialPassword))) {
    return null;
  }

  const month = body.birthday_month ?? null;
  const day = body.birthday_day ?? null;
  const monthLengths = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (!(month === null && day === null)) {
    if (typeof month !== "number" || !Number.isInteger(month) || month < 1 || month > 12
      || typeof day !== "number" || !Number.isInteger(day) || day < 1 || day > monthLengths[month - 1]) {
      return null;
    }
  }
  return { email, name, role, month, day, delivery, managedLink, initialPassword };
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Método inválido." }, 405);

  const input = await readBody(request);
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return json({ error: "Confira os dados enviados." }, 400);
  }
  const projectUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!projectUrl || !serviceKey) return json({ error: "Convites indisponíveis neste ambiente." }, 503);

  const service = createClient(projectUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  if (input.action === "complete") return completeAccess(service, input, json);
  const token = request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return json({ error: "Entre para continuar." }, 401);
  const { data: identity, error: identityError } = await service.auth.getUser(token);
  if (identityError || !identity.user) return json({ error: "Sua sessão é inválida ou expirou." }, 401);
  if (input.action) return accountAction(service, identity.user.id, input, json);

  const invitation = readInvitation(input);
  if (!invitation) return json({ error: "Confira o cadastro e a senha inicial, que deve ter de 8 caracteres a 72 bytes." }, 400);

  const target = { p_admin_id: identity.user.id, p_email: invitation.email };
  const reserve = () => service.rpc("reserve_member_invite", {
    ...target,
    p_display_name: invitation.name,
    p_role: invitation.role,
    p_birthday_month: invitation.month,
    p_birthday_day: invitation.day,
  });
  let attempt = await reserve();
  if (attempt.error?.code === "23505") {
    // Earlier versions only archived the profile. Resolve the old ID on the
    // server, even when the administrator has confirmed reuse of the address.
    const { data: archivedId, error } = await service.rpc("find_archived_member_for_invite", target);
    if (error?.code === "42501") return json({ error: "Apenas administradores podem convidar pessoas." }, 403);
    if (error) return json({ error: "Não foi possível verificar o cadastro anterior." }, 503);
    if (archivedId) {
      if (input.reuse_archived_email !== true) {
        return json({ code: "archived_email", error: "Este e-mail pertence a um cadastro excluído." }, 409);
      }
      if (!await releaseArchivedEmail(service, archivedId)) {
        return json({ error: "O login anterior ainda não foi encerrado. Tente novamente em instantes." }, 409);
      }
      attempt = await reserve();
    }
  }
  const { data: reservation, error: reservationError } = attempt;
  const byLink = invitation.delivery === "link";
  let pendingId: string | undefined;
  if (reservationError?.code === "42501") return json({ error: "Apenas administradores podem convidar pessoas." }, 403);
  if (reservationError?.code === "23505") {
    if (input.reuse_archived_email === true) {
      return json({ error: "O cadastro mudou. Atualize a lista e confira se já existe um novo convite." }, 409);
    }
    if (byLink) {
      const { data: pending, error } = await service.rpc("find_pending_member_invite", target);
      if (error?.code === "42501") return json({ error: "Apenas administradores podem convidar pessoas." }, 403);
      if (error) return json({ error: "Não foi possível consultar o convite." }, 503);
      if (pending && pending.role !== invitation.role) {
        return json({ error: "Escolha o perfil de acesso que já está no cadastro para renovar este convite." }, 409);
      }
      pendingId = pending?.id;
    }
    if (!pendingId) return json({ error: "Já existe uma conta ou um convite para este e-mail." }, 409);
  } else if (reservationError || !reservation) return json({ error: "Não foi possível reservar o convite." }, 503);

  if (pendingId && invitation.managedLink) {
    return manageAccess(service, identity.user.id, pendingId, "copy", invitation.initialPassword, json);
  }

  const redirectTo = Deno.env.get("CONVALOR_REDIRECT_URL") || undefined;
  const options = {
    redirectTo,
    data: reservation ? { convalor_invite_token: reservation } : undefined,
  };
  const { data: result, error: inviteError } = byLink
    ? await service.auth.admin.generateLink({ type: "invite", email: invitation.email, options })
    : await service.auth.admin.inviteUserByEmail(invitation.email, options);
  if (inviteError || !result?.user) {
    if (reservation && inviteError?.status && inviteError.status >= 400 && inviteError.status < 500) {
      await service.rpc("release_member_invite", { p_token: reservation });
    }
    if (inviteError?.code === "email_exists" || inviteError?.code === "user_already_exists") {
      return json({ error: "Já existe uma conta ou um convite para este e-mail." }, 409);
    }
    if (inviteError?.status === 429) return json({
      error: byLink ? "Muitas solicitações de convite. Aguarde e tente novamente."
        : "Limite de e-mails atingido. Use Gerar link de convite ou tente mais tarde.",
    }, 429);
    return json({ error: byLink ? "Não foi possível gerar o link. Tente novamente."
      : "O serviço de e-mail não confirmou o convite. Confira o cadastro antes de reenviar." }, 502);
  }

  if (byLink) {
    const action = "properties" in result ? result.properties : null;
    const token = action && typeof action === "object" && "hashed_token" in action ? action.hashed_token : null;
    if (typeof token !== "string" || !token) return json({ error: "O Supabase não retornou um link válido." }, 502);
    if (pendingId) {
      const { data: pending, error } = await service.rpc("find_pending_member_invite", target);
      if (error || pending?.id !== pendingId || result.user.id !== pendingId || pending.role !== invitation.role) {
        return json({ error: "O cadastro mudou. Confira os dados antes de gerar outro link." }, 409);
      }
    } else if (result.user.user_metadata?.convalor_invite_token !== reservation) {
      await service.rpc("release_member_invite", { p_token: reservation });
      return json({ error: "O cadastro mudou. Confira os dados antes de gerar outro link." }, 409);
    }
    const { data: profile, error } = await service.from("profiles").select("display_name,active")
      .eq("id", result.user.id).single();
    if (error || !profile?.active) return json({ error: "Não foi possível confirmar o cadastro do convite." }, 502);
    if (invitation.managedLink) {
      return manageAccess(service, identity.user.id, result.user.id, "copy", invitation.initialPassword, json);
    }
    return json({ display_name: profile.display_name, token_hash: token }, 201);
  }

  const { data: profile, error: profileError } = await service.from("profiles").select().eq("id", result.user.id).single();
  if (profileError || !profile) return json({ error: "O convite foi criado. Atualize a lista para consultar o perfil." }, 502);
  return json(profile, 201);
});
