begin;

create table gq_social.profile_photos (
  person uuid primary key references gq_social.profiles(id) on delete cascade,
  avatar integer not null check (avatar between 0 and 3),
  photo text check (length(photo) <= 180000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$')
);
revoke all on gq_social.profile_photos from public, anon, authenticated;

create function public.gymquest_profile_photo(avatar_index integer, image text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  insert into gq_social.profile_photos(person, avatar, photo) values (me, avatar_index, image)
    on conflict (person) do update set avatar = excluded.avatar, photo = excluded.photo;
end;
$$;

create function public.gymquest_profile_photos(people uuid[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.person, 'avatar', p.avatar, 'photo', p.photo)), '[]'::jsonb)
  from (select distinct id from unnest(people[1:30]) as requested(id)) r
  join gq_social.profile_photos p on p.person = r.id
  where auth.uid() is not null and (p.person = auth.uid() or gq_social.friends(auth.uid(), p.person))
$$;

revoke all on function public.gymquest_profile_photo(integer,text), public.gymquest_profile_photos(uuid[]) from public, anon, authenticated;
grant execute on function public.gymquest_profile_photo(integer,text), public.gymquest_profile_photos(uuid[]) to authenticated;
notify pgrst, 'reload schema';
commit;
