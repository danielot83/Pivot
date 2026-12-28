-- step105_phone_code_for_personal_data.sql
-- The personal data of a player (photo, AVS number, address, e-mail) also ask for a code from the person's phone, once a
-- day on each device. A stolen password is then not enough. Everything else in the app stays as it was.
-- Publish the app first (v53 or later): an older one hides this part instead of asking for the code.
-- It deletes nothing, and it can be run more than once. It needs step104; if step103 or step104 is run again, run this one after.
-- To go back to no code: run step104 again.
begin;
-- Supabase writes in each session how the person got in: 'aal2' and the time of the code ('totp').
create or replace function public.phone_code_is_fresh()
returns boolean language sql stable set search_path = public, pg_temp as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' and exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end) a
    where a ->> 'method' = 'totp' and (a ->> 'timestamp')::numeric > extract(epoch from now()) - 24 * 60 * 60);
$$;
revoke execute on function public.phone_code_is_fresh() from public, anon, authenticated;

-- the same as in step104; the only change: 'open' needs the code, and without it the answer is 'code'
create or replace function public.private_data_access(p_player uuid)
returns text language sql security definer stable set search_path = public, pg_temp as $$
  select coalesce((
    select case
      when not exists (select 1 from public.private_data_acceptances a where a.organization_id = p.organization_id and a.as_admin)
        then case when m.role = 'admin' and m.team_season is null and m.team_name is null then 'turn_on' else 'needs_admin' end
      when exists (select 1 from public.private_data_acceptances a where a.organization_id = p.organization_id and a.user_id = auth.uid())
        then case when public.phone_code_is_fresh() then 'open' else 'code' end
      else 'accept' end
    from public.players p
    join public.memberships m on m.organization_id = p.organization_id and m.user_id = auth.uid()
    where p.id = p_player and p.organization_id in (select c.organization_id from public.private_data_clubs c)
      and m.status = 'active' and m.role in ('admin', 'coach')
      and ((m.team_season is null and m.team_name is null)
        or (m.team_season = p.season and m.team_name = p.team
            and (nullif(m.team_category, '') is null or m.team_category = p.team_category) and (nullif(m.team_gender, '') is null or m.team_gender = p.team_gender)))
      and exists (select 1 from public.profiles u where u.id = auth.uid() and u.is_active)
      and exists (select 1 from public.organizations o where o.id = p.organization_id and o.is_active)
    order by (m.role = 'admin' and m.team_name is null) desc limit 1
  ), 'no');
$$;
commit;
select 'DONE' as result, position('phone_code_is_fresh' in pg_get_functiondef('public.private_data_access(uuid)'::regprocedure)) > 0 as asks_for_the_code;
