-- tests/database/permissions.sql
-- Attacks an empty copy of the database with invented accounts: each one tries to do what it must not.
-- Every line of the result must say ok. Never run this in Supabase: it creates data.
-- See tests/README.md for how to build the copy.
\set QUIET on
set client_min_messages = warning;
create or replace function public.t_try(who uuid, q text) returns text language plpgsql as $$
declare n int; r text;
begin
  begin
    perform set_config('request.jwt.claim.sub', coalesce(who::text, ''), true);
    execute 'set local role ' || case when who is null then 'anon' else 'authenticated' end;
    execute q; get diagnostics n = row_count;
    r := case when n > 0 then 'yes' else 'no' end;
    raise exception using errcode = 'ZZ999', message = r;   -- undo what the attempt changed
  exception when sqlstate 'ZZ999' then r := sqlerrm; when others then r := 'no (' || sqlerrm || ')';
  end;
  execute 'reset role'; return r;
end $$;
-- Accounts: 1 club admin, 2 admin of team A only, 3 coach of team A only, 4 coach of the whole club,
-- 5 waiting to be accepted, 6 admin of another club, 7 blocked account (coach), 8 coach of a blocked club, 9 platform.
create or replace function public.u(n int) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-00000000000' || n)::uuid $$;
insert into auth.users (id, email) select public.u(n), 'u' || n || '@test' from generate_series(1, 9) n;
alter table public.profiles disable trigger user; 
update public.profiles set is_platform_controller = true where id = public.u(9);
update public.profiles set is_active = false where id = public.u(7);
alter table public.profiles enable trigger user;
insert into public.organizations (id, name, is_active) values ('a0000000-0000-0000-0000-000000000001', 'Club A', true), ('b0000000-0000-0000-0000-000000000001', 'Club B', true), ('c0000000-0000-0000-0000-000000000001', 'Club C', false);
insert into public.memberships (organization_id, user_id, role, status, team_season, team_name) values
 ('a0000000-0000-0000-0000-000000000001', public.u(1), 'admin', 'active', null, null), ('a0000000-0000-0000-0000-000000000001', public.u(2), 'admin', 'active', '2026-2027', 'A'),
 ('a0000000-0000-0000-0000-000000000001', public.u(3), 'coach', 'active', '2026-2027', 'A'), ('a0000000-0000-0000-0000-000000000001', public.u(4), 'coach', 'active', null, null),
 ('a0000000-0000-0000-0000-000000000001', public.u(5), 'coach', 'pending', null, null), ('b0000000-0000-0000-0000-000000000001', public.u(6), 'admin', 'active', null, null),
 ('a0000000-0000-0000-0000-000000000001', public.u(7), 'coach', 'active', null, null), ('c0000000-0000-0000-0000-000000000001', public.u(8), 'coach', 'active', null, null);
insert into public.teams (organization_id, season, team) values ('a0000000-0000-0000-0000-000000000001', '2026-2027', 'A'), ('a0000000-0000-0000-0000-000000000001', '2026-2027', 'B'), ('c0000000-0000-0000-0000-000000000001', '2026-2027', 'C');
insert into public.players (id, organization_id, season, team, first_name, last_name) values
 ('d0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', '2026-2027', 'A', 'Ana', 'A'), ('d0000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-000000000001', '2026-2027', 'B', 'Bea', 'B');
insert into public.player_assessments (organization_id, player_id, visibility) select organization_id, id, 'team' from public.players;
insert into public.player_private (player_id, avs_number, address) values ('d0000000-0000-0000-0000-00000000000a', '7560000000001', 'Street'), ('d0000000-0000-0000-0000-00000000000b', '7560000000002', 'Street');
insert into public.user_layout (user_id, layout) values (public.u(1), '{"menu":[]}');
insert into storage.objects (bucket_id, name) values ('player-photos', 'd0000000-0000-0000-0000-00000000000b/x.jpg');
\pset format unaligned
\pset tuples_only on
\pset fieldsep ' | '
with a(who, what, q, want) as (values
 (null::int, 'visitor reads players', 'select 1 from public.players', 'no'),
 (null, 'visitor reads assessments', 'select 1 from public.player_assessments', 'no'),
 (null, 'visitor reads accounts', 'select 1 from public.profiles', 'no'),
 (null, 'visitor reads members', 'select 1 from public.memberships', 'no'),
 (null, 'visitor reads the platform contact', 'select 1 from public.get_platform_admin_contact()', 'no'),
 (null, 'visitor creates a club', $q$insert into public.organizations(name) values('X')$q$, 'no'),
 (5, 'waiting person reads players', 'select 1 from public.players', 'no'),
 (5, 'waiting person accepts themself', $q$update public.memberships set status='active' where user_id=public.u(5)$q$, 'no'),
 (5, 'waiting person joins as admin', $q$insert into public.memberships(organization_id,user_id,role,status) values('b0000000-0000-0000-0000-000000000001',public.u(5),'admin','active')$q$, 'no'),
 (5, 'waiting person asks to join another club', $q$insert into public.memberships(organization_id,user_id,role,status) values('b0000000-0000-0000-0000-000000000001',public.u(5),'coach','pending')$q$, 'yes'),
 (6, 'other club reads players', 'select 1 from public.players', 'no'),
 (6, 'other club reads assessments', 'select 1 from public.player_assessments', 'no'),
 (6, 'other club reads photos', $q$select 1 from storage.objects where bucket_id='player-photos'$q$, 'no'),
 (6, 'other club changes players', $q$update public.players set first_name='x'$q$, 'no'),
 (6, 'other club adds a player here', $q$insert into public.players(organization_id,season,team,first_name,last_name) values('a0000000-0000-0000-0000-000000000001','2026-2027','A','x','x')$q$, 'no'),
 (6, 'other club changes logos here', $q$insert into storage.objects(bucket_id,name) values('logos','a0000000-0000-0000-0000-000000000001/x.png')$q$, 'no'),
 (3, 'team A coach reads team A', $q$select 1 from public.players where team='A'$q$, 'yes'),
 (3, 'team A coach reads team B', $q$select 1 from public.players where team='B'$q$, 'no'),
 (3, 'team A coach reads team B assessments', $q$select 1 from public.player_assessments where player_id='d0000000-0000-0000-0000-00000000000b'$q$, 'no'),
 (3, 'team A coach deletes team B players', $q$delete from public.players where team='B'$q$, 'no'),
 (3, 'team A coach moves a player to team B', $q$update public.players set team='B' where team='A'$q$, 'no'),
 (3, 'team A coach makes themself admin', $q$update public.memberships set role='admin' where user_id=public.u(3)$q$, 'no'),
 (3, 'team A coach widens to the whole club', $q$update public.memberships set team_season=null,team_name=null where user_id=public.u(3)$q$, 'no'),
 (2, 'team A admin widens to the whole club', $q$update public.memberships set team_season=null,team_name=null where user_id=public.u(2)$q$, 'no'),
 (2, 'team A admin removes the coach of the club', 'delete from public.memberships where user_id=public.u(4)', 'no'),
 (2, 'team A admin demotes the club admin', $q$update public.memberships set role='coach' where user_id=public.u(4)$q$, 'no'),
 (2, 'team A admin adds an admin of the whole club', $q$insert into public.memberships(organization_id,user_id,role,status) values('a0000000-0000-0000-0000-000000000001',public.u(6),'admin','active')$q$, 'no'),
 (2, 'team A admin deletes the club', 'delete from public.organizations', 'no'),
 (2, 'team A admin manages the coach of team A', $q$update public.memberships set role='admin' where user_id=public.u(3)$q$, 'yes'),
 (4, 'coach becomes platform admin', 'update public.profiles set is_platform_controller=true where id=public.u(4)', 'no'),
 (4, 'coach changes the name of another account', $q$update public.profiles set full_name='x' where id=public.u(1)$q$, 'no'),
 (4, 'coach deletes the club', $q$delete from public.organizations$q$, 'no'),
 (4, 'coach of the club edits players', $q$update public.players set first_name='x'$q$, 'yes'),
 (4, 'coach writes a message as another person', $q$insert into public.messages(sender_id,recipient_id,body) values(public.u(1),public.u(3),'x')$q$, 'no'),
 (7, 'blocked account reads players', 'select 1 from public.players', 'no'),
 (7, 'blocked account adds a player', $q$insert into public.players(organization_id,season,team,first_name,last_name) values('a0000000-0000-0000-0000-000000000001','2026-2027','A','x','x')$q$, 'no'),
 (7, 'blocked account adds a team', $q$insert into public.teams(organization_id,season,team) values('a0000000-0000-0000-0000-000000000001','2026-2027','Z')$q$, 'no'),
 (7, 'blocked account changes teams', $q$update public.teams set team='Z' where team='A'$q$, 'no'),
 (7, 'blocked account changes the logo', $q$insert into storage.objects(bucket_id,name) values('logos','a0000000-0000-0000-0000-000000000001/x.png')$q$, 'no'),
 (7, 'blocked account leaves the club', 'delete from public.memberships where user_id=public.u(7)', 'yes'),
 (8, 'coach of a blocked club adds a player', $q$insert into public.players(organization_id,season,team,first_name,last_name) values('c0000000-0000-0000-0000-000000000001','2026-2027','C','x','x')$q$, 'no'),
 (1, 'club admin accepts a person', $q$update public.memberships set status='active' where user_id=public.u(5)$q$, 'yes'),
 (1, 'club admin removes a person', 'delete from public.memberships where user_id=public.u(4)', 'yes'),
 (1, 'club admin touches another club', $q$update public.memberships set role='coach' where organization_id='b0000000-0000-0000-0000-000000000001'$q$, 'no'),
 (1, 'club admin deletes their club', $q$delete from public.organizations where id='a0000000-0000-0000-0000-000000000001'$q$, 'yes'),
 (6, 'new person creates a club', $q$insert into public.organizations(name) values('X')$q$, 'yes'),
 (9, 'platform reads players', 'select 1 from public.players', 'yes'),
 (9, 'platform blocks a club', $q$update public.organizations set is_active=false$q$, 'yes')
), r as (select *, public.t_try(public.u(who), q) got from a)
select case when split_part(got, ' ', 1) = want then 'ok  ' else 'FAIL' end, what, got from r;
-- A delete without any filter must only reach the own team.
begin; select set_config('request.jwt.claim.sub', public.u(3)::text, true) \gset
set local role authenticated; delete from public.players; reset role;
select case when count(*) = 1 then 'ok  ' else 'FAIL' end, 'team A coach deletes without a filter: team B stays', count(*) from public.players where team = 'B'; rollback;
-- Personal data (step103): nothing opens until the club admin turns it on and the coach accepts too.
create or replace function public.t_line(who int, what text, q text, want text) returns text language sql as $$
  select case when split_part(g, ' ', 1) = want then 'ok  ' else 'FAIL' end || ' | ' || what || ' | ' || g from (select public.t_try(public.u(who), q) g) x $$;
create or replace function public.t_accept(who int, player text) returns text language plpgsql as $$
declare r text;
begin perform set_config('request.jwt.claim.sub', public.u(who)::text, true); r := public.accept_private_data(player::uuid, 'test'); perform set_config('request.jwt.claim.sub', '', true); return r; end $$;
-- Only the clubs of the list (step104): first none; then the club where the platform owner is admin.
select case when public.t_accept(1, 'd0000000-0000-0000-0000-00000000000a') = 'no' then 'ok  ' else 'FAIL' end || ' | personal data: a club outside the list cannot turn it on';
select public.t_line(1, 'personal data: a club admin adds the club to the list', $q$insert into public.private_data_clubs values ('a0000000-0000-0000-0000-000000000001')$q$, 'no');
select public.t_line(1, 'personal data: a club admin reads the list', 'select 1 from public.private_data_clubs', 'no');
insert into public.memberships (organization_id, user_id, role, status) values ('a0000000-0000-0000-0000-000000000001', public.u(9), 'admin', 'active');
\i database/migrations/step104_personal_data_only_some_clubs.sql
\i database/migrations/step105_phone_code_for_personal_data.sql
select set_config('request.jwt.claims', json_build_object('aal','aal2','amr',json_build_array(json_build_object('method','password','timestamp',extract(epoch from now())::bigint),json_build_object('method','totp','timestamp',extract(epoch from now())::bigint)))::text, false) \gset
delete from public.memberships where user_id = public.u(9);
select case when string_agg(organization_id::text, ',') = 'a0000000-0000-0000-0000-000000000001' then 'ok  ' else 'FAIL' end || ' | personal data: step104 opens only the club of the platform owner' from public.private_data_clubs;
select public.t_line(1, 'personal data: closed for the admin before accepting', 'select 1 from public.player_private', 'no');
select public.t_line(null, 'personal data: visitor asks to accept', $q$select public.accept_private_data('d0000000-0000-0000-0000-00000000000a','x')$q$, 'no');
select case when public.t_accept(3, 'd0000000-0000-0000-0000-00000000000a') = 'needs_admin' then 'ok  ' else 'FAIL' end || ' | personal data: a coach cannot turn it on alone';
select case when public.t_accept(2, 'd0000000-0000-0000-0000-00000000000a') = 'needs_admin' then 'ok  ' else 'FAIL' end || ' | personal data: the admin of one team cannot turn it on';
select public.t_line(3, 'personal data: coach writes an acceptance by hand', $q$insert into public.private_data_acceptances values ('a0000000-0000-0000-0000-000000000001', public.u(3), true, 'x')$q$, 'no');
select case when public.t_accept(1, 'd0000000-0000-0000-0000-00000000000a') = 'open' then 'ok  ' else 'FAIL' end || ' | personal data: the club admin turns it on';
select public.t_line(3, 'personal data: coach before accepting', 'select 1 from public.player_private', 'no');
select case when public.t_accept(3, 'd0000000-0000-0000-0000-00000000000a') = 'open' then 'ok  ' else 'FAIL' end || ' | personal data: the coach accepts';
select case when public.t_accept(3, 'd0000000-0000-0000-0000-00000000000b') = 'no' then 'ok  ' else 'FAIL' end || ' | personal data: not for a player of another team';
select public.t_line(3, 'personal data: coach reads own team', $q$select 1 from public.player_private where player_id='d0000000-0000-0000-0000-00000000000a'$q$, 'yes');
-- The code from the phone (step105): without a fresh one nothing opens, also after accepting.
select set_config('request.jwt.claims', '{}', false) \gset
select public.t_line(3, 'phone code: no code', $q$select 1 from public.player_private where player_id='d0000000-0000-0000-0000-00000000000a'$q$, 'no');
select public.t_line(3, 'phone code: editing without it', $q$update public.player_private set address='x' where player_id='d0000000-0000-0000-0000-00000000000a'$q$, 'no');
begin; select set_config('request.jwt.claim.sub', public.u(3)::text, true) \gset
select case when public.private_data_access('d0000000-0000-0000-0000-00000000000a') = 'code' then 'ok  ' else 'FAIL' end || ' | phone code: the app is told to ask for it'; rollback;
select set_config('request.jwt.claims', json_build_object('aal','aal2','amr',json_build_array(json_build_object('method','password','timestamp',extract(epoch from now())::bigint),json_build_object('method','totp','timestamp',extract(epoch from now())::bigint - 90000)))::text, false) \gset
select public.t_line(3, 'phone code: a code from yesterday', $q$select 1 from public.player_private where player_id='d0000000-0000-0000-0000-00000000000a'$q$, 'no');
select set_config('request.jwt.claims', json_build_object('aal','aal1','amr',json_build_array(json_build_object('method','password','timestamp',extract(epoch from now())::bigint),json_build_object('method','password','timestamp',extract(epoch from now())::bigint)))::text, false) \gset
select public.t_line(3, 'phone code: only a password', $q$select 1 from public.player_private where player_id='d0000000-0000-0000-0000-00000000000a'$q$, 'no');
select set_config('request.jwt.claims', json_build_object('aal','aal1','amr',json_build_array(json_build_object('method','password','timestamp',extract(epoch from now())::bigint),json_build_object('method','totp','timestamp',extract(epoch from now())::bigint)))::text, false) \gset
select public.t_line(3, 'phone code: a session without the second level', $q$select 1 from public.player_private where player_id='d0000000-0000-0000-0000-00000000000a'$q$, 'no');
select set_config('request.jwt.claims', '{"aal":"aal2","amr":["totp"]}', false) \gset
select public.t_line(3, 'phone code: strange data in the session', $q$select 1 from public.player_private where player_id='d0000000-0000-0000-0000-00000000000a'$q$, 'no');
select set_config('request.jwt.claims', json_build_object('aal','aal2','amr',json_build_array(json_build_object('method','password','timestamp',extract(epoch from now())::bigint),json_build_object('method','totp','timestamp',extract(epoch from now())::bigint)))::text, false) \gset
select public.t_line(3, 'phone code: a fresh code', $q$select 1 from public.player_private where player_id='d0000000-0000-0000-0000-00000000000a'$q$, 'yes');
select public.t_line(3, 'personal data: coach edits own team', $q$update public.player_private set address='x' where player_id='d0000000-0000-0000-0000-00000000000a'$q$, 'yes');
select public.t_line(3, 'personal data: coach reads another team', $q$select 1 from public.player_private where player_id='d0000000-0000-0000-0000-00000000000b'$q$, 'no');
select public.t_line(3, 'personal data: coach moves a row to another team', $q$update public.player_private set player_id='d0000000-0000-0000-0000-00000000000b' where player_id='d0000000-0000-0000-0000-00000000000a'$q$, 'no');
select public.t_line(6, 'personal data: another club', 'select 1 from public.player_private', 'no');
select public.t_line(7, 'personal data: blocked account', 'select 1 from public.player_private', 'no');
select public.t_line(5, 'personal data: waiting person', 'select 1 from public.player_private', 'no');
select public.t_line(9, 'personal data: the platform account', 'select 1 from public.player_private', 'no');
select public.t_line(null, 'personal data: visitor', 'select 1 from public.player_private', 'no');
select public.t_line(3, 'layout: reads that of another person', 'select 1 from public.user_layout', 'no');
select public.t_line(3, 'layout: writes that of another person', $q$insert into public.user_layout(user_id) values(public.u(4))$q$, 'no');
select public.t_line(3, 'layout: writes their own', $q$insert into public.user_layout(user_id) values(public.u(3))$q$, 'yes');
-- The club's own data of the players (step107)
select public.t_line(3, 'own data: coach adds a name', $q$insert into public.club_player_fields(organization_id,label) values('a0000000-0000-0000-0000-000000000001','Size')$q$, 'no');
select public.t_line(2, 'own data: admin of one team adds a name', $q$insert into public.club_player_fields(organization_id,label) values('a0000000-0000-0000-0000-000000000001','Size')$q$, 'no');
select public.t_line(6, 'own data: another club adds a name here', $q$insert into public.club_player_fields(organization_id,label) values('a0000000-0000-0000-0000-000000000001','Size')$q$, 'no');
select public.t_line(8, 'own data: blocked club adds a name', $q$insert into public.club_player_fields(organization_id,label) values('c0000000-0000-0000-0000-000000000001','Size')$q$, 'no');
select public.t_line(null, 'own data: visitor adds a name', $q$insert into public.club_player_fields(organization_id,label) values('a0000000-0000-0000-0000-000000000001','Size')$q$, 'no');
select public.t_line(1, 'own data: club admin adds a name', $q$insert into public.club_player_fields(organization_id,label) values('a0000000-0000-0000-0000-000000000001','Size')$q$, 'yes');
insert into public.club_player_fields(id,organization_id,label) values('f0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','Shirt');
select public.t_line(6, 'own data: another club reads the names', $q$select 1 from public.club_player_fields$q$, 'no');
select public.t_line(5, 'own data: waiting person reads the names', $q$select 1 from public.club_player_fields$q$, 'no');
select public.t_line(3, 'own data: coach reads the names', $q$select 1 from public.club_player_fields$q$, 'yes');
select public.t_line(3, 'own data: coach removes a name', $q$delete from public.club_player_fields where id='f0000000-0000-0000-0000-000000000001'$q$, 'no');
select public.t_line(3, 'own data: coach writes in own team', $q$select 1 where public.set_player_extra('d0000000-0000-0000-0000-00000000000a','f0000000-0000-0000-0000-000000000001','M')$q$, 'yes');
select public.t_line(3, 'own data: coach writes in another team', $q$select 1 where public.set_player_extra('d0000000-0000-0000-0000-00000000000b','f0000000-0000-0000-0000-000000000001','M')$q$, 'no');
select public.t_line(6, 'own data: another club writes', $q$select 1 where public.set_player_extra('d0000000-0000-0000-0000-00000000000a','f0000000-0000-0000-0000-000000000001','M')$q$, 'no');
select public.t_line(7, 'own data: blocked account writes', $q$select 1 where public.set_player_extra('d0000000-0000-0000-0000-00000000000a','f0000000-0000-0000-0000-000000000001','M')$q$, 'no');
select public.t_line(1, 'own data: a name that does not exist', $q$select 1 where public.set_player_extra('d0000000-0000-0000-0000-00000000000a','f0000000-0000-0000-0000-000000000009','M')$q$, 'no');
select public.t_line(3, 'own data: coach knows if the club has personal data', $q$select 1 where public.club_has_private_data('a0000000-0000-0000-0000-000000000001')$q$, 'yes');
select public.t_line(6, 'own data: another club does not', $q$select 1 where public.club_has_private_data('a0000000-0000-0000-0000-000000000001')$q$, 'no');
update public.players set extra = jsonb_build_object('f0000000-0000-0000-0000-000000000001','M','other','x') where id='d0000000-0000-0000-0000-00000000000a';
delete from public.club_player_fields where id='f0000000-0000-0000-0000-000000000001';
select case when extra = '{"other":"x"}' then 'ok  ' else 'FAIL' end || ' | own data: removing a name removes what was written, and only that' from public.players where id='d0000000-0000-0000-0000-00000000000a';
insert into public.club_player_fields(organization_id,label) select 'a0000000-0000-0000-0000-000000000001', 'n' || n from generate_series(1,10) n;
select public.t_line(1, 'own data: an eleventh name', $q$insert into public.club_player_fields(organization_id,label) values('a0000000-0000-0000-0000-000000000001','Size')$q$, 'no');
delete from public.players where id = 'd0000000-0000-0000-0000-00000000000a';
select case when count(*) = 0 then 'ok  ' else 'FAIL' end || ' | personal data: goes when the player is deleted' from public.player_private where player_id = 'd0000000-0000-0000-0000-00000000000a';
