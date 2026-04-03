# Supabase Store Setup

Adam can keep its activity log, bounty history, payout totals, and treasury credits in Supabase instead of the local sqlite file.

## 1. Apply the schema

Open the Supabase SQL editor for project `uqimrmifolexeyxqplag` and run:

- [`supabase/migrations/20260403_000001_project_store.up.sql`](../supabase/migrations/20260403_000001_project_store.up.sql)

If you ever need to remove the schema, use:

- [`supabase/migrations/20260403_000001_project_store.down.sql`](../supabase/migrations/20260403_000001_project_store.down.sql)

## 2. Enable the Supabase driver

Set these in `.env.local`:

```env
PROJECT_STORE_DRIVER=supabase
NEXT_PUBLIC_SUPABASE_URL=https://uqimrmifolexeyxqplag.supabase.co
SUPABASE_SECRET_KEY=...
# optional fallback
SUPABASE_SERVICE_ROLE_KEY=...
SUPABASE_SCHEMA=public
```

Keep `PROJECT_STORE_SQLITE_PATH` only if you want the local sqlite fallback for local-only runs.

## 3. Restart the backend

```bash
bun run start
```

## 4. Verify

Check:

- `GET /health` returns `storage.driver = "supabase"`
- `GET /api/v1/dashboard/state` returns the same activity / payout data after a restart

## Notes

- The frontend still reads from the backend API, not from Supabase directly.
- The Supabase tables use RLS with no public policies, so the backend should use a server-side key only.
