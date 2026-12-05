-- LOCAL TEST ONLY: minimal Supabase-like schema rebuilt from column names used in the admin/store code.
-- Used to syntax- and behaviour-test supabase/migrations-proposed on a throwaway local PostgreSQL.
do $$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if; if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if; end $$;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
create function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$ select coalesce(current_setting('test.is_admin', true), 'false') = 'true' $$;
grant execute on function public.is_admin() to anon, authenticated;
create table categories (id uuid primary key default gen_random_uuid(), name text, slug text, parent_id uuid, description text, image_url text, is_active boolean default true, sort_order int default 0);
create table products (id uuid primary key default gen_random_uuid(), name text, slug text, sku text, description text, price numeric, compare_at_price numeric, price_mode text default 'fixed', inventory_quantity int, is_active boolean default true, is_available boolean default true, is_featured boolean default false, specifications jsonb default '{}', category_id uuid references categories(id), created_at timestamptz default now(), updated_at timestamptz default now());
create table orders (id uuid primary key default gen_random_uuid(), order_number text, customer_name text, customer_phone text, city text, total_amount numeric, status text default 'new', admin_note text, created_at timestamptz default now(), updated_at timestamptz default now(), expected_delivery_date date, delivered_at timestamptz);
create table order_items (id uuid primary key default gen_random_uuid(), order_id uuid references orders(id), product_id uuid, product_name text, unit_price numeric, quantity int, line_total numeric, created_at timestamptz default now());
create table customer_messages (id uuid primary key default gen_random_uuid(), customer_name text, customer_phone text, message text, status text default 'new', admin_note text, created_at timestamptz default now(), updated_at timestamptz default now());
create table product_reviews (id uuid primary key default gen_random_uuid(), product_id uuid, rating int, status text default 'pending', created_at timestamptz default now());
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on all tables in schema public to anon;
