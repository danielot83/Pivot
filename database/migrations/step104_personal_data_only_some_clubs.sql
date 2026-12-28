-- step104_personal_data_only_some_clubs.sql
-- Personal data (step103) only in the clubs of a list; in any other club that part does not appear.
-- The list starts with the clubs where the platform owner is an admin of the whole club. Nobody can change it from
-- the app, not even a club admin. It deletes nothing, and it can be run more than once. It needs step103.
-- To open it for every club one day:  insert into public.private_data_clubs select id from public.organizations on conflict do nothing;
-- If step105 (phone code) is in use, run it again after this one.
begin;

create table if not exists public.private_data_clubs (
  organization_id uuid primary key references public.organizations(id) on delete cascade
);
alter table public.private_data_clubs enable row level security;   -- no rule on purpose: closed for everybody
revoke all on public.private_data_clubs from anon, authenticated;

insert into public.private_data_clubs
select distinct m.organization_id from public.memberships m join public.profiles u on u.id = m.user_id
where u.is_platform_controller and m.role = 'admin' and m.status = 'active' and m.team_season is null and m.team_name is null
on conflict do nothing;

-- the same as in step103, plus the list
create or replace function public.private_data_access(p_player uuid)
returns text language sql security definer stable set search_path = public, pg_temp as $$
  select coalesce((
    select case
      when not exists (select 1 from public.private_data_acceptances a where a.organization_id = p.organization_id and a.as_admin)
        then case when m.role = 'admin' and m.team_season is null and m.team_name is null then 'turn_on' else 'needs_admin' end
      when exists (select 1 from public.private_data_acceptances a where a.organization_id = p.organization_id and a.user_id = auth.uid())
        then 'open' else 'accept' end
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

select coalesce((select string_agg(o.name, ', ' order by o.name) from public.private_data_clubs c join public.organizations o on o.id = c.organization_id), 'NONE') as clubs_with_personal_data,
       (select count(*) from public.organizations) as clubs_in_total;
