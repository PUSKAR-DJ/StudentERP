-- ============================================================
-- Add fee_receipts table and payment RPC
-- ============================================================

-- Sequence for stable incremental receipt numbers
create sequence if not exists public.fee_receipt_seq;

-- Simple function to generate receipt numbers of form REC-<year>-<6digits>
create or replace function public.generate_receipt_no()
returns text
language sql
as $$
  select format('REC-%s-%06s', extract(year from now())::int, nextval('public.fee_receipt_seq'));
$$;

-- Receipt table: immutable payment records linked to a fees row
create table if not exists public.fee_receipts (
    id              bigserial primary key,
    fee_id          bigint not null references public.fees(id) on delete cascade,
    receipt_no      text not null unique,
    amount_paid     numeric(10,2) not null,
    payment_mode    text,
    notes           text,
    created_by      uuid not null references public.profiles(id),
    created_at      timestamptz not null default now()
);

-- Ensure accounts role only can insert receipts via RPC; direct inserts are blocked by RLS (policies should be in place separately)

-- RPC: record a payment and update the fees row atomically, returning the inserted receipt id
create or replace function public.record_fee_payment(
    _fee_id bigint,
    _amount numeric,
    _payment_mode text default null,
    _notes text default null
) returns bigint
language plpgsql
security definer
as $$
declare
    v_fee_row public.fees%rowtype;
    v_receipt_id bigint;
    v_new_paid numeric := 0;
    v_new_status text := 'due';
begin
    -- Require caller to be in accounts role
    if not public.has_role('accounts') then
        raise exception 'Forbidden: accounts role required';
    end if;

    select * into v_fee_row from public.fees where id = _fee_id for update;
    if not found then
        raise exception 'Fee record not found: %', _fee_id;
    end if;

    -- Insert immutable receipt
    insert into public.fee_receipts (fee_id, receipt_no, amount_paid, payment_mode, notes, created_by)
    values (
        _fee_id,
        public.generate_receipt_no(),
        _amount,
        _payment_mode,
        _notes,
        auth.uid()
    )
    returning id into v_receipt_id;

    -- Update fees aggregate
    v_new_paid := coalesce(v_fee_row.amount_paid, 0) + coalesce(_amount, 0);
    if v_new_paid >= coalesce(v_fee_row.amount_due, 0) and coalesce(v_fee_row.amount_due, 0) > 0 then
        v_new_status := 'paid';
    elsif v_new_paid > 0 and v_new_paid < coalesce(v_fee_row.amount_due, 0) then
        v_new_status := 'partial';
    else
        v_new_status := 'due';
    end if;

    update public.fees
    set amount_paid = v_new_paid,
        status = v_new_status,
        updated_by = auth.uid(),
        updated_at = now()
    where id = _fee_id;

    return v_receipt_id;
end;
$$;

-- Grant execute to authenticated (RPC will check role internally). If you prefer stricter control, grant only to the accounts role.
grant execute on function public.record_fee_payment(bigint, numeric, text, text) to authenticated;

-- End migration
