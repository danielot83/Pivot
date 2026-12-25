-- step102_close_old_permissions.sql
-- Two holes found by attacking an empty copy of the database (tests/database/permissions.sql):
--   1. Old rules were never removed. With them the admin of ONE team could become admin of the whole
--      club, remove other people or delete the club.
--   2. A blocked account, or a member of a blocked club, could no longer read but could still write.
-- It deletes no data. It only removes old rules and adds brakes ("restrictive" rules, which can only
-- take permission away), so it is safe even if the real database has rules this folder does not have.
-- It can be run more than once.

begin;

-- 0. Safety: stop, changing nothing, if the rules that replace the old ones are missing -----------
do $$
declare missing text;
begin
  select string_agg(p, ', ') into missing from (values
    ('memberships', 'un admin gere seulement sa portee (club entier ou son equipe)'),
    ('players', 'coaches remove their team''s players'),
    ('player_assessments', 'coaches remove their team''s assessments')) as needed(t, p)
  where not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = p);
  if missing is not null then raise exception 'Nothing was changed. Missing rules: %', missing; end if;
end $$;

-- 1. Old rules, already replaced by the ones that look at the team -------------------------------
drop policy if exists "a club admin manages their club's members" on public.memberships;
drop policy if exists "seuls admin/coach/platform admin suppriment un joueur" on public.players;
drop policy if exists "seuls admin/coach/platform admin suppriment una evaluación" on public.player_assessments;

-- 2. Only an admin of the WHOLE club deletes the club ---------------------------------------------
create or replace function public.is_whole_club_admin(org_id uuid)
returns boolean language sql security definer stable set search_path = public, pg_temp as $$
  select public.is_platform_controller() or exists (
    select 1 from public.memberships m
    where m.organization_id = org_id and m.user_id = auth.uid() and m.role = 'admin'
      and m.status = 'active' and m.team_season is null and m.team_name is null);
$$;
drop policy if exists "brake: only whole-club admins delete a club" on public.organizations;
create policy "brake: only whole-club admins delete a club" on public.organizations
  as restrictive for delete to authenticated using (public.is_whole_club_admin(id));

-- 3. Blocked accounts and blocked clubs do not write ----------------------------------------------
create or replace function public.account_is_active()
returns boolean language sql security definer stable set search_path = public, pg_temp as $$
  select coalesce((select p.is_active or p.is_platform_controller from public.profiles p where p.id = auth.uid()), false);
$$;
create or replace function public.club_is_active(org_id uuid)
returns boolean language sql security definer stable set search_path = public, pg_temp as $$
  select org_id is null or public.is_platform_controller()
      or coalesce((select o.is_active from public.organizations o where o.id = org_id), false);
$$;

do $$
declare t record; cond text; verb text;
begin
  for t in
    select c.relname as name, exists (select 1 from information_schema.columns i
             where i.table_schema = 'public' and i.table_name = c.relname and i.column_name = 'organization_id') as has_club
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
      and c.relname not in ('profiles', 'terms_acceptances')   -- one's own account stays editable
  loop
    cond := '(select public.account_is_active())';
    if t.has_club then cond := cond || ' and public.club_is_active(organization_id)'; end if;
    foreach verb in array array['insert', 'update', 'delete'] loop
      execute format('drop policy if exists %I on public.%I', 'brake: blocked cannot ' || verb, t.name);
      continue when t.name = 'memberships' and verb = 'delete';   -- anybody may leave a club
      execute format('create policy %I on public.%I as restrictive for %s to authenticated %s (%s)',
        'brake: blocked cannot ' || verb, t.name, verb, case verb when 'insert' then 'with check' else 'using' end, cond);
    end loop;
  end loop;
end $$;

drop policy if exists "brake: blocked cannot insert files" on storage.objects;
create policy "brake: blocked cannot insert files" on storage.objects
  as restrictive for insert to authenticated with check ((select public.account_is_active()));
drop policy if exists "brake: blocked cannot update files" on storage.objects;
create policy "brake: blocked cannot update files" on storage.objects
  as restrictive for update to authenticated using ((select public.account_is_active()));
drop policy if exists "brake: blocked cannot delete files" on storage.objects;
create policy "brake: blocked cannot delete files" on storage.objects
  as restrictive for delete to authenticated using ((select public.account_is_active()));

-- 4. The name of the platform administrator is only for people with an account ---------------------
revoke execute on function public.get_platform_admin_contact() from public, anon;
grant execute on function public.get_platform_admin_contact() to authenticated;

commit;

select 'DONE' as result, count(*) as brakes from pg_policies where policyname like 'brake:%';
