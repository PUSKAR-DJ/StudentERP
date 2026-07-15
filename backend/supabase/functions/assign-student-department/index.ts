// supabase/functions/assign-student-department/index.ts
//
// Admin-only. Call this AFTER create-account has created a profile
// with role='student'. This creates the `students` row (admission
// session) and the first `student_sessions` row (single department
// per session, per your design — no many-to-many here).
//
// Body:
// {
//   "user_id": "<uuid from create-account's response>",
//   "admission_session_id": 1,
//   "department_id": 2,
//   "roll_no": "CSE2026001"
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
    const { user_id, admission_session_id, department_id, roll_no, course_id } = body;

    if (!user_id || !admission_session_id || !department_id || !roll_no || !course_id) {
      return jsonResponse(
        { error: "user_id, admission_session_id, department_id, roll_no, and course_id are required" },
        400
      );
    }

    // Input Validation & Sanitization
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(user_id)) {
      return jsonResponse({ error: "Invalid user_id format (must be UUID)" }, 400);
    }

    const cleanRollNo = String(roll_no).trim().replace(/[<>'"&]/g, ""); // strip HTML chars
    const rollNoRegex = /^[A-Z0-9-]{3,30}$/i; // Allow alphanumeric and dash
    if (!rollNoRegex.test(cleanRollNo)) {
      return jsonResponse({ error: "Invalid roll number format (alphanumeric and dashes only, 3-30 chars)" }, 400);
    }

    // --- Confirm this user actually holds the student role ---
    const { data: targetRoles, error: targetRoleErr } = await adminClient
      .from("user_roles")
      .select("roles(name)")
      .eq("user_id", user_id);
    if (targetRoleErr) return jsonResponse({ error: "Failed to verify target user's role" }, 500);
    const isStudent = (targetRoles || []).some((r) => r.roles?.name === "student");
    if (!isStudent) {
      return jsonResponse({ error: "Target user does not hold the student role" }, 400);
    }

    // --- Create students row (idempotent) with course_id ---
    const { error: studentErr } = await adminClient
      .from("students")
      .upsert({ id: user_id, admission_session_id, course_id }, { onConflict: "id" });

    if (studentErr) {
      return jsonResponse({ error: `Failed to create students row: ${studentErr.message}` }, 400);
    }

    // --- Insert the student_sessions row for this session ---
    const { error: ssErr } = await adminClient.from("student_sessions").insert({
      student_id: user_id,
      session_id: admission_session_id,
      department_id,
      roll_no: cleanRollNo,
      enrollment_status: "active",
    });

    if (ssErr) {
      // Only roll back the students row if this was a brand-new student
      // (no prior sessions) — check before deleting, so we don't wipe
      // a returning/repeating student's existing record on a later call.
      const { count } = await adminClient
        .from("student_sessions")
        .select("id", { count: "exact", head: true })
        .eq("student_id", user_id);

      if (!count || count === 0) {
        await adminClient.from("students").delete().eq("id", user_id);
      }

      return jsonResponse(
        { error: `student_sessions insert failed, rolled back if first attempt: ${ssErr.message}` },
        400
      );
    }

    return jsonResponse({
      success: true,
      user_id,
      admission_session_id,
      department_id,
      roll_no,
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