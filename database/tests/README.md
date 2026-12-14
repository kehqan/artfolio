# Database tests

Checks the access rules in Supabase (who can read and change what) by building
a throwaway Postgres database from this repo's SQL and acting as visitors,
members and admins.

```bash
# any local Postgres 15+ you don't mind writing to
PGHOST=localhost PGUSER=postgres PGPASSWORD=postgres npm run test:db
```

- `supabase_stub.sql` stands in for the Supabase platform (roles, `auth`, storage, cron, net). Never run it on Supabase.
- `load_order.txt` lists the SQL files in the order they ran on the live database. **Add every new migration here**, or CI won't load it.
- `seed.sql` makes four people: A (artist), B (venue), C (another artist), D (admin), and two works by A (one public, one Only me).
- Each `NN_topic.test.sql` runs in one transaction that is rolled back. Use `test.allowed(sql, name)`, `test.refused(sql, name)` and `test.ok(condition, name)` from `helpers.sql`.

CI runs these on every pull request (`.github/workflows/ci.yml`), along with `npm run typecheck` and `npm run i18n:check`.
