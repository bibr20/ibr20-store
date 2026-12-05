-- =====================================================================
-- IBR20 — 008_home_cms_and_campaigns.sql       (PROPOSED — NOT APPLIED)
-- =====================================================================
-- PURPOSE
--   Storage + publishing workflow for the two admin pages:
--     "إدارة الصفحة الرئيسية"          → doc_key = 'homepage'
--     "إدارة الحملات والواجهة الذكية"   → doc_key = 'campaigns'
--   * home_content_versions: one row per saved state.
--       status 'draft'      at most ONE per doc (the working copy)
--       status 'published'  at most ONE per doc (what visitors see)
--       status 'archived'   every previously published version (rollback)
--   * home_content_audit: who saved / published / rolled back, when.
--   * RPCs (admin only, SECURITY DEFINER + is_admin() check):
--       admin_home_save_draft, admin_home_publish, admin_home_rollback,
--       admin_home_discard_draft
--   * get_home_content() (anon + authenticated): returns ONLY the
--     published documents, with items filtered to "published AND live
--     now" (no drafts, no paused/scheduled/ended campaigns, no future
--     banners, no internal timestamps/notes/authors) + bestseller ids.
--   * get_public_top_products(days, limit): product ids only (no counts,
--     no amounts, no customers) for the "الأكثر مبيعاً" source.
--
-- DEPENDENCIES
--   public.is_admin()                (existing, used by the admin today)
--   public.orders(id, status, created_at)           — for bestsellers
--   public.order_items(order_id, product_id)        — for bestsellers
--   public.products(id, is_active)                  — for bestsellers
--   auth.uid(), auth.jwt()                           (Supabase auth)
--   Storage: NO change. Images use the existing bucket "ibr20-site-media"
--   that admin-store.js already uploads to (folder "home/").
--
-- PERMISSIONS
--   anon/authenticated: EXECUTE get_home_content, get_public_top_products.
--   authenticated: EXECUTE admin_* (each raises 'not authorized' unless
--   is_admin()). No role gets INSERT/UPDATE/DELETE on the tables: every
--   write goes through the RPCs above.
--
-- RLS
--   Both tables: RLS enabled; SELECT for is_admin() only; no write
--   policies. Visitors never read the tables (drafts stay private).
--
-- SIZE / ABUSE LIMITS
--   content ≤ 256 KB per document; note ≤ 300 chars; documents must be
--   JSON objects with "schema" = 1. Publishing requires a draft.
--
-- TEST (on staging, see also tests/sql/home-cms-tests.sql)
--   as admin:  select public.admin_home_save_draft('homepage','{"schema":1,"banners":[],"sections":[]}'::jsonb,'first',null);
--              select public.admin_home_publish('homepage','go live');
--   as anon:   select public.get_home_content();          -- published only
--              select * from public.home_content_versions; -- 0 rows / denied
--
-- ROLLBACK   → 008_home_cms_and_campaigns.rollback.sql
-- =====================================================================

do $$
begin
  if to_regprocedure('public.is_admin()') is null then
    raise exception 'IBR20 008: public.is_admin() not found — stop';
  end if;
end $$;

create table if not exists public.home_content_versions (
  id                bigint generated always as identity primary key,
  doc_key           text not null check (doc_key in ('homepage', 'campaigns')),
  status            text not null check (status in ('draft', 'published', 'archived')),
  content           jsonb not null check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 262144),
  note              text check (note is null or char_length(note) <= 300),
  created_by        uuid default auth.uid(),
  created_by_email  text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  published_at      timestamptz,
  published_by      uuid,
  published_by_email text,
  source_version_id bigint references public.home_content_versions(id) on delete set null
);
create unique index if not exists home_content_one_draft     on public.home_content_versions (doc_key) where status = 'draft';
create unique index if not exists home_content_one_published on public.home_content_versions (doc_key) where status = 'published';
create index if not exists home_content_doc_time on public.home_content_versions (doc_key, created_at desc);

create table if not exists public.home_content_audit (
  id           bigint generated always as identity primary key,
  at           timestamptz not null default now(),
  actor        uuid default auth.uid(),
  actor_email  text,
  action       text not null check (action in ('save_draft', 'publish', 'rollback', 'discard_draft')),
  doc_key      text not null,
  version_id   bigint,
  note         text
);
create index if not exists home_content_audit_time on public.home_content_audit (at desc);

alter table public.home_content_versions enable row level security;
alter table public.home_content_audit    enable row level security;
drop policy if exists home_content_versions_admin_read on public.home_content_versions;
create policy home_content_versions_admin_read on public.home_content_versions for select to authenticated using (public.is_admin());
drop policy if exists home_content_audit_admin_read on public.home_content_audit;
create policy home_content_audit_admin_read on public.home_content_audit for select to authenticated using (public.is_admin());
revoke all on public.home_content_versions, public.home_content_audit from anon;
revoke insert, update, delete on public.home_content_versions, public.home_content_audit from authenticated;
grant select on public.home_content_versions, public.home_content_audit to authenticated; -- rows filtered by RLS

-- ---------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------
create or replace function public.ibr_home_assert_admin()
returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
end $$;
revoke all on function public.ibr_home_assert_admin() from public, anon;

create or replace function public.ibr_home_actor_email()
returns text language sql stable set search_path = public, pg_temp as $$
  select nullif(left(coalesce(auth.jwt() ->> 'email', ''), 200), '')
$$;

-- ---------------------------------------------------------------------
-- admin: save draft (optimistic concurrency with p_base_updated_at)
-- ---------------------------------------------------------------------
create or replace function public.admin_home_save_draft(p_doc_key text, p_content jsonb, p_note text default null, p_base_updated_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare d public.home_content_versions%rowtype;
begin
  perform public.ibr_home_assert_admin();
  if p_doc_key not in ('homepage', 'campaigns') then raise exception 'invalid doc_key' using errcode = '22023'; end if;
  if p_content is null or jsonb_typeof(p_content) <> 'object' or coalesce(p_content ->> 'schema', '') <> '1' then
    raise exception 'invalid content' using errcode = '22023';
  end if;
  select * into d from public.home_content_versions where doc_key = p_doc_key and status = 'draft' for update;
  if found then
    if p_base_updated_at is not null and d.updated_at > p_base_updated_at then
      raise exception 'conflict: the draft was changed by another admin at %', d.updated_at using errcode = '40001';
    end if;
    update public.home_content_versions
       set content = p_content, note = left(p_note, 300), updated_at = now(),
           created_by = auth.uid(), created_by_email = public.ibr_home_actor_email()
     where id = d.id returning * into d;
  else
    insert into public.home_content_versions (doc_key, status, content, note, created_by_email)
    values (p_doc_key, 'draft', p_content, left(p_note, 300), public.ibr_home_actor_email()) returning * into d;
  end if;
  insert into public.home_content_audit (actor_email, action, doc_key, version_id, note)
  values (public.ibr_home_actor_email(), 'save_draft', p_doc_key, d.id, left(p_note, 300));
  return jsonb_build_object('success', true, 'id', d.id, 'updated_at', d.updated_at);
end $$;

-- ---------------------------------------------------------------------
-- admin: publish current draft (previous published → archived)
-- ---------------------------------------------------------------------
create or replace function public.admin_home_publish(p_doc_key text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare d public.home_content_versions%rowtype;
begin
  perform public.ibr_home_assert_admin();
  select * into d from public.home_content_versions where doc_key = p_doc_key and status = 'draft' for update;
  if not found then raise exception 'no draft to publish' using errcode = 'P0002'; end if;
  update public.home_content_versions set status = 'archived', updated_at = now()
   where doc_key = p_doc_key and status = 'published';
  update public.home_content_versions
     set status = 'published', published_at = now(), published_by = auth.uid(),
         published_by_email = public.ibr_home_actor_email(), note = coalesce(left(p_note, 300), note), updated_at = now()
   where id = d.id;
  insert into public.home_content_audit (actor_email, action, doc_key, version_id, note)
  values (public.ibr_home_actor_email(), 'publish', p_doc_key, d.id, left(p_note, 300));
  return jsonb_build_object('success', true, 'id', d.id, 'published_at', now());
end $$;

-- ---------------------------------------------------------------------
-- admin: rollback = republish an earlier version as a NEW published row
-- (history is never rewritten); the working draft is reset to it too.
-- ---------------------------------------------------------------------
create or replace function public.admin_home_rollback(p_version_id bigint, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.home_content_versions%rowtype; n bigint;
begin
  perform public.ibr_home_assert_admin();
  select * into v from public.home_content_versions where id = p_version_id;
  if not found or v.status = 'draft' then raise exception 'version not found or is a draft' using errcode = 'P0002'; end if;
  update public.home_content_versions set status = 'archived', updated_at = now()
   where doc_key = v.doc_key and status = 'published';
  insert into public.home_content_versions (doc_key, status, content, note, created_by_email, published_at, published_by, published_by_email, source_version_id)
  values (v.doc_key, 'published', v.content, coalesce(left(p_note, 300), 'استرجاع الإصدار ' || v.id), public.ibr_home_actor_email(), now(), auth.uid(), public.ibr_home_actor_email(), v.id)
  returning id into n;
  update public.home_content_versions set content = v.content, updated_at = now() where doc_key = v.doc_key and status = 'draft';
  insert into public.home_content_audit (actor_email, action, doc_key, version_id, note)
  values (public.ibr_home_actor_email(), 'rollback', v.doc_key, n, 'from ' || v.id);
  return jsonb_build_object('success', true, 'id', n, 'source_version_id', v.id);
end $$;

-- admin: discard draft = reset the working copy to the published content
create or replace function public.admin_home_discard_draft(p_doc_key text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p jsonb;
begin
  perform public.ibr_home_assert_admin();
  select content into p from public.home_content_versions where doc_key = p_doc_key and status = 'published';
  if p is null then raise exception 'nothing published yet' using errcode = 'P0002'; end if;
  update public.home_content_versions set content = p, updated_at = now() where doc_key = p_doc_key and status = 'draft';
  insert into public.home_content_audit (actor_email, action, doc_key) values (public.ibr_home_actor_email(), 'discard_draft', p_doc_key);
  return jsonb_build_object('success', true);
end $$;

revoke all on function public.admin_home_save_draft(text, jsonb, text, timestamptz) from public, anon;
revoke all on function public.admin_home_publish(text, text) from public, anon;
revoke all on function public.admin_home_rollback(bigint, text) from public, anon;
revoke all on function public.admin_home_discard_draft(text) from public, anon;
grant execute on function public.admin_home_save_draft(text, jsonb, text, timestamptz) to authenticated;
grant execute on function public.admin_home_publish(text, text) to authenticated;
grant execute on function public.admin_home_rollback(bigint, text) to authenticated;
grant execute on function public.admin_home_discard_draft(text) to authenticated;

-- ---------------------------------------------------------------------
-- public: bestseller product ids (ids only)
-- ---------------------------------------------------------------------
create or replace function public.get_public_top_products(p_days integer default 90, p_limit integer default 12)
returns uuid[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(product_id order by n desc, product_id), '{}')
  from (
    select oi.product_id, count(distinct oi.order_id) as n
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    join public.products p on p.id = oi.product_id and coalesce(p.is_active, true)
    where o.status <> 'cancelled'
      and o.created_at >= now() - make_interval(days => least(greatest(coalesce(p_days, 90), 1), 365))
      and oi.product_id is not null
    group by oi.product_id
    order by n desc, oi.product_id
    limit least(greatest(coalesce(p_limit, 12), 1), 24)
  ) t
$$;
revoke all on function public.get_public_top_products(integer, integer) from public;
grant execute on function public.get_public_top_products(integer, integer) to anon, authenticated;

-- ---------------------------------------------------------------------
-- public: published + live content only
-- Mirrors IBRHomeSchema.publicView (assets/js/ibr-home-schema.js).
-- ---------------------------------------------------------------------
create or replace function public.ibr_home_live(p_item jsonb, p_now timestamptz)
returns boolean language sql stable set search_path = pg_catalog as $$
  select (nullif(p_item ->> 'starts_at', '') is null or (p_item ->> 'starts_at')::timestamptz <= p_now)
     and (nullif(p_item ->> 'ends_at', '')   is null or (p_item ->> 'ends_at')::timestamptz   >  p_now)
$$;

create or replace function public.get_home_content()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  t timestamptz := now();
  h public.home_content_versions%rowtype;
  c public.home_content_versions%rowtype;
  hp jsonb; cp jsonb;
begin
  select * into h from public.home_content_versions where doc_key = 'homepage'  and status = 'published';
  select * into c from public.home_content_versions where doc_key = 'campaigns' and status = 'published';
  if h.id is not null then
    hp := jsonb_build_object(
      'schema', h.content -> 'schema',
      'hidden_product_ids', coalesce(h.content -> 'hidden_product_ids', '[]'::jsonb),
      'banners', coalesce((select jsonb_agg(b order by coalesce((b ->> 'sort')::int, 0))
                           from jsonb_array_elements(coalesce(h.content -> 'banners', '[]'::jsonb)) b
                           where coalesce((b ->> 'active')::boolean, true) and public.ibr_home_live(b, t)), '[]'::jsonb),
      'sections', coalesce((select jsonb_agg(s || jsonb_build_object('visible', coalesce((s ->> 'enabled')::boolean, true) and public.ibr_home_live(s, t)) order by ord)
                            from jsonb_array_elements(coalesce(h.content -> 'sections', '[]'::jsonb)) with ordinality as x(s, ord)), '[]'::jsonb));
  end if;
  if c.id is not null then
    cp := jsonb_build_object(
      'schema', c.content -> 'schema',
      'settings', coalesce(c.content -> 'settings', '{}'::jsonb),
      'rails', coalesce((select jsonb_agg(r || jsonb_build_object('visible', coalesce((r ->> 'enabled')::boolean, true) and public.ibr_home_live(r, t)) order by ord)
                         from jsonb_array_elements(coalesce(c.content -> 'rails', '[]'::jsonb)) with ordinality as x(r, ord)), '[]'::jsonb),
      'campaigns', coalesce((select jsonb_agg(x - 'created_at' - 'updated_at')
                             from jsonb_array_elements(coalesce(c.content -> 'campaigns', '[]'::jsonb)) x
                             where x ->> 'status' = 'active' and public.ibr_home_live(x, t)), '[]'::jsonb));
  end if;
  return jsonb_build_object(
    'success', true,
    'homepage', hp,
    'campaigns', cp,
    'version', jsonb_build_object('homepage', h.id, 'campaigns', c.id),
    'server_time', t,
    'bestseller_ids', to_jsonb(public.get_public_top_products(90, 12)));
end $$;
revoke all on function public.get_home_content() from public;
grant execute on function public.get_home_content() to anon, authenticated;
