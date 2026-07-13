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