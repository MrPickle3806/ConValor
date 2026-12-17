import assert from "node:assert/strict";
import { createClient } from "npm:@supabase/supabase-js@2.108.2";
import { manageAccess } from "../../functions/invite-member/account-access.ts";

const actor = "ed000000-0000-0000-0000-000000000001";
const target = "ed000000-0000-0000-0000-000000000002";
const respond = (body: object, status: number) => Response.json(body, { status });

for (const scenario of ["denied", "success", "unavailable"]) {
  Deno.test("archive: " + scenario, async () => {
    const requests: { url: string; method?: string; body: unknown }[] = [];
    const client = createClient("https://project.invalid", "local-test-key", {
      auth: { autoRefreshToken: false, persistSession: false },
      global: {
        fetch: async (url, init) => {
          requests.push({ url: String(url), method: init?.method, body: JSON.parse(String(init?.body)) });
          if (requests.length === 1) {
            return scenario === "denied"
              ? Response.json({ code: "42501", message: "Sem permissão." }, { status: 403 })
              : Response.json({ archived: true });
          }
          return scenario === "unavailable"
            ? Response.json({ message: "Serviço indisponível." }, { status: 400 })
            : Response.json({});
        },
      },
    });
    const result = await manageAccess(client, actor, target, "archive", null, respond);
    assert.equal(requests[0].url, "https://project.invalid/rest/v1/rpc/manage_member_access");
    assert.deepEqual(requests[0].body, {
      p_actor_id: actor, p_user_id: target, p_action: "archive", p_initial_password: null,
    });
    if (scenario === "denied") {
      assert.equal(result.status, 403);
      assert.equal(requests.length, 1);
      return;
    }
    assert.deepEqual(requests.slice(1), [{
      url: "https://project.invalid/auth/v1/admin/users/" + target,
      method: "DELETE",
      body: { should_soft_delete: true },
    }]);
    assert.deepEqual(await result.json(), { archived: true, email_released: scenario === "success" });
  });
}
