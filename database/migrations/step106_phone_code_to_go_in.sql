-- step106_phone_code_to_go_in.sql
-- With only the password nobody reads or writes anything: the code from the phone is needed too (once on each device).
-- The app already asks for it when logging in; this makes the database refuse whoever skips that screen.
-- Publish the app first (v58 or later): with an older one people would see empty pages. It deletes nothing and can be run again.
-- To go back:  alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';
--              drop policy if exists "phone code needed" on storage.objects;
begin;
-- Supabase writes 'aal2' in the session of whoever gave the code. Visitors without an account ('anon') are not affected.
create or replace function public.require_phone_code()
returns void language plpgsql stable set search_path = '' as $$
declare who jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
begin
  if who ->> 'role' = 'authenticated' and coalesce(who ->> 'aal', '') <> 'aal2' then
    raise sqlstate 'PT403' using message = 'phone_code_needed', hint = 'Log in again and give the code from the phone.';
  end if;
end $$;
grant execute on function public.require_phone_code() to anon, authenticated, service_role;

-- The API of Supabase runs it before every request: tables and functions, reading and writing
alter role authenticator set pgrst.db_pre_request = 'public.require_phone_code';

-- Files (logos) go through another door
drop policy if exists "phone code needed" on storage.objects;
create policy "phone code needed" on storage.objects as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
commit;
select 'DONE' as result, exists (select 1 from pg_roles where rolname = 'authenticator' and rolconfig::text like '%require_phone_code%') as asks_for_the_code_to_go_in;
