begin;

create table public.app_users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username ~ '^[a-z0-9][a-z0-9._-]{2,63}$'),
  password_hash text not null check (password_hash ~ '^\$2[aby]\$12\$[./A-Za-z0-9]{53}$'),
  disabled boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.app_sessions (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  user_id uuid not null references public.app_users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index app_sessions_user_id_idx on public.app_sessions(user_id);
create index app_sessions_expires_at_idx on public.app_sessions(expires_at);

create table public.app_login_attempts (
  username text primary key check (username ~ '^[a-z0-9][a-z0-9._-]{2,63}$'),
  attempts integer not null check (attempts between 1 and 6),
  window_start timestamptz not null
);

-- Keep existing tasks. They stay invisible until an administrator assigns them.
alter table public.tasks add column user_id uuid references public.app_users(id);
-- NOT VALID preserves old rows while requiring an owner for every new/updated row.
alter table public.tasks add constraint tasks_owner_required check (user_id is not null) not valid;
create index tasks_user_created_idx on public.tasks(user_id, created desc);

alter table public.app_users enable row level security;
alter table public.app_sessions enable row level security;
alter table public.app_login_attempts enable row level security;
alter table public.tasks enable row level security;

-- No browser role can access the data, including through pre-existing task policies.
revoke all on public.app_users, public.app_sessions, public.app_login_attempts, public.tasks
  from public, anon, authenticated;
grant select, insert, update, delete on public.app_users, public.app_sessions, public.app_login_attempts, public.tasks
  to service_role;

-- Atomically reserve a login attempt, shared by every application instance.
create function public.consume_login_attempt(login_username text)
returns table (allowed boolean, retry_after integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_attempt public.app_login_attempts%rowtype;
  attempt_time timestamptz := clock_timestamp();
begin
  insert into public.app_login_attempts as attempt (username, attempts, window_start)
  values (login_username, 1, attempt_time)
  on conflict (username) do update set
    attempts = case
      when attempt.window_start <= attempt_time - interval '15 minutes' then 1
      else least(attempt.attempts + 1, 6)
    end,
    window_start = case
      when attempt.window_start <= attempt_time - interval '15 minutes' then attempt_time
      else attempt.window_start
    end
  returning * into current_attempt;

  return query select
    current_attempt.attempts <= 5,
    greatest(1, ceil(extract(epoch from (current_attempt.window_start + interval '15 minutes' - attempt_time)))::integer);
end;
$$;

revoke all on function public.consume_login_attempt(text) from public, anon, authenticated;
grant execute on function public.consume_login_attempt(text) to service_role;

commit;
