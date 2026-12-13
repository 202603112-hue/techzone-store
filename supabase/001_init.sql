-- ============================================================
-- تِك زون — مخطط قاعدة البيانات (Supabase)
-- شغّل الملف ده مرة واحدة من SQL Editor في لوحة Supabase.
-- الملف قابل للتشغيل أكتر من مرة بدون مشاكل (idempotent).
-- ============================================================

create extension if not exists pgcrypto;

-- ============================================================
-- 1) الجداول
-- ============================================================

-- الأقسام
create table if not exists public.categories (
  id          text primary key,
  name        text not null,
  icon        text,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

-- المنتجات
create table if not exists public.products (
  id           text primary key,
  name         text not null,
  category_id  text references public.categories(id) on delete set null,
  price        numeric(10,2) not null default 0 check (price >= 0),
  old_price    numeric(10,2) not null default 0 check (old_price >= 0),
  stock        integer not null default 0 check (stock >= 0),
  rating       numeric(2,1) not null default 0 check (rating >= 0 and rating <= 5),
  sold         integer not null default 0 check (sold >= 0),
  icon         text,
  colors       text[] not null default '{}',
  description  text,
  features     text[] not null default '{}',
  image_url    text,                       -- رابط صورة المنتج (من bucket المنتجات أو أي رابط)
  is_active    boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists products_category_idx on public.products (category_id);
create index if not exists products_active_idx on public.products (is_active);

-- الطلبات
create table if not exists public.orders (
  id              uuid primary key default gen_random_uuid(),
  order_number    text unique not null,
  customer_name   text not null check (length(trim(customer_name)) > 0),
  customer_phone  text not null check (length(trim(customer_phone)) >= 6),
  governorate     text,
  address         text,
  notes           text,
  payment_method  text,
  subtotal        numeric(10,2) not null default 0 check (subtotal >= 0),
  shipping        numeric(10,2) not null default 0 check (shipping >= 0),
  discount        numeric(10,2) not null default 0 check (discount >= 0),
  total           numeric(10,2) not null default 0 check (total >= 0),
  status          text not null default 'new'
                  check (status in ('new','confirmed','shipped','delivered','cancelled')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_phone_idx on public.orders (customer_phone);

-- عناصر الطلب
create table if not exists public.order_items (
  id          bigserial primary key,
  order_id    uuid not null references public.orders(id) on delete cascade,
  product_id  text references public.products(id) on delete set null,
  name        text not null,
  unit_price  numeric(10,2) not null check (unit_price >= 0),
  qty         integer not null check (qty > 0),
  line_total  numeric(10,2) not null default 0 check (line_total >= 0),
  image_url   text
);
create index if not exists order_items_order_idx on public.order_items (order_id);

-- تاريخ حالات الطلب (التايم لاين)
create table if not exists public.order_events (
  id         bigserial primary key,
  order_id   uuid not null references public.orders(id) on delete cascade,
  status     text not null,
  note       text,
  actor      text not null default 'system',
  created_at timestamptz not null default now()
);
create index if not exists order_events_order_idx on public.order_events (order_id);

-- إعدادات المتجر (صف واحد بس)
create table if not exists public.store_settings (
  id                       integer primary key default 1 check (id = 1),
  store_name               text not null default 'تِك زون',
  tagline                  text,
  phone                    text,
  email                    text,
  address                  text,
  hours                    text,
  currency                 text not null default 'EGP',
  shipping_fee             numeric(10,2) not null default 0,
  free_shipping_threshold  numeric(10,2) not null default 0,
  governorate_shipping     jsonb not null default '{}'::jsonb,
  updated_at               timestamptz not null default now()
);
insert into public.store_settings (id) values (1) on conflict (id) do nothing;

-- مين صاحب المتجر (الإيميلات المسموح لها تدخل اللوحة)
create table if not exists public.store_admins (
  email      text primary key,
  created_at timestamptz not null default now()
);

-- ============================================================
-- 2) تحديث updated_at أوتوماتيك
-- ============================================================

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

drop trigger if exists settings_touch on public.store_settings;
create trigger settings_touch before update on public.store_settings
  for each row execute function public.touch_updated_at();

-- ============================================================
-- 3) مين الأدمن؟
-- ============================================================

create or replace function public.is_store_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.store_admins a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

grant execute on function public.is_store_admin() to anon, authenticated;

-- ============================================================
-- 4) استقبال الطلبات من الزوار (دالة واحدة آمنة)
--    العميل بينادي: supabase.rpc('place_order', { payload: {...} })
--    الأسعار والشحن بيتحسبوا هنا من قاعدة البيانات، مش من المتصفح.
-- ============================================================

create or replace function public.place_order(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id        uuid := coalesce(nullif(payload ->> 'id', '')::uuid, gen_random_uuid());
  v_number    text;
  v_name      text := trim(coalesce(payload ->> 'customer_name', ''));
  v_phone     text := trim(coalesce(payload ->> 'customer_phone', ''));
  v_gov       text := nullif(trim(coalesce(payload ->> 'governorate', '')), '');
  v_item      jsonb;
  v_product   public.products;
  v_qty       integer;
  v_price     numeric(10,2);
  v_subtotal  numeric(10,2) := 0;
  v_shipping  numeric(10,2) := 0;
  v_discount  numeric(10,2) := greatest(coalesce((payload ->> 'discount')::numeric, 0), 0);
  v_total     numeric(10,2);
begin
  if v_name = '' then
    raise exception 'اسم العميل مطلوب';
  end if;
  if length(regexp_replace(v_phone, '\D', '', 'g')) < 8 then
    raise exception 'رقم الموبايل غير صحيح';
  end if;
  if jsonb_typeof(payload -> 'items') is distinct from 'array'
     or jsonb_array_length(payload -> 'items') = 0 then
    raise exception 'السلة فاضية';
  end if;

  v_number := 'TZ-' || to_char(now(), 'YYMMDD') || '-'
              || lpad((floor(random() * 9000) + 1000)::text, 4, '0');

  insert into public.orders (
    id, order_number, customer_name, customer_phone, governorate,
    address, notes, payment_method, subtotal, shipping, discount, total, status
  ) values (
    v_id, v_number, v_name, v_phone, v_gov,
    nullif(trim(coalesce(payload ->> 'address', '')), ''),
    nullif(trim(coalesce(payload ->> 'notes', '')), ''),
    nullif(trim(coalesce(payload ->> 'payment_method', '')), ''),
    0, 0, v_discount, 0, 'new'
  );

  for v_item in select * from jsonb_array_elements(payload -> 'items') loop
    v_qty := greatest(coalesce((v_item ->> 'qty')::integer, 1), 1);
    v_price := null;

    if nullif(v_item ->> 'product_id', '') is not null then
      select * into v_product from public.products
        where id = v_item ->> 'product_id';
      if found then
        v_price := v_product.price;
      end if;
    end if;

    -- لو المنتج مش موجود في الكتالوج بنرفض السطر بدل ما نقبل سعر من المتصفح
    if v_price is null then
      raise exception 'منتج غير معروف: %', coalesce(v_item ->> 'product_id', '?');
    end if;

    insert into public.order_items (order_id, product_id, name, unit_price, qty, line_total, image_url)
    values (
      v_id,
      v_item ->> 'product_id',
      coalesce(nullif(v_item ->> 'name', ''), v_product.name),
      v_price,
      v_qty,
      v_price * v_qty,
      coalesce(nullif(v_item ->> 'image_url', ''), v_product.image_url)
    );

    v_subtotal := v_subtotal + (v_price * v_qty);
  end loop;

  select case
           when s.free_shipping_threshold > 0 and v_subtotal >= s.free_shipping_threshold then 0
           else coalesce((s.governorate_shipping ->> v_gov)::numeric, s.shipping_fee)
         end
    into v_shipping
    from public.store_settings s where s.id = 1;

  v_shipping := greatest(coalesce(v_shipping, 0), 0);
  v_total := greatest(v_subtotal + v_shipping - v_discount, 0);

  update public.orders
     set subtotal = v_subtotal, shipping = v_shipping, total = v_total
   where id = v_id;

  insert into public.order_events (order_id, status, note, actor)
  values (v_id, 'new', 'تم إنشاء الطلب من المتجر', 'customer');

  return jsonb_build_object(
    'id', v_id,
    'order_number', v_number,
    'subtotal', v_subtotal,
    'shipping', v_shipping,
    'discount', v_discount,
    'total', v_total
  );
end;
$$;

revoke all on function public.place_order(jsonb) from public;
grant execute on function public.place_order(jsonb) to anon, authenticated;

-- ============================================================
-- 5) حماية الصفوف (Row Level Security)
--    الزائر: يقرا الكتالوج والإعدادات بس، ويعمل طلب من الدالة فوق.
--    صاحب المتجر (بعد تسجيل الدخول): كل حاجة.
-- ============================================================

alter table public.categories     enable row level security;
alter table public.products       enable row level security;
alter table public.orders         enable row level security;
alter table public.order_items    enable row level security;
alter table public.order_events   enable row level security;
alter table public.store_settings enable row level security;
alter table public.store_admins   enable row level security;

-- قراءة عامة للكتالوج
drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories
  for select to anon, authenticated using (true);

drop policy if exists products_read on public.products;
create policy products_read on public.products
  for select to anon, authenticated
  using (is_active or public.is_store_admin());

drop policy if exists settings_read on public.store_settings;
create policy settings_read on public.store_settings
  for select to anon, authenticated using (true);

-- كتابة لصاحب المتجر بس
drop policy if exists categories_admin on public.categories;
create policy categories_admin on public.categories
  for all to authenticated
  using (public.is_store_admin()) with check (public.is_store_admin());

drop policy if exists products_admin on public.products;
create policy products_admin on public.products
  for all to authenticated
  using (public.is_store_admin()) with check (public.is_store_admin());

drop policy if exists settings_admin on public.store_settings;
create policy settings_admin on public.store_settings
  for all to authenticated
  using (public.is_store_admin()) with check (public.is_store_admin());

drop policy if exists orders_admin on public.orders;
create policy orders_admin on public.orders
  for all to authenticated
  using (public.is_store_admin()) with check (public.is_store_admin());

drop policy if exists order_items_admin on public.order_items;
create policy order_items_admin on public.order_items
  for all to authenticated
  using (public.is_store_admin()) with check (public.is_store_admin());

drop policy if exists order_events_admin on public.order_events;
create policy order_events_admin on public.order_events
  for all to authenticated
  using (public.is_store_admin()) with check (public.is_store_admin());

drop policy if exists store_admins_read on public.store_admins;
create policy store_admins_read on public.store_admins
  for select to authenticated using (public.is_store_admin());

-- صلاحيات صريحة على مستوى الجداول (مش معتمدة على إعدادات المشروع)
grant usage on schema public to anon, authenticated;

grant select on public.categories, public.products, public.store_settings to anon;

grant select, insert, update, delete
  on public.categories, public.products, public.store_settings,
     public.orders, public.order_items, public.order_events
  to authenticated;
grant select on public.store_admins to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ============================================================
-- 6) تخزين صور المنتجات
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880,
        array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists product_images_read on storage.objects;
create policy product_images_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists product_images_admin_insert on storage.objects;
create policy product_images_admin_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_store_admin());

drop policy if exists product_images_admin_update on storage.objects;
create policy product_images_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and public.is_store_admin())
  with check (bucket_id = 'product-images' and public.is_store_admin());

drop policy if exists product_images_admin_delete on storage.objects;
create policy product_images_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and public.is_store_admin());

-- ============================================================
-- 7) صاحب المتجر
--    غيّر الإيميل ده لإيميلك لو حابب تستخدم إيميل تاني.
-- ============================================================

insert into public.store_admins (email) values ('202603112@pua.edu.eg')
on conflict (email) do nothing;
