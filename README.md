# NEVESHA

A cloud-first market intelligence dashboard.

## Stack

- React + Vite
- Express 5
- Better Auth for email/password authentication and sessions
- Neon PostgreSQL
- Render web service

## Render deployment

1. Create a Render Blueprint from the `WebAgency-spec/NEVESHA` GitHub repository.
2. Render reads `render.yaml` and proposes the `nevesha` web service.
3. Add the three prompted secrets:
   - `DATABASE_URL`: Neon pooled PostgreSQL connection string.
   - `BETTER_AUTH_SECRET`: unique random secret of at least 32 characters.
   - `BETTER_AUTH_URL`: the exact public HTTPS URL assigned to the Render service.
4. Deploy the Blueprint. Commits to `main` are configured for automatic deployment.

## Neon connection

In Neon Console, select the project, branch, database and role. Open **Connect**, enable the pooled connection option, and copy the PostgreSQL connection string. Add it to Render as `DATABASE_URL`; never commit it to GitHub.

On startup, the server applies Better Auth's built-in PostgreSQL migrations, then creates NEVESHA's own watchlist and simulated-position tables. Better Auth owns the `user`, `session`, `account` and `verification` tables.

## Authentication

- Better Auth serves endpoints under `/api/auth/*`.
- Email/password sign-up and sign-in are enabled.
- The React client uses same-origin requests and secure session cookies.
- Passwords are managed by Better Auth; NEVESHA does not store plaintext passwords.
- Keep `BETTER_AUTH_SECRET` private and stable. Rotating it can invalidate existing sessions unless the documented secret-rotation process is used.

## Health checks

- `/api/health`: Render liveness endpoint.
- `/api/status`: reports API, Neon and schema readiness.

No live market feed is configured yet. Market values will not be fabricated or presented as live.
