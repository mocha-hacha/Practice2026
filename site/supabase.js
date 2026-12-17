import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://zcohkrtcmvaxhphkegse.supabase.co';
const SUPABASE_KEY = 'sb_publishable_9Be_9ZjuD4vavBUFj07Zkg_k0A9hIoj';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const pageTitles = {
    dashboard: 'Обзор', stock: 'Склад', deliveries: 'Поставки', batches: 'Партии',
    dishes: 'Блюда', recipes: 'Рецептуры', orders: 'Заказы',
    'stop-list': 'Стоп-лист', expiration: 'Сроки годности', supplies: 'Закупки'
};
let activePage = 'dashboard';\nlet isAdmin = false;
let pageRequest = 0;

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
    if (status === 'Годна' || status === 'Оформлен' || status === 'Выполнен' || status === 'Доступно') className += ' good';
    else if (status === 'Скоро истекает' || status === 'Истекает сегодня') className += ' warning';
    else if (status === 'Просрочена' || status === 'Отменён' || status === 'Недоступно') className += ' danger';
    return '<span class="' + className + '">' + escapeHtml(status) + '</span>';
}
function showMessage(elementId, message) {
    const body = document.getElementById(elementId);
    if (!body) return;
    const count = body.closest('table')?.querySelectorAll('thead th').length || 1;
    body.innerHTML = '<tr><td class="empty" colspan="' + count + '">' + escapeHtml(message) + '</td></tr>';
}
async function loadTable(source, targetId, columns, renderRow, options = {}) {
    const body = document.getElementById(targetId);
    if (!body) return;
    body.innerHTML = '<tr><td class="empty" colspan="' + columns.length + '">Загрузка данных…</td></tr>';
    let query = supabase.from(source).select(columns.join(','));
    if (options.order) query = query.order(options.order.column, { ascending: options.order.ascending });
    const { data, error } = await query;
    if (error) {
        showMessage(targetId, error.code === '42501'
            ? 'Нет прав для просмотра этого раздела'
            : 'Не удалось загрузить данные: ' + error.message);
        return;
    }
    if (!data?.length) { showMessage(targetId, 'Записей пока нет'); return; }
    body.innerHTML = data.map(row => '<tr>' + renderRow(row).map(value =>
        '<td>' + (options.html && typeof value === 'string' && value.startsWith('<span class="status')
            ? value : escapeHtml(value)) + '</td>').join('') + '</tr>').join('');
}
async function loadDashboard() {
    const results = await Promise.all([
        supabase.from('current_stock').select('product_id', { count: 'exact', head: true }),
        supabase.from('batch_expiration_status').select('batch_id').gt('quantity_remaining', 0),
        supabase.from('batch_expiration_alerts').select('batch_id'),
        supabase.from('dish_stop_list').select('dish_id'),
        supabase.from('batch_expiration_alerts')
            .select('batch_number,product_name,quantity_remaining,expiration_date,expiration_status')
            .order('days_until_expiration', { ascending: true }).limit(5)
    ]);
    const failed = results.find(item => item.error);
    if (failed) throw failed.error;
    const [products, batches, alerts, stopList, recentAlerts] = results;
    document.getElementById('summary-products').textContent = products.count ?? '—';
    document.getElementById('summary-batches').textContent = batches.data?.length ?? 0;
    document.getElementById('summary-alerts').textContent = alerts.data?.length ?? 0;
    document.getElementById('summary-stop-list').textContent = stopList.data?.length ?? 0;
    const body = document.getElementById('dashboard-alerts');
    if (!recentAlerts.data?.length) showMessage('dashboard-alerts', 'Активных предупреждений нет');
    else body.innerHTML = recentAlerts.data.map(row => '<tr><td>' + escapeHtml(row.batch_number) +
        '</td><td>' + escapeHtml(row.product_name) + '</td><td>' + formatNumber(row.quantity_remaining) +
        '</td><td>' + formatDate(row.expiration_date) + '</td><td>' + statusBadge(row.expiration_status) +
        '</td></tr>').join('');
}
async function loadDishes() {
    const body = document.getElementById('dishes-table');
    const [dishesResult, availabilityResult] = await Promise.all([
        supabase.from('dishes').select('id,name,description').order('id'),
        supabase.from('dish_availability').select('dish_id,is_available')
    ]);
    const error = dishesResult.error || availabilityResult.error;
    if (error) { showMessage('dishes-table', 'Не удалось получить меню и доступность блюд'); return; }
    const dishes = dishesResult.data || [];
    if (!dishes.length) { showMessage('dishes-table', 'Блюд пока нет'); return; }
    const availableById = new Map((availabilityResult.data || []).map(item => [item.dish_id, item.is_available]));
    body.innerHTML = dishes.map(dish => {
        const available = availableById.get(dish.id);
        const badge = available ? statusBadge('Доступно') : statusBadge('Недоступно');
        return '<tr><td>' + escapeHtml(dish.id) + '</td><td>' + escapeHtml(dish.name) +
            '</td><td>' + escapeHtml(dish.description) + '</td><td>' + badge + '</td></tr>';
    }).join('');
}
async function loadRecipes() {
    const body = document.getElementById('recipes-table');
    const { data, error } = await supabase.from('dish_ingredients')
        .select('id,dish_id,product_id,quantity_per_portion').order('dish_id');
    if (error) { showMessage('recipes-table', 'Не удалось получить рецептуры'); return; }
    if (!data?.length) { showMessage('recipes-table', 'Рецептур пока нет'); return; }
    const [dishes, products] = await Promise.all([
        supabase.from('dishes').select('id,name'),
        supabase.from('products').select('id,name,unit')
    ]);
    if (dishes.error || products.error) { showMessage('recipes-table', 'Не удалось получить названия блюд и продуктов'); return; }
    const dishNames = new Map(dishes.data.map(item => [item.id, item.name]));
    const productNames = new Map(products.data.map(item => [item.id, item.name + ' (' + item.unit + ')']));
    body.innerHTML = data.map(item => '<tr><td>' + escapeHtml(dishNames.get(item.dish_id)) + '</td><td>' +
        escapeHtml(productNames.get(item.product_id)) + '</td><td>' +
        formatNumber(item.quantity_per_portion) + '</td></tr>').join('');
}
async function loadOrders() {
    const body = document.getElementById('orders-table');
    const [orders, items, dishes] = await Promise.all([
        supabase.from('orders').select('id,order_number,created_at,status').order('created_at', {ascending:false}),
        supabase.from('order_items').select('order_id,dish_id,quantity'),
        supabase.from('dishes').select('id,name')
    ]);
    const error = orders.error || items.error || dishes.error;
    if (error) { showMessage('orders-table', 'Не удалось получить историю заказов'); return; }
    if (!orders.data?.length) { showMessage('orders-table', 'Заказов пока нет'); return; }
    const dishNames = new Map(dishes.data.map(item => [item.id, item.name]));
    const itemsByOrder = new Map();
    for (const item of items.data) {
        const current = itemsByOrder.get(item.order_id) || [];
        current.push((dishNames.get(item.dish_id) || 'Блюдо') + ' × ' + item.quantity);
        itemsByOrder.set(item.order_id, current);
    }
    body.innerHTML = orders.data.map(order => '<tr><td>' + escapeHtml(order.order_number || order.id) +
        '</td><td>' + formatDateTime(order.created_at) + '</td><td>' +
        escapeHtml((itemsByOrder.get(order.id) || []).join(', ') || 'Нет позиций') +
        '</td><td>' + statusBadge(order.status) + '</td></tr>').join('');
}
const pageLoaders = {
    dashboard: loadDashboard,
    stock: () => loadTable('current_stock', 'stock-table',
        ['product_id','product_name','category','quantity_in_stock','available_quantity','expired_quantity','unit'],
        row => [row.product_id,row.product_name,row.category,formatNumber(row.quantity_in_stock),
            formatNumber(row.available_quantity),formatNumber(row.expired_quantity),row.unit]),
    deliveries: () => loadTable('deliveries','deliveries-table',
        ['id','delivery_number','created_at','received_at','supplier_name'],
        row => [row.id,row.delivery_number,formatDateTime(row.created_at),formatDateTime(row.received_at),row.supplier_name],
        {order:{column:'created_at',ascending:false}}),
    batches: () => loadTable('batch_expiration_status','batches-table',
        ['batch_number','product_name','quantity_received','quantity_remaining','production_date','expiration_date','days_until_expiration','expiration_status'],
        row => [row.batch_number,row.product_name,formatNumber(row.quantity_received),formatNumber(row.quantity_remaining),
            formatDate(row.production_date),formatDate(row.expiration_date),row.days_until_expiration,statusBadge(row.expiration_status)],
        {order:{column:'days_until_expiration',ascending:true},html:true}),
    dishes: loadDishes,
    recipes: loadRecipes,
    orders: loadOrders,
    'stop-list': () => loadTable('dish_stop_list','stop-list-table',['dish_id','dish_name','missing_ingredients'],
        row => [row.dish_id,row.dish_name,row.missing_ingredients || 'Не указана']),
    expiration: () => loadTable('batch_expiration_alerts','expiration-table',
        ['batch_number','product_name','quantity_remaining','expiration_date','days_until_expiration','alert_message'],
        row => [row.batch_number,row.product_name,formatNumber(row.quantity_remaining),formatDate(row.expiration_date),
            row.days_until_expiration,row.alert_message], {order:{column:'days_until_expiration',ascending:true}}),
    supplies: () => loadTable('supply_recommendations','supplies-table',
        ['product_name','available_quantity','consumed_last_30_days','orders_count','required_for_7_days','recommended_quantity','forecast_quality'],
        row => [row.product_name,formatNumber(row.available_quantity),formatNumber(row.consumed_last_30_days),
            row.orders_count,formatNumber(row.required_for_7_days),formatNumber(row.recommended_quantity),row.forecast_quality])
};
async function loadPage(pageName) {
    try { await pageLoaders[pageName]?.(); }
    catch (error) {
        console.error('Ошибка загрузки раздела ' + pageName + ':', error);
        const target = pageName === 'dashboard' ? 'dashboard-alerts' : null;
        if (target) showMessage(target, 'Не удалось получить данные из базы');
    }
}
async function switchPage(pageName) {
    if (!pageTitles[pageName]) return;
    activePage = pageName;
    const request = ++pageRequest;
    document.querySelectorAll('.nav-link').forEach(button =>
        button.classList.toggle('active', button.dataset.page === pageName));
    document.getElementById('page-title').textContent = pageTitles[pageName];
    const content = document.getElementById('page-content');
    content.innerHTML = '<p class="page-description">Загрузка раздела…</p>';
    try {
        const response = await fetch('pages/' + pageName + '.html');
        if (!response.ok) throw new Error('Не удалось загрузить страницу (' + response.status + ')');
        const html = await response.text();
        if (request !== pageRequest) return;
        content.innerHTML = html;
        content.querySelector('.page')?.classList.add('active');
        await loadPage(pageName);
    } catch (error) {
        if (request !== pageRequest) return;
        console.error(error);
        content.innerHTML = '<p class="page-description load-error">' + escapeHtml(error.message) + '</p>';
    }
}
function setLoginMessage(message, isError = true) {
    const element = document.getElementById('login-message');
    element.textContent = message;
    element.classList.toggle('error', isError);
}
async function showApplication(session) {
    isAdmin = session?.user?.id === 'edf16d3c-f4a6-44e2-ae99-a2ea828f4430';
    if (session && !isAdmin) {
        await supabase.auth.signOut();
        session = null;
    }
    document.getElementById('login-screen').hidden = true;
    document.getElementById('app').hidden = false;
    document.getElementById('admin-login-button').hidden = isAdmin;
    document.getElementById('logout-button').hidden = !isAdmin;
    document.getElementById('access-label').textContent = isAdmin ? 'Администратор' : 'Режим просмотра';
    document.getElementById('connection-label').textContent = 'Проверка базы данных…';
    await checkConnection();
    await switchPage(activePage);
}
async function checkConnection() {
    const dot = document.getElementById('connection-dot');
    const label = document.getElementById('connection-label');
    const { error } = await supabase.from('current_stock').select('product_id').limit(1);
    if (error) {
        dot.classList.add('failed');
        dot.classList.remove('connected');
        label.textContent = 'Нет доступа к базе';
        console.error('Ошибка подключения к Supabase:', error.message);
    } else {
        dot.classList.add('connected');
        dot.classList.remove('failed');
        label.textContent = 'База данных подключена';
    }
}

document.querySelectorAll('.nav-link').forEach(button =>
    button.addEventListener('click', () => switchPage(button.dataset.page)));
document.getElementById('refresh-button').addEventListener('click', () => loadPage(activePage));\ndocument.getElementById('admin-login-button').addEventListener('click', () => {\n    document.getElementById('login-screen').hidden = false;\n    document.getElementById('login-email').focus();\n});\ndocument.getElementById('login-cancel').addEventListener('click', () => {\n    document.getElementById('login-screen').hidden = true;\n    setLoginMessage('');\n});
document.getElementById('logout-button').addEventListener('click', async () => {
    const { error } = await supabase.auth.signOut();
    if (error) console.error('Ошибка выхода:', error.message);
});
document.getElementById('login-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = document.getElementById('login-submit');
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    button.disabled = true;
    button.textContent = 'Входим…';
    setLoginMessage('');
    const { error } = await supabase.auth.signInWithPassword({email,password});
    button.disabled = false;
    button.textContent = 'Войти';
    if (error) setLoginMessage('Не удалось войти. Проверьте почту и пароль.');
});
document.getElementById('today-label').textContent =
    new Date().toLocaleDateString('ru-RU', {day:'numeric',month:'long',year:'numeric'});

supabase.auth.onAuthStateChange((_event, session) => {
    showApplication(session);
});
const { data: { session } } = await supabase.auth.getSession();
await showApplication(session);
