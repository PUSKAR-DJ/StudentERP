-- ============================================================
-- StudentERP — Link Courses to Departments
-- ============================================================

-- 1. Add department_id foreign key to the courses table
alter table public.courses
    add column if not exists department_id integer references public.departments(id) on delete set null;

-- 2. Link existing seeded courses to the CSE department code dynamically
update public.courses
set department_id = (select id from public.departments where code = 'CSE' limit 1)
where department_id is null;
