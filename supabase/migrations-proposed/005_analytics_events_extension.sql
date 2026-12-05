-- =====================================================================
-- IBR20 — 005_analytics_events_extension.sql  (PROPOSED — NOT APPLIED)
-- =====================================================================
-- PURPOSE
--   Prepare the database side for the new store events emitted by
--   assets/js/ibr-store-events.js (currently HELD in the browser because
--   the deployed Edge Function "ibr-analytics" only accepts 11 events):
--     remove_from_cart, favorite_removed, compare_add, compare_remove,
--     review_submitted
--   plus an aggregated, text-free IBR AI usage table.
--
-- WHAT IS *NOT* IN THIS FILE (needs your approval, outside SQL):
--   1) The raw events table written by ibr-analytics is not in this
--      repository; its name/columns are unknown here. If it restricts
--      event_name with a CHECK constraint, that constraint must be
--      widened — see the TEMPLATE at the end (commented out on purpose).
--   2) Edge Function ibr-analytics: add the 5 names to its allow-list.
--   3) assets/js/ibr-analytics.js: add the 5 names to ALLOWED_EVENTS and
--      set extendedEnabled=true in assets/js/ibr-store-events.js.
--   4) get_ibr_analytics_report: add the new counts (e.g. compare_add,
--      remove_from_cart) and a device breakdown if the event row stores
--      a coarse device class (mobile/tablet/desktop — no user agent).
--   5) ibr-agentic-ai: increment ai_usage_daily counters (no message text).
--
-- DEPENDENCIES  is_admin().
-- PERMISSIONS   ai_usage_daily is written only by the Edge Function using
--               the service role (server side) — no client INSERT policy.
-- RLS           SELECT for is_admin() only.
-- PRIVACY       Counts per day only. No conversation text, no visitor id,
--               no IP, no phone.
-- TEST          As admin: select * from ai_usage_daily; as anon: 0 rows.
-- ROLLBACK      drop table if exists public.ai_usage_daily;
-- =====================================================================
create table if not exists public.ai_usage_daily (
  day                 date primary key,
  conversations       integer not null default 0 check (conversations >= 0),
  messages            integer not null default 0 check (messages >= 0),
  product_referrals   integer not null default 0 check (product_referrals >= 0),
  no_result_queries   integer not null default 0 check (no_result_queries >= 0),
  handoffs_to_human   integer not null default 0 check (handoffs_to_human >= 0),
  errors              integer not null default 0 check (errors >= 0),
  updated_at          timestamptz not null default now()
);
alter table public.ai_usage_daily enable row level security;
drop policy if exists ai_usage_daily_read on public.ai_usage_daily;
create policy ai_usage_daily_read on public.ai_usage_daily for select to authenticated using (public.is_admin());
revoke all on public.ai_usage_daily from anon;
revoke insert, update, delete on public.ai_usage_daily from authenticated;
grant select on public.ai_usage_daily to authenticated; -- RLS limits to is_admin()

-- ---------------------------------------------------------------------
-- TEMPLATE (do NOT run as-is): widen an event_name CHECK on the raw
-- events table once its real name is confirmed.
--
-- alter table public.<ANALYTICS_EVENTS_TABLE> drop constraint <CHECK_NAME>;
-- alter table public.<ANALYTICS_EVENTS_TABLE> add constraint <CHECK_NAME>
--   check (event_name in ('page_view','product_view','category_view','search',
--     'recommendation_shown','recommendation_click','favorite','add_to_cart',
--     'checkout_started','inquiry_submitted','order_completed',
--     'remove_from_cart','favorite_removed','compare_add','compare_remove',
--     'review_submitted'));
-- ---------------------------------------------------------------------
