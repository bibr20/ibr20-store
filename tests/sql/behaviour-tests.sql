-- LOCAL TEST ONLY — run after applying 001..007 on the mock schema.
\set ON_ERROR_STOP on
insert into categories (id, name, slug) values ('00000000-0000-4000-8000-000000000901', 'مكاتب', 'desks');
insert into products (id, name, price, category_id) values ('00000000-0000-4000-8000-000000000001', 'مكتب', 450, '00000000-0000-4000-8000-000000000901');
insert into orders (customer_name, customer_phone, total_amount, status, created_at) values ('أ','0500000001',500,'delivered', now() - interval '2 days'), ('ب','0500000002',900,'cancelled', now() - interval '1 day'), ('ج','0500000003',300,'new', now() - interval '20 hours');
insert into customer_messages (customer_phone, status, created_at) values ('0500000001','new', now() - interval '30 hours');
insert into product_reviews (product_id, rating, status) values ('00000000-0000-4000-8000-000000000001', 5, 'pending');

-- T1 overview as admin
set test.is_admin = 'true';
select 'T1', (public.get_admin_overview(current_date - 29, current_date))->>'orders' = '3' as orders_ok,
       (public.get_admin_overview(current_date - 29, current_date))->>'revenue' = '800' as revenue_ok,
       (public.get_admin_overview(current_date - 29, current_date))->>'overdue_inquiries' = '1' as overdue_ok,
       (public.get_admin_overview(current_date - 29, current_date))->>'pending_reviews' = '1' as reviews_ok;
-- T2 overview refuses non-admin
set test.is_admin = 'false';
do $$ begin perform public.get_admin_overview(current_date - 1, current_date); raise exception 'T2 FAILED: non-admin got data'; exception when insufficient_privilege then raise notice 'T2 ok: non-admin refused'; end $$;
-- T3 triggers log product change + revert
set test.is_admin = 'true';
update products set price = 999 where id = '00000000-0000-4000-8000-000000000001';
select 'T3a', count(*) = 2 as logged_insert_and_update, (select changed_fields from admin_activity_log order by id desc limit 1) as fields from admin_change_log where table_name = 'products';
select public.admin_revert_change((select max(id) from admin_change_log));
select 'T3b', price = 450 as reverted from products where id = '00000000-0000-4000-8000-000000000001';
-- T4 order update logs status only (no PII)
update orders set status = 'confirmed', customer_name = 'تغيير' where status = 'new';
select 'T4', summary, (summary::text !~ '05000|تغيير') as no_pii from admin_activity_log where entity = 'orders' order by id desc limit 1;
-- T5 RLS: authenticated non-admin sees nothing in admin tables; cannot insert log
set role authenticated; set test.is_admin = 'false';
select 'T5', (select count(*) from admin_activity_log) = 0 as log_hidden, (select count(*) from admin_alert_rules) = 0 as rules_hidden, (select count(*) from admin_settings) = 0 as settings_hidden;
do $$ begin insert into admin_activity_log (action, entity) values ('insert','x'); raise exception 'T5 FAILED: client wrote log'; exception when insufficient_privilege then raise notice 'T5 ok: client cannot write log'; end $$;
-- T6 admin sees rows via RLS; permissions
set test.is_admin = 'true';
select 'T6', (select count(*) from admin_alert_rules) = 6 as rules_seeded, public.has_admin_permission('orders.update') as admin_perm;
reset role;
-- T7 roles: viewer member
insert into auth.users values ('00000000-0000-4000-8000-0000000000aa');
insert into admin_members (user_id, role) values ('00000000-0000-4000-8000-0000000000aa', 'viewer');
set test.is_admin = 'false'; set test.uid = '00000000-0000-4000-8000-0000000000aa';
select 'T7', public.has_admin_permission('reports.read') as viewer_reads, not public.has_admin_permission('orders.update') as viewer_cannot_update;
-- T8 phone key
select 'T8', public.ibr_phone_key('+966 50 000 0001') = '500000001' and public.ibr_phone_key('٠٥٠٠٠٠٠٠٠١') = '500000001' and public.ibr_phone_key('123') is null as phone_ok;
