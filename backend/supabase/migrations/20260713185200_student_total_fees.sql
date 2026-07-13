-- ============================================================
-- StudentERP — Student Course Fees Setup & Accounts RLS Policy
-- ============================================================

-- 1. Add course-level financial distribution fields to students table
alter table public.students 
    add column if not exists total_fees numeric(12,2) not null default 0,
    add column if not exists fees_per_sem numeric(12,2) not null default 0;

-- 2. Create select policy allowing Accounts role to inspect students table
create policy students_select_accounts on public.students
    for select using (public.has_role('accounts'));
