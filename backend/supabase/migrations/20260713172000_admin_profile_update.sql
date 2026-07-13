-- ============================================================
-- StudentERP — Fix: grant admin broader column-level UPDATE
-- access on profiles. The original RLS migration revoked UPDATE
-- from authenticated and only granted (phone, must_reset_password).
-- Admin needs to edit full_name, is_active, org_user_id too for
-- account management.
-- ============================================================

-- Admin-only column grants via a SECURITY DEFINER function that
-- bypasses the column-level restriction. This is cleaner than
-- broadening the column grant for ALL authenticated users.

create or replace function public.admin_update_profile(
    _user_id uuid,
    _full_name text default null,
    _phone text default null,
    _is_active boolean default null,
    _must_reset_password boolean default null
)
returns void
language plpgsql
security definer
as $$
begin
    -- Only admin can call this
    if not public.has_role('admin') then
        raise exception 'Forbidden: admin role required';
    end if;

    update public.profiles
    set
        full_name = coalesce(_full_name, full_name),
        phone = coalesce(_phone, phone),
        is_active = coalesce(_is_active, is_active),
        must_reset_password = coalesce(_must_reset_password, must_reset_password),
        updated_at = now()
    where id = _user_id;
end;
$$;
