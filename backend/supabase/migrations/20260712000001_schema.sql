-- ============================================================
-- StudentERP — Core Schema (Postgres / Supabase)
-- ============================================================
-- Notes:
-- - Assumes Supabase Auth: auth.users already exists, this schema
--   extends it via public.profiles (1:1 with auth.users.id).
-- - RLS is NOT enabled here on purpose — this file is DDL only.
--   Policies (per-role, per-department, per-session scoping) are
--   a separate migration and must be written before this schema
--   is safe to expose via Supabase's auto-generated API.
-- - All timestamps use timestamptz for correctness across
--   deployments; never use bare timestamp.
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- Roles & assignment (many-to-many: a user could hold >1 role)
-- ------------------------------------------------------------
create table public.roles (
    id          smallint primary key,
    name        text not null unique
    -- 1=student, 2=faculty, 3=head, 4=admin, 5=exam_cell, 6=accounts
);

insert into public.roles (id, name) values
    (1, 'student'),
    (2, 'faculty'),
    (3, 'head'),
    (4, 'admin'),
    (5, 'exam_cell'),
    (6, 'accounts');

-- ------------------------------------------------------------
-- Profiles — 1:1 extension of auth.users
-- Admin-provisioned accounts only; no public self-signup.
-- ------------------------------------------------------------
create table public.profiles (
    id                  uuid primary key references auth.users(id) on delete cascade,
    org_user_id         text not null unique,   -- e.g. CSE2026001
    full_name           text not null,
    phone               text,
    must_reset_password boolean not null default true,
    is_active           boolean not null default true,
    created_at          timestamptz not null default now(),
    updated_at          timestamptz not null default now()
);

create table public.user_roles (
    user_id     uuid not null references public.profiles(id) on delete cascade,
    role_id     smallint not null references public.roles(id),
    assigned_at timestamptz not null default now(),
    primary key (user_id, role_id)
);

-- ------------------------------------------------------------
-- Departments
-- ------------------------------------------------------------
create table public.departments (
    id      serial primary key,
    name    text not null unique,
    code    text not null unique   -- e.g. CSE, ECE
);

-- ------------------------------------------------------------
-- Sessions (Autumn 2025, Spring 2026 ...) stored as year+term,
-- never as a formatted string.
-- ------------------------------------------------------------
create type public.session_term as enum ('Autumn', 'Spring', 'Summer');

create table public.sessions (
    id          serial primary key,
    year        integer not null,
    term        public.session_term not null,
    is_current  boolean not null default false,
    start_date  date,
    end_date    date,
    unique (year, term)
);

-- ------------------------------------------------------------
-- Faculty
-- ------------------------------------------------------------
create table public.faculty (
    id              uuid primary key references public.profiles(id) on delete cascade,
    employee_id     text not null unique
);

-- Faculty <-> Department many-to-many (a faculty member can be
-- assigned to more than one department)
create table public.faculty_departments (
    faculty_id      uuid not null references public.faculty(id) on delete cascade,
    department_id   integer not null references public.departments(id) on delete cascade,
    assigned_at     timestamptz not null default now(),
    primary key (faculty_id, department_id)
);

-- ------------------------------------------------------------
-- Students
-- ------------------------------------------------------------
create table public.students (
    id                  uuid primary key references public.profiles(id) on delete cascade,
    admission_session_id integer not null references public.sessions(id)
);

-- Full session history (not current-only) — supports repeats,
-- department transfers, and accurate historical queries.
create table public.student_sessions (
    id              bigserial primary key,
    student_id      uuid not null references public.students(id) on delete cascade,
    session_id      integer not null references public.sessions(id),
    department_id   integer not null references public.departments(id),
    roll_no         text not null,
    enrollment_status text not null default 'active', -- active/repeat/transferred/completed
    unique (student_id, session_id)
);

-- ------------------------------------------------------------
-- Syllabus (session + department scoped)
-- ------------------------------------------------------------
create table public.syllabus (
    id              bigserial primary key,
    department_id   integer not null references public.departments(id),
    session_id      integer not null references public.sessions(id),
    subject_code    text not null,
    subject_name    text not null,
    content_ref     text,          -- file path / URL to uploaded material
    updated_by      uuid not null references public.profiles(id),
    updated_at      timestamptz not null default now(),
    unique (department_id, session_id, subject_code)
);

-- ------------------------------------------------------------
-- Routine — defines actual scheduled class periods, since
-- Attendance needs a concrete period to reference (not just
-- "subject happened sometime today").
-- ------------------------------------------------------------
create table public.routines (
    id              bigserial primary key,
    department_id   integer not null references public.departments(id),
    session_id      integer not null references public.sessions(id),
    day_of_week     smallint not null check (day_of_week between 1 and 7),
    period_number    smallint not null,
    start_time      time not null,
    end_time        time not null,
    subject_code    text not null,
    faculty_id      uuid references public.faculty(id),
    updated_by      uuid not null references public.profiles(id),
    updated_at      timestamptz not null default now(),
    unique (department_id, session_id, day_of_week, period_number)
);

-- ------------------------------------------------------------
-- Attendance — per subject, per class period (not per day)
-- ------------------------------------------------------------
create table public.attendance (
    id              bigserial primary key,
    student_id      uuid not null references public.students(id) on delete cascade,
    session_id      integer not null references public.sessions(id),
    routine_id      bigint not null references public.routines(id),
    class_date      date not null,
    status          text not null check (status in ('present', 'absent', 'excused')),
    marked_by       uuid not null references public.faculty(id),
    marked_at       timestamptz not null default now(),
    unique (student_id, routine_id, class_date)
);

-- ------------------------------------------------------------
-- Results — exclusively written by Examination Cell.
-- is_published gates whether edits require audit logging.
-- ------------------------------------------------------------
create table public.results (
    id              bigserial primary key,
    student_id      uuid not null references public.students(id) on delete cascade,
    session_id      integer not null references public.sessions(id),
    subject_code    text not null,
    marks           numeric(5,2),
    grade           text,
    is_published    boolean not null default false,
    entered_by      uuid not null references public.profiles(id),
    entered_at      timestamptz not null default now(),
    published_at    timestamptz,
    unique (student_id, session_id, subject_code)
);

-- ------------------------------------------------------------
-- Fees — exclusively written by Accounts. Manual entry only,
-- no auto-capture / payment gateway in this version.
-- ------------------------------------------------------------
create table public.fees (
    id              bigserial primary key,
    student_id      uuid not null references public.students(id) on delete cascade,
    session_id      integer not null references public.sessions(id),
    amount_due      numeric(10,2) not null,
    amount_paid     numeric(10,2) not null default 0,
    status          text not null default 'due' check (status in ('due', 'partial', 'paid', 'overdue')),
    updated_by      uuid not null references public.profiles(id),
    updated_at      timestamptz not null default now(),
    unique (student_id, session_id)
);

-- ------------------------------------------------------------
-- Audit log — required for any edit to a published Result or
-- any Fee change, per the self-correction-with-audit model.
-- ------------------------------------------------------------
create table public.audit_log (
    id          bigserial primary key,
    user_id     uuid not null references public.profiles(id),
    action      text not null,          -- e.g. 'update', 'delete'
    table_name  text not null,
    record_id   text not null,
    old_value   jsonb,
    new_value   jsonb,
    reason      text,                   -- mandatory free-text reason for corrections
    created_at  timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Helpful indexes for the query patterns this app will actually run
-- ------------------------------------------------------------
create index idx_student_sessions_student on public.student_sessions(student_id);
create index idx_student_sessions_dept on public.student_sessions(department_id);
create index idx_attendance_student on public.attendance(student_id);
create index idx_results_student on public.results(student_id);
create index idx_fees_student on public.fees(student_id);
create index idx_routines_dept_session on public.routines(department_id, session_id);
create index idx_audit_log_table_record on public.audit_log(table_name, record_id);
