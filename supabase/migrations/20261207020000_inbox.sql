-- Апп доторх мэдэгдлийн хайрцаг.
-- 1) notifications: тухайн тоглогчид зориулсан мэдэгдэл (жишээ: таныг дагалаа)
-- 2) announcements: хөгжүүлэгчийн бүх хүнд зориулсан мэдээ (SQL Editor-оос нэмнэ)
-- follows.sql-ийн дараа ажиллуулна.

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('follow')),
  actor_name text not null,
  actor_tag integer not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
create policy "read own notifications"
  on public.notifications for select
  to authenticated
  using (user_id = (select auth.uid()));

create table public.announcements (
  id bigint generated always as identity primary key,
  title_mn text not null,
  body_mn text not null,
  title_en text not null,
  body_en text not null,
  created_at timestamptz not null default now()
);
alter table public.announcements enable row level security;
create policy "announcements are public"
  on public.announcements for select
  to anon, authenticated
  using (true);

-- Хэн нэгэн дагахад дагуулсан хүнд мэдэгдэл үүсгэнэ.
-- Дагаад болиод дахин дагах замаар спам хийхээс сэргийлж 24 цагт нэг удаа л үүсгэнэ.
create or replace function public.notify_follow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_tag integer;
begin
  select p.name, p.tag into v_name, v_tag from public.profiles p where p.id = new.follower;
  if v_name is null then return new; end if;
  if exists (
    select 1 from public.notifications n
     where n.user_id = new.followee and n.kind = 'follow'
       and n.actor_name = v_name and n.actor_tag = v_tag
       and n.created_at > now() - interval '24 hours'
  ) then
    return new;
  end if;
  insert into public.notifications (user_id, kind, actor_name, actor_tag)
  values (new.followee, 'follow', v_name, v_tag);
  return new;
end;
$$;

create trigger follows_notify
  after insert on public.follows
  for each row execute function public.notify_follow();

-- Бүгдийг уншсан гэж тэмдэглэх
create or replace function public.mark_notifications_read()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null;
$$;

revoke all on function public.notify_follow() from public, anon, authenticated;
revoke all on function public.mark_notifications_read() from public, anon;
grant execute on function public.mark_notifications_read() to authenticated;

-- Хөгжүүлэгчийн мэдээ нэмэх жишээ (SQL Editor дээр):
-- insert into public.announcements (title_mn, body_mn, title_en, body_en)
-- values ('Шинэ ертөнц!', 'Япон ертөнц нэмэгдлээ.', 'New world!', 'Japan world is here.');

insert into public.announcements (title_mn, body_mn, title_en, body_en)
values ('Poppy-д тавтай морил!', 'Шувуугаа сонгоод, найзуудаа дагаж, сансар хүртэл нисээрэй.',
        'Welcome to Poppy!', 'Pick your bird, follow your friends and fly all the way to space.');
