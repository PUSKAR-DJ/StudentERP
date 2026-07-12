-- ============================================================
-- StudentERP — Row Level Security Policies (Postgres / Supabase)
-- Run after studenterp_schema.sql
-- ============================================================
-- Assumes: auth.uid() = the logged-in profile's id (Supabase Auth).
-- ============================================================

-- ------------------------------------------------------------
-- Helper functions (security definer so they can read roles/
-- assignment tables regardless of the calling user's own RLS)
-- ------------------------------------------------------------
create or replace function public.has_role(_role text)
returns boolean
language sql stable security definer
as $$
    select exists (
        select 1
        from public.user_roles ur
        join public.roles r on r.id = ur.role_id
        where ur.user_id = auth.uid() and r.name = _role
    );
$$;

create or replace function public.is_faculty_of_department(_dept_id integer)
returns boolean
language sql stable security definer
as $$
    select exists (
        select 1 from public.faculty_departments fd
        where fd.faculty_id = auth.uid() and fd.department_id = _dept_id
    );
$$;

-- True if the given student currently sits in a department the
-- calling faculty user is assigned to (any session).
create or replace function public.student_in_callers_department(_student_id uuid)
returns boolean
language sql stable security definer
as $$
    select exists (
        select 1
        from public.student_sessions ss
        join public.faculty_departments fd on fd.department_id = ss.department_id
        where ss.student_id = _student_id and fd.faculty_id = auth.uid()
    );
$$;

-- ------------------------------------------------------------
-- profiles
-- ------------------------------------------------------------
alter table public.profiles enable row level security;

create policy profiles_select_self on public.profiles
    for select using (id = auth.uid());

create policy profiles_select_admin_head on public.profiles
    for select using (public.has_role('admin') or public.has_role('head'));

create policy profiles_select_faculty_scoped on public.profiles
    for select using (
        public.has_role('faculty')
        and public.student_in_callers_department(id)
    );

-- Row-level: a user may only update their own row, or admin any row.
create policy profiles_update_self on public.profiles
    for update using (id = auth.uid())
    with check (id = auth.uid());

create policy profiles_update_admin on public.profiles
    for update using (public.has_role('admin'))
    with check (public.has_role('admin'));

-- Column-level: students/faculty can only ever write phone,
-- full_name is intentionally excluded (admin-controlled identity field).
-- Adjust the column list to whatever you decide is self-editable.
revoke update on public.profiles from authenticated;
grant update (phone, must_reset_password) on public.profiles to authenticated;

-- Only admin (via service_role / definer function) should insert new
-- profiles — no direct insert policy for authenticated users, i.e.
-- account creation must go through an admin-only server-side path.

-- ------------------------------------------------------------
-- students
-- ------------------------------------------------------------
alter table public.students enable row level security;

create policy students_select_self on public.students
    for select using (id = auth.uid());

create policy students_select_admin_head on public.students
    for select using (public.has_role('admin') or public.has_role('head'));

create policy students_select_faculty_scoped on public.students
    for select using (
        public.has_role('faculty')
        and public.student_in_callers_department(id)
    );

create policy students_write_admin_only on public.students
    for all using (public.has_role('admin'))
    with check (public.has_role('admin'));

-- ------------------------------------------------------------
-- faculty
-- ------------------------------------------------------------
alter table public.faculty enable row level security;

create policy faculty_select_self on public.faculty
    for select using (id = auth.uid());

create policy faculty_select_admin_head on public.faculty
    for select using (public.has_role('admin') or public.has_role('head'));

create policy faculty_write_admin_only on public.faculty
    for all using (public.has_role('admin'))
    with check (public.has_role('admin'));

-- ------------------------------------------------------------
-- faculty_departments
-- ------------------------------------------------------------
alter table public.faculty_departments enable row level security;

create policy fd_select_self on public.faculty_departments
    for select using (faculty_id = auth.uid());

create policy fd_select_admin_head on public.faculty_departments
    for select using (public.has_role('admin') or public.has_role('head'));

create policy fd_write_admin_only on public.faculty_departments
    for all using (public.has_role('admin'))
    with check (public.has_role('admin'));

-- ------------------------------------------------------------
-- student_sessions (department + roll_no live here; single
-- department per session, full history across sessions)
-- ------------------------------------------------------------
alter table public.student_sessions enable row level security;

create policy ss_select_self on public.student_sessions
    for select using (student_id = auth.uid());

create policy ss_select_admin_head on public.student_sessions
    for select using (public.has_role('admin') or public.has_role('head'));

create policy ss_select_faculty_scoped on public.student_sessions
    for select using (
        public.has_role('faculty')
        and public.is_faculty_of_department(department_id)
    );

create policy ss_write_admin_only on public.student_sessions
    for all using (public.has_role('admin'))
    with check (public.has_role('admin'));

-- ------------------------------------------------------------
-- syllabus
-- ------------------------------------------------------------
alter table public.syllabus enable row level security;

create policy syllabus_select_scoped on public.syllabus
    for select using (
        public.has_role('admin')
        or public.has_role('head')
        or public.is_faculty_of_department(department_id)
        or exists (
            select 1 from public.student_sessions ss
            where ss.student_id = auth.uid()
              and ss.department_id = syllabus.department_id
              and ss.session_id = syllabus.session_id
        )
    );

create policy syllabus_write_faculty_admin on public.syllabus
    for all using (
        public.has_role('admin')
        or public.is_faculty_of_department(department_id)
    )
    with check (
        public.has_role('admin')
        or public.is_faculty_of_department(department_id)
    );

-- ------------------------------------------------------------
-- routines
-- ------------------------------------------------------------
alter table public.routines enable row level security;

create policy routines_select_scoped on public.routines
    for select using (
        public.has_role('admin')
        or public.has_role('head')
        or public.is_faculty_of_department(department_id)
        or exists (
            select 1 from public.student_sessions ss
            where ss.student_id = auth.uid()
              and ss.department_id = routines.department_id
              and ss.session_id = routines.session_id
        )
    );

create policy routines_write_faculty_admin on public.routines
    for all using (
        public.has_role('admin')
        or public.is_faculty_of_department(department_id)
    )
    with check (
        public.has_role('admin')
        or public.is_faculty_of_department(department_id)
    );

-- ------------------------------------------------------------
-- attendance
-- ------------------------------------------------------------
alter table public.attendance enable row level security;

create policy attendance_select_scoped on public.attendance
    for select using (
        student_id = auth.uid()
        or public.has_role('admin')
        or public.has_role('head')
        or public.student_in_callers_department(student_id)
    );

-- Faculty mark attendance only for students in their own department;
-- admin retains write access (attendance is not results/fees).
create policy attendance_write_faculty_admin on public.attendance
    for all using (
        public.has_role('admin')
        or (public.has_role('faculty') and public.student_in_callers_department(student_id))
    )
    with check (
        public.has_role('admin')
        or (public.has_role('faculty') and public.student_in_callers_department(student_id))
    );

-- ------------------------------------------------------------
-- results — exam_cell exclusive write; admin has NO access at all
-- (per explicit decision to keep admin out of results entirely)
-- ------------------------------------------------------------
alter table public.results enable row level security;

create policy results_select_scoped on public.results
    for select using (
        student_id = auth.uid()
        or public.has_role('head')
        or public.has_role('exam_cell')
        or public.student_in_callers_department(student_id)  -- faculty, view-only
    );

create policy results_write_exam_cell_only on public.results
    for all using (public.has_role('exam_cell'))
    with check (public.has_role('exam_cell'));

-- ------------------------------------------------------------
-- fees — accounts exclusive write; admin has NO access at all
-- ------------------------------------------------------------
alter table public.fees enable row level security;

create policy fees_select_scoped on public.fees
    for select using (
        student_id = auth.uid()
        or public.has_role('head')
        or public.has_role('accounts')
    );

create policy fees_write_accounts_only on public.fees
    for all using (public.has_role('accounts'))
    with check (public.has_role('accounts'));

-- ------------------------------------------------------------
-- audit_log — no direct client writes at all. Rows are inserted
-- only by SECURITY DEFINER trigger functions (owned by a role
-- that bypasses RLS), never by authenticated users directly.
-- Only admin can read it.
-- ------------------------------------------------------------
alter table public.audit_log enable row level security;

create policy audit_log_select_admin_only on public.audit_log
    for select using (public.has_role('admin'));

-- Deliberately no insert/update/delete policy for `authenticated`.
-- Client-side inserts will be rejected; only the trigger functions
-- below (running as table owner) can write here.

-- ------------------------------------------------------------
-- Example audit trigger for results: only logs when a row that
-- is already published gets modified — matches the "pre-publish
-- edit freely, post-publish edit = audited correction" rule.
-- ------------------------------------------------------------
create or replace function public.log_result_correction()
returns trigger
language plpgsql
security definer
as $$
begin
    if OLD.is_published then
        insert into public.audit_log (user_id, action, table_name, record_id, old_value, new_value)
        values (
            auth.uid(),
            'update',
            'results',
            OLD.id::text,
            to_jsonb(OLD),
            to_jsonb(NEW)
        );
    end if;
    return NEW;
end;
$$;

create trigger trg_log_result_correction
    before update on public.results
    for each row execute function public.log_result_correction();

-- Same pattern for fees — every update is logged (no publish gate,
-- since fee corrections should always be traceable).
create or replace function public.log_fee_change()
returns trigger
language plpgsql
security definer
as $$
begin
    insert into public.audit_log (user_id, action, table_name, record_id, old_value, new_value)
    values (
        auth.uid(),
        'update',
        'fees',
        OLD.id::text,
        to_jsonb(OLD),
        to_jsonb(NEW)
    );
    return NEW;
end;
$$;

create trigger trg_log_fee_change
    before update on public.fees
    for each row execute function public.log_fee_change();
