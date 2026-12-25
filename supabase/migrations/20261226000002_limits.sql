-- What has to be counted between all the servers: the use of the AI, the failed attempts to sign in, and what people report.
-- These tables live where the public address of the database cannot reach. Only the functions below touch them.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.limits (
  one boolean primary key default true check (one),
  ai_per_person integer not null default 60 check (ai_per_person >= 0),
  ai_in_total integer not null default 300 check (ai_in_total >= 0)
);
insert into private.limits default values;

-- How much, never what about.
create table private.ai_usage (
  day date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  calls integer not null default 0,
  input bigint not null default 0,
  output bigint not null default 0,
  primary key (day, user_id)
);
create table private.tries (key text not null, at timestamptz not null default now());
create index tries_key on private.tries (key, at);
create table private.reports (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null check (kind in ('fallo','lio','falta','lento','aspecto','idea')),
  text text not null check (char_length(text) between 1 and 2000),
  details jsonb not null default '{}' check (octet_length(details::text) <= 6000),
  -- For whoever attends to it.
  severity text check (severity in ('critica','alta','media','baja')),
  state text not null default 'nuevo' check (state in ('nuevo','en marcha','resuelto','no se hará'))
);

-- Counts one use before it happens. The limits are in the table, not in the call, so nobody can bring their own.
create function public.use_ai() returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); today date := (now() at time zone 'utc')::date; top private.limits; used integer;
begin
  if me is null then raise exception 'no account' using errcode = '28000'; end if;
  select * into top from private.limits for update;
  select calls into used from private.ai_usage where day = today and user_id = me;
  if coalesce(used, 0) >= top.ai_per_person then return 'day'; end if;
  if (select coalesce(sum(calls), 0) from private.ai_usage where day = today) >= top.ai_in_total then return 'all'; end if;
  insert into private.ai_usage (day, user_id, calls) values (today, me, 1) on conflict (day, user_id) do update set calls = private.ai_usage.calls + 1;
  delete from private.ai_usage where user_id = me and day < today - 90;
  return 'ok';
end $$;
create function public.note_ai(p_input integer, p_output integer) returns void
language sql security definer set search_path = '' as $$
  update private.ai_usage set input = input + greatest(p_input, 0), output = output + greatest(p_output, 0) where day = (now() at time zone 'utc')::date and user_id = (select auth.uid());
$$;

-- Each key is a fingerprint, never an address: who is trying from where, and who is trying at all.
create function public.may_try(p_near text, p_far text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.tries where at < now() - interval '15 minutes';
  if (select count(*) from private.tries where key = p_near) >= 10 or (select count(*) from private.tries where key = p_far) >= 40 then return false; end if;
  insert into private.tries (key) values (left(p_near, 100)), (left(p_far, 100));
  return true;
end $$;

create function public.send_report(p_kind text, p_text text, p_details jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'no account' using errcode = '28000'; end if;
  if (select count(*) from private.reports where user_id = me and at > now() - interval '1 day') >= 20 then return false; end if;
  insert into private.reports (user_id, kind, text, details) values (me, p_kind, p_text, coalesce(p_details, '{}'));
  return true;
end $$;

create function public.ping() returns boolean language sql security invoker set search_path = '' as $$ select true $$;

revoke all on function public.use_ai(), public.note_ai(integer, integer), public.may_try(text, text), public.send_report(text, text, jsonb), public.ping() from public, anon, authenticated;
grant execute on function public.use_ai(), public.note_ai(integer, integer), public.send_report(text, text, jsonb) to authenticated;
grant execute on function public.may_try(text, text), public.ping() to anon, authenticated;
