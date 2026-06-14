// procurement.js - Управление поставками и закупками
console.log('procurement.js загружен');

class ProcurementManager {
    constructor() {
        this.supplierOrders = [];
        this.procurementPlans = [];
        this.loadData();
    }
    
    loadData() {
        const db = DB;
        this.supplierOrders = db.data.supplier_orders || [];
        this.procurementPlans = db.data.procurement_plans || [];
    }
    
    saveData() {
        DB.data.supplier_orders = this.supplierOrders;
        DB.data.procurement_plans = this.procurementPlans;
        DB.saveData();
    }
    
    // Автоматическое создание заказа поставщику
    createAutoOrder(productId, targetQuantity) {
        const product = DB.getProducts().find(p => p.id === productId);
        if (!product) return null;
        
        const supplier = DB.getSuppliers().find(s => s.id === product.supplier_id);
        if (!supplier) return null;
        
        // Проверяем, есть ли уже активный заказ этому поставщику
        const existingOrder = this.supplierOrders.find(o => 
            o.supplier_id === supplier.id && 
            o.status === 'pending' &&
            o.items.some(i => i.product_id === productId)
        );
        
        if (existingOrder) {
            // Добавляем товар к существующему заказу
            const item = existingOrder.items.find(i => i.product_id === productId);
            if (item) {
                item.quantity += targetQuantity;
            } else {
                existingOrder.items.push({
                    product_id: productId,
                    product_name: product.name,
                    quantity: targetQuantity,
                    price: product.price * 0.7, // 30% скидка опта
                    total: product.price * 0.7 * targetQuantity
                });
            }
            
            existingOrder.total = existingOrder.items.reduce((sum, i) => sum + i.total, 0);
            this.saveData();
            
            return existingOrder;
        }
        
        // Создаем новый заказ
        const order = {
            id: 'po-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            supplier_id: supplier.id,
            supplier_name: supplier.name,
            status: 'pending',
            items: [{
                product_id: productId,
                product_name: product.name,
                quantity: targetQuantity,
                price: product.price * 0.7,
                total: product.price * 0.7 * targetQuantity
            }],
            total: product.price * 0.7 * targetQuantity,
            created_at: new Date().toISOString(),
            expected_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            created_by: Utils.getItem('currentUser')?.id,
            notes: 'Автоматический заказ при достижении минимального остатка'
        };
        
        this.supplierOrders.push(order);
        this.saveData();
        
        // Создаем уведомление
        NotificationSystem.create({
            type: 'supplier.order.created',
            title: `Новый заказ поставщику ${supplier.name}`,
            message: `Создан заказ №${order.id} на сумму ${Utils.formatPrice(order.total)}`,
            recipients: ['admin', 'manager'],
            data: { order_id: order.id, supplier_id: supplier.id }
        });
        
        SecurityAudit.log('supplier_order.auto_created', {
            order_id: order.id,
            supplier_id: supplier.id,
            total: order.total
        });
        
        return order;
    }
    
    // Создание заказа поставщику вручную
    createSupplierOrder(data) {
        const order = {
            id: 'po-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            ...data,
            status: 'draft',
            created_at: new Date().toISOString(),
            created_by: Utils.getItem('currentUser')?.id
        };
        
        // Рассчитываем общую сумму
        order.total = order.items.reduce((sum, i) => sum + (i.quantity * i.price), 0);
        
        this.supplierOrders.push(order);
        this.saveData();
        
        SecurityAudit.log('supplier_order.created', {
            order_id: order.id,
            supplier_id: order.supplier_id,
            total: order.total
        });
        
        return order;
    }
    
    // Отправка заказа поставщику
    sendOrder(orderId) {
        const order = this.supplierOrders.find(o => o.id === orderId);
        if (!order) return null;
        
        order.status = 'sent';
        order.sent_at = new Date().toISOString();
        this.saveData();
        
        // Здесь должна быть интеграция с email или ERP
        console.log(`Заказ ${orderId} отправлен поставщику ${order.supplier_name}`);
        
        NotificationSystem.create({
            type: 'supplier.order.sent',
            title: `Заказ отправлен ${order.supplier_name}`,
            message: `Заказ №${order.id} на сумму ${Utils.formatPrice(order.total)} отправлен поставщику`,
            recipients: ['admin'],
            data: { order_id: order.id }
        });
        
        return order;
    }
    
    // Подтверждение получения заказа
    receiveOrder(orderId, receivedItems = null) {
        const order = this.supplierOrders.find(o => o.id === orderId);
        if (!order) return null;
        
        if (receivedItems) {
            // Частичное получение
            order.received_items = receivedItems;
            order.status = 'partially_received';
            
            receivedItems.forEach(item => {
                const orderItem = order.items.find(i => i.product_id === item.product_id);
                if (orderItem) {
                    orderItem.received = item.quantity;
                    
                    // Добавляем товары на основной склад
                    WarehouseManagerInstance.addStock(
                        'wh-1', // Основной склад
                        item.product_id,
                        item.quantity,
                        'Поступление от поставщика',
                        { type: 'supplier_order', id: orderId }
                    );
                }
            });
            
            // Проверяем, все ли товары получены
            const allReceived = order.items.every(i => i.quantity === i.received);
            if (allReceived) {
                order.status = 'completed';
            }
        } else {
            // Полное получение
            order.status = 'completed';
            order.received_at = new Date().toISOString();
            
            order.items.forEach(item => {
                WarehouseManagerInstance.addStock(
                    'wh-1',
                    item.product_id,
                    item.quantity,
                    'Поступление от поставщика',
                    { type: 'supplier_order', id: orderId }
                );
            });
        }
        
        this.saveData();
        
        NotificationSystem.create({
            type: 'supplier.order.received',
            title: `Заказ получен от ${order.supplier_name}`,
            message: `Заказ №${order.id} получен и добавлен на склад`,
            recipients: ['admin', 'warehouse'],
            data: { order_id: order.id }
        });
        
        return order;
    }
    
    // Планирование закупок
    createProcurementPlan(plan) {
        const newPlan = {
            id: 'plan-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            ...plan,
            status: 'active',
            created_at: new Date().toISOString(),
            created_by: Utils.getItem('currentUser')?.id
        };
        
        this.procurementPlans.push(newPlan);
        this.saveData();
        
        return newPlan;
    }
    
    // Анализ потребностей в закупках
    analyzeNeeds() {
        const products = DB.getProducts();
        const needs = [];
        
        products.forEach(product => {
            // Получаем остатки по всем складам
            const stocks = WarehouseManagerInstance.getAllStocks(product.id);
            const totalStock = stocks.reduce((sum, s) => sum + s.quantity, 0);
            const totalReserved = stocks.reduce((sum, s) => sum + s.reserved, 0);
            const available = totalStock - totalReserved;
            
            // Получаем историю продаж за последние 30 дней
            const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
            const orders = DB.getOrders().filter(o => 
                o.status === 'completed' && 
                new Date(o.created_at) >= thirtyDaysAgo
            );
            
            let soldLastMonth = 0;
            orders.forEach(order => {
                const orderWithItems = DB.getOrderWithItems(order.id);
                const item = orderWithItems?.items.find(i => i.product_id === product.id);
                if (item) soldLastMonth += item.quantity;
            });
            
            const avgDailySales = soldLastMonth / 30;
            const daysLeft = avgDailySales > 0 ? available / avgDailySales : 999;
            
            // Определяем минимальный запас (например, на 14 дней)
            const minStock = Math.ceil(avgDailySales * 14);
            
            if (available < minStock) {
                const needQuantity = minStock - available;
                
                // Ищем лучшего поставщика
                const supplier = DB.getSuppliers().find(s => s.id === product.supplier_id);
                
                needs.push({
                    product_id: product.id,
                    product_name: product.name,
                    current_stock: totalStock,
                    reserved: totalReserved,
                    available: available,
                    avg_daily_sales: avgDailySales.toFixed(1),
                    days_left: daysLeft.toFixed(1),
                    recommended_order: Math.ceil(needQuantity),
                    supplier: supplier?.name || 'Не указан',
                    supplier_id: product.supplier_id,
                    priority: daysLeft < 7 ? 'high' : daysLeft < 14 ? 'medium' : 'low'
                });
            }
        });
        
        return needs.sort((a, b) => a.days_left - b.days_left);
    }
    
    // Сравнение цен поставщиков
    compareSupplierPrices(productId) {
        const product = DB.getProducts().find(p => p.id === productId);
        if (!product) return [];
        
        const suppliers = DB.getSuppliers();
        const comparisons = [];
        
        suppliers.forEach(supplier => {
            // Здесь должна быть реальная логика получения цен от поставщиков
            // Для демо генерируем случайные цены
            const price = product.price * (0.6 + Math.random() * 0.3);
            
            comparisons.push({
                supplier_id: supplier.id,
                supplier_name: supplier.name,
                price: Math.round(price),
                delivery_time: Math.floor(Math.random() * 14) + 3, // дни
                min_order: Math.floor(Math.random() * 10) + 1,
                rating: (Math.random() * 2 + 3).toFixed(1), // 3-5
                in_stock: Math.random() > 0.3
            });
        });
        
        return comparisons.sort((a, b) => a.price - b.price);
    }
    
    // Статистика закупок
    getProcurementStats() {
        const now = new Date();
        const monthAgo = new Date(now.setMonth(now.getMonth() - 1));
        
        const orders = this.supplierOrders.filter(o => 
            new Date(o.created_at) >= monthAgo
        );
        
        const totalSpent = orders.reduce((sum, o) => sum + o.total, 0);
        const pendingOrders = this.supplierOrders.filter(o => 
            ['draft', 'pending', 'sent'].includes(o.status)
        ).length;
        
        const completedOrders = this.supplierOrders.filter(o => 
            o.status === 'completed'
        ).length;
        
        const bySupplier = {};
        this.supplierOrders.forEach(o => {
            bySupplier[o.supplier_name] = bySupplier[o.supplier_name] || {
                count: 0,
                total: 0
            };
            bySupplier[o.supplier_name].count++;
            bySupplier[o.supplier_name].total += o.total;
        });
        
        return {
            total_orders_last_month: orders.length,
            total_spent_last_month: totalSpent,
            pending_orders: pendingOrders,
            completed_orders: completedOrders,
            average_order: orders.length > 0 ? totalSpent / orders.length : 0,
            by_supplier: bySupplier
        };
    }
}

// Глобальный экземпляр
const ProcurementManagerInstance = new ProcurementManager();
// Добавьте в конец файла procurement.js

// Создание заказа поставщику
function showNewSupplierOrderModal() {
    const suppliers = DB.getSuppliers();
    const products = DB.getProducts();
    
    let supplierOptions = '<option value="">Выберите поставщика</option>';
    suppliers.forEach(s => {
        supplierOptions += `<option value="${s.id}">${s.name}</option>`;
    });
    
    let productOptions = '';
    products.forEach(p => {
        productOptions += `<option value="${p.id}">${p.name} - ${Utils.formatPrice(p.price)}</option>`;
    });
    
    const modalHtml = `
        <div id="orderModal" class="modal" style="display: block; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; background-color: rgba(0,0,0,0.5);">
            <div class="modal-content" style="background-color: white; margin: 5% auto; padding: 20px; border-radius: 10px; width: 600px; max-width: 95%;">
                <span onclick="closeOrderModal()" style="float: right; cursor: pointer;">&times;</span>
                <h3>📦 Новый заказ поставщику</h3>
                <form id="orderForm">
                    <div class="form-group">
                        <label>Поставщик:</label>
                        <select id="orderSupplier" class="form-control" required>${supplierOptions}</select>
                    </div>
                    
                    <div id="orderItems">
                        <h4>Товары:</h4>
                        <div class="order-item" style="display: flex; gap: 10px; margin-bottom: 10px;">
                            <select class="form-control product-select" style="flex: 2;">${productOptions}</select>
                            <input type="number" class="form-control quantity-input" placeholder="Кол-во" style="width: 100px;">
                            <input type="number" class="form-control price-input" placeholder="Цена" style="width: 120px;">
                            <button type="button" class="btn btn-danger remove-item" style="display: none;">❌</button>
                        </div>
                    </div>
                    
                    <button type="button" class="btn btn-secondary" onclick="addOrderItem()">➕ Добавить товар</button>
                    
                    <div style="margin-top: 20px;">
                        <strong>Итого: <span id="orderTotal">0</span> руб.</strong>
                    </div>
                    
                    <div class="form-group">
                        <label>Ожидаемая дата поставки:</label>
                        <input type="date" id="orderExpectedDate" class="form-control">
                    </div>
                    
                    <div class="form-group">
                        <label>Примечание:</label>
                        <textarea id="orderNotes" class="form-control" rows="3"></textarea>
                    </div>
                    
                    <button type="submit" class="btn btn-primary">Создать заказ</button>
                    <button type="button" class="btn btn-danger" onclick="closeOrderModal()">Отмена</button>
                </form>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    
    // Обработчик добавления товара
    window.addOrderItem = function() {
        const itemsDiv = document.getElementById('orderItems');
        const newItem = document.querySelector('.order-item').cloneNode(true);
        newItem.querySelector('.remove-item').style.display = 'inline-block';
        newItem.querySelector('.remove-item').onclick = function() {
            this.closest('.order-item').remove();
            calculateOrderTotal();
        };
        
        newItem.querySelectorAll('input, select').forEach(el => el.value = '');
        newItem.querySelectorAll('input, select').forEach(el => {
            el.addEventListener('input', calculateOrderTotal);
        });
        
        itemsDiv.appendChild(newItem);
    };
    
    // Расчет итога
    function calculateOrderTotal() {
        let total = 0;
        document.querySelectorAll('.order-item').forEach(item => {
            const quantity = parseFloat(item.querySelector('.quantity-input')?.value) || 0;
            const price = parseFloat(item.querySelector('.price-input')?.value) || 0;
            total += quantity * price;
        });
        document.getElementById('orderTotal').textContent = total.toLocaleString();
    }
    
    document.querySelectorAll('.order-item input').forEach(el => {
        el.addEventListener('input', calculateOrderTotal);
    });
    
    document.getElementById('orderForm').addEventListener('submit', function(e) {
        e.preventDefault();
        
        const items = [];
        document.querySelectorAll('.order-item').forEach(item => {
            const productId = item.querySelector('.product-select')?.value;
            const quantity = parseInt(item.querySelector('.quantity-input')?.value);
            const price = parseFloat(item.querySelector('.price-input')?.value);
            
            if (productId && quantity > 0 && price > 0) {
                const product = DB.getProducts().find(p => p.id === productId);
                items.push({
                    product_id: productId,
                    product_name: product?.name || 'Товар',
                    quantity: quantity,
                    price: price,
                    total: quantity * price
                });
            }
        });
        
        if (items.length === 0) {
            alert('❌ Добавьте хотя бы один товар');
            return;
        }
        
        const orderData = {
            supplier_id: document.getElementById('orderSupplier').value,
            supplier_name: suppliers.find(s => s.id === document.getElementById('orderSupplier').value)?.name,
            items: items,
            total: items.reduce((sum, i) => sum + i.total, 0),
            expected_date: document.getElementById('orderExpectedDate').value,
            notes: document.getElementById('orderNotes').value,
            status: 'draft'
        };
        
        ProcurementManagerInstance.createSupplierOrder(orderData);
        closeOrderModal();
        loadProcurementData();
        alert('✅ Заказ создан!');
    });
}

// Подтверждение получения заказа
function receiveOrder(orderId) {
    const order = ProcurementManagerInstance.supplierOrders.find(o => o.id === orderId);
    if (!order) return;
    
    let itemsHtml = '';
    order.items.forEach(item => {
        itemsHtml += `
            <div style="margin: 10px 0; padding: 10px; background: #f8f9fa; border-radius: 5px;">
                <strong>${item.product_name}</strong><br>
                Заказано: ${item.quantity} шт.<br>
                <label>Получено: <input type="number" id="receive_${item.product_id}" 
                       value="${item.quantity}" min="0" max="${item.quantity}" class="form-control" style="width: 100px; display: inline;"></label>
            </div>
        `;
    });
    
    const modalHtml = `
        <div id="receiveModal" class="modal" style="display: block; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; background-color: rgba(0,0,0,0.5);">
            <div class="modal-content" style="background-color: white; margin: 10% auto; padding: 20px; border-radius: 10px; width: 500px;">
                <span onclick="closeReceiveModal()" style="float: right; cursor: pointer;">&times;</span>
                <h3>📦 Подтверждение получения</h3>
                <p>Заказ №${order.id} от ${order.supplier_name}</p>
                
                <div id="receiveItems">
                    ${itemsHtml}
                </div>
                
                <button class="btn btn-success" onclick="confirmReceive('${order.id}')">Подтвердить получение</button>
                <button class="btn btn-danger" onclick="closeReceiveModal()">Отмена</button>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function confirmReceive(orderId) {
    const receivedItems = [];
    document.querySelectorAll('#receiveItems > div').forEach(div => {
        const input = div.querySelector('input');
        if (input) {
            const productId = input.id.replace('receive_', '');
            const quantity = parseInt(input.value);
            if (quantity > 0) {
                receivedItems.push({
                    product_id: productId,
                    quantity: quantity
                });
            }
        }
    });
    
    ProcurementManagerInstance.receiveOrder(orderId, receivedItems);
    closeReceiveModal();
    loadProcurementData();
    alert('✅ Поступление подтверждено!');
}

function closeOrderModal() {
    const modal = document.getElementById('orderModal');
    if (modal) modal.remove();
}

function closeReceiveModal() {
    const modal = document.getElementById('receiveModal');
    if (modal) modal.remove();
}