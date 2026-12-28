-- security_check.sql: ONLY LOOKS, changes nothing and shows no personal data.
-- Run it in Supabase -> SQL Editor. It tells whether the real database has the holes closed by
-- step102 to step106, and whether something is open that the files of this folder do not know about.
-- Every line should say "ok". A line with "LOOK" needs attention.
with old_rules(t, p) as (values
  ('memberships', 'a club admin manages their club''s members'),
  ('players', 'seuls admin/coach/platform admin suppriment un joueur'),
  ('player_assessments', 'seuls admin/coach/platform admin suppriment una evaluación')),
checks as (
  select 1 as n, 'old rule: ' || p as what, not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = p) as fine from old_rules
  union all
  select 2, 'step102 is installed (blocked accounts cannot write)', exists (select 1 from pg_policies where policyname = 'brake: blocked cannot insert' and tablename = 'players')
  union all
  select 3, 'table without protection: ' || c.relname, false from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity
  union all
  select 4, 'rule open to everybody: ' || tablename || ' / ' || policyname || ' (' || cmd || ')', false from pg_policies
   where schemaname = 'public' and permissive = 'PERMISSIVE' and (coalesce(qual, '') = 'true' or coalesce(with_check, '') = 'true') and policyname <> 'anyone can create a club'
  union all
  select 5, 'visitors without an account can use: ' || tablename || ' / ' || policyname, false from pg_policies
   where schemaname = 'public' and permissive = 'PERMISSIVE' and tablename not in ('organizations', 'teams') and cmd <> 'INSERT' and ('anon' = any (roles) or 'public' = any (roles)) and coalesce(qual, '') not like '%auth.uid()%' and coalesce(qual, '') not like '%is\_%' and coalesce(qual, '') not like '%can\_%'
  union all
  select 6, 'view that skips the rules: ' || c.relname, false from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'public' and c.relkind = 'v' and not coalesce(c.reloptions::text like '%security_invoker=%', false)
  union all
  select 7, 'photos are private: ' || id, not public from storage.buckets where id like '%photos%'
  union all
  select 8, 'files open to everybody: ' || id, false from storage.buckets where public and id <> 'logos' and id not like '%photos%'
  union all
  select 9, 'function with special powers and no fixed path: ' || p.proname, false from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.prosecdef and coalesce(p.proconfig::text, '') not like '%search_path%'
  union all
  select 10, 'personal data: only in some clubs (step104)', to_regclass('public.private_data_clubs') is not null
  union all
  select 11, 'personal data: closed to visitors', not coalesce(has_table_privilege('anon', to_regclass('public.player_private'), 'select'), true)
  union all
  select 12, 'personal data: ask for the code from the phone (step105)', exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'private_data_access' and p.prosrc like '%phone_code_is_fresh%')
  union all
  select 13, 'the code from the phone is needed to go in (step106)', exists (select 1 from pg_roles where rolname = 'authenticator' and rolconfig::text like '%require_phone_code%') and exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'phone code needed'))
select case when fine then 'ok' else 'LOOK' end as result, what from checks order by fine, n, what;
