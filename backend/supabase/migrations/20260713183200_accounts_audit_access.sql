-- ============================================================
-- StudentERP — Accounts Audit Logs Access & RPC Corrections
-- ============================================================

-- 1. Drop existing policy and create the new scoped policy allowing Admin, Accounts, and Exam Cell to read audit logs
drop policy if exists audit_log_select_admin_only on public.audit_log;

create policy audit_log_select_scoped on public.audit_log
    for select using (
        public.has_role('admin') or 
        public.has_role('accounts') or 
        public.has_role('exam_cell')
    );

-- 2. Upgrade log_fee_change() trigger function to record app.audit_reason
create or replace function public.log_fee_change()
returns trigger
language plpgsql
security definer
as $$
begin
    insert into public.audit_log (user_id, action, table_name, record_id, old_value, new_value, reason)
    values (
        auth.uid(),
        'update',
        'fees',
        OLD.id::text,
        to_jsonb(OLD),
        to_jsonb(NEW),
        coalesce(current_setting('app.audit_reason', true), 'Regular Fee Update')
    );
    return NEW;
end;
$$;

-- 3. Create the unified RPC function to set audit reason and update fee record in single transaction
create or replace function public.update_fee_with_reason(
    _id bigint,
    _amount_due numeric,
    _amount_paid numeric,
    _status text,
    _reason text
)
returns void
language plpgsql
security definer
as $$
begin
    perform set_config('app.audit_reason', _reason, true);
    update public.fees
    set amount_due = _amount_due,
        amount_paid = _amount_paid,
        status = _status,
        updated_by = auth.uid(),
        updated_at = now()
    where id = _id;
end;
$$;
