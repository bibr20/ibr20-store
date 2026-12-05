-- =====================================================================
-- IBR20 — 001_admin_foundation.sql            (PROPOSED — NOT APPLIED)
-- =====================================================================
-- PURPOSE
--   1) Read-performance indexes for the admin control center (date and
--      status filters now run in the database instead of the browser).
--   2) get_admin_overview(start, end): one aggregated, PII-free JSON for
--      the dashboard KPIs (counts and sums only — no names/phones).
-- DEPENDENCIES
--   Existing: public.orders, public.order_items, public.customer_messages,
--   public.product_reviews, function public.is_admin() (used by the
--   current admin: client.rpc("is_admin")). Column names are taken from
--   the admin code (orders-service.js, messages-service.js); run the
--   PRE-CHECK below first — it fails loudly if a column is missing.
-- PERMISSIONS
--   Function is SECURITY DEFINER with an explicit is_admin() check and a
--   fixed search_path; EXECUTE is granted to authenticated only (anon
--   gets nothing). Non-admins receive an exception, not data.
-- RLS
--   No policy is created or changed by this file.
-- TEST (after applying, in SQL editor as an admin user via the app):
--   select public.get_admin_overview(current_date - 29, current_date);
--   -- as a non-admin session the call must raise 'not authorized'.
-- ROLLBACK
--   drop function if exists public.get_admin_overview(date, date);
--   drop index if exists ibr_orders_created_at_idx, ibr_orders_status_idx,
--     ibr_order_items_order_id_idx, ibr_messages_created_at_idx,
--     ibr_messages_status_idx, ibr_reviews_status_created_idx;
-- =====================================================================

-- PRE-CHECK (read-only): every column this file relies on must exist.
do $$
declare missing text;
begin
  select string_agg(t || '.' || c, ', ') into missing
  from (values ('orders','created_at'),('orders','status'),('orders','total_amount'),
               ('order_items','order_id'),('customer_messages','created_at'),
               ('customer_messages','status'),('product_reviews','status'),
               ('product_reviews','created_at'),('product_reviews','rating')) v(t,c)
  where not exists (select 1 from information_schema.columns
                    where table_schema='public' and table_name=v.t and column_name=v.c);
  if missing is not null then
    raise exception 'IBR20 001: missing columns: % — stop and review the plan', missing;
  end if;
  if to_regprocedure('public.is_admin()') is null then
    raise exception 'IBR20 001: public.is_admin() not found';
  end if;
end $$;

create index if not exists ibr_orders_created_at_idx      on public.orders (created_at);
create index if not exists ibr_orders_status_idx          on public.orders (status);
create index if not exists ibr_order_items_order_id_idx   on public.order_items (order_id);
create index if not exists ibr_messages_created_at_idx    on public.customer_messages (created_at);
create index if not exists ibr_messages_status_idx        on public.customer_messages (status);
create index if not exists ibr_reviews_status_created_idx on public.product_reviews (status, created_at);

create or replace function public.get_admin_overview(p_start_date date, p_end_date date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_from timestamptz := (p_start_date::timestamp at time zone 'Asia/Riyadh');
  v_to   timestamptz := ((p_end_date + 1)::timestamp at time zone 'Asia/Riyadh');
  v jsonb;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_start_date is null or p_end_date is null or p_end_date < p_start_date
     or p_end_date - p_start_date > 400 then
    raise exception 'invalid range' using errcode = '22023';
  end if;

  select jsonb_build_object(
    'success', true,
    'range', jsonb_build_object('start', p_start_date, 'end', p_end_date),
    'orders', (select count(*) from orders where created_at >= v_from and created_at < v_to),
    'orders_valid', (select count(*) from orders where created_at >= v_from and created_at < v_to and status <> 'cancelled'),
    'orders_cancelled', (select count(*) from orders where created_at >= v_from and created_at < v_to and status = 'cancelled'),
    'orders_delivered', (select count(*) from orders where created_at >= v_from and created_at < v_to and status = 'delivered'),
    'revenue', (select coalesce(sum(total_amount),0) from orders where created_at >= v_from and created_at < v_to and status <> 'cancelled'),
    'open_orders', (select count(*) from orders where status in ('new','contacting','confirmed','preparing','shipped')),
    'open_inquiries', (select count(*) from customer_messages where status in ('new','in_review')),
    'overdue_inquiries', (select count(*) from customer_messages where status in ('new','in_review') and created_at < now() - interval '24 hours'),
    'pending_reviews', (select count(*) from product_reviews where status = 'pending'),
    'generated_at', now()
  ) into v;
  return v;
end $$;

revoke all on function public.get_admin_overview(date, date) from public, anon;
grant execute on function public.get_admin_overview(date, date) to authenticated;
