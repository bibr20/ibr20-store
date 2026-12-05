-- =====================================================================
-- IBR20 — 004_admin_crm.sql                   (PROPOSED — NOT APPLIED)
-- =====================================================================
-- PURPOSE
--   Persistent CRM data that today lives only in browser memory and is
--   lost on reload (customer-tasks.js and customer-communications.js
--   both report storage type "memory"):
--   * admin_customer_notes: internal notes per customer (phone key).
--   * admin_tasks: follow-up tasks (call, WhatsApp, order, inquiry,
--     review) — same fields/statuses/priorities as customer-tasks.js so
--     its existing "adapter" option can point at this table later.
--   * ibr_phone_key(text): same normalisation as admin-metrics.js
--     normalizePhone (05…, +966…, 00966…, Arabic digits → 5XXXXXXXX).
-- DEPENDENCIES  is_admin(); auth.uid(); orders(id); customer_messages(id).
-- PERMISSIONS   Tables via RLS; ibr_phone_key is IMMUTABLE, no data access.
-- RLS           All operations: is_admin() only. Customers never see notes.
-- PRIVACY       Notes may contain personal data → admin-only, no anon
--               grants, no export endpoint; delete supported (right to
--               erasure) by admins.
-- TEST
--   select public.ibr_phone_key('+966 50 000 0001');  -- '500000001'
--   As admin insert a note, as anon select → 0 rows.
-- ROLLBACK
--   drop table if exists public.admin_tasks, public.admin_customer_notes;
--   drop function if exists public.ibr_phone_key(text);
-- =====================================================================
create or replace function public.ibr_phone_key(p text)
returns text language sql immutable set search_path = pg_catalog as $$
  select case when length(d) >= 8 then d else null end
  from (select regexp_replace(
          regexp_replace(
            regexp_replace(translate(coalesce(p,''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g'),
          '^(00966|966)', ''),
        '^0', '') as d) s
$$;

create table if not exists public.admin_customer_notes (
  id          uuid primary key default gen_random_uuid(),
  phone_key   text not null,
  note        text not null check (char_length(note) between 1 and 4000),
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists admin_customer_notes_phone_idx on public.admin_customer_notes (phone_key, created_at desc);

create table if not exists public.admin_tasks (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 1 and 200),
  type         text not null default 'follow_up' check (type in ('call','whatsapp','follow_up','order','message','review','other')),
  priority     text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status       text not null default 'pending' check (status in ('pending','in_progress','completed','cancelled')),
  due_at       timestamptz,
  phone_key    text,
  order_id     uuid references public.orders(id) on delete set null,
  message_id   uuid references public.customer_messages(id) on delete set null,
  notes        text,
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists admin_tasks_open_idx on public.admin_tasks (status, due_at);

alter table public.admin_customer_notes enable row level security;
alter table public.admin_tasks enable row level security;
drop policy if exists admin_customer_notes_all on public.admin_customer_notes;
create policy admin_customer_notes_all on public.admin_customer_notes for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_tasks_all on public.admin_tasks;
create policy admin_tasks_all on public.admin_tasks for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.admin_customer_notes, public.admin_tasks from anon;
grant select, insert, update, delete on public.admin_customer_notes, public.admin_tasks to authenticated; -- RLS limits to is_admin()
-- NOTE: if orders.id / customer_messages.id are not uuid, change the two FK column types before applying.
