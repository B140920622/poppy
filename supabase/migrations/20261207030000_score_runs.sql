-- Онооны хамгаалалт: тоглолт бүрийг server дээр бүртгэж, оноог
-- зарцуулсан бодит хугацаатай нь харьцуулж шалгана.
--
-- Тоглоомын физикээр нэг оноо авахад дор хаяж SPACING / SPEED_MAX
-- = 235 / 245 ≈ 0.96 с шаардлагатай. Бид 1.15 оноо/с хүртэл зөвшөөрч,
-- эхний баганын зайд +2 оноо хасагдуулна (хуурамч сөрөг үр дүн гаргахгүйн тулд).
--
-- Хязгаарлалт: энэ нь гараар илгээсэн хуурамч оноог (жишээ нь 9999)
-- хаадаг ч бодит хугацаагаар хүлээдэг скриптийг бүрэн хаахгүй.
-- Бүрэн хамгаалалтад replay (оролтын бичлэг) server дээр дахин тоглуулж шалгах хэрэгтэй.

create table public.game_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  score integer check (score >= 0)
);

create index game_runs_user_started_idx on public.game_runs (user_id, started_at desc);

-- Хүснэгтэд шууд хандах эрхгүй: зөвхөн доорх функцуудаар дамжина
alter table public.game_runs enable row level security;
revoke all on table public.game_runs from public, anon, authenticated;

-- Тоглолт эхлэхэд дуудна. run id буцаана.
create or replace function public.start_run()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_recent integer;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Хуучин бүртгэлийг цэвэрлэнэ (хүснэгт хязгааргүй өсөхгүй)
  delete from public.game_runs
   where user_id = auth.uid()
     and started_at < now() - interval '1 day';

  -- Spam-аас сэргийлнэ: минутад 30-аас олон тоглолт эхлэх боломжгүй
  select count(*) into v_recent
    from public.game_runs
   where user_id = auth.uid()
     and started_at > now() - interval '1 minute';
  if v_recent >= 30 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  insert into public.game_runs (user_id) values (auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

-- Хуучин (шалгалтгүй) функцийг устгана
drop function if exists public.submit_score(integer);

-- Тоглолт дууссаны дараа оноо илгээнэ. Шилдэг оноог буцаана.
create or replace function public.submit_score(p_run uuid, p_score integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.game_runs%rowtype;
  v_elapsed numeric;  -- double precision биш: 100 * 1.15 = 114.999… болох алдаанаас сэргийлнэ
  v_best integer;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_score is null or p_score < 0 or p_score > 10000 then
    raise exception 'invalid_score' using errcode = '22023';
  end if;

  -- Мөрийг түгжиж, нэг run-ийг хоёр удаа ашиглахаас сэргийлнэ
  select * into v_run
    from public.game_runs
   where id = p_run and user_id = auth.uid()
   for update;
  if not found then
    raise exception 'invalid_run' using errcode = '22023';
  end if;
  if v_run.finished_at is not null then
    raise exception 'run_used' using errcode = '22023';
  end if;

  v_elapsed := extract(epoch from (now() - v_run.started_at));
  if v_elapsed > 6 * 3600 then
    raise exception 'run_expired' using errcode = '22023';
  end if;
  if p_score > floor(v_elapsed * 1.15) + 2 then
    raise exception 'implausible_score' using errcode = '22023';
  end if;

  update public.game_runs
     set finished_at = now(), score = p_score
   where id = v_run.id;

  update public.profiles
     set best_score = greatest(best_score, p_score), updated_at = now()
   where id = auth.uid()
  returning best_score into v_best;
  return coalesce(v_best, 0);
end;
$$;

revoke all on function public.start_run() from public, anon;
revoke all on function public.submit_score(uuid, integer) from public, anon;
grant execute on function public.start_run() to authenticated;
grant execute on function public.submit_score(uuid, integer) to authenticated;
