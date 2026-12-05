-- LOCAL TEST ONLY (throwaway PostgreSQL with mock-supabase-schema.sql). Never run on Supabase.
-- Tests 008 (content/publishing/RLS) and 009 (reporting/attribution).
\set ON_ERROR_STOP on
-- extra mock pieces for 008/009
create or replace function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('email', nullif(current_setting('test.email', true), '')) $$;
grant execute on function auth.jwt() to anon, authenticated;
alter table orders add column if not exists idempotency_key uuid;
create table if not exists analytics_events (event_id uuid primary key, event_name text, visitor_id text, session_id text, product_id uuid, placement text, created_at timestamptz default now());
