-- ============================================================
-- Add admin RPCs for session creation and setting current session
-- ============================================================

create or replace function public.create_session(
  _year integer,
  _term public.session_term,
  _start_date date default null,
  _end_date date default null
) returns integer
language plpgsql
security definer
as $$
begin
  if not public.has_role('admin') then
    raise exception 'Forbidden: admin role required';
  end if;

  insert into public.sessions (year, term, start_date, end_date)
  values (_year, _term, _start_date, _end_date)
  returning id into _year; -- reuse variable for return

  return _year;
end;
$$;

grant execute on function public.create_session(integer, public.session_term, date, date) to authenticated;

create or replace function public.set_current_session(_session_id integer)
returns void
language plpgsql
security definer
as $$
begin
  if not public.has_role('admin') then
    raise exception 'Forbidden: admin role required';
  end if;

  update public.sessions set is_current = false where is_current = true;
  update public.sessions set is_current = true where id = _session_id;
end;
$$;

grant execute on function public.set_current_session(integer) to authenticated;

-- End migration
