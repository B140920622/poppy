-- Найз дагах (нэг талын follow). Хүсэлт/зөвшөөрөл, мессеж байхгүй:
-- зөвхөн дагасан хүмүүсийнхээ нэр, оноог "Найзууд" самбарт харна.
create table public.follows (
  follower uuid not null references auth.users (id) on delete cascade,
  followee uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, followee),
  check (follower <> followee)
);
create index follows_followee_idx on public.follows (followee);

alter table public.follows enable row level security;
-- Хэн хэнийг дагадгийг зөвхөн өөрөө харна. Бичих эрх зөвхөн доорх функцээр.
create policy "read own follows"
  on public.follows for select
  to authenticated
  using (follower = (select auth.uid()));

-- Нэр#код-оор дагах. Хамгийн ихдээ 200 хүн.
create or replace function public.follow_player(p_name text, p_tag integer)
returns table (name text, tag integer, best_score integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_target uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select p.id into v_target
    from public.profiles p
   where lower(p.name) = lower(btrim(p_name)) and p.tag = p_tag;
  if v_target is null then
    raise exception 'player_not_found' using errcode = 'P0002';
  end if;
  if v_target = v_uid then
    raise exception 'cannot_follow_self' using errcode = '22023';
  end if;
  if (select count(*) from public.follows f where f.follower = v_uid) >= 200 then
    raise exception 'follow_limit' using errcode = '54000';
  end if;
  insert into public.follows (follower, followee) values (v_uid, v_target)
  on conflict do nothing;
  return query select p.name, p.tag, p.best_score from public.profiles p where p.id = v_target;
end;
$$;

create or replace function public.unfollow_player(p_name text, p_tag integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  delete from public.follows f
   using public.profiles p
   where f.follower = auth.uid()
     and f.followee = p.id
     and lower(p.name) = lower(btrim(p_name))
     and p.tag = p_tag;
end;
$$;

-- Өөрөө болон дагадаг хүмүүсийн самбар
create or replace function public.friends_leaderboard()
returns table (name text, tag integer, best_score integer, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.name, p.tag, p.best_score, p.id = auth.uid()
    from public.profiles p
   where p.id = auth.uid()
      or p.id in (select f.followee from public.follows f where f.follower = auth.uid())
   order by p.best_score desc, p.updated_at asc
   limit 200;
$$;

revoke all on function public.follow_player(text, integer) from public, anon;
revoke all on function public.unfollow_player(text, integer) from public, anon;
revoke all on function public.friends_leaderboard() from public, anon;
grant execute on function public.follow_player(text, integer) to authenticated;
grant execute on function public.unfollow_player(text, integer) to authenticated;
grant execute on function public.friends_leaderboard() to authenticated;
