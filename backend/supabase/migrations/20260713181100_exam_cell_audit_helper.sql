-- ============================================================
-- StudentERP — Exam Cell Results Audited Corrections Helper
-- ============================================================

-- 1. Upgrade trigger to support transaction-scoped app.audit_reason
create or replace function public.log_result_correction()
returns trigger
language plpgsql
security definer
as $$
begin
    if OLD.is_published then
        insert into public.audit_log (user_id, action, table_name, record_id, old_value, new_value, reason)
        values (
            auth.uid(),
            'update',
            'results',
            OLD.id::text,
            to_jsonb(OLD),
            to_jsonb(NEW),
            coalesce(current_setting('app.audit_reason', true), 'Correction reason not captured')
        );
    end if;
    return NEW;
end;
$$;

-- 2. Create the unified RPC function to set audit reason and update in single transaction
create or replace function public.update_result_with_reason(
    _id bigint,
    _marks numeric,
    _grade text,
    _reason text
)
returns void
language plpgsql
security definer
as $$
begin
    perform set_config('app.audit_reason', _reason, true);
    update public.results
    set marks = _marks, grade = _grade
    where id = _id;
end;
$$;
