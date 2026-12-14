-- Candidate hardening for the Neon public Data API.
-- Apply ONLY to a disposable/non-production validation branch after review.
-- No policies are created: anonymous/authenticated Data API roles are denied by default.
-- The application server continues to use the neondb_owner role, which owns these tables
-- and has BYPASSRLS; do not grant that capability to application-facing roles.

BEGIN;

DO $preflight$
DECLARE
  expected_tables text[] := ARRAY[
    'account',
    'activity_log',
    'agent_memory',
    'clients',
    'delivery_status',
    'leads',
    'orders',
    'playing_with_neon',
    'session',
    'user',
    'verification'
  ];
  missing_tables text[];
BEGIN
  IF current_user <> 'neondb_owner' THEN
    RAISE EXCEPTION 'Expected migration role neondb_owner, got %', current_user;
  END IF;

  SELECT array_agg(expected.table_name)
  INTO missing_tables
  FROM unnest(expected_tables) AS expected(table_name)
  WHERE to_regclass(format('public.%I', expected.table_name)) IS NULL;

  IF missing_tables IS NOT NULL THEN
    RAISE EXCEPTION 'Neon hardening preflight: missing public tables: %', missing_tables;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anonymous')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    RAISE EXCEPTION 'Neon hardening preflight: expected Data API roles are missing';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_roles
    WHERE rolname IN ('anonymous', 'authenticated')
      AND rolbypassrls
  ) THEN
    RAISE EXCEPTION 'Neon hardening preflight: a Data API role can bypass RLS';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_roles owner_role ON owner_role.oid = c.relowner
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND c.relname = ANY(expected_tables)
      AND owner_role.rolname <> 'neondb_owner'
  ) THEN
    RAISE EXCEPTION 'Neon hardening preflight: public table ownership differs from expected role';
  END IF;
END
$preflight$;

REVOKE ALL PRIVILEGES ON TABLE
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
FROM PUBLIC, anonymous, authenticated;

REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public
FROM PUBLIC, anonymous, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anonymous, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM PUBLIC, anonymous, authenticated;

ALTER TABLE public."account" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playing_with_neon ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."session" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."user" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."verification" ENABLE ROW LEVEL SECURITY;

COMMIT;
