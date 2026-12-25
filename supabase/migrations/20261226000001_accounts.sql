-- Accounts and a copy of each person's data. The same records the browser keeps, one per row.
-- Two walls: nobody reads or writes a row that is not theirs (row level security), and nobody without an account does anything.

create table public.accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Changes when everything is replaced or deleted, so the other devices know that what they had no longer counts.
  epoch uuid not null default gen_random_uuid(),
  -- Goes up by one with each record written. It only moves while its row is locked, so nobody can skip a change.
  version bigint not null default 0,
  -- The newest way of saving seen. An older app must not write over it.
  format integer not null default 1,
  -- After putting back an old copy of the database, the version it had. The devices hold newer things and give them back.
  recovered bigint,
  created_at timestamptz not null default now()
);

create table public.records (
  user_id uuid not null references public.accounts (user_id) on delete cascade,
  collection text not null check (collection in ('tasks','projects','blocks','notes','messages','events','preferences','memories','habits','habitLogs','routines','routineLogs','rewards','room','insights','notices')),
  id text not null check (char_length(id) between 1 and 200),
  rev text not null check (char_length(rev) <= 200),
  -- Null once deleted: the other devices have to know. Nothing of what it said is kept.
  body jsonb check (body is null or (jsonb_typeof(body) = 'object' and body ->> 'id' = id and octet_length(body::text) <= 400000)),
  version bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, collection, id)
);
create unique index records_since on public.records (user_id, version);

alter table public.accounts enable row level security;
alter table public.accounts force row level security;
alter table public.records enable row level security;
alter table public.records force row level security;
create policy own on public.accounts for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own on public.records for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Supabase gives everything in "public" to everybody by default. Here it is taken back and given one by one.
revoke all on public.accounts, public.records from public, anon, authenticated;
grant select, insert, update on public.accounts to authenticated;
grant select, insert, update, delete on public.records to authenticated;

-- What has changed since a moment. With another epoch, or none, everything.
create function public.pull(p_epoch uuid, p_since bigint, p_limit integer default 1000) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid()); mine public.accounts; since bigint; found jsonb;
begin
  if me is null then raise exception 'no account' using errcode = '28000'; end if;
  insert into public.accounts (user_id) values (me) on conflict do nothing;
  select * into mine from public.accounts where user_id = me;
  since := case when mine.epoch = p_epoch then greatest(coalesce(p_since, 0), 0) else 0 end;
  select coalesce(jsonb_agg(jsonb_build_object('collection', r.collection, 'id', r.id, 'rev', r.rev, 'body', r.body, 'version', r.version) order by r.version), '[]')
    into found from (select * from public.records where user_id = me and version > since order by version limit least(greatest(p_limit, 1), 1000)) r;
  return jsonb_build_object('epoch', mine.epoch, 'format', mine.format, 'version', mine.version, 'recovered', mine.recovered, 'records', found);
end $$;

-- Writes what a device has changed. Each record says which version it started from: if it is no longer that one,
-- nothing is written over and the current one comes back, to be joined on the device.
create function public.push(p_epoch uuid, p_format integer, p_records jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid()); mine public.accounts; item record; now_there public.records; clash jsonb := '[]'; next_version bigint; added integer := 0;
begin
  if me is null then raise exception 'no account' using errcode = '28000'; end if;
  if jsonb_typeof(p_records) <> 'array' or jsonb_array_length(p_records) > 500 then raise exception 'too many' using errcode = '22023'; end if;
  insert into public.accounts (user_id) values (me) on conflict do nothing;
  -- One device at a time for each person. The rest wait for it.
  select * into mine from public.accounts where user_id = me for update;
  if mine.epoch is distinct from p_epoch then return jsonb_build_object('state', 'reset'); end if;
  if p_format < mine.format then return jsonb_build_object('state', 'old'); end if;
  next_version := mine.version;
  for item in select * from jsonb_to_recordset(p_records) as x(collection text, id text, rev text, was text, body jsonb) loop
    if jsonb_typeof(item.body) = 'null' then item.body := null; end if;
    select * into now_there from public.records where user_id = me and collection = item.collection and id = item.id;
    if found and now_there.rev = item.rev and now_there.body is not distinct from item.body then continue; end if;
    if found and now_there.rev is distinct from item.was then
      clash := clash || jsonb_build_object('collection', now_there.collection, 'id', now_there.id, 'rev', now_there.rev, 'body', now_there.body, 'version', now_there.version);
      continue;
    end if;
    if not found then
      if item.body is null then continue; end if;
      added := added + 1;
    end if;
    next_version := next_version + 1;
    insert into public.records (user_id, collection, id, rev, body, version) values (me, item.collection, item.id, item.rev, item.body, next_version)
      on conflict (user_id, collection, id) do update set rev = excluded.rev, body = excluded.body, version = excluded.version, updated_at = now();
  end loop;
  -- Far above what years of use take up.
  if added > 0 and (select count(*) from public.records where user_id = me) > 200000 then raise exception 'full' using errcode = '53100'; end if;
  update public.accounts set version = next_version, format = greatest(format, p_format) where user_id = me;
  return jsonb_build_object('state', 'ok', 'conflicts', clash);
end $$;

-- Leaves the account with nothing saved, and tells the other devices.
create function public.empty_account() returns uuid
language plpgsql security invoker set search_path = '' as $$
declare me uuid := (select auth.uid()); fresh uuid := gen_random_uuid();
begin
  if me is null then raise exception 'no account' using errcode = '28000'; end if;
  insert into public.accounts (user_id) values (me) on conflict do nothing;
  perform 1 from public.accounts where user_id = me for update;
  delete from public.records where user_id = me;
  update public.accounts set epoch = fresh, recovered = null where user_id = me;
  return fresh;
end $$;

-- The account and everything that belongs to it, for good. "on delete cascade" takes the rest with it.
create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'no account' using errcode = '28000'; end if;
  delete from auth.users where id = (select auth.uid());
end $$;

revoke all on function public.pull(uuid, bigint, integer), public.push(uuid, integer, jsonb), public.empty_account(), public.delete_account() from public, anon, authenticated;
grant execute on function public.pull(uuid, bigint, integer), public.push(uuid, integer, jsonb), public.empty_account(), public.delete_account() to authenticated;
