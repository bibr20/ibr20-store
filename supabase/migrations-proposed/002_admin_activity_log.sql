-- =====================================================================
-- IBR20 — 002_admin_activity_log.sql          (PROPOSED — NOT APPLIED)
-- =====================================================================
-- PURPOSE
--   * admin_activity_log: who changed what and when (orders status,
--     inquiries status/notes, products, categories) — written ONLY by
--     database triggers, never by the browser.
--   * admin_change_log: previous/new row snapshots for products and
--     categories so an admin can undo a change (admin_revert_change).
--   PII rule: orders/customer_messages entries store the changed FIELD
--   NAMES and status values only — never names, phones, addresses,
--   messages or notes text.
-- DEPENDENCIES
--   001 (pre-check of is_admin), tables products, categories, orders,
--   customer_messages. Uses auth.uid() (Supabase auth).
-- PERMISSIONS
--   Trigger function is SECURITY DEFINER (so logging works even though no
--   INSERT policy exists). Revert RPC checks is_admin(); EXECUTE granted
--   to authenticated only.
-- RLS
--   Both tables: RLS enabled; SELECT for is_admin() only; no INSERT /
--   UPDATE / DELETE policies => clients cannot write or erase the log.
-- TEST
--   1) As admin, change a product price in admin-store.html, then:
--      select * from admin_activity_log order by id desc limit 5;
--   2) select public.admin_revert_change(<id from admin_change_log>);
--      the price returns to its old value and a new log row says 'revert'.
--   3) As anon/customer: select from both tables returns 0 rows.
-- ROLLBACK
--   drop trigger if exists ibr_log_products on public.products;
--   drop trigger if exists ibr_log_categories on public.categories;
--   drop trigger if exists ibr_log_orders on public.orders;
--   drop trigger if exists ibr_log_messages on public.customer_messages;
--   drop function if exists public.admin_revert_change(bigint);
--   drop function if exists public.ibr_log_admin_change();
--   drop table if exists public.admin_change_log, public.admin_activity_log;
-- =====================================================================

-- PRE-CHECK (read-only): columns used by admin_revert_change
do $$
declare missing text;
begin
  select string_agg(t || '.' || c, ', ') into missing
  from (values ('products','id'),('products','name'),('products','description'),('products','price'),
               ('products','compare_at_price'),('products','is_active'),('products','is_available'),
               ('products','category_id'),('categories','id'),('categories','name'),('categories','slug'),
               ('categories','parent_id'),('categories','is_active'),('categories','sort_order'),
               ('orders','status'),('customer_messages','status')) v(t,c)
  where not exists (select 1 from information_schema.columns
                    where table_schema='public' and table_name=v.t and column_name=v.c);
  if missing is not null then raise exception 'IBR20 002: missing columns: %', missing; end if;
end $$;

create table if not exists public.admin_activity_log (
  id             bigint generated always as identity primary key,
  occurred_at    timestamptz not null default now(),
  actor          uuid default auth.uid(),
  action         text not null check (action in ('insert','update','delete','revert')),
  entity         text not null,
  entity_id      text,
  changed_fields text[] not null default '{}',
  summary        jsonb not null default '{}'::jsonb
);
create index if not exists admin_activity_log_time_idx on public.admin_activity_log (occurred_at desc);
create index if not exists admin_activity_log_entity_idx on public.admin_activity_log (entity, entity_id);

create table if not exists public.admin_change_log (
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor       uuid default auth.uid(),
  table_name  text not null check (table_name in ('products','categories')),
  row_id      text not null,
  old_row     jsonb,
  new_row     jsonb,
  reverted_at timestamptz,
  reverted_by uuid
);

alter table public.admin_activity_log enable row level security;
alter table public.admin_change_log  enable row level security;
drop policy if exists admin_activity_log_read on public.admin_activity_log;
create policy admin_activity_log_read on public.admin_activity_log for select to authenticated using (public.is_admin());
drop policy if exists admin_change_log_read on public.admin_change_log;
create policy admin_change_log_read on public.admin_change_log for select to authenticated using (public.is_admin());
revoke all on public.admin_activity_log, public.admin_change_log from anon;
revoke insert, update, delete on public.admin_activity_log, public.admin_change_log from authenticated;
grant select on public.admin_activity_log, public.admin_change_log to authenticated; -- rows still filtered by RLS

create or replace function public.ibr_log_admin_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  v_fields text[] := '{}';
  v_summary jsonb := '{}'::jsonb;
  v_id text := coalesce(v_new->>'id', v_old->>'id');
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(k order by k), '{}') into v_fields
    from jsonb_object_keys(v_new) k
    where k not in ('updated_at') and (v_new->k) is distinct from (v_old->k);
    if array_length(v_fields, 1) is null then return new; end if;
  end if;

  if tg_table_name in ('orders','customer_messages') then
    -- PII-safe: status values only
    v_summary := jsonb_strip_nulls(jsonb_build_object('status_from', v_old->>'status', 'status_to', v_new->>'status'));
  else
    v_summary := jsonb_strip_nulls(jsonb_build_object('name', coalesce(v_new->>'name', v_old->>'name')));
    insert into admin_change_log (table_name, row_id, old_row, new_row)
    values (tg_table_name, v_id, v_old, v_new);
  end if;

  insert into admin_activity_log (action, entity, entity_id, changed_fields, summary)
  values (lower(tg_op), tg_table_name, v_id, v_fields, v_summary);
  return coalesce(new, old);
end $$;

drop trigger if exists ibr_log_products on public.products;
create trigger ibr_log_products after insert or update or delete on public.products
  for each row execute function public.ibr_log_admin_change();
drop trigger if exists ibr_log_categories on public.categories;
create trigger ibr_log_categories after insert or update or delete on public.categories
  for each row execute function public.ibr_log_admin_change();
-- orders: only status/notes/delivery date changes made after placement (not customer inserts)
drop trigger if exists ibr_log_orders on public.orders;
create trigger ibr_log_orders after update on public.orders
  for each row execute function public.ibr_log_admin_change();
drop trigger if exists ibr_log_messages on public.customer_messages;
create trigger ibr_log_messages after update on public.customer_messages
  for each row execute function public.ibr_log_admin_change();

create or replace function public.admin_revert_change(p_change_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare c admin_change_log%rowtype;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'not authorized' using errcode='42501'; end if;
  select * into c from admin_change_log where id = p_change_id for update;
  if not found then raise exception 'change not found'; end if;
  if c.reverted_at is not null then raise exception 'already reverted'; end if;
  if c.old_row is null then raise exception 'insert cannot be reverted automatically (deactivate instead)'; end if;
  if c.new_row is null then raise exception 'delete revert requires manual restore'; end if;

  if c.table_name = 'products' then
    update products p set (name, description, price, compare_at_price, is_active, is_available, category_id)
      = (select r.name, r.description, r.price, r.compare_at_price, r.is_active, r.is_available, r.category_id
         from jsonb_populate_record(null::products, c.old_row) r)
    where p.id::text = c.row_id;
  elsif c.table_name = 'categories' then
    update categories t set (name, slug, parent_id, is_active, sort_order)
      = (select r.name, r.slug, r.parent_id, r.is_active, r.sort_order
         from jsonb_populate_record(null::categories, c.old_row) r)
    where t.id::text = c.row_id;
  end if;

  update admin_change_log set reverted_at = now(), reverted_by = auth.uid() where id = p_change_id;
  insert into admin_activity_log (action, entity, entity_id, summary)
  values ('revert', c.table_name, c.row_id, jsonb_build_object('change_id', p_change_id));
  return jsonb_build_object('success', true);
end $$;
revoke all on function public.admin_revert_change(bigint) from public, anon;
grant execute on function public.admin_revert_change(bigint) to authenticated;
