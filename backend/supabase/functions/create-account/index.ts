// supabase/functions/create-account/index.js
//
// Admin-only account creation.
// - Verifies the CALLER holds the 'admin' role (checked server-side,
//   never trusted from the client).
// - Creates the auth user, profile, and role assignment.
// - If any step after auth-user-creation fails, deletes the auth
//   user again so you never end up with an orphaned account.
//
// Deploy with:
//   supabase functions deploy create-account
//
// Call from the RN app with the CALLER'S session access token in the
// Authorization header — never the service_role key from the client.

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");

const VALID_ROLES = ["student", "faculty", "head", "admin", "exam_cell", "accounts"];

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    // ------------------------------------------------------------
    // 1. Identify the caller from their access token (not trusted
    //    input — read from the Authorization header they sent).
    // ------------------------------------------------------------
    const authHeader = req.headers.get("Authorization") || "";
    const callerToken = authHeader.replace("Bearer ", "").trim();

    if (!callerToken) {
      return jsonResponse({ error: "Missing Authorization header" }, 401);
    }

    // Client scoped to the caller's own token — just to resolve who they are.
    const callerClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${callerToken}` } },
    });

    const { data: callerData, error: callerErr } = await callerClient.auth.getUser();
    if (callerErr || !callerData?.user) {
      return jsonResponse({ error: "Invalid or expired session" }, 401);
    }
    const callerId = callerData.user.id;

    // ------------------------------------------------------------
    // 2. Service-role client — bypasses RLS, used ONLY server-side,
    //    never sent to or usable by the client.
    // ------------------------------------------------------------
    const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // ------------------------------------------------------------
    // 3. Confirm the CALLER actually holds the admin role.
    //    This is the check that makes this function safe to expose.
    // ------------------------------------------------------------
    const { data: callerRoles, error: roleCheckErr } = await adminClient
      .from("user_roles")
      .select("role_id, roles(name)")
      .eq("user_id", callerId);

    if (roleCheckErr) {
      return jsonResponse({ error: "Failed to verify caller role" }, 500);
    }

    const isAdmin = (callerRoles || []).some((r) => r.roles?.name === "admin");
    if (!isAdmin) {
      return jsonResponse({ error: "Forbidden: admin role required" }, 403);
    }

    // ------------------------------------------------------------
    // 4. Validate the request body.
    // ------------------------------------------------------------
    const body = await req.json();
    const { email, password, org_user_id, full_name, phone, role } = body;

    if (!email || !password || !org_user_id || !full_name || !role) {
      return jsonResponse(
        { error: "email, password, org_user_id, full_name, and role are required" },
        400
      );
    }

    if (!VALID_ROLES.includes(role)) {
      return jsonResponse(
        { error: `role must be one of: ${VALID_ROLES.join(", ")}` },
        400
      );
    }

    // ------------------------------------------------------------
    // 5. Create the auth user.
    // ------------------------------------------------------------
    const { data: createdUser, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // skip email verification since admin-provisioned
    });

    if (createErr || !createdUser?.user) {
      return jsonResponse({ error: createErr?.message || "Failed to create auth user" }, 400);
    }

    const newUserId = createdUser.user.id;

    // ------------------------------------------------------------
    // 6. Insert profile row. On failure, roll back the auth user.
    // ------------------------------------------------------------
    const { error: profileErr } = await adminClient.from("profiles").insert({
      id: newUserId,
      org_user_id,
      full_name,
      phone: phone || null,
      must_reset_password: true,
      is_active: true,
    });

    if (profileErr) {
      await adminClient.auth.admin.deleteUser(newUserId);
      return jsonResponse({ error: `Profile creation failed, rolled back: ${profileErr.message}` }, 400);
    }

    // ------------------------------------------------------------
    // 7. Look up role_id, insert user_roles. On failure, roll back
    //    both the profile and the auth user.
    // ------------------------------------------------------------
    const { data: roleRow, error: roleLookupErr } = await adminClient
      .from("roles")
      .select("id")
      .eq("name", role)
      .single();

    if (roleLookupErr || !roleRow) {
      await adminClient.from("profiles").delete().eq("id", newUserId);
      await adminClient.auth.admin.deleteUser(newUserId);
      return jsonResponse({ error: "Role lookup failed, rolled back" }, 400);
    }

    const { error: userRoleErr } = await adminClient.from("user_roles").insert({
      user_id: newUserId,
      role_id: roleRow.id,
    });

    if (userRoleErr) {
      await adminClient.from("profiles").delete().eq("id", newUserId);
      await adminClient.auth.admin.deleteUser(newUserId);
      return jsonResponse({ error: `Role assignment failed, rolled back: ${userRoleErr.message}` }, 400);
    }

    // ------------------------------------------------------------
    // 8. If role is 'student' or 'faculty', the caller should also
    //    supply department/session data — that's a second call
    //    (create-student-session / assign-faculty-department) kept
    //    separate on purpose, since this function's only job is
    //    identity + role, not academic assignment.
    // ------------------------------------------------------------

    return jsonResponse({
      success: true,
      user_id: newUserId,
      org_user_id,
      role,
    });
  } catch (err) {
    return jsonResponse({ error: err.message || "Unexpected error" }, 500);
  }
});

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}