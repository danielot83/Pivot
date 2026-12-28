-- step103_personal_data_and_layout.sql
-- 1. user_layout: which parts of the app each person hides, so that it follows them to their other devices.
-- 2. player_private: photo, AVS number, address and e-mail of a player, behind a double check:
--      first an admin of the WHOLE club turns it on, then each coach accepts for themself.
--    Only the coaches and admins of the player's own team can open it. The platform account cannot.
--    The photo is kept small inside the row, so deleting the player deletes it too and there is no file with a link.
-- It deletes and changes nothing that exists. It can be run more than once; run step104 again after it. It needs step102.
-- If step105 (phone code) is in use, run it again after this one.
begin;

-- 1. What each person hides ----------------------------------------------------------------------
create table if not exists public.user_layout (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  layout jsonb not null default '{}' check (jsonb_typeof(layout) = 'object' and length(layout::text) < 8000),
  updated_at timestamptz not null default now()
);
alter table public.user_layout enable row level security;
revoke all on public.user_layout from anon;
grant select, insert, update, delete on public.user_layout to authenticated;
drop policy if exists "each person their own layout" on public.user_layout;
create policy "each person their own layout" on public.user_layout for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 2. Who has accepted ----------------------------------------------------------------------------
-- Written only by accept_private_data(): nobody can invent or change an acceptance.
create table if not exists public.private_data_acceptances (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  as_admin boolean not null default false,
  version text not null check (length(version) < 40),
  accepted_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
alter table public.private_data_acceptances enable row level security;
revoke all on public.private_data_acceptances from anon, authenticated;
grant select on public.private_data_acceptances to authenticated;
drop policy if exists "see one's own acceptance" on public.private_data_acceptances;
create policy "see one's own acceptance" on public.private_data_acceptances for select to authenticated
  using (user_id = auth.uid());

-- 'no' (not their team), 'needs_admin' (the club has not turned it on), 'turn_on' (the club admin can), 'accept' (their turn), 'open'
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
    where p.id = p_player and m.status = 'active' and m.role in ('admin', 'coach')
      and ((m.team_season is null and m.team_name is null)
        or (m.team_season = p.season and m.team_name = p.team
            and (nullif(m.team_category, '') is null or m.team_category = p.team_category) and (nullif(m.team_gender, '') is null or m.team_gender = p.team_gender)))
      and exists (select 1 from public.profiles u where u.id = auth.uid() and u.is_active)
      and exists (select 1 from public.organizations o where o.id = p.organization_id and o.is_active)
    order by (m.role = 'admin' and m.team_name is null) desc limit 1
  ), 'no');
$$;

create or replace function public.accept_private_data(p_player uuid, p_version text)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare org uuid;
begin
  if public.private_data_access(p_player) not in ('turn_on', 'accept') then return public.private_data_access(p_player); end if;
  select organization_id into org from public.players where id = p_player;
  insert into public.private_data_acceptances (organization_id, user_id, as_admin, version)
  values (org, auth.uid(), exists (select 1 from public.memberships m where m.organization_id = org and m.user_id = auth.uid()
    and m.status = 'active' and m.role = 'admin' and m.team_season is null and m.team_name is null), p_version)
  on conflict (organization_id, user_id) do update set as_admin = excluded.as_admin, version = excluded.version, accepted_at = now();
  return public.private_data_access(p_player);
end $$;
revoke execute on function public.private_data_access(uuid), public.accept_private_data(uuid, text) from public, anon;
grant execute on function public.private_data_access(uuid), public.accept_private_data(uuid, text) to authenticated;

-- 3. The data ------------------------------------------------------------------------------------
create table if not exists public.player_private (
  player_id uuid primary key references public.players(id) on delete cascade,
  avs_number text check (avs_number ~ '^756\d{10}$'),
  address text check (length(address) <= 300),
  email text check (length(email) <= 200),
  photo text check (photo like 'data:image/jpeg;base64,%' and length(photo) <= 150000),
  updated_by uuid default auth.uid() references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.player_private enable row level security;
revoke all on public.player_private from anon;
grant select, insert, update, delete on public.player_private to authenticated;
drop policy if exists "personal data: own team, after the double check" on public.player_private;
create policy "personal data: own team, after the double check" on public.player_private for all to authenticated
  using (public.private_data_access(player_id) = 'open') with check (public.private_data_access(player_id) = 'open');

commit;

select 'DONE' as result, count(*) as new_tables from pg_tables
where schemaname = 'public' and tablename in ('user_layout', 'private_data_acceptances', 'player_private');
