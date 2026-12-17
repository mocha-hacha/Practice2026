-- Просмотр актуальных складских остатков.
-- quantity_in_stock показывает весь физический остаток,
-- available_quantity — только продукты с неистекшим сроком годности.
-- expired_quantity показывает остаток просроченных партий.

create or replace view public.current_stock
with (security_invoker = true) as
select
    p.id as product_id,
    p.name as product_name,
    p.category,
    p.unit,
    coalesce(sum(b.quantity_remaining), 0)::numeric(12,3) as quantity_in_stock,
    coalesce(sum(b.quantity_remaining) filter (
        where b.expiration_date >= current_date
    ), 0)::numeric(12,3) as available_quantity,
    coalesce(sum(b.quantity_remaining) filter (
        where b.expiration_date < current_date
    ), 0)::numeric(12,3) as expired_quantity
from public.products p
left join public.delivery_items di on di.product_id = p.id
left join public.product_batches b on b.delivery_item_id = di.id
group by p.id, p.name, p.category, p.unit;

-- Просмотр остатков по отдельным партиям и контроль срока хранения.
-- Партия помечается как скоро истекающая за три дня до окончания срока.
create or replace view public.batch_expiration_status
with (security_invoker = true) as
select
    b.id as batch_id,
    b.batch_number,
    p.name as product_name,
    b.production_date,
    b.shelf_life_days,
    b.expiration_date,
    b.quantity_received,
    b.quantity_remaining,
    case
        when b.quantity_remaining = 0 then 'Закончилась'
        when b.expiration_date < current_date then 'Просрочена'
        when b.expiration_date = current_date then 'Истекает сегодня'
        when b.expiration_date <= current_date + 3 then 'Скоро истекает'
        else 'Годна'
    end as expiration_status,
    (b.expiration_date - current_date) as days_until_expiration
from public.product_batches b
join public.delivery_items di on di.id = b.delivery_item_id
join public.products p on p.id = di.product_id;

-- Проверка общего остатка:
-- SELECT * FROM public.current_stock ORDER BY product_name;

-- Проверка остатков и сроков по партиям:
-- SELECT * FROM public.batch_expiration_status
-- ORDER BY expiration_date, product_name, batch_number;
