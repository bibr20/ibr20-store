# supabase/migrations-proposed — NOT APPLIED

These files were written for review only. **Nothing here was executed on the real Supabase project**
(no SQL, no RLS/RPC/Edge changes). Apply only after your approval, in order, on a staging copy first.

| File | What it adds | Changes existing objects? |
|---|---|---|
| 001_admin_foundation.sql | indexes + `get_admin_overview()` (PII-free KPIs) | adds indexes only |
| 002_admin_activity_log.sql | activity log + change log + triggers + `admin_revert_change()` | adds triggers on products, categories, orders, customer_messages |
| 003_admin_alerts_and_reports.sql | `admin_alert_rules` (seeded with current code thresholds), `admin_saved_reports` | no |
| 004_admin_crm.sql | `admin_customer_notes`, `admin_tasks`, `ibr_phone_key()` | no |
| 005_analytics_events_extension.sql | `ai_usage_daily` + template for widening the events CHECK | no (template is commented) |
| 006_admin_roles_and_settings.sql | roles/permissions, `has_admin_permission()`, `admin_settings` | no (`is_admin()` untouched) |
| 007_admin_security_and_rls.sql | read-only RLS audit queries, `client_error_log`, commented policy template | no |
| 008_home_cms_and_campaigns.sql | `home_content_versions`, `home_content_audit`, `admin_home_*` publish/rollback RPCs, public `get_home_content()`, `get_public_top_products()` | no (new objects only) |
| 009_home_campaign_reporting.sql | read-only reporting view over the existing analytics events (needs `ibr.events_table`), `get_home_report()` | no (read-only) |

008/009 have separate `.rollback.sql` files. Review notes (Arabic): `docs/home-cms/IBR20-Home-CMS-SQL-Review.md`.

Every file starts with: purpose, dependencies, permissions, RLS, test, rollback.
Files 001 and 002 begin with a read-only PRE-CHECK that aborts if a column they rely on is missing.
