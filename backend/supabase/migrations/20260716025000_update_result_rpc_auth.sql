-- Ensure update_result_with_reason checks caller has exam_cell role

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
    if not public.has_role('exam_cell') then
        raise exception 'Forbidden: exam_cell role required';
    end if;

    perform set_config('app.audit_reason', _reason, true);
    update public.results
    set marks = _marks, grade = _grade
    where id = _id;
end;
$$;

grant execute on function public.update_result_with_reason(bigint, numeric, text, text) to authenticated;
