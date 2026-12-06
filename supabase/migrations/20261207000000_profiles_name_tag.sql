-- Тоглогчийн профайл: Нэр#123456 (нэр давхардаж болно, нэр+код давхардахгүй)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null
    check (name ~ '^[A-Za-zА-Яа-яЁёӨөҮү0-9_]{3,16}$'),
  tag integer not null check (tag between 100000 and 999999),
  best_score integer not null default 0 check (best_score >= 0),
  lang text not null default 'mn' check (lang in ('mn', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_name_tag_key on public.profiles (lower(name), tag);
create index profiles_best_score_idx on public.profiles (best_score desc);

alter table public.profiles enable row level security;

-- Нэр, код, оноо нь leaderboard-д нийтэд харагдана
create policy "profiles are readable by everyone"
  on public.profiles for select
  to anon, authenticated
  using (true);
-- insert/update/delete бодлого байхгүй: зөвхөн доорх функцээр өөрчлөгдөнө

-- Нэр авах/солих: шинэ санамсаргүй 6 оронтой код олгоно
create or replace function public.claim_name(p_name text)
returns table (name text, tag integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(p_name);
  v_tag integer;
  i integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_name !~ '^[A-Za-zА-Яа-яЁёӨөҮү0-9_]{3,16}$' then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  for i in 1..30 loop
    v_tag := 100000 + floor(random() * 900000)::integer;
    begin
      insert into public.profiles as p (id, name, tag)
      values (v_uid, v_name, v_tag)
      on conflict (id) do update
        set name = excluded.name, tag = excluded.tag, updated_at = now();
      return query select v_name, v_tag;
      return;
    exception when unique_violation then
      -- энэ нэр+код аль хэдийн байна, дахин оролдоно
    end;
  end loop;
  raise exception 'name_full' using errcode = '23505';
end;
$$;

-- Шилдэг оноо хадгалах (зөвхөн өсөх тохиолдолд)
create or replace function public.submit_score(p_score integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_best integer;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_score < 0 or p_score > 10000 then
    raise exception 'invalid_score' using errcode = '22023';
  end if;
  update public.profiles
     set best_score = greatest(best_score, p_score), updated_at = now()
   where id = auth.uid()
  returning best_score into v_best;
  return v_best;
end;
$$;

-- Бүртгэлээ бүрэн устгах (App Store / Play Store шаардлага)
create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.claim_name(text) from public, anon;
revoke all on function public.submit_score(integer) from public, anon;
revoke all on function public.delete_account() from public, anon;
grant execute on function public.claim_name(text) to authenticated;
grant execute on function public.submit_score(integer) to authenticated;
grant execute on function public.delete_account() to authenticated;

-- Шилдэг 50
create view public.leaderboard
with (security_invoker = true) as
  select name, tag, best_score
    from public.profiles
   where best_score > 0
   order by best_score desc, updated_at asc
   limit 50;

grant select on public.leaderboard to anon, authenticated;
