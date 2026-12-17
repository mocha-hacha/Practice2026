import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://zcohkrtcmvaxhphkegse.supabase.co';
const SUPABASE_KEY = 'sb_publishable_9Be_9ZjuD4vavBUFj07Zkg_k0A9hIoj';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const pageTitles = {
    dashboard: 'Обзор', stock: 'Склад', deliveries: 'Поставки', batches: 'Партии',
    dishes: 'Блюда', recipes: 'Рецептуры', orders: 'Заказы',
    'stop-list': 'Стоп-лист', expiration: 'Сроки годности', supplies: 'Закупки'
};
let activePage = 'dashboard';
let isAdmin = false;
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
        return '<tr data-record-id="' + dish.id + '"><td>' + escapeHtml(dish.id) + '</td><td>' + escapeHtml(dish.name) +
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
    body.innerHTML = data.map(item => '<tr data-record-id="' + item.id + '"><td>' + escapeHtml(dishNames.get(item.dish_id)) + '</td><td>' +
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
    body.innerHTML = orders.data.map(order => '<tr data-record-id="' + order.id + '"><td>' + escapeHtml(order.order_number || order.id) +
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
    batches: () => loadBatches(),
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

const adminConfigs = {
    stock: { table:'products', title:'Продукт', fields:[
        {name:'name',label:'Название',type:'text',required:true},
        {name:'category',label:'Категория',type:'text'},
        {name:'unit',label:'Единица измерения',type:'text',required:true,default:'кг'}
    ]},
    deliveries: { table:'deliveries', title:'Поставка', fields:[
        {name:'supplier_name',label:'Поставщик',type:'text'},
        {name:'received_at',label:'Дата получения',type:'datetime-local'}
    ]},
    batches: { table:'product_batches', title:'Партия', fields:[
        {name:'batch_number',label:'Номер партии',type:'text',required:true},
        {name:'production_date',label:'Дата производства',type:'date',required:true},
        {name:'shelf_life_days',label:'Срок хранения, дней',type:'number',required:true,min:'1'},
        {name:'quantity_remaining',label:'Текущий остаток',type:'number',required:true,min:'0',step:'0.001'}
    ]},
    dishes: { table:'dishes', title:'Блюдо', fields:[
        {name:'name',label:'Название',type:'text',required:true},
        {name:'description',label:'Описание',type:'text'}
    ]},
    recipes: { table:'dish_ingredients', title:'Ингредиент рецептуры', fields:[
        {name:'dish_id',label:'ID блюда',type:'number',required:true,min:'1'},
        {name:'product_id',label:'ID продукта',type:'number',required:true,min:'1'},
        {name:'quantity_per_portion',label:'Количество на порцию',type:'number',required:true,min:'0.001',step:'0.001'}
    ]},
    orders: { table:'orders', title:'Заказ', fields:[
        {name:'status',label:'Статус',type:'select',options:['Оформлен','Выполнен','Отменён']}
    ]}
};
function addAdminToolbar(pageName) {
    if (!isAdmin) return;
    const heading=document.querySelector('#page-content .panel-heading');
    if (!heading || heading.querySelector('.admin-add-button')) return;
    const config=adminConfigs[pageName];
    if (!config) return;
    const button=document.createElement('button');
    button.className='admin-add-button';
    button.type='button';
    button.textContent=pageName==='deliveries'?'＋ Новая поставка':pageName==='orders'?'＋ Новый заказ':'＋ Добавить';
    button.addEventListener('click',()=>openEditor(pageName));
    heading.append(button);
}
function setupAdminControls(pageName) {
    addAdminToolbar(pageName);
    if (!isAdmin) return;
    const config=adminConfigs[pageName];
    if (!config) return;
    const body=document.querySelector('#page-content tbody');
    if (!body) return;
    const table=body.closest('table');
    if (!table || table.dataset.actionsAdded==='1') return;
    table.dataset.actionsAdded='1';
    const head=table.querySelector('thead tr');
    if (head) head.insertAdjacentHTML('beforeend','<th>Действия</th>');
    body.querySelectorAll('tr[data-record-id], tr').forEach(row=>{
        if (row.querySelector('.row-actions') || row.querySelector('.empty')) return;
        let id=row.dataset.recordId;
        if (!id && row.cells.length) id=row.cells[0].textContent.trim();
        if (!id || !/^\d+$/.test(id)) return;
        const cell=document.createElement('td');
        cell.className='row-actions';
        cell.innerHTML='<button type="button" class="row-edit">Изменить</button> <button type="button" class="row-delete">Удалить</button>';
        cell.querySelector('.row-edit').addEventListener('click',()=>editRecord(pageName,id,row));
        cell.querySelector('.row-delete').addEventListener('click',()=>deleteRecord(pageName,id));
        row.append(cell);
    });
}
function openEditor(pageName, record={}) {
    if (!isAdmin) return;
    if (pageName==='deliveries') return openDeliveryForm();
    if (pageName==='orders') return openOrderForm();
    const config=adminConfigs[pageName];
    if (!config) return;
    const fields=config.fields.map(field=>{
        const value=record[field.name] ?? field.default ?? '';
        if(field.type==='select') return '<label>'+escapeHtml(field.label)+'<select name="'+field.name+'">'+field.options.map(option=>'<option '+(option===value?'selected':'')+'>'+escapeHtml(option)+'</option>').join('')+'</select></label>';
        return '<label>'+escapeHtml(field.label)+'<input name="'+field.name+'" type="'+field.type+'" value="'+escapeHtml(value)+'" '+(field.required?'required':'')+' '+(field.min!==undefined?'min="'+field.min+'"':'')+' '+(field.step?'step="'+field.step+'"':'')+'></label>';
    }).join('');
    showEditor(config.title,fields,async form=>{
        const values=Object.fromEntries(new FormData(form).entries());
        for(const field of config.fields) if(field.type==='number') values[field.name]=Number(values[field.name]);
        const result=record.id
            ? await supabase.from(config.table).update(values).eq('id',record.id)
            : await supabase.from(config.table).insert(values);
        if(result.error) throw result.error;
    });
}
function showEditor(title,fields,save) {
    document.getElementById('record-editor')?.remove();
    const overlay=document.createElement('div');
    overlay.id='record-editor';
    overlay.className='editor-overlay';
    overlay.innerHTML='<form class="editor-card"><div class="editor-title"><h2>'+escapeHtml(title)+'</h2><button type="button" class="editor-close">×</button></div><div class="editor-fields">'+fields+'</div><p class="editor-error" role="alert"></p><div class="editor-actions"><button type="button" class="editor-cancel">Отмена</button><button type="submit" class="editor-save">Сохранить</button></div></form>';
    document.body.append(overlay);
    const close=()=>overlay.remove();
    overlay.querySelector('.editor-close').addEventListener('click',close);
    overlay.querySelector('.editor-cancel').addEventListener('click',close);
    overlay.querySelector('form').addEventListener('submit',async event=>{
        event.preventDefault();
        const button=overlay.querySelector('.editor-save');
        button.disabled=true;
        try { await save(event.currentTarget); close(); await loadPage(activePage); setupAdminControls(activePage); }
        catch(error){ overlay.querySelector('.editor-error').textContent=error.message||'Не удалось сохранить запись'; }
        finally { button.disabled=false; }
    });
}
async function editRecord(pageName,id,row) {
    const config=adminConfigs[pageName];
    if(!config) return;
    const {data,error}=await supabase.from(config.table).select('*').eq('id',id).single();
    if(error){alert(error.message);return;}
    openEditor(pageName,data);
}
async function deleteRecord(pageName,id) {
    const config=adminConfigs[pageName];
    if(!config || !confirm('Удалить запись? Это действие может затронуть связанные данные.')) return;
    const {error}=await supabase.from(config.table).delete().eq('id',id);
    if(error){alert('Не удалось удалить запись: '+error.message);return;}
    await loadPage(activePage);
    setupAdminControls(activePage);
}
async function openDeliveryForm() {
    const {data:products,error}=await supabase.from('products').select('id,name,unit').order('name');
    if(error){alert(error.message);return;}
    const productOptions=products.map(p=>'<option value="'+p.id+'">'+escapeHtml(p.name)+' ('+escapeHtml(p.unit)+')</option>').join('');
    const fields='<label>Поставщик<input name="supplier" type="text"></label><label>Продукт<select name="product_id" required>'+productOptions+'</select></label><label>Количество<input name="quantity" type="number" min="0.001" step="0.001" required></label><label>Номер партии<input name="batch_number" required></label><label>Дата производства<input name="production_date" type="date" required></label><label>Срок хранения, дней<input name="shelf_life_days" type="number" min="1" value="10" required></label>';
    showEditor('Новая поставка и партия',fields,async form=>{
        const v=Object.fromEntries(new FormData(form).entries());
        const {error}=await supabase.rpc('register_delivery',{
            p_supplier_name:v.supplier,p_product_id:Number(v.product_id),p_quantity:Number(v.quantity),
            p_production_date:v.production_date,p_shelf_life_days:Number(v.shelf_life_days),p_batch_number:v.batch_number
        });
        if(error) throw error;
    });
}
async function openOrderForm() {
    const {data:dishes,error}=await supabase.from('dishes').select('id,name').order('name');
    if(error){alert(error.message);return;}
    const options=dishes.map(d=>'<option value="'+d.id+'">'+escapeHtml(d.name)+'</option>').join('');
    const fields='<label>Блюдо<select name="dish_id" required>'+options+'</select></label><label>Количество порций<input name="quantity" type="number" min="1" step="1" value="1" required></label>';
    showEditor('Новый заказ',fields,async form=>{
        const v=Object.fromEntries(new FormData(form).entries());
        const {error}=await supabase.rpc('create_order',{order_data:[{dish_id:Number(v.dish_id),quantity:Number(v.quantity)}]});
        if(error) throw error;
    });
}
async function loadBatches() {
    const body=document.getElementById('batches-table');
    const {data,error}=await supabase.from('batch_expiration_status').select('batch_id,batch_number,product_name,quantity_received,quantity_remaining,production_date,expiration_date,days_until_expiration,expiration_status').order('days_until_expiration');
    if(error){showMessage('batches-table','Не удалось получить партии: '+error.message);return;}
    if(!data?.length){showMessage('batches-table','Партий пока нет');return;}
    body.innerHTML=data.map(row=>'<tr data-record-id="'+row.batch_id+'"><td>'+escapeHtml(row.batch_number)+'</td><td>'+escapeHtml(row.product_name)+'</td><td>'+formatNumber(row.quantity_received)+'</td><td>'+formatNumber(row.quantity_remaining)+'</td><td>'+formatDate(row.production_date)+'</td><td>'+formatDate(row.expiration_date)+'</td><td>'+row.days_until_expiration+'</td><td>'+statusBadge(row.expiration_status)+'</td></tr>').join('');
}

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
        setupAdminControls(pageName);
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
    document.querySelectorAll('.admin-add-button, .row-actions, .admin-action-heading').forEach(item=>item.remove());
    document.querySelectorAll('table').forEach(table=>delete table.dataset.actionsAdded);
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
document.getElementById('refresh-button').addEventListener('click', () => loadPage(activePage));
document.getElementById('admin-login-button').addEventListener('click', () => {
    document.getElementById('login-screen').hidden = false;
    document.getElementById('login-email').focus();
});
document.getElementById('login-cancel').addEventListener('click', () => {
    document.getElementById('login-screen').hidden = true;
    setLoginMessage('');
});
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
