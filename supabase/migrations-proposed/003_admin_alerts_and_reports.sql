-- =====================================================================
-- IBR20 — 003_admin_alerts_and_reports.sql    (PROPOSED — NOT APPLIED)
-- =====================================================================
-- PURPOSE
--   * admin_alert_rules: move the alert thresholds that are hard-coded
--     today in js/admin-metrics.js (priorities()) into the database so
--     they can be tuned without a code change. Seeded with the SAME
--     values the code uses now (no behaviour change on apply).
--   * admin_saved_reports: save an analytics view (range preset, section,
--     filters) by name. Stores configuration only — never report data.
-- DEPENDENCIES  is_admin(); auth.uid().
-- PERMISSIONS   Plain tables; access only through RLS below.
-- RLS           SELECT/INSERT/UPDATE/DELETE: is_admin() only.
-- TEST
--   As admin: select * from admin_alert_rules;  -- 6 rows
--   As anon:  select * from admin_alert_rules;  -- 0 rows / permission denied
-- ROLLBACK
--   drop table if exists public.admin_saved_reports, public.admin_alert_rules;
-- =====================================================================
create table if not exists public.admin_alert_rules (
  key         text primary key,
  label       text not null,
  enabled     boolean not null default true,
  threshold   numeric not null,
  unit        text not null check (unit in ('hours','days','percent','count')),
  level       text not null default 'warning' check (level in ('critical','warning','info')),
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid()
);
insert into public.admin_alert_rules (key, label, threshold, unit, level) values
  ('orders_unconfirmed', 'طلبات جديدة لم يُتواصل معها',            12, 'hours',   'critical'),
  ('inquiries_overdue',  'استفسارات بلا رد',                       24, 'hours',   'critical'),
  ('orders_stuck',       'طلبات متوقفة في نفس الحالة',               7, 'days',    'warning'),
  ('sales_drop',         'انخفاض الإيراد عن الفترة السابقة',          25, 'percent', 'warning'),
  ('cancel_rate',        'نسبة إلغاء مرتفعة (مع 5 طلبات على الأقل)',  20, 'percent', 'warning'),
  ('funnel_friction',    'تسرّب كبير بين خطوتين في رحلة الشراء',      70, 'percent', 'info')
on conflict (key) do nothing;

create table if not exists public.admin_saved_reports (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 120),
  config      jsonb not null default '{}'::jsonb,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);

alter table public.admin_alert_rules  enable row level security;
alter table public.admin_saved_reports enable row level security;
drop policy if exists admin_alert_rules_all on public.admin_alert_rules;
create policy admin_alert_rules_all on public.admin_alert_rules for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_saved_reports_all on public.admin_saved_reports;
create policy admin_saved_reports_all on public.admin_saved_reports for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.admin_alert_rules, public.admin_saved_reports from anon;
grant select, insert, update, delete on public.admin_alert_rules, public.admin_saved_reports to authenticated; -- RLS limits to is_admin()
