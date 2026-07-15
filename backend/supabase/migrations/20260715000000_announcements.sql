-- ============================================================
-- StudentERP — Announcements/Notifications System
-- ============================================================

-- 1. Create the announcements table
create table if not exists public.announcements (
    id serial primary key,
    title text not null,
    content text not null,
    target_role text not null default 'all', -- 'all', 'student', 'faculty'
    created_by uuid references public.profiles(id) on delete set null,
    created_at timestamp with time zone not null default now()
);

-- Enable RLS on announcements
alter table public.announcements enable row level security;

-- Create policy letting authenticated users read targeted announcements
create policy announcements_select_policy on public.announcements
    for select using (
        target_role = 'all' 
        or target_role = (
            select r.name from public.user_roles ur 
            join public.roles r on ur.role_id = r.id
            where ur.user_id = auth.uid() limit 1
        )
    );

-- Create policies letting administrators insert and delete announcements
create policy announcements_insert_policy on public.announcements
    for insert with check (
        exists (
            select 1 from public.user_roles ur
            join public.roles r on ur.role_id = r.id
            where ur.user_id = auth.uid() and r.name = 'admin'
        )
    );

create policy announcements_delete_policy on public.announcements
    for delete using (
        exists (
            select 1 from public.user_roles ur
            join public.roles r on ur.role_id = r.id
            where ur.user_id = auth.uid() and r.name = 'admin'
        )
    );
