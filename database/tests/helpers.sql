-- Small test helpers. Tests run as the app's roles:
--   set local role authenticated; select test.login('<user id>');
--   set local role anon;          select test.anon();
create schema test;
grant usage on schema test to anon, authenticated;

create function test.login(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true); $$;
create function test.anon() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true); $$;

-- Fails the run unless the condition holds.
create function test.ok(p_cond boolean, p_name text) returns text language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FAIL: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

-- Fails the run unless the statement is refused (any error, or no row changed).
create function test.refused(p_sql text, p_name text) returns text language plpgsql as $$
declare n bigint;
begin
  begin
    execute p_sql;
    get diagnostics n = row_count;
  exception when others then
    return 'ok  ' || p_name || '  (' || left(sqlerrm, 80) || ')';
  end;
  if n = 0 and p_sql ~* '^\s*(update|delete)' then
    return 'ok  ' || p_name || '  (no rows changed)';
  end if;
  raise exception 'FAIL: % (was allowed)', p_name;
end $$;

-- Fails the run unless the statement goes through.
create function test.allowed(p_sql text, p_name text) returns text language plpgsql as $$
declare n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  if n = 0 and p_sql ~* '^\s*(update|delete)' then raise exception 'FAIL: % (no rows changed)', p_name; end if;
  return 'ok  ' || p_name;
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  raise exception 'FAIL: % (%)', p_name, sqlerrm;
end $$;

grant execute on all functions in schema test to anon, authenticated;
