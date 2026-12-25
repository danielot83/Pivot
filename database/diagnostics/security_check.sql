-- security_check.sql: ONLY LOOKS, changes nothing and shows no personal data.
-- Run it in Supabase -> SQL Editor. It tells whether the real database has the holes closed by
-- step102, and whether something is open that the files of this folder do not know about.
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
  select 7, 'photos are private: ' || id, not public from storage.buckets where id like '%photos%')
select case when fine then 'ok' else 'LOOK' end as result, what from checks order by fine, n, what;
