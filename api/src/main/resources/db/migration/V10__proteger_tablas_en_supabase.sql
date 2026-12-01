-- V10: en Supabase, nadie fuera del backend lee ni escribe las tablas.
--
-- Supabase publica el esquema public por su API REST (PostgREST) con los roles anon y authenticated.
-- RoomiGo no usa esa API: todo pasa por el backend (JWT + BCrypt), que se conecta como dueño de las
-- tablas y por eso no queda afectado por RLS. Esta migración:
--   1) activa RLS en todas las tablas de public (sin políticas = nadie más puede leer ni escribir);
--   2) si existen los roles de Supabase, les quita los permisos actuales y los que se darían por
--      defecto a tablas, secuencias y funciones futuras.
-- En PostgreSQL local (docker) no existen esos roles: solo se activa RLS, que no cambia nada para
-- el backend. Reemplaza a supabase-rls-hardening.sql y al bloque APP_SUPABASE_RLS_ENABLED.

-- flyway_schema_history queda fuera del ALTER TABLE: Flyway la tiene bloqueada mientras migra y la
-- migración se quedaría esperándose a sí misma. Igual queda protegida por el REVOKE de abajo.
DO $$
DECLARE
    t record;
BEGIN
    FOR t IN SELECT tablename FROM pg_tables
             WHERE schemaname = 'public' AND tablename <> 'flyway_schema_history' LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    END LOOP;
END $$;

DO $$
DECLARE
    r text;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r);
            EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
            EXECUTE format('REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM %I', r);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', r);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', r);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON ROUTINES FROM %I', r);
        END IF;
    END LOOP;
END $$;
