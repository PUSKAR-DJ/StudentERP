-- ============================================================
-- StudentERP — Fix: enable RLS on tables missed in the first
-- RLS migration (departments, roles, sessions, user_roles)
-- ============================================================

-- ------------------------------------------------------------
-- roles — static reference data. Everyone logged in can read it
-- (needed to resolve role names in the UI); nobody writes to it
-- via the client — it's seeded once via migration only.
-- ------------------------------------------------------------
alter table public.roles enable row level security;

create policy roles_select_authenticated on public.roles
    for select using (auth.role() = 'authenticated');

-- No insert/update/delete policy for authenticated — client writes
-- are blocked; only migrations (running as table owner) can modify.

-- ------------------------------------------------------------
-- departments — everyone logged in needs to read (students see
-- their own dept name, faculty/head/admin need the list).
-- Only admin can create/modify/delete departments.
-- ------------------------------------------------------------
alter table public.departments enable row level security;

create policy departments_select_authenticated on public.departments
    for select using (auth.role() = 'authenticated');

create policy departments_write_admin_only on public.departments
    for insert with check (public.has_role('admin'));

create policy departments_update_admin_only on public.departments
    for update using (public.has_role('admin'))
    with check (public.has_role('admin'));

create policy departments_delete_admin_only on public.departments
    for delete using (public.has_role('admin'));

-- ------------------------------------------------------------
-- sessions — everyone logged in needs to read (to filter
-- syllabus/attendance/results/fees by session). Only admin
-- creates/modifies sessions.
-- ------------------------------------------------------------
alter table public.sessions enable row level security;

create policy sessions_select_authenticated on public.sessions
    for select using (auth.role() = 'authenticated');

create policy sessions_write_admin_only on public.sessions
    for insert with check (public.has_role('admin'));

create policy sessions_update_admin_only on public.sessions
    for update using (public.has_role('admin'))
    with check (public.has_role('admin'));

create policy sessions_delete_admin_only on public.sessions
    for delete using (public.has_role('admin'));

-- ------------------------------------------------------------
-- user_roles — the most sensitive of the four. This table
-- determines every permission in the system, so it gets the
-- tightest policy: a user can see only their own role
-- assignment; admin/head can see everyone's; only admin writes.
-- ------------------------------------------------------------
alter table public.user_roles enable row level security;

create policy user_roles_select_self on public.user_roles
    for select using (user_id = auth.uid());

create policy user_roles_select_admin_head on public.user_roles
    for select using (public.has_role('admin') or public.has_role('head'));

create policy user_roles_write_admin_only on public.user_roles
    for insert with check (public.has_role('admin'));

create policy user_roles_update_admin_only on public.user_roles
    for update using (public.has_role('admin'))
    with check (public.has_role('admin'));

create policy user_roles_delete_admin_only on public.user_roles
    for delete using (public.has_role('admin'));