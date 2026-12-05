-- =====================================================================
-- IBR20 — ROLLBACK for 008_home_cms_and_campaigns.sql
-- Effect: the storefront falls back automatically (ibr-home-content.js):
--   last cached published content in the visitor's browser (≤ 7 days),
--   then the built-in default layout (= the homepage exactly as before).
--   The banner falls back to banner_images (unchanged system).
-- Optional: export content first:
--   copy (select * from public.home_content_versions) to stdout with csv header;
-- =====================================================================
drop function if exists public.get_home_content();
drop function if exists public.ibr_home_live(jsonb, timestamptz);
drop function if exists public.get_public_top_products(integer, integer);
drop function if exists public.admin_home_discard_draft(text);
drop function if exists public.admin_home_rollback(bigint, text);
drop function if exists public.admin_home_publish(text, text);
drop function if exists public.admin_home_save_draft(text, jsonb, text, timestamptz);
drop function if exists public.ibr_home_actor_email();
drop function if exists public.ibr_home_assert_admin();
drop table if exists public.home_content_audit;
drop table if exists public.home_content_versions;
