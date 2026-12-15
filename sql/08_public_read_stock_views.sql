-- Открываем сайту чтение только двух представлений складских данных.
-- Исходные таблицы остаются недоступными для анонимных посетителей.

-- Представления выполняются с правами владельца, чтобы RLS исходных таблиц
-- не мешал чтению через специально подготовленные представления.
ALTER VIEW public.current_stock SET (security_invoker = false);
ALTER VIEW public.batch_expiration_status SET (security_invoker = false);

-- Закрываем прямой доступ к таблицам, из которых формируются представления.
REVOKE ALL ON TABLE public.products, public.delivery_items, public.product_batches FROM anon;

-- Убираем прежние разрешения и оставляем только чтение представлений.
REVOKE ALL ON TABLE public.current_stock, public.batch_expiration_status FROM anon;
GRANT SELECT ON TABLE public.current_stock, public.batch_expiration_status TO anon;
