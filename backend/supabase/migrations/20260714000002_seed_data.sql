-- ============================================================
-- StudentERP — Core Seed Data Migration
-- ============================================================

-- 1. Seed Departments
insert into public.departments (name, code) values
    ('Computer Science & Engineering', 'CSE'),
    ('Electronics & Communication Engineering', 'ECE'),
    ('Mechanical Engineering', 'ME')
on conflict (code) do nothing;

-- 2. Seed Academic Sessions (only one can be current)
insert into public.sessions (year, term, is_current, start_date, end_date) values
    (2025, 'Autumn', false, '2025-07-01', '2025-12-31'),
    (2026, 'Spring', true, '2026-01-01', '2026-06-30')
on conflict (year, term) do nothing;

-- Helper profile for updated_by references (optional seed fallback)
-- Note: Profiles are created on user onboarding, so we link syllabus update reference
-- dynamically to the first available admin or profile if exists, else keep it updated by default system actors.
