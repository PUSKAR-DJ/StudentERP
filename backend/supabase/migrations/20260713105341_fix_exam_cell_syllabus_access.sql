-- ============================================================
-- StudentERP — Fix: exam_cell was never granted select access
-- to syllabus, so the Result Entry screen showed zero subjects
-- (RLS silently filters, no error) even with correct seed data.
-- ============================================================

create policy syllabus_select_exam_cell on public.syllabus
    for select using (public.has_role('exam_cell'));

-- Same gap on student_sessions: exam_cell needs to see which students
-- exist in a department/session to know who to enter results for.
create policy ss_select_exam_cell on public.student_sessions
    for select using (public.has_role('exam_cell'));

-- Same gap on profiles: exam_cell needs student names to display
-- alongside marks entry, same as admin/head already had.
create policy profiles_select_exam_cell on public.profiles
    for select using (public.has_role('exam_cell'));

-- ------------------------------------------------------------
-- Same pattern, same gap, for the `accounts` role — caught
-- preemptively this time instead of via a broken Fees screen.
-- Accounts needs to list students per department/session and see
-- their names, exactly like exam_cell needed for Results.
-- ------------------------------------------------------------
create policy ss_select_accounts on public.student_sessions
    for select using (public.has_role('accounts'));

create policy profiles_select_accounts on public.profiles
    for select using (public.has_role('accounts'));