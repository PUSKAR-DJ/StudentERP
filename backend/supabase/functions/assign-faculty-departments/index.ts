// supabase/functions/assign-faculty-departments/index.ts
//
// Admin-only. Call this AFTER create-account has created a profile
// with role='faculty'. This creates the `faculty` row (employee_id)
// and one or more `faculty_departments` rows.
//
// Body:
// {
//   "user_id": "<uuid from create-account's response>",
//   "employee_id": "FAC001",
//   "department_ids": [1, 3]   // faculty can be assigned to more than one
// }

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    // --- Identify caller ---
    const authHeader = req.headers.get("Authorization") || "";
    const callerToken = authHeader.replace("Bearer ", "").trim();
    if (!callerToken) return jsonResponse({ error: "Missing Authorization header" }, 401);

    const callerClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${callerToken}` } },
    });
    const { data: callerData, error: callerErr } = await callerClient.auth.getUser();
    if (callerErr || !callerData?.user) {
      return jsonResponse({ error: "Invalid or expired session" }, 401);
    }
    const callerId = callerData.user.id;

    const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // --- Confirm caller is admin ---
    const { data: callerRoles, error: roleCheckErr } = await adminClient
      .from("user_roles")
      .select("roles(name)")
      .eq("user_id", callerId);
    if (roleCheckErr) return jsonResponse({ error: "Failed to verify caller role" }, 500);
    const isAdmin = (callerRoles || []).some((r) => r.roles?.name === "admin");
    if (!isAdmin) return jsonResponse({ error: "Forbidden: admin role required" }, 403);

    // --- Validate body ---
    const body = await req.json();
    const { user_id, employee_id, department_ids } = body;

    if (!user_id || !employee_id || !Array.isArray(department_ids) || department_ids.length === 0) {
      return jsonResponse(
        { error: "user_id, employee_id, and a non-empty department_ids array are required" },
        400
      );
    }

    // --- Confirm this user actually holds the faculty role ---
    const { data: targetRoles, error: targetRoleErr } = await adminClient
      .from("user_roles")
      .select("roles(name)")
      .eq("user_id", user_id);
    if (targetRoleErr) return jsonResponse({ error: "Failed to verify target user's role" }, 500);
    const isFaculty = (targetRoles || []).some((r) => r.roles?.name === "faculty");
    if (!isFaculty) {
      return jsonResponse({ error: "Target user does not hold the faculty role" }, 400);
    }

    // --- Create faculty row (idempotent: ignore if it already exists) ---
    const { error: facultyErr } = await adminClient
      .from("faculty")
      .upsert({ id: user_id, employee_id }, { onConflict: "id" });

    if (facultyErr) {
      return jsonResponse({ error: `Failed to create faculty row: ${facultyErr.message}` }, 400);
    }

    // --- Insert department assignments (skip duplicates, don't error on them) ---
    const rows = department_ids.map((deptId) => ({
      faculty_id: user_id,
      department_id: deptId,
    }));

    const { error: fdErr } = await adminClient
      .from("faculty_departments")
      .upsert(rows, { onConflict: "faculty_id,department_id", ignoreDuplicates: true });

    if (fdErr) {
      // Roll back the faculty row only if this is a first-time assignment gone wrong.
      // Not deleting faculty row automatically here since it may have pre-existing
      // valid department assignments from a prior successful call.
      return jsonResponse(
        { error: `Faculty row created, but department assignment failed: ${fdErr.message}` },
        400
      );
    }

    return jsonResponse({
      success: true,
      user_id,
      employee_id,
      department_ids,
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