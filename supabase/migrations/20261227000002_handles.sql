-- A user name for each person: @ana. In lower case, one each. It is chosen when creating the account and also works to sign in.
create extension if not exists pgcrypto with schema extensions;

create table private.handles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z][a-z0-9._]{2,19}$')
);

-- It is kept at the same moment as the account, or neither is. If two people ask for the same one at once, only one gets it.
create function private.keep_handle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data ->> 'handle' is not null and coalesce(current_setting('nexto.restoring', true), '') <> 'on' then
    insert into private.handles (user_id, handle) values (new.id, new.raw_user_meta_data ->> 'handle');
  end if;
  return new;
end $$;
revoke all on function private.keep_handle() from public, anon, authenticated;
create trigger keep_handle after insert on auth.users for each row execute function private.keep_handle();

-- Whoever has not confirmed the e-mail yet can ask again with the same name.
create function public.handle_free(p_handle text, p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from private.handles h join auth.users u on u.id = h.user_id
    where h.handle = p_handle and not (u.email_confirmed_at is null and u.email = lower(p_email)));
$$;

-- The e-mail behind a user name, only for whoever also knows its password. Nobody else learns it, nor whether the name exists.
-- It counts its own attempts, because the public address of the database can be reached without going through Nexto.
create function public.email_for(p_handle text, p_password text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare found_email text; kept text; mark text := 'name:' || left(p_handle, 40);
begin
  if octet_length(p_password) > 200 then return null; end if;
  delete from private.tries where at < now() - interval '15 minutes';
  if (select count(*) from private.tries where key = mark) >= 40 then return null; end if;
  insert into private.tries (key) values (mark);
  select u.email, u.encrypted_password into found_email, kept from private.handles h join auth.users u on u.id = h.user_id where h.handle = p_handle;
  -- The same work whether it exists or not, so the time it takes says nothing.
  if extensions.crypt(p_password, coalesce(nullif(kept, ''), '$2a$10$7EqJtq98hPqEX7fNZaFWoOhi5vM8yq0mYk1rJbq6n4o9tq2YhVx1e')) = kept then return found_email; end if;
  return null;
end $$;
revoke all on function public.handle_free(text, text), public.email_for(text, text) from public, anon, authenticated;
grant execute on function public.handle_free(text, text), public.email_for(text, text) to anon, authenticated;
