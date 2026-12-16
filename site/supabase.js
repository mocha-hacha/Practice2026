import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://zcohkrtcmvaxhphkegse.supabase.co';
const SUPABASE_KEY = 'sb_publishable_9Be_9ZjuD4vavBUFj07Zkg_k0A9hIoj';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const pageTitles = {
    dashboard: 'Обзор',
    stock: 'Склад',
    deliveries: 'Поставки',
    batches: 'Партии',
    dishes: 'Блюда',
    recipes: 'Рецептуры',
    orders: 'Заказы',
    'stop-list': 'Стоп-лист',
    expiration: 'Сроки годности',
    supplies: 'Закупки'
};

const pageLoaders = {
    stock: () => loadTable('current_stock', 'stock-table', [
        'product_id', 'product_name', 'category', 'quantity_in_stock',
        'available_quantity', 'expired_quantity', 'unit'
    ], row => [row.product_id, row.product_name, row.category, formatNumber(row.quantity_in_stock),
        formatNumber(row.available_quantity), formatNumber(row.expired_quantity), row.unit]),
    deliveries: () => loadTable('deliveries', 'deliveries-table',
        ['id', 'delivery_number', 'created_at', 'received_at', 'supplier_name'],
        row => [row.id, row.delivery_number, formatDateTime(row.created_at), formatDateTime(row.received_at), row.supplier_name]),
    batches: () => loadTable('batch_expiration_status', 'batches-table', [
        'batch_number', 'product_name', 'quantity_received', 'quantity_remaining',
        'production_date', 'expiration_date', 'days_until_expiration', 'expiration_status'
    ], row => [
        row.batch_number, row.product_name, formatNumber(row.quantity_received),
        formatNumber(row.quantity_remaining), formatDate(row.production_date),
        formatDate(row.expiration_date), row.days_until_expiration, statusBadge(row.expiration_status)
    ], { order: { column: 'days_until_expiration', ascending: true }, html: true }),
    dishes: () => loadDishes(),
    recipes: () => loadRecipes(),
    orders: () => loadTable('orders', 'orders-table',
        ['id', 'order_number', 'created_at', 'status'],
        row => [row.id, row.order_number || '—', formatDateTime(row.created_at), row.status]),
    'stop-list': () => loadTable('dish_stop_list', 'stop-list-table',
        ['dish_id', 'dish_name', 'missing_ingredients'],
        row => [row.dish_id, row.dish_name, row.missing_ingredients || 'Не указана']),
    expiration: () => loadTable('batch_expiration_alerts', 'expiration-table', [
        'batch_number', 'product_name', 'quantity_remaining', 'expiration_date',
        'days_until_expiration', 'alert_message'
    ], row => [
        row.batch_number, row.product_name, formatNumber(row.quantity_remaining),
        formatDate(row.expiration_date), row.days_until_expiration, row.alert_message
    ]),
    supplies: () => loadTable('supply_recommendations', 'supplies-table', [
        'product_name', 'available_quantity', 'consumed_last_30_days', 'orders_count',
        'required_for_7_days', 'recommended_quantity', 'forecast_quality'
    ], row => [
        row.product_name, formatNumber(row.available_quantity), formatNumber(row.consumed_last_30_days),
        row.orders_count, formatNumber(row.required_for_7_days),
        formatNumber(row.recommended_quantity), row.forecast_quality
    ])
};

function formatNumber(value) {
    if (value === null || value === undefined) return '—';
    return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 }).format(value);
}

function formatDate(value) {
    if (!value) return '—';
    return new Date(value + 'T00:00:00').toLocaleDateString('ru-RU');
}

function formatDateTime(value) {
    if (!value) return '—';
    return new Date(value).toLocaleString('ru-RU');
}

function escapeHtml(value) {
    return String(value ?? '—').replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
    })[character]);
}

function statusBadge(status) {
    let className = 'status';
    if (status === 'Годна') className += ' good';
    else if (status === 'Скоро истекает' || status === 'Истекает сегодня') className += ' warning';
    else if (status === 'Просрочена') className += ' danger';
    return '<span class="' + className + '">' + escapeHtml(status) + '</span>';
}

function showMessage(elementId, message) {
    const body = document.getElementById(elementId);
    if (body) body.innerHTML = '<tr><td class="empty" colspan="' +
        (body.closest('table').querySelectorAll('thead th').length || 1) + '">' + escapeHtml(message) + '</td></tr>';
}

async function loadTable(source, targetId, columns, renderRow, options = {}) {
    const body = document.getElementById(targetId);
    if (!body) return;

    body.innerHTML = '<tr><td class="empty" colspan="' + columns.length + '">Загрузка данных…</td></tr>';
    let query = supabase.from(source).select(columns.join(','));
    if (options.order) query = query.order(options.order.column, { ascending: options.order.ascending });

    const { data, error } = await query;
    if (error) {
        const message = error.code === '42501'
            ? 'Доступ к этому разделу пока не открыт политиками безопасности базы данных'
            : 'Не удалось загрузить данные: ' + error.message;
        showMessage(targetId, message);
        throw error;
    }

    if (!data || data.length === 0) {
        showMessage(targetId, 'Записей пока нет');
        return [];
    }

    body.innerHTML = data.map(row => '<tr>' + renderRow(row).map(value =>
        '<td>' + (options.html && typeof value === 'string' && value.startsWith('<span class="status')
            ? value : escapeHtml(value)) + '</td>').join('') + '</tr>').join('');
    return data;
}

async function loadDishes() {
    const body = document.getElementById('dishes-table');
    body.innerHTML = '<tr><td colspan="4" class="empty">Загрузка данных…</td></tr>';

    const [{ data: dishes, error: dishesError }, { data: availability, error: availabilityError }] = await Promise.all([
        supabase.from('dishes').select('id,name,description').order('id'),
        supabase.from('dish_availability').select('dish_id,is_available')
    ]);

    if (dishesError) throw dishesError;
    if (availabilityError) throw availabilityError;
    if (!dishes || dishes.length === 0) return showMessage('dishes-table', 'Блюд пока нет');

    const availableById = new Map((availability || []).map(item => [item.dish_id, item.is_available]));
    body.innerHTML = dishes.map(dish => {
        const available = availableById.get(dish.id);
        const badge = available
            ? '<span class="status good">Доступно</span>'
            : '<span class="status danger">Недоступно</span>';
        return '<tr><td>' + dish.id + '</td><td>' + escapeHtml(dish.name) +
            '</td><td>' + escapeHtml(dish.description) + '</td><td>' + badge + '</td></tr>';
    }).join('');
}

async function loadRecipes() {
    const body = document.getElementById('recipes-table');
    body.innerHTML = '<tr><td colspan="4" class="empty">Загрузка данных…</td></tr>';

    const { data, error } = await supabase
        .from('dish_ingredients')
        .select('id,dish_id,product_id,quantity_per_portion')
        .order('dish_id');

    if (error) throw error;
    if (!data || data.length === 0) return showMessage('recipes-table', 'Рецептур пока нет');

    body.innerHTML = data.map(item => '<tr><td>' + item.id + '</td><td>' +
        item.dish_id + '</td><td>' + item.product_id + '</td><td>' +
        formatNumber(item.quantity_per_portion) + '</td></tr>').join('');
}

async function loadDashboard() {
    // Для главной страницы используем только представления,
    // к которым уже открыт безопасный доступ на чтение.
    const results = await Promise.all([
        supabase.from('current_stock').select('product_id', { count: 'exact', head: true }),
        supabase.from('batch_expiration_status').select('batch_id').gt('quantity_remaining', 0),
        supabase.from('batch_expiration_alerts').select('batch_id'),
        supabase.from('batch_expiration_alerts')
            .select('batch_number,product_name,quantity_remaining,expiration_date,expiration_status')
            .order('days_until_expiration', { ascending: true })
            .limit(5)
    ]);

    const [products, batches, alerts, recentAlerts] = results;
    const firstError = results.find(result => result.error);
    if (firstError) throw firstError.error;

    document.getElementById('summary-products').textContent = products.count ?? '—';
    document.getElementById('summary-batches').textContent = batches.data?.length ?? 0;
    document.getElementById('summary-alerts').textContent = alerts.data?.length ?? 0;
    // Стоп-лист пока не открыт для публичного чтения из-за настроек RLS.
    document.getElementById('summary-stop-list').textContent = '—';

    const body = document.getElementById('dashboard-alerts');
    if (!recentAlerts.data || recentAlerts.data.length === 0) {
        showMessage('dashboard-alerts', 'Активных предупреждений нет');
    } else {
        body.innerHTML = recentAlerts.data.map(row => '<tr><td>' + escapeHtml(row.batch_number) +
            '</td><td>' + escapeHtml(row.product_name) + '</td><td>' +
            formatNumber(row.quantity_remaining) + '</td><td>' + formatDate(row.expiration_date) +
            '</td><td>' + statusBadge(row.expiration_status) + '</td></tr>').join('');
    }
}
async function loadPage(pageName) {
    try {
        if (pageName === 'dashboard') await loadDashboard();
        else if (pageLoaders[pageName]) await pageLoaders[pageName]();
    } catch (error) {
        console.error('Ошибка загрузки раздела ' + pageName + ':', error);
        const targets = {
            dashboard: 'dashboard-alerts',
            dishes: 'dishes-table',
            recipes: 'recipes-table'
        };
        if (error.code === '42501' && targets[pageName]) {
            showMessage(targets[pageName], 'Доступ к этому разделу пока не открыт политиками безопасности базы данных');
        }
    }
}

function switchPage(pageName) {
    document.querySelectorAll('.page').forEach(page => {
        page.classList.toggle('active', page.id === 'page-' + pageName);
    });
    document.querySelectorAll('.nav-link').forEach(button => {
        button.classList.toggle('active', button.dataset.page === pageName);
    });
    document.getElementById('page-title').textContent = pageTitles[pageName] || 'Раздел';
    loadPage(pageName);
}

document.querySelectorAll('.nav-link').forEach(button => {
    button.addEventListener('click', () => switchPage(button.dataset.page));
});

document.getElementById('refresh-button').addEventListener('click', () => {
    const activePage = document.querySelector('.page.active');
    if (activePage) loadPage(activePage.id.replace('page-', ''));
});

document.getElementById('today-label').textContent =
    new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

async function checkConnection() {
    const dot = document.getElementById('connection-dot');
    const label = document.getElementById('connection-label');
    const { error } = await supabase.from('current_stock').select('product_id').limit(1);

    if (error) {
        dot.classList.add('failed');
        label.textContent = 'Нет подключения к данным';
        console.error('Ошибка подключения к Supabase:', error.message);
        return;
    }

    dot.classList.add('connected');
    label.textContent = 'База данных подключена';
}

checkConnection();
loadPage('dashboard');
