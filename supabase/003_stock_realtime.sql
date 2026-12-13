-- ============================================================
-- 003 — خصم المخزون + التحديث اللحظي للطلبات
-- شغّله بعد 001 و 002. قابل للتشغيل أكتر من مرة.
-- ============================================================

-- ------------------------------------------------------------
-- 1) place_order بقى يتحقق من المخزون ويخصمه في نفس المعاملة
-- ------------------------------------------------------------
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

    if nullif(v_item ->> 'product_id', '') is null then
      raise exception 'منتج غير معروف في السلة';
    end if;

    -- قفل سطر المنتج لحد آخر المعاملة: مفيش طلبين ياخدوا نفس آخر قطعة
    select * into v_product from public.products
      where id = v_item ->> 'product_id'
      for update;

    if not found then
      raise exception 'منتج غير معروف: %', v_item ->> 'product_id';
    end if;
    if v_product.is_active is not true then
      raise exception 'المنتج "%" مش متاح دلوقتي', v_product.name;
    end if;
    if v_product.stock < v_qty then
      if v_product.stock = 0 then
        raise exception 'المنتج "%" خلص من المخزون', v_product.name;
      end if;
      raise exception 'الكمية المطلوبة من "%" أكبر من المتاح (المتاح % بس)', v_product.name, v_product.stock;
    end if;

    update public.products
       set stock = stock - v_qty
     where id = v_product.id;

    insert into public.order_items (order_id, product_id, name, unit_price, qty, line_total, image_url)
    values (
      v_id,
      v_product.id,
      coalesce(nullif(v_item ->> 'name', ''), v_product.name),
      v_product.price,
      v_qty,
      v_product.price * v_qty,
      coalesce(nullif(v_item ->> 'image_url', ''), v_product.image_url)
    );

    v_subtotal := v_subtotal + (v_product.price * v_qty);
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
  values (v_id, 'new', 'تم إنشاء الطلب من المتجر وخصم الكميات من المخزون', 'customer');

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

-- ------------------------------------------------------------
-- 2) التحديث اللحظي لجدول الطلبات (لوحة التحكم تشوف الطلب وهو نازل)
-- ------------------------------------------------------------
alter table public.orders replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'orders'
  ) then
    execute 'alter publication supabase_realtime add table public.orders';
  end if;
end $$;

-- ------------------------------------------------------------
-- 3) مسح طلبات الاختبار اللي سابها الاختبار بالـ anon key
-- ------------------------------------------------------------
delete from public.orders
 where order_number in ('TZ-261213-1751','TZ-261213-8130','TZ-261213-5868','TZ-261213-8585');

select count(*) as orders_left from public.orders;
