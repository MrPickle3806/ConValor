import type { SupabaseClient } from "npm:@supabase/supabase-js@2.108.2";

type Input = Record<string, unknown>;
type Respond = (body: object, status: number) => Response;

const initialPassword = "Mudar@123";
const profileFields = "id,display_name,role,birthday_month,birthday_day,photo_path,active,updated_at,password_reset_pending";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const linkToken = /^[0-9a-f]{64}$/;
const accountActions = new Set(["status", "copy", "reset", "archive"]);
const databaseStatus: Record<string, number> = { "22023": 400, "42501": 403, "P0002": 404, "40001": 409 };

export function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 8 && new TextEncoder().encode(value).byteLength <= 72;
}

function databaseProblem(error: { code?: string; message?: string }, respond: Respond) {
  const status = databaseStatus[error.code || ""];
  return respond({
    error: status ? error.message : "Não foi possível concluir esta ação. Tente novamente."
  }, status || 503);
}

// The Auth row anchors the archived profile and all of its operational history.
// Only use this after the database has confirmed the archive for this exact ID.
export async function releaseArchivedEmail(service: SupabaseClient, archivedId: string) {
  try {
    const { error } = await service.auth.admin.deleteUser(archivedId, true);
    return !error || error.code === "user_not_found";
  } catch {
    // Auth may be unavailable after the archive committed. Retry on a future invite.
    return false;
  }
}

export async function manageAccess(service: SupabaseClient, actor: string, user: string,
  action: string, password: string | null, respond: Respond) {
  const { data, error } = await service.rpc("manage_member_access", {
    p_actor_id: actor, p_user_id: user, p_action: action, p_initial_password: password
  });
  if (error) return databaseProblem(error, respond);
  if (action === "archive" && data?.archived === true) {
    return respond({ archived: true, email_released: await releaseArchivedEmail(service, user) }, 200);
  }
  if (action === "copy") return respond({ ...data, user_id: user }, 200);
  return respond(data, 200);
}

export async function accountAction(service: SupabaseClient, actor: string, input: Input, respond: Respond) {
  const action = typeof input.action === "string" ? input.action : "";
  if (action === "directory") {
    const page = input.page;
    if (typeof page !== "number" || !Number.isInteger(page) || page < 0 || page > 20000) {
      return respond({ error: "Informe uma página válida." }, 400);
    }
    const { data: profile, error: profileError } = await service.from("profiles").select("role,active").eq("id", actor).single();
    if (profileError || !profile?.active || !["admin", "manager"].includes(profile.role)) {
      return respond({ error: "Seu perfil não tem acesso aos cadastros." }, 403);
    }
    let rows = service.from("profiles").select(profileFields).is("archived_at", null);
    if (profile.role === "manager") rows = rows.or("active.eq.true,role.in.(member,viewer)");
    const { data, error } = await rows.order("display_name").order("id").range(page * 50, page * 50 + 50);
    return error ? databaseProblem(error, respond) : respond({ profiles: data }, 200);
  }
  const target = input.user_id;
  if (!accountActions.has(action) || typeof target !== "string" || !uuid.test(target)) {
    return respond({ error: "Confira o cadastro e a ação solicitada." }, 400);
  }
  return manageAccess(service, actor, target, action, action === "reset" ? initialPassword : null, respond);
}

export async function completeAccess(service: SupabaseClient, input: Input, respond: Respond) {
  const { token, password, initial_password: initial } = input;
  if (typeof token !== "string" || !linkToken.test(token)) {
    return respond({ error: "Abra um link de acesso válido." }, 400);
  }
  if (!validPassword(password) || password === initialPassword || password === initial) {
    return respond({ error: "Escolha uma senha pessoal diferente da inicial, com pelo menos 8 caracteres e até 72 bytes." }, 400);
  }
  if (initial !== null && initial !== undefined && !validPassword(initial)) {
    return respond({ error: "Confira a senha inicial." }, 400);
  }

  const attempt = { p_token: token, p_attempt_id: crypto.randomUUID() };
  const { data: claim, error: claimError } = await service.rpc("use_member_access_link", {
    ...attempt, p_action: "claim", p_initial_password: initial ?? null
  });
  if (claimError) return databaseProblem(claimError, respond);
  const { data, error } = await service.auth.admin.updateUserById(claim.user_id, { password, email_confirm: true });
  if (error || data?.user?.id !== claim.user_id) {
    await service.rpc("use_member_access_link", { ...attempt, p_action: "release" });
    return respond({
      error: error?.code === "weak_password" ? "Escolha uma senha que atenda aos requisitos do projeto."
        : "O Supabase não confirmou a alteração. Tente novamente."
    }, error?.code === "weak_password" ? 422 : 502);
  }

  const { data: access, error: finishError } = await service.rpc("use_member_access_link", {
    ...attempt, p_action: "complete"
  });
  return finishError ? databaseProblem(finishError, respond) : respond({ email: access.email }, 200);
}
