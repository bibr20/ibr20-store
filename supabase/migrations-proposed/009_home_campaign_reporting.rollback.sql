-- IBR20 — ROLLBACK for 009_home_campaign_reporting.sql
-- Read-only objects only; removing them changes nothing for visitors.
-- The admin page then shows the reports as "غير متاح".
drop function if exists public.get_home_report(date, date, integer);
drop function if exists public.ibr_order_event_id(text);
drop view if exists public.ibr_analytics_events_v;
