-- Ejecutar por un operador autorizado, después de las migraciones de Prisma.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('player-photos','player-photos',true,800000,array['image/jpeg','image/png'])
on conflict (id) do nothing;
create or replace function public.can_upload_player_photo(object_name text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from core.club_members m join players.players p on p.club_id=m.club_id
 where m.user_id=(select auth.uid()) and m.active and m.roles && array['CLUB_ADMIN','SUPER_ADMIN']
 and m.club_id::text=split_part(object_name,'/',1) and p.id::text=split_part(object_name,'/',2))
$$;
revoke all on function public.can_upload_player_photo(text) from public;
grant execute on function public.can_upload_player_photo(text) to authenticated;
create policy club_admin_photo_upload on storage.objects for insert to authenticated
 with check(bucket_id='player-photos' and public.can_upload_player_photo(name));
create table public.club_updates(club_slug text primary key, changed_at timestamptz not null default now());
alter table public.club_updates enable row level security;
grant select on public.club_updates to anon, authenticated;
revoke insert,update,delete on public.club_updates from anon, authenticated;
create policy public_scoreboard on public.club_updates for select using(true);
alter publication supabase_realtime add table public.club_updates;
create function system.notify_scoreboard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from competitions.tournaments where id=new.tournament_id and club_id=new.club_id and public) then
 insert into public.club_updates(club_slug) select slug from core.clubs where id=new.club_id
 on conflict(club_slug) do update set changed_at=clock_timestamp();
 end if;
 return new;
end $$;
create trigger game_scoreboard after insert or update on games.games for each row execute function system.notify_scoreboard();
commit;
