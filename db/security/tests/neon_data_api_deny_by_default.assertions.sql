-- Run only against a disposable/non-production Neon validation branch
-- after neon_data_api_deny_by_default.sql has been applied.
-- This is a metadata contract test; it performs no writes.

DO $verify$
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
BEGIN
  IF EXISTS (
    SELECT 1
    FROM unnest(expected_tables) AS expected(table_name)
    LEFT JOIN pg_class c
      ON c.relnamespace = 'public'::regnamespace
     AND c.relname = expected.table_name
     AND c.relkind = 'r'
    WHERE c.oid IS NULL OR NOT c.relrowsecurity
  ) THEN
    RAISE EXCEPTION 'Neon RLS contract failed: one or more expected tables are missing or have RLS disabled';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = ANY(expected_tables)
  ) THEN
    RAISE EXCEPTION 'Neon RLS contract failed: unexpected public policies grant Data API access';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.role_table_grants
    WHERE grantee IN ('PUBLIC', 'anonymous', 'authenticated')
      AND table_schema = 'public'
      AND table_name = ANY(expected_tables)
  ) THEN
    RAISE EXCEPTION 'Neon grants contract failed: a Data API role retains table privileges';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.role_usage_grants
    WHERE grantee IN ('PUBLIC', 'anonymous', 'authenticated')
      AND object_schema = 'public'
      AND object_type = 'SEQUENCE'
  ) THEN
    RAISE EXCEPTION 'Neon sequence grants contract failed: a Data API role retains sequence privileges';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(expected_tables) AS expected(table_name)
    WHERE NOT has_table_privilege('neondb_owner', format('public.%I', expected.table_name), 'SELECT')
       OR NOT has_table_privilege('neondb_owner', format('public.%I', expected.table_name), 'INSERT')
       OR NOT has_table_privilege('neondb_owner', format('public.%I', expected.table_name), 'UPDATE')
       OR NOT has_table_privilege('neondb_owner', format('public.%I', expected.table_name), 'DELETE')
  ) THEN
    RAISE EXCEPTION 'Neon application-owner contract failed: neondb_owner lost expected table access';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_roles
    WHERE rolname IN ('anonymous', 'authenticated')
      AND rolbypassrls
  ) THEN
    RAISE EXCEPTION 'Neon role contract failed: a Data API role can bypass RLS';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_roles
    WHERE rolname = 'neondb_owner'
      AND rolbypassrls
  ) THEN
    RAISE EXCEPTION 'Neon application-owner contract failed: expected owner bypass capability is absent';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_default_acl d
    CROSS JOIN LATERAL aclexplode(d.defaclacl) acl
    WHERE d.defaclrole = 'neondb_owner'::regrole
      AND d.defaclnamespace = 'public'::regnamespace
      AND d.defaclobjtype IN ('r', 'S')
      AND (
        acl.grantee = 0
        OR acl.grantee IN (
          SELECT oid FROM pg_roles WHERE rolname IN ('anonymous', 'authenticated')
        )
      )
  ) THEN
    RAISE EXCEPTION 'Neon default-grants contract failed: Data API roles receive future table/sequence privileges';
  END IF;
END
$verify$;
