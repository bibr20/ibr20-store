\set ON_ERROR_STOP on
-- data
insert into categories (id, name, slug) values ('00000000-0000-4000-8000-000000000901','c','desks') on conflict do nothing;
insert into products (id, name, price, category_id) values
 ('00000000-0000-4000-8000-000000000001','p1',100,'00000000-0000-4000-8000-000000000901'),
 ('00000000-0000-4000-8000-000000000002','p2',200,'00000000-0000-4000-8000-000000000901');
insert into orders (id, customer_name, customer_phone, total_amount, status, idempotency_key, created_at) values
 ('00000000-0000-4000-8000-0000000000a1','x','0500000001',300,'new','11111111-2222-4333-8444-555555555555', now()),
 ('00000000-0000-4000-8000-0000000000a2','y','0500000002',200,'new','11111111-2222-4333-8444-666666666666', now());
insert into order_items (order_id, product_id, product_name, unit_price, quantity, line_total) values
 ('00000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-000000000001','p1',100,1,100),
 ('00000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-000000000002','p2',200,1,200),
 ('00000000-0000-4000-8000-0000000000a2','00000000-0000-4000-8000-000000000002','p2',200,1,200);

-- H1 anon before publish
set role anon;
select 'H1', (public.get_home_content() -> 'homepage') = 'null'::jsonb as nothing_published, (public.get_home_content() ->> 'success')::boolean as ok;
-- H2 non-admin cannot save
reset role; set role authenticated; set test.is_admin = 'false';
do $$ begin perform public.admin_home_save_draft('homepage', '{"schema":1}'::jsonb, null, null); raise exception 'H2 FAILED'; exception when insufficient_privilege then raise notice 'H2 ok: non-admin refused'; end $$;
select 'H2b', (select count(*) from public.home_content_versions) = 0 as cannot_read;
do $$ begin insert into public.home_content_versions (doc_key, status, content) values ('homepage','published','{"schema":1}'); raise exception 'H2c FAILED'; exception when insufficient_privilege then raise notice 'H2c ok: no direct insert'; end $$;
-- H3 admin save + publish, draft isolation
set test.is_admin = 'true'; set test.email = 'admin@ibr20.test';
select 'H3a', (public.admin_home_save_draft('homepage', jsonb_build_object('schema',1,'banners', jsonb_build_array(
   jsonb_build_object('id','bn-live','active',true,'title','رمضان','image',jsonb_build_object('desktop','https://x/1.jpg')),
   jsonb_build_object('id','bn-future','active',true,'title','العيد','starts_at', (now()+interval '3 days')::text,'image',jsonb_build_object('desktop','https://x/2.jpg')),
   jsonb_build_object('id','bn-off','active',false,'image',jsonb_build_object('desktop','https://x/3.jpg'))),
   'sections', jsonb_build_array(jsonb_build_object('id','rails','type','rails','enabled',true), jsonb_build_object('id','ai','type','ai','enabled',false))), 'v1', null) ->> 'success')::boolean as saved;
select 'H3b', (public.admin_home_publish('homepage','go') ->> 'success')::boolean as published;
select 'H3c', public.admin_home_save_draft('homepage', '{"schema":1,"banners":[{"id":"bn-draft","title":"مسودة","image":{"desktop":"https://x/9.jpg"}}],"sections":[]}'::jsonb, 'v2', null) ->> 'success' as draft_saved;
reset role; set role anon;
select 'H3d', jsonb_array_length(public.get_home_content() #> '{homepage,banners}') = 1 as only_live_banner,
              public.get_home_content() #>> '{homepage,banners,0,id}' = 'bn-live' as is_live,
              position('مسودة' in public.get_home_content()::text) = 0 as draft_hidden,
              (public.get_home_content() #>> '{homepage,sections,1,visible}')::boolean = false as disabled_section_flagged;
-- H4 campaigns filtered
reset role; set role authenticated; set test.is_admin = 'true';
select 'H4a', public.admin_home_save_draft('campaigns', jsonb_build_object('schema',1,'settings','{}'::jsonb,'rails','[]'::jsonb,'campaigns', jsonb_build_array(
   jsonb_build_object('id','00000000-0000-4000-8000-00000000c001','name','live','status','active','created_at','2026-01-01'),
   jsonb_build_object('id','00000000-0000-4000-8000-00000000c002','name','draft','status','draft'),
   jsonb_build_object('id','00000000-0000-4000-8000-00000000c003','name','paused','status','paused'),
   jsonb_build_object('id','00000000-0000-4000-8000-00000000c004','name','ended','status','active','ends_at',(now()-interval '1 day')::text),
   jsonb_build_object('id','00000000-0000-4000-8000-00000000c005','name','future','status','active','starts_at',(now()+interval '1 day')::text))), null, null) ->> 'success';
select public.admin_home_publish('campaigns', null) is not null;
reset role; set role anon;
select 'H4b', jsonb_array_length(public.get_home_content() #> '{campaigns,campaigns}') = 1 as only_live,
              public.get_home_content() #>> '{campaigns,campaigns,0,name}' = 'live' as live_one,
              (public.get_home_content() #> '{campaigns,campaigns,0}') ? 'created_at' = false as internals_stripped;
-- H5 conflict
reset role; set role authenticated; set test.is_admin = 'true';
do $$ begin perform public.admin_home_save_draft('homepage','{"schema":1}'::jsonb, null, now() - interval '1 hour'); raise exception 'H5 FAILED'; exception when serialization_failure then raise notice 'H5 ok: stale save rejected (conflict)'; end $$;
-- H6 rollback
select 'H6a', (public.admin_home_save_draft('homepage','{"schema":1,"banners":[],"sections":[]}'::jsonb,'v3',null) ->> 'success');
select public.admin_home_publish('homepage','v3 live') is not null;
select 'H6b', (public.admin_home_rollback((select min(id) from public.home_content_versions where doc_key='homepage' and status='archived'), null) ->> 'success')::boolean as rolled_back;
select 'H6c', (select count(*) from public.home_content_versions where doc_key='homepage' and status='published') = 1 as one_published,
              (select source_version_id is not null from public.home_content_versions where doc_key='homepage' and status='published') as has_source,
              coalesce((select content #>> '{banners,0,id}' from public.home_content_versions where doc_key='homepage' and status='draft') = 'bn-live', true) as draft_reset_or_none,
              (select count(*) from public.home_content_audit) >= 6 as audited,
              (select bool_and(actor_email = 'admin@ibr20.test') from public.home_content_audit) as actor_recorded;
reset role; set role anon;
select 'H6d', public.get_home_content() #>> '{homepage,banners,0,id}' = 'bn-live' as old_version_live_again;
-- H7 top products ids only
select 'H7', public.get_public_top_products(90, 5) = array['00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001']::uuid[] as ranked_ids_only;
reset role;
-- H8 order event id equals JS
select 'H8', public.ibr_order_event_id('11111111-2222-4333-8444-555555555555') = :'js_event_id'::uuid as matches_js;
-- H9 report & attribution
insert into analytics_events (event_id, event_name, visitor_id, session_id, product_id, placement, created_at) values
 (gen_random_uuid(),'recommendation_shown','v1','s1','00000000-0000-4000-8000-000000000001','home|r1|c=00000000-0000-4000-8000-00000000c001|s=campaign', now()-interval '2 hours'),
 (gen_random_uuid(),'recommendation_shown','v1','s1','00000000-0000-4000-8000-000000000001','home|r1|c=00000000-0000-4000-8000-00000000c001|s=campaign', now()-interval '2 hours'),
 (gen_random_uuid(),'recommendation_shown','v1','s1','00000000-0000-4000-8000-000000000002','home|r3|c=-|s=personal', now()-interval '2 hours'),
 (gen_random_uuid(),'recommendation_click','v1','s1','00000000-0000-4000-8000-000000000001','home|r1|c=00000000-0000-4000-8000-00000000c001|s=campaign', now()-interval '110 minutes'),
 (gen_random_uuid(),'add_to_cart','v1','s1','00000000-0000-4000-8000-000000000001',null, now()-interval '100 minutes'),
 (gen_random_uuid(),'add_to_cart','v1','s1','00000000-0000-4000-8000-000000000002',null, now()-interval '99 minutes'),
 (public.ibr_order_event_id('11111111-2222-4333-8444-555555555555'),'order_completed','v1','s1',null,null, now()-interval '90 minutes'),
 (public.ibr_order_event_id('11111111-2222-4333-8444-666666666666'),'order_completed','v2','s2',null,null, now()-interval '80 minutes');
set role authenticated; set test.is_admin = 'true';
select 'H9', r -> 'orders_total' = '2' as orders_total,
             r -> 'orders_attributed' = '1' as one_attributed,
             (r ->> 'revenue_attributed')::numeric = 100 as revenue_only_clicked_item,
             (select (x ->> 'impressions')::int from jsonb_array_elements(r -> 'by_key') x where x ->> 'zone' = 'r1') = 1 as impressions_deduped,
             (select (x ->> 'add_to_cart')::int from jsonb_array_elements(r -> 'by_key') x where x ->> 'zone' = 'r1') = 1 as cart_attributed,
             (select (x ->> 'clicks')::int from jsonb_array_elements(r -> 'by_key') x where x ->> 'zone' = 'r3') = 0 as no_click_no_credit
  from (select public.get_home_report(current_date - 1, current_date, 7) as r) q;
set test.is_admin = 'false';
do $$ begin perform public.get_home_report(current_date - 1, current_date, 7); raise exception 'H10 FAILED'; exception when insufficient_privilege then raise notice 'H10 ok: report admin-only'; end $$;
reset role;
