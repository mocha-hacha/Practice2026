-- Сигнализация сроков годности и рекомендации по поставкам.
-- Для прогноза используется история заказов за последние 30 дней,
-- а рекомендуемый запас рассчитывается на следующие 7 дней.

CREATE OR REPLACE VIEW public.batch_expiration_alerts
WITH (security_invoker = false) AS
SELECT
    batch_id,
    batch_number,
    product_name,
    production_date,
    expiration_date,
    quantity_remaining,
    days_until_expiration,
    expiration_status,
    CASE
        WHEN expiration_status = 'Просрочена' THEN 'Критично: партия просрочена'
        WHEN expiration_status = 'Истекает сегодня' THEN 'Срочно: срок истекает сегодня'
        WHEN expiration_status = 'Скоро истекает' THEN 'Внимание: срок истекает в течение трёх дней'
    END AS alert_message
FROM public.batch_expiration_status
WHERE quantity_remaining > 0
  AND expiration_status IN ('Просрочена', 'Истекает сегодня', 'Скоро истекает');

CREATE OR REPLACE VIEW public.supply_recommendations
WITH (security_invoker = false) AS
WITH order_demand AS (
    SELECT
        di.product_id,
        SUM(di.quantity_per_portion * oi.quantity)::numeric AS consumed_quantity,
        COUNT(DISTINCT o.id)::integer AS orders_count
    FROM public.orders o
    JOIN public.order_items oi ON oi.order_id = o.id
    JOIN public.dish_ingredients di ON di.dish_id = oi.dish_id
    WHERE o.created_at >= now() - interval '30 days'
      AND o.status <> 'Отменён'
    GROUP BY di.product_id
),
forecast AS (
    SELECT
        p.id AS product_id,
        p.name AS product_name,
        p.unit,
        COALESCE(s.available_quantity, 0)::numeric AS available_quantity,
        COALESCE(d.consumed_quantity, 0)::numeric AS consumed_last_30_days,
        COALESCE(d.orders_count, 0)::integer AS orders_count,
        (COALESCE(d.consumed_quantity, 0) / 30.0 * 7.0)::numeric AS required_for_7_days
    FROM public.products p
    LEFT JOIN public.current_stock s ON s.product_id = p.id
    LEFT JOIN order_demand d ON d.product_id = p.id
)
SELECT
    product_id,
    product_name,
    unit,
    available_quantity,
    round(consumed_last_30_days, 3) AS consumed_last_30_days,
    orders_count,
    round(required_for_7_days, 3) AS required_for_7_days,
    GREATEST(
        ceil((required_for_7_days - available_quantity) * 1000) / 1000,
        0
    )::numeric(12,3) AS recommended_quantity,
    (required_for_7_days > available_quantity) AS needs_restock,
    CASE
        WHEN orders_count < 5 THEN 'Недостаточно заказов для надёжного прогноза'
        ELSE 'Прогноз рассчитан по истории заказов за 30 дней'
    END AS forecast_quality
FROM forecast;

-- Сайту разрешено читать только подготовленные представления.
GRANT SELECT ON public.batch_expiration_alerts, public.supply_recommendations TO anon;
