grant usage on schema public to anon, authenticated;

grant select on table
  public.deliveries,
  public.delivery_items,
  public.products,
  public.product_batches,
  public.dishes,
  public.dish_ingredients,
  public.orders,
  public.order_items,
  public.current_stock,
  public.batch_expiration_status,
  public.dish_availability,
  public.dish_stop_list,
  public.batch_expiration_alerts,
  public.supply_recommendations
to anon, authenticated;

revoke insert, update, delete, truncate, references, trigger on table
  public.deliveries, public.delivery_items, public.products, public.product_batches,
  public.dishes, public.dish_ingredients, public.orders, public.order_items
from anon;

revoke insert, update, delete, truncate, references, trigger on table
  public.deliveries, public.delivery_items, public.products, public.product_batches,
  public.dishes, public.dish_ingredients, public.orders, public.order_items
from authenticated;

grant insert, update, delete on table
  public.deliveries, public.delivery_items, public.products, public.product_batches,
  public.dishes, public.dish_ingredients, public.orders, public.order_items
to authenticated;

grant usage, select on all sequences in schema public to authenticated;
revoke all on all sequences in schema public from anon;

drop policy if exists admin_manage_deliveries on public.deliveries;
create policy admin_manage_deliveries on public.deliveries for all to authenticated
using ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid)
with check ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid);

drop policy if exists admin_manage_delivery_items on public.delivery_items;
create policy admin_manage_delivery_items on public.delivery_items for all to authenticated
using ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid)
with check ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid);

drop policy if exists admin_manage_products on public.products;
create policy admin_manage_products on public.products for all to authenticated
using ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid)
with check ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid);

drop policy if exists admin_manage_product_batches on public.product_batches;
create policy admin_manage_product_batches on public.product_batches for all to authenticated
using ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid)
with check ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid);

drop policy if exists admin_manage_dishes on public.dishes;
create policy admin_manage_dishes on public.dishes for all to authenticated
using ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid)
with check ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid);

drop policy if exists admin_manage_dish_ingredients on public.dish_ingredients;
create policy admin_manage_dish_ingredients on public.dish_ingredients for all to authenticated
using ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid)
with check ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid);

drop policy if exists admin_manage_orders on public.orders;
create policy admin_manage_orders on public.orders for all to authenticated
using ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid)
with check ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid);

drop policy if exists admin_manage_order_items on public.order_items;
create policy admin_manage_order_items on public.order_items for all to authenticated
using ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid)
with check ((select auth.uid()) = 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid);

revoke all on function public.create_order(jsonb) from public, anon;
grant execute on function public.create_order(jsonb) to authenticated;


create or replace function public.register_delivery(
  p_supplier_name text,
  p_product_id bigint,
  p_quantity numeric,
  p_production_date date,
  p_shelf_life_days integer,
  p_batch_number text
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_delivery_id bigint;
  v_item_id bigint;
  v_expiration_date date;
begin
  if (select auth.uid()) <> 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430'::uuid then
    raise exception 'Недостаточно прав для регистрации поставки';
  end if;
  if p_quantity <= 0 or p_shelf_life_days <= 0 or p_batch_number is null or btrim(p_batch_number) = '' then
    raise exception 'Проверьте количество, срок хранения и номер партии';
  end if;
  if not exists (select 1 from public.products where id = p_product_id) then
    raise exception 'Выбранный продукт не найден';
  end if;
  v_expiration_date := p_production_date + p_shelf_life_days;
  insert into public.deliveries(delivery_number, supplier_name)
  values ('П-' || to_char(now(), 'YYYYMMDD-HH24MISS-MS'), nullif(btrim(p_supplier_name), ''))
  returning id into v_delivery_id;
  insert into public.delivery_items(delivery_id, product_id, quantity, expiration_date)
  values (v_delivery_id, p_product_id, p_quantity, v_expiration_date)
  returning id into v_item_id;
  insert into public.product_batches(
    delivery_item_id, batch_number, production_date, shelf_life_days,
    expiration_date, quantity_received, quantity_remaining
  )
  values (
    v_item_id, btrim(p_batch_number), p_production_date, p_shelf_life_days,
    v_expiration_date, p_quantity, p_quantity
  );
  return v_delivery_id;
end;
$$;
revoke all on function public.register_delivery(text,bigint,numeric,date,integer,text) from public, anon;
grant execute on function public.register_delivery(text,bigint,numeric,date,integer,text) to authenticated;

alter view public.current_stock set (security_invoker = true);
alter view public.batch_expiration_status set (security_invoker = true);
alter view public.dish_availability set (security_invoker = true);
alter view public.dish_stop_list set (security_invoker = true);
alter view public.batch_expiration_alerts set (security_invoker = true);
alter view public.supply_recommendations set (security_invoker = true);
