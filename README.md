# NEVESHA

A cloud-first market intelligence dashboard.

## Stack

- React + Vite
- Express
- Neon PostgreSQL using `pg`
- Render web service

## Deploy on Render

1. In Render, create a new Blueprint and select the `WebAgency-spec/NEVESHA` GitHub repository.
2. Render reads the root `render.yaml` and proposes the `nevesha` web service.
3. During setup, provide `DATABASE_URL` using the pooled connection string from the Neon Console. Keep it in Render's Environment settings; never commit it to GitHub.
4. Deploy the Blueprint. Later commits to `main` can trigger automatic deploys.

## Neon connection

In Neon Console, choose the project, branch, database and role, then use **Connect** and copy the pooled connection string. Add it to Render as the `DATABASE_URL` secret environment variable. Keep the connection string private.

When the server starts with `DATABASE_URL` configured, it runs the idempotent schema in `db/schema.sql`. The dashboard's infrastructure panel checks the API and database at `/api/status`.

## Important

- `/api/health` is the Render liveness endpoint and does not expose secrets.
- `/api/status` reports whether Neon is connected and whether the initial schema is ready.
- No live market feed is configured yet. Market values will not be fabricated or presented as live.
- Passwords must only ever be stored as secure password hashes; never store plaintext passwords.
