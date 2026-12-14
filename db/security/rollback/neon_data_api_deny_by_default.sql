-- Rollback for neon_data_api_deny_by_default.sql.
-- Run ONLY on the same isolated validation branch after confirming this is the
-- intended pre-change state. Never use as an automatic production rollback.

BEGIN;

ALTER TABLE public."account" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_log DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_memory DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_status DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.playing_with_neon DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."session" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."user" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."verification" DISABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public."account",
  public.activity_log,
  public.agent_memory,
  public.clients,
  public.delivery_status,
  public.leads,
  public.orders,
  public.playing_with_neon,
  public."session",
  public."user",
  public.verification
TO authenticated;

GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT ALL ON TABLES TO authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO authenticated;

COMMIT;
