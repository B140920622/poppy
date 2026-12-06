# DB тест (Supabase-гүйгээр, энгийн PostgreSQL 15+)

```sh
createdb poppy_test
psql -d poppy_test -f supabase/tests/auth_stub.sql      # auth.users, auth.uid(), anon/authenticated
for f in supabase/migrations/*.sql; do psql -v ON_ERROR_STOP=1 -d poppy_test -f "$f"; done
psql -v ON_ERROR_STOP=1 -d poppy_test -f supabase/tests/score_runs.test.sql
```

Бүх мөр `PASS` гэж гарна; аль нэг нь бүтэлгүйтвэл `FAIL` алдаагаар зогсоно.
