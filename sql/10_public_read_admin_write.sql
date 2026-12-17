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
