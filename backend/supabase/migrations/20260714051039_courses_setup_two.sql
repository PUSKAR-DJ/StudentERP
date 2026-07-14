-- ============================================================
-- StudentERP — Courses Lookup Setup & Schema Normalization
-- ============================================================

-- 1. Create the courses table with department relation
create table if not exists public.courses (
    id serial primary key,
    department_id integer references public.departments(id) on delete set null,
    name text not null,
    degree text not null,
    duration_semesters integer not null default 8,
    total_fees numeric(12,2) not null default 0,
    fees_per_sem numeric(12,2) not null default 0
);

-- Enable RLS on courses
alter table public.courses enable row level security;

-- Create policy letting authenticated users select courses
create policy courses_select_all on public.courses
    for select using (true);

-- 2. Alter students table: add course_id, and drop legacy fee columns
alter table public.students 
    add column if not exists course_id integer references public.courses(id);

alter table public.students
    drop column if exists total_fees,
    drop column if exists fees_per_sem;

-- 3. Seed some dummy courses for testing (resolving department IDs dynamically)
insert into public.courses (name, degree, duration_semesters, total_fees, fees_per_sem, department_id) values
    ('Computer Science & Engineering', 'Bachelor of Technology', 8, 400000.00, 50000.00, (select id from public.departments where code = 'CSE' limit 1)),
    ('Biotechnology', 'Bachelor of Science', 6, 300000.00, 50000.00, (select id from public.departments where code = 'CSE' limit 1)),
    ('Software Engineering', 'Master of Technology', 4, 240000.00, 60000.00, (select id from public.departments where code = 'CSE' limit 1))
on conflict do nothing;
