-- Run as the database owner against a test database with the auth migration applied.
begin;

do $$
declare
  attempt record;
  i integer;
begin
  delete from public.app_login_attempts where username = 'auth-sql-test';
  for i in 1..5 loop
    select * into attempt from public.consume_login_attempt('auth-sql-test');
    assert attempt.allowed, 'First five login attempts must be allowed';
  end loop;
  select * into attempt from public.consume_login_attempt('auth-sql-test');
  assert not attempt.allowed, 'Sixth login attempt must be denied';
  assert attempt.retry_after > 0 and attempt.retry_after <= 900, 'Retry interval must match the window';

  update public.app_login_attempts set window_start = now() - interval '16 minutes'
    where username = 'auth-sql-test';
  select * into attempt from public.consume_login_attempt('auth-sql-test');
  assert attempt.allowed, 'Login must be possible after the window expires';

  assert not has_table_privilege('anon', 'public.tasks', 'select'), 'Anonymous tasks reads must be denied';
  assert not has_table_privilege('authenticated', 'public.tasks', 'select'), 'Direct Supabase user reads must be denied';
  assert not has_table_privilege('anon', 'public.tasks', 'insert'), 'Anonymous task inserts must be denied';
  assert not has_table_privilege('authenticated', 'public.tasks', 'update'), 'Direct Supabase task updates must be denied';
  assert not has_table_privilege('anon', 'public.app_users', 'select'), 'Password hashes must be private';
  assert not has_table_privilege('authenticated', 'public.app_sessions', 'select'), 'Sessions must be private';
  assert not has_function_privilege('anon', 'public.consume_login_attempt(text)', 'execute'), 'Login limiter must be server-only';
  assert not has_function_privilege('authenticated', 'public.consume_login_attempt(text)', 'execute'), 'Login limiter must be server-only';
  assert has_table_privilege('service_role', 'public.tasks', 'select,insert,update'), 'Server must have task access';
  assert has_function_privilege('service_role', 'public.consume_login_attempt(text)', 'execute'), 'Server must access login limiter';

  assert (select count(*) = 4 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname in ('tasks', 'app_users', 'app_sessions', 'app_login_attempts')
    and c.relrowsecurity), 'Every data table must have RLS enabled';

  begin
    insert into public.tasks (name, time) values ('Missing owner', '00:00');
    raise exception 'An owner must be required for new tasks';
  exception when check_violation then
    null;
  end;
end;
$$;

rollback;
