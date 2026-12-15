import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Подключение к проекту Supabase.
const SUPABASE_URL = 'https://zcohkrtcmvaxhphkegse.supabase.co';
const SUPABASE_KEY = 'sb_publishable_9Be_9ZjuD4vavBUFj07Zkg_k0A9hIoj';

// Создаём клиент для обращения к базе данных.
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Получаем остатки по каждой партии и оставшееся время хранения.
async function getBatchExpirationStatus() {
    const { data, error } = await supabase
        .from('batch_expiration_status')
        .select('*')
        .gt('quantity_remaining', 0)
        .order('days_until_expiration', { ascending: true });

    if (error) {
        throw error;
    }

    return data;
}

// Получаем партии, срок годности которых истекает в ближайшие три дня.
async function getExpiringProducts() {
    const { data, error } = await supabase
        .from('batch_expiration_status')
        .select('*')
        .gt('quantity_remaining', 0)
        .gte('days_until_expiration', 0)
        .lte('days_until_expiration', 3)
        .order('days_until_expiration', { ascending: true });

    if (error) {
        throw error;
    }

    return data;
}

// Проверяем подключение и выводим полученные данные в консоль браузера.
// На самой странице пока ничего не отображается.
async function checkDatabaseConnection() {
    try {
        const batches = await getBatchExpirationStatus();
        const expiringProducts = await getExpiringProducts();

        console.log('Подключение к Supabase успешно.');
        console.log('Остатки и сроки хранения по партиям:');
        console.table(batches);

        console.log('Продукты, срок годности которых истекает в ближайшие три дня:');
        console.table(expiringProducts);
    } catch (error) {
        console.error('Ошибка подключения к Supabase:', error.message);
    }
}

checkDatabaseConnection();
