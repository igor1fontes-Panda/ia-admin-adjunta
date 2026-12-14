# Neon Data API deny-by-default hardening

## Scope

The 14 December 2026 read-only inspection of Neon production found 11 public tables with RLS disabled, 44 table-level CRUD grants to `authenticated`, and default privileges granting future table/sequence access to that role. The `anonymous` and `authenticated` roles do not have `BYPASSRLS`; all inspected tables are owned by `neondb_owner`, which has `BYPASSRLS`.

The current application data layer uses same-origin `/api/*` routes and server-side Drizzle. The server connection is expected to use the owning `neondb_owner` role. The Neon Data API is not required for the dashboard's browser data path.

## Proposed change

- Revoke table CRUD and sequence privileges from `PUBLIC`, `anonymous`, and `authenticated`.
- Remove corresponding default table/sequence privileges for future objects created by `neondb_owner`.
- Enable RLS on the 11 inspected public tables without adding policies. This makes access through the Data API deny-by-default.
- Do not enable FORCE ROW LEVEL SECURITY. The server-side owner connection must retain its existing owner/bypass behavior.
- Do not modify the `neon_auth` schema, identities, sessions, credentials, Data API service settings, or production data.

## Execution boundary

These SQL files are review artifacts only. They are not wired into `db:push`, Drizzle migrations, GitHub Actions, or deployment workflows; no automatic process applies them.

## Files

- `neon_data_api_deny_by_default.sql`: candidate transactional patch with preflight guards.
- `tests/neon_data_api_deny_by_default.assertions.sql`: read-only metadata contract test.
- `rollback/neon_data_api_deny_by_default.sql`: isolated-branch rollback for the inspected prior grants.

## Required validation before any deployment

1. Apply the candidate patch only to a disposable, non-production Neon branch after human review.
2. Run the assertion script and verify all checks pass.
3. Exercise the dashboard and every server-side API using the intended application database role.
4. Confirm direct Data API requests as anonymous and authenticated users cannot read or mutate any listed table.
5. Verify no legacy integration depends on direct Data API access.
6. Inspect the exact diff and rollback behavior.
7. Obtain separate explicit authorization before any production database action.

No database branch was created and no SQL was executed by this PR preparation.
