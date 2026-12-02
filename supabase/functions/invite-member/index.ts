import { createClient } from "npm:@supabase/supabase-js@2.108.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: object, status: number) {
  return Response.json(body, { status, headers: { ...corsHeaders, "Cache-Control": "no-store" } });
}

function readInvitation(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const body = input as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const name = typeof body.display_name === "string" ? body.display_name.trim() : "";
  const role = typeof body.role === "string" ? body.role : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || !name || name.length > 100 || !["admin", "manager", "member", "viewer"].includes(role)) {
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
  return { email, name, role, month, day };
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Método inválido." }, 405);

  const token = request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return json({ error: "Entre para continuar." }, 401);
  const projectUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!projectUrl || !serviceKey) return json({ error: "Convites indisponíveis neste ambiente." }, 503);

  const service = createClient(projectUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: identity, error: identityError } = await service.auth.getUser(token);
  if (identityError || !identity.user) return json({ error: "Sua sessão é inválida ou expirou." }, 401);

  const invitation = readInvitation(await request.json().catch(() => null));
  if (!invitation) return json({ error: "Confira o nome, o e-mail, o nível de acesso e o aniversário." }, 400);

  const { data: reservation, error: reservationError } = await service.rpc("reserve_member_invite", {
    p_admin_id: identity.user.id,
    p_email: invitation.email,
    p_display_name: invitation.name,
    p_role: invitation.role,
    p_birthday_month: invitation.month,
    p_birthday_day: invitation.day,
  });
  if (reservationError?.code === "42501") return json({ error: "Apenas administradores podem convidar pessoas." }, 403);
  if (reservationError?.code === "23505") return json({ error: "Já existe uma conta ou um convite para este e-mail." }, 409);
  if (reservationError || !reservation) return json({ error: "Não foi possível reservar o convite." }, 503);

  const redirectTo = Deno.env.get("CONVALOR_REDIRECT_URL") || undefined;
  const { data: result, error: inviteError } = await service.auth.admin.inviteUserByEmail(invitation.email, {
    redirectTo,
    data: { convalor_invite_token: reservation },
  });
  if (inviteError || !result?.user) {
    if (inviteError?.status && inviteError.status >= 400 && inviteError.status < 500) {
      await service.rpc("release_member_invite", { p_token: reservation });
    }
    if (inviteError?.code === "email_exists" || inviteError?.code === "user_already_exists") {
      return json({ error: "Já existe uma conta ou um convite para este e-mail." }, 409);
    }
    if (inviteError?.status === 429) return json({ error: "Limite de convites atingido. Tente novamente mais tarde." }, 429);
    return json({ error: "O serviço de e-mail não confirmou o convite. Confira o cadastro antes de reenviar." }, 502);
  }

  const { data: profile, error: profileError } = await service.from("profiles").select().eq("id", result.user.id).single();
  if (profileError || !profile) return json({ error: "O convite foi criado. Atualize a lista para consultar o perfil." }, 502);
  return json(profile, 201);
});
