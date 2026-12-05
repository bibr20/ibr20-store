-- =====================================================================
-- IBR20 — 007_admin_security_and_rls.sql      (PROPOSED — NOT APPLIED)
-- =====================================================================
-- PURPOSE
--   PART A (read-only AUDIT — safe to run, changes nothing): lists every
--   public table, whether RLS is enabled/forced, and its policies, plus
--   SECURITY DEFINER functions without a fixed search_path. Send me the
--   output; the admin audit marks every RLS item "unverified" until then.
--   PART B: client_error_log — anonymised store error counts so the admin
--   can show errors without Sentry access (written only by an Edge
--   Function with the service role; no client INSERT).
--   PART C (TEMPLATE, commented): the policies the admin code ASSUMES.
--   They are NOT executed: changing published RLS needs your approval.
-- DEPENDENCIES  is_admin().
-- PERMISSIONS   Part A reads pg_catalog only.
-- RLS           client_error_log: SELECT is_admin(); no client writes.
-- TEST          Run Part A; expect rls_enabled = true for orders,
--               order_items, customer_messages, product_reviews, products,
--               categories, product_images, banner_images,
--               home_feature_image and every admin_* table.
-- ROLLBACK      drop table if exists public.client_error_log;
-- =====================================================================

-- PART A — AUDIT (read-only)
select c.relname as table_name, c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced,
       coalesce(json_agg(json_build_object('policy', p.polname, 'cmd', p.polcmd,
                 'roles', (select array_agg(rolname) from pg_roles where oid = any(p.polroles)),
                 'using', pg_get_expr(p.polqual, p.polrelid),
                 'check', pg_get_expr(p.polwithcheck, p.polrelid))) filter (where p.polname is not null), '[]') as policies
from pg_class c
join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
left join pg_policy p on p.polrelid = c.oid
where c.relkind = 'r'
group by c.relname, c.relrowsecurity, c.relforcerowsecurity
order by c.relrowsecurity, c.relname;

select p.proname, pg_get_function_identity_arguments(p.oid) as args, p.prosecdef as security_definer, p.proconfig as settings
from pg_proc p join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
where p.prosecdef and (p.proconfig is null or not exists (select 1 from unnest(p.proconfig) s where s like 'search_path=%'))
order by 1;

-- PART B — anonymised error counts
create table if not exists public.client_error_log (
  id          bigint generated always as identity primary key,
  day         date not null default current_date,
  page        text not null check (char_length(page) <= 120),   -- path only, no query string
  fingerprint text not null check (char_length(fingerprint) <= 64), -- hash of message+source
  message     text check (char_length(message) <= 300),           -- scrubbed, no PII
  count       integer not null default 1 check (count > 0),
  unique (day, page, fingerprint)
);
alter table public.client_error_log enable row level security;
drop policy if exists client_error_log_read on public.client_error_log;
create policy client_error_log_read on public.client_error_log for select to authenticated using (public.is_admin());
revoke all on public.client_error_log from anon;
revoke insert, update, delete on public.client_error_log from authenticated;
grant select on public.client_error_log to authenticated; -- RLS limits to is_admin()

-- PART C — TEMPLATE ONLY (commented). Policies the current admin relies on:
--   orders:            admin SELECT + UPDATE(status, admin_note, expected_delivery_date, delivered_at)
--   order_items:       admin SELECT
--   customer_messages: admin SELECT + UPDATE(status, admin_note, customer_reply, customer_reply_at)
--   product_reviews:   admin SELECT (analytics page reads it directly)
--   products/categories/product_images/banner_images/home_feature_image: public SELECT of active rows, admin ALL
-- Example (do not run without review):
-- create policy orders_admin_select on public.orders for select to authenticated using (public.is_admin());
-- create policy orders_admin_update on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
