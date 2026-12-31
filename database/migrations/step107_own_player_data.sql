-- step107_own_player_data.sql
-- Each club chooses its own extra data for the players (shirt size, school…). The names are in club_player_fields and
-- the values in players.extra, so whoever sees a player of the roster sees them too: the app warns about it.
-- It also reads again the list of clubs with personal data (step104): the ones where the platform owner is an admin of the whole club.
-- It deletes nothing and can be run more than once. It needs step102 to step105.
begin;
alter table public.players add column if not exists extra jsonb not null default '{}';
alter table public.players drop constraint if exists players_extra_small;
alter table public.players add constraint players_extra_small check (jsonb_typeof(extra) = 'object' and length(extra::text) < 4000);

create table if not exists public.club_player_fields (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  label text not null check (label = btrim(label) and length(label) between 1 and 40),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists club_player_fields_one_name on public.club_player_fields (organization_id, lower(label));
alter table public.club_player_fields enable row level security;
revoke all on public.club_player_fields from anon, authenticated;
grant select, insert, delete on public.club_player_fields to authenticated;
drop policy if exists "the club sees its own data names" on public.club_player_fields;
create policy "the club sees its own data names" on public.club_player_fields for select to authenticated
  using (public.is_member_of(organization_id));
drop policy if exists "the club admin adds them" on public.club_player_fields;
create policy "the club admin adds them" on public.club_player_fields for insert to authenticated
  with check (public.is_whole_club_admin(organization_id) and public.account_is_active() and public.club_is_active(organization_id));
drop policy if exists "the club admin removes them" on public.club_player_fields;
create policy "the club admin removes them" on public.club_player_fields for delete to authenticated
  using (public.is_whole_club_admin(organization_id) and public.account_is_active() and public.club_is_active(organization_id));

-- Ten at most, and removing a name also removes what was written in it: nothing stays hidden
create or replace function public.club_player_fields_rules()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.club_player_fields f where f.organization_id = new.organization_id) >= 10 then
      raise exception 'A club can have 10 data of its own at most.';
    end if;
    return new;
  end if;
  update public.players set extra = extra - old.id::text where organization_id = old.organization_id and extra ? old.id::text;
  return old;
end $$;
revoke execute on function public.club_player_fields_rules() from public, anon, authenticated;
drop trigger if exists club_player_fields_rules on public.club_player_fields;
create trigger club_player_fields_rules before insert or delete on public.club_player_fields
  for each row execute function public.club_player_fields_rules();

-- Changes one value without touching the others. It has no powers of its own: the rules of "players" decide.
create or replace function public.set_player_extra(p_player uuid, p_field uuid, p_value text)
returns boolean language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  update public.players p
  set extra = case when nullif(btrim(p_value), '') is null then p.extra - p_field::text
                   else p.extra || jsonb_build_object(p_field::text, left(btrim(p_value), 120)) end
  where p.id = p_player and exists (select 1 from public.club_player_fields f where f.id = p_field and f.organization_id = p.organization_id);
  return found;
end $$;
revoke execute on function public.set_player_extra(uuid, uuid, text) from public, anon;
grant execute on function public.set_player_extra(uuid, uuid, text) to authenticated;

-- Whether this club has the locked part of the card (photo, AVS…), to offer it when a player is added
create or replace function public.club_has_private_data(p_org uuid)
returns boolean language sql security definer stable set search_path = public, pg_temp as $$
  select exists (select 1 from public.private_data_clubs c join public.memberships m on m.organization_id = c.organization_id
    where c.organization_id = p_org and m.user_id = auth.uid() and m.status = 'active' and m.role in ('admin', 'coach'));
$$;
revoke execute on function public.club_has_private_data(uuid) from public, anon;
grant execute on function public.club_has_private_data(uuid) to authenticated;

insert into public.private_data_clubs
select distinct m.organization_id from public.memberships m join public.profiles u on u.id = m.user_id
where u.is_platform_controller and m.role = 'admin' and m.status = 'active' and m.team_season is null and m.team_name is null
on conflict do nothing;
notify pgrst, 'reload schema';
commit;

select o.name as club, exists (select 1 from public.private_data_clubs c where c.organization_id = o.id) as personal_data,
       coalesce((select string_agg(m.role || ' / ' || m.status || case when m.team_name is null then ' / whole club' else ' / one team' end, ', ')
                 from public.memberships m join public.profiles u on u.id = m.user_id where m.organization_id = o.id and u.is_platform_controller), 'not a member') as platform_owner
from public.organizations o order by o.name;
