-- Дополнение тестовой поставки продуктами для пельменной «Баба Зины».
-- Скрипт можно запускать повторно: уже добавленные позиции не дублируются.

do $$
declare
    delivery_record record;
    product_record record;
    item_id bigint;
    product_note text;
    batch_code text;
    product_quantity numeric;
begin
    select id
    into delivery_record
    from public.deliveries
    where delivery_number = 'TEST-MEAT-2026-001';

    if delivery_record.id is null then
        raise exception 'Не найдена тестовая поставка TEST-MEAT-2026-001';
    end if;

    for product_record in
        select id, name
        from public.products
        where name in ('Тесто', 'Сметанный соус', 'Томатный соус', 'Чесночный соус')
    loop
        product_quantity := case
            when product_record.name = 'Тесто' then 50
            else 2
        end;

        product_note := product_record.name || ' — ' || product_quantity || case
            when product_record.name = 'Тесто' then ' кг'
            else ' л'
        end;

        batch_code := case product_record.name
            when 'Тесто' then 'DOUGH-001'
            when 'Сметанный соус' then 'SOUR-CREAM-001'
            when 'Томатный соус' then 'TOMATO-001'
            when 'Чесночный соус' then 'GARLIC-001'
        end;

        if not exists (
            select 1
            from public.delivery_items
            where delivery_id = delivery_record.id
              and product_id = product_record.id
              and note = product_note
        ) then
            insert into public.delivery_items
                (delivery_id, product_id, quantity, expiration_date, note)
            values
                (delivery_record.id, product_record.id, product_quantity,
                 date '2026-12-23', product_note)
            returning id into item_id;

            insert into public.product_batches
                (delivery_item_id, batch_number, production_date,
                 shelf_life_days, quantity_received, quantity_remaining)
            values
                (item_id, batch_code, date '2026-12-13', 10,
                 product_quantity, product_quantity);
        end if;
    end loop;
end;
$$;

-- Проверяем итоговые остатки по всем продуктам.
select
    p.name as product,
    p.unit,
    coalesce(sum(b.quantity_remaining), 0) as quantity_remaining
from public.products p
left join public.delivery_items di on di.product_id = p.id
left join public.product_batches b on b.delivery_item_id = di.id
group by p.id, p.name, p.unit
order by p.id;
