\set ON_ERROR_STOP 1
-- Туслах: SQL-ийг тодорхой role/хэрэглэгчээр ажиллуулж, алдааны мессежийг буцаана
create or replace function pg_temp.try(p_role text, p_uid uuid, p_sql text) returns text
language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  execute format('set local role %I', p_role);
  begin
    execute p_sql into r;
    reset role;
    return 'ok:' || coalesce(r, 'null');
  exception when others then
    reset role;
    return 'err:' || sqlerrm;
  end;
end $$;

create or replace function pg_temp.check(p_name text, p_got text, p_want text) returns void
language plpgsql as $$
begin
  if p_got like p_want then raise notice 'PASS  %', p_name;
  else raise exception 'FAIL  % — хүлээсэн: %, ирсэн: %', p_name, p_want, p_got; end if;
end $$;

insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');
insert into public.profiles (id, name, tag) values
  ('11111111-1111-1111-1111-111111111111', 'Alice', 111111),
  ('22222222-2222-2222-2222-222222222222', 'Bob', 222222);

do $$
declare
  a uuid := '11111111-1111-1111-1111-111111111111';
  b uuid := '22222222-2222-2222-2222-222222222222';
  r text; run uuid; run2 uuid; i int;
begin
  -- Эрх
  perform pg_temp.check('anon start_run хориглогдоно', pg_temp.try('anon', null, 'select public.start_run()::text'), 'err:permission denied%');
  perform pg_temp.check('anon submit_score хориглогдоно', pg_temp.try('anon', null, $q$select public.submit_score(gen_random_uuid(), 1)::text$q$), 'err:permission denied%');
  perform pg_temp.check('нэвтрээгүй authenticated', pg_temp.try('authenticated', null, 'select public.start_run()::text'), 'err:not_authenticated');
  perform pg_temp.check('game_runs-ыг шууд унших хориотой', pg_temp.try('authenticated', a, 'select count(*)::text from public.game_runs'), 'err:permission denied%');
  perform pg_temp.check('game_runs-д шууд бичих хориотой', pg_temp.try('authenticated', a, $q$insert into public.game_runs (user_id, started_at) values (auth.uid(), now() - interval '1 hour') returning id::text$q$), 'err:permission denied%');
  perform pg_temp.check('хуучин submit_score(int) устсан', pg_temp.try('authenticated', a, 'select public.submit_score(5)::text'), 'err:function public.submit_score(integer) does not exist%');

  -- Хэвийн урсгал
  r := pg_temp.try('authenticated', a, 'select public.start_run()::text');
  perform pg_temp.check('start_run uuid буцаана', r, 'ok:________-____-____-____-____________');
  run := substr(r, 4)::uuid;
  perform pg_temp.check('шууд 3 оноо = хэт хурдан', pg_temp.try('authenticated', a, format('select public.submit_score(%L, 3)::text', run)), 'err:implausible_score');
  perform pg_temp.check('татгалзсан run дахин ашиглах боломжтой хэвээр', pg_temp.try('authenticated', a, format('select public.submit_score(%L, 2)::text', run)), 'ok:2');
  perform pg_temp.check('нэг run-ийг 2 дахь удаа ашиглах', pg_temp.try('authenticated', a, format('select public.submit_score(%L, 1)::text', run)), 'err:run_used');

  -- Хугацааны хязгаар: 100 с → дээд тал нь floor(115)+2 = 117
  run := substr(pg_temp.try('authenticated', a, 'select public.start_run()::text'), 4)::uuid;
  update public.game_runs set started_at = now() - interval '100 seconds' where id = run;
  perform pg_temp.check('100 с, 118 оноо татгалзана', pg_temp.try('authenticated', a, format('select public.submit_score(%L, 118)::text', run)), 'err:implausible_score');
  perform pg_temp.check('100 с, 117 оноо зөвшөөрнө', pg_temp.try('authenticated', a, format('select public.submit_score(%L, 117)::text', run)), 'ok:117');

  -- Шилдэг оноо буурахгүй
  run := substr(pg_temp.try('authenticated', a, 'select public.start_run()::text'), 4)::uuid;
  update public.game_runs set started_at = now() - interval '60 seconds' where id = run;
  perform pg_temp.check('бага оноо шилдгийг бууруулахгүй', pg_temp.try('authenticated', a, format('select public.submit_score(%L, 10)::text', run)), 'ok:117');

  -- Бусдын run, байхгүй run
  run := substr(pg_temp.try('authenticated', a, 'select public.start_run()::text'), 4)::uuid;
  perform pg_temp.check('Bob нь Alice-ийн run-ийг ашиглах', pg_temp.try('authenticated', b, format('select public.submit_score(%L, 1)::text', run)), 'err:invalid_run');
  perform pg_temp.check('байхгүй run', pg_temp.try('authenticated', a, 'select public.submit_score(gen_random_uuid(), 1)::text'), 'err:invalid_run');
  perform pg_temp.check('null run', pg_temp.try('authenticated', a, 'select public.submit_score(null, 1)::text'), 'err:invalid_run');

  -- Буруу оноо
  perform pg_temp.check('сөрөг оноо', pg_temp.try('authenticated', a, format('select public.submit_score(%L, -1)::text', run)), 'err:invalid_score');
  perform pg_temp.check('10001 оноо', pg_temp.try('authenticated', a, format('select public.submit_score(%L, 10001)::text', run)), 'err:invalid_score');
  perform pg_temp.check('null оноо', pg_temp.try('authenticated', a, format('select public.submit_score(%L, null)::text', run)), 'err:invalid_score');

  -- Хугацаа дууссан run
  update public.game_runs set started_at = now() - interval '7 hours' where id = run;
  perform pg_temp.check('7 цагийн өмнөх run', pg_temp.try('authenticated', a, format('select public.submit_score(%L, 1)::text', run)), 'err:run_expired');

  -- 1 өдрөөс хуучин run start_run үед устна
  update public.game_runs set started_at = now() - interval '2 days' where id = run;
  perform pg_temp.try('authenticated', a, 'select public.start_run()::text');
  perform pg_temp.check('хуучин run цэвэрлэгдсэн', (select count(*)::text from public.game_runs where id = run), '0');

  -- Rate limit: минутад 30
  delete from public.game_runs where user_id = b;
  for i in 1..30 loop perform pg_temp.try('authenticated', b, 'select public.start_run()::text'); end loop;
  perform pg_temp.check('31 дэх start_run хязгаарлагдана', pg_temp.try('authenticated', b, 'select public.start_run()::text'), 'err:rate_limited');
  perform pg_temp.check('Alice хязгаарт өртөхгүй', pg_temp.try('authenticated', a, 'select public.start_run()::text'), 'ok:%');

  -- Профайлгүй хэрэглэгч: алдаагүй, 0 буцаана
  insert into auth.users (id) values ('33333333-3333-3333-3333-333333333333');
  run := substr(pg_temp.try('authenticated', '33333333-3333-3333-3333-333333333333', 'select public.start_run()::text'), 4)::uuid;
  perform pg_temp.check('профайлгүй хэрэглэгч 0 авна', pg_temp.try('authenticated', '33333333-3333-3333-3333-333333333333', format('select public.submit_score(%L, 1)::text', run)), 'ok:0');

  -- Бүртгэл устгахад run-ууд устна
  perform pg_temp.try('authenticated', b, 'select public.delete_account()::text');
  perform pg_temp.check('бүртгэл устгахад run-ууд устсан', (select count(*)::text from public.game_runs where user_id = b), '0');

  -- Leaderboard
  perform pg_temp.check('leaderboard-д Alice 117', (select name || ':' || best_score from public.leaderboard limit 1), 'Alice:117');
end $$;
