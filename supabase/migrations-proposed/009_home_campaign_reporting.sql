-- =====================================================================
-- IBR20 — 009_home_campaign_reporting.sql      (PROPOSED — NOT APPLIED)
-- =====================================================================
-- PURPOSE
--   Campaign / rail / section / product performance and order
--   attribution for "إدارة الحملات والواجهة الذكية" — computed from the
--   EXISTING analytics events (no second analytics system):
--     recommendation_shown  (placement 'home|…')  → viewable impressions
--     recommendation_click  (placement 'home|…')  → clicks
--     add_to_cart / favorite                      → attributed only if the
--                                                   same session clicked the
--                                                   same product on the home page first
--     order_completed                              → linked to the REAL order
--       through its stable event_id = SHA-256("IBR20-ORDER-COMPLETED:"+key)
--       (assets/js/ibr-analytics.js recordOrderCompleted) and orders.idempotency_key
--   Attribution rules (documented in the admin page):
--     * a click is required — impressions alone never get credit
--     * the clicked product must be IN the order (order_items)
--     * same visitor, click before the order, within p_window_days (default 7)
--     * last click = credited; first click and all contributing campaigns
--       are reported side by side; everything else = "غير منسوب"
--     * revenue = line_total of the attributed items only
--   Impressions/clicks are de-duplicated per session+placement+product,
--   so page reloads do not inflate them.
--
-- DEPENDENCIES
--   The analytics events table written by the Edge Function "ibr-analytics".
--   It is NOT in the repository, so its name is a parameter. Required columns:
--     event_id uuid, event_name text, visitor_id text|uuid, session_id text|uuid,
--     product_id uuid, placement text, created_at timestamptz
--   BEFORE RUNNING:   set ibr.events_table = '<real table name>';
--   (if a column has another name, edit the view below — nothing else.)
--   public.orders(id, idempotency_key, status, created_at), public.order_items(order_id, product_id, line_total),
--   public.is_admin().
--
-- PERMISSIONS / RLS
--   The view is not granted to anyone (anon/authenticated revoked).
--   get_home_report() is SECURITY DEFINER, admin only, read only.
--
-- TEST       tests/sql/home-cms-tests.sql (mock events + orders)
-- ROLLBACK   009_home_campaign_reporting.rollback.sql
-- =====================================================================

do $$
declare t text := current_setting('ibr.events_table', true);
begin
  if coalesce(t, '') = '' then
    raise notice 'IBR20 009: ibr.events_table not set — the view ibr_analytics_events_v is NOT created. Set it and re-run.';
  elsif to_regclass('public.' || t) is null then
    raise exception 'IBR20 009: table public.% not found', t;
  else
    execute format($v$
      create or replace view public.ibr_analytics_events_v as
      select event_id::uuid as event_id, event_name::text as event_name, visitor_id::text as visitor_id,
             session_id::text as session_id, product_id::uuid as product_id, placement::text as placement,
             created_at::timestamptz as created_at
      from public.%I $v$, t);
    revoke all on public.ibr_analytics_events_v from public, anon, authenticated;
  end if;
end $$;

-- Same algorithm as recordOrderCompleted() in assets/js/ibr-analytics.js
create or replace function public.ibr_order_event_id(p_key text)
returns uuid language plpgsql immutable set search_path = pg_catalog as $$
declare b bytea;
begin
  if p_key is null then return null; end if;
  b := substring(sha256(convert_to('IBR20-ORDER-COMPLETED:' || p_key, 'UTF8')) from 1 for 16);
  b := set_byte(b, 6, (get_byte(b, 6) & 15) | 80);    -- 0x0f | 0x50
  b := set_byte(b, 8, (get_byte(b, 8) & 63) | 128);   -- 0x3f | 0x80
  return encode(b, 'hex')::uuid;
end $$;

create or replace function public.get_home_report(p_start date, p_end date, p_window_days integer default 7)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  f timestamptz := (p_start::timestamp at time zone 'Asia/Riyadh');
  e timestamptz := ((p_end + 1)::timestamp at time zone 'Asia/Riyadh');
  w interval := make_interval(days => least(greatest(coalesce(p_window_days, 7), 1), 30));
  result jsonb;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'not authorized' using errcode = '42501'; end if;
  if p_start is null or p_end is null or p_end < p_start or p_end - p_start > 400 then raise exception 'invalid range' using errcode = '22023'; end if;

  with ev as (
    select v.*, split_part(v.placement, '|', 2) as zone,
           nullif(substring(v.placement from 'c=([0-9a-f-]{36})'), '') as campaign_id,
           substring(v.placement from 's=([a-z]+)$') as source
    from public.ibr_analytics_events_v v
    where v.created_at >= f - w and v.created_at < e
  ),
  imp as (  -- viewable impressions, one per session+placement+product
    select distinct on (session_id, placement, product_id) * from ev
    where event_name = 'recommendation_shown' and placement like 'home|%' and created_at >= f
  ),
  clk as (
    select distinct on (session_id, placement, product_id) * from ev
    where event_name = 'recommendation_click' and placement like 'home|%'
    order by session_id, placement, product_id, created_at
  ),
  cart as (  -- add_to_cart of a product clicked earlier in the same session
    select distinct on (a.session_id, a.product_id) a.session_id, a.product_id, c.zone, c.campaign_id, c.source
    from ev a join clk c on c.session_id = a.session_id and c.product_id = a.product_id and c.created_at <= a.created_at
    where a.event_name = 'add_to_cart' and a.created_at >= f
    order by a.session_id, a.product_id, c.created_at desc
  ),
  fav as (
    select distinct on (a.session_id, a.product_id) a.session_id, a.product_id, c.zone, c.campaign_id, c.source
    from ev a join clk c on c.session_id = a.session_id and c.product_id = a.product_id and c.created_at <= a.created_at
    where a.event_name = 'favorite' and a.created_at >= f
    order by a.session_id, a.product_id, c.created_at desc
  ),
  done as (  -- order_completed → real order
    select oc.visitor_id, oc.created_at as at, o.id as order_id
    from ev oc join public.orders o on public.ibr_order_event_id(o.idempotency_key::text) = oc.event_id
    where oc.event_name = 'order_completed' and oc.created_at >= f and o.status <> 'cancelled'
  ),
  touch as (  -- every home click of a product that is in the order, same visitor, inside the window
    select d.order_id, oi.product_id, oi.line_total, c.zone, c.campaign_id, c.source, c.created_at,
           row_number() over (partition by d.order_id, oi.product_id order by c.created_at desc) as last_rank,
           row_number() over (partition by d.order_id, oi.product_id order by c.created_at asc)  as first_rank
    from done d
    join public.order_items oi on oi.order_id = d.order_id
    join ev c on c.event_name = 'recommendation_click' and c.placement like 'home|%'
             and c.visitor_id = d.visitor_id and c.product_id = oi.product_id
             and c.created_at <= d.at and c.created_at >= d.at - w
  ),
  last_touch as (select * from touch where last_rank = 1),
  first_touch as (select * from touch where first_rank = 1),
  keys as (
    select zone, campaign_id, source from imp union select zone, campaign_id, source from clk where created_at >= f
  ),
  by_key as (
    select k.zone, k.campaign_id, k.source,
      (select count(*) from imp i where i.zone = k.zone and i.campaign_id is not distinct from k.campaign_id and i.source = k.source) as impressions,
      (select count(*) from clk c where c.created_at >= f and c.zone = k.zone and c.campaign_id is not distinct from k.campaign_id and c.source = k.source) as clicks,
      (select count(*) from cart c where c.zone = k.zone and c.campaign_id is not distinct from k.campaign_id and c.source = k.source) as add_to_cart,
      (select count(*) from fav c where c.zone = k.zone and c.campaign_id is not distinct from k.campaign_id and c.source = k.source) as wishlist_adds,
      (select count(distinct t.order_id) from last_touch t where t.zone = k.zone and t.campaign_id is not distinct from k.campaign_id and t.source = k.source) as purchases,
      (select coalesce(sum(t.line_total), 0) from last_touch t where t.zone = k.zone and t.campaign_id is not distinct from k.campaign_id and t.source = k.source) as revenue,
      (select count(distinct t.order_id) from first_touch t where t.zone = k.zone and t.campaign_id is not distinct from k.campaign_id and t.source = k.source) as purchases_first_click,
      (select count(distinct t.order_id) from touch t where t.zone = k.zone and t.campaign_id is not distinct from k.campaign_id and t.source = k.source) as orders_contributed
    from keys k
  ),
  by_product as (
    select p.product_id,
      count(*) filter (where p.kind = 'imp') as impressions,
      count(*) filter (where p.kind = 'clk') as clicks,
      count(*) filter (where p.kind = 'cart') as add_to_cart
    from (select product_id, 'imp' as kind from imp union all select product_id, 'clk' from clk where created_at >= f union all select product_id, 'cart' from cart) p
    group by p.product_id
  ),
  held as (
    select event_name, split_part(placement, '|', 2) as zone, count(distinct (session_id, placement)) as n
    from ev where created_at >= f and event_name in ('home_banner_view', 'home_banner_click', 'home_section_view', 'home_cta_click')
    group by 1, 2
  )
  select jsonb_build_object(
    'success', true,
    'range', jsonb_build_object('start', p_start, 'end', p_end, 'window_days', extract(day from w)),
    'by_key', coalesce((select jsonb_agg(to_jsonb(b)) from by_key b), '[]'::jsonb),
    'by_product', coalesce((select jsonb_agg(to_jsonb(b) order by b.impressions desc) from (select * from by_product order by impressions desc limit 50) b), '[]'::jsonb),
    'held_events', coalesce((select jsonb_agg(to_jsonb(h)) from held h), '[]'::jsonb),
    'orders_total', (select count(*) from done),
    'orders_attributed', (select count(distinct order_id) from last_touch),
    'revenue_attributed', (select coalesce(sum(line_total), 0) from last_touch)
  ) into result;
  return result;
end $$;
revoke all on function public.get_home_report(date, date, integer) from public, anon;
grant execute on function public.get_home_report(date, date, integer) to authenticated;
