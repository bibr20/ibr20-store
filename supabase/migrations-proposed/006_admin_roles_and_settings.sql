-- =====================================================================
-- IBR20 — 006_admin_roles_and_settings.sql    (PROPOSED — NOT APPLIED)
-- =====================================================================
-- PURPOSE
--   * Granular admin roles WITHOUT replacing the existing is_admin():
--     owner, manager, support, content, viewer → permissions.
--   * has_admin_permission(p): true for anyone is_admin() returns true
--     for (backwards compatible: today's admins keep full access) OR a
--     member whose role grants the permission. Policies can adopt it
--     table by table later (separate approval).
--   * admin_settings: key/value settings (targets, reply SLA, etc.).
-- DEPENDENCIES  is_admin(); auth.users.
--   NOTE: js/admin-common.js mentions a "user_roles" table in CONFIG but
--   never queries it; its structure is unknown, so this file does not
--   read, alter or replace it.
-- PERMISSIONS   has_admin_permission is SECURITY DEFINER, STABLE, fixed
--               search_path. Role tables are managed by is_admin() only.
-- RLS           All three tables: read/write is_admin() only; members
--               can read their own membership row.
-- TEST
--   select public.has_admin_permission('orders.update');  -- true for admin
--   insert a viewer membership for a test user, sign in as that user:
--   has_admin_permission('orders.update') = false, ('reports.read') = true.
-- ROLLBACK
--   drop function if exists public.has_admin_permission(text);
--   drop table if exists public.admin_members, public.admin_role_permissions, public.admin_settings;
-- =====================================================================
create table if not exists public.admin_role_permissions (
  role        text not null check (role in ('owner','manager','support','content','viewer')),
  permission  text not null,
  primary key (role, permission)
);
insert into public.admin_role_permissions (role, permission) values
  ('owner','*'),
  ('manager','orders.read'),('manager','orders.update'),('manager','inquiries.read'),('manager','inquiries.update'),
  ('manager','reviews.moderate'),('manager','products.write'),('manager','reports.read'),('manager','customers.read'),
  ('support','orders.read'),('support','orders.update'),('support','inquiries.read'),('support','inquiries.update'),('support','customers.read'),
  ('content','products.write'),('content','home.write'),('content','reports.read'),
  ('viewer','reports.read')
on conflict do nothing;

create table if not exists public.admin_members (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  role        text not null check (role in ('owner','manager','support','content','viewer')),
  active      boolean not null default true,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.admin_settings (
  key         text primary key check (key ~ '^[a-z0-9_.]{2,64}$'),
  value       jsonb not null,
  description text,
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid()
);
insert into public.admin_settings (key, value, description) values
  ('sales.monthly_target', 'null'::jsonb, 'هدف المبيعات الشهري (ر.س) — فارغ حتى تحدده'),
  ('service.reply_sla_hours', '24'::jsonb, 'زمن الرد المستهدف على الاستفسارات'),
  ('analytics.default_range', '"30d"'::jsonb, 'الفترة الافتراضية في مركز التحليلات')
on conflict (key) do nothing;

create or replace function public.has_admin_permission(p text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(public.is_admin(), false)
      or exists (
        select 1 from admin_members m
        join admin_role_permissions r on r.role = m.role
        where m.user_id = auth.uid() and m.active and (r.permission = p or r.permission = '*')
      )
$$;
revoke all on function public.has_admin_permission(text) from public, anon;
grant execute on function public.has_admin_permission(text) to authenticated;

alter table public.admin_role_permissions enable row level security;
alter table public.admin_members enable row level security;
alter table public.admin_settings enable row level security;
drop policy if exists arp_admin on public.admin_role_permissions;
create policy arp_admin on public.admin_role_permissions for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists am_admin on public.admin_members;
create policy am_admin on public.admin_members for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists am_self_read on public.admin_members;
create policy am_self_read on public.admin_members for select to authenticated using (user_id = auth.uid());
drop policy if exists as_admin on public.admin_settings;
create policy as_admin on public.admin_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.admin_role_permissions, public.admin_members, public.admin_settings from anon;
grant select, insert, update, delete on public.admin_role_permissions, public.admin_members, public.admin_settings to authenticated; -- RLS limits access
