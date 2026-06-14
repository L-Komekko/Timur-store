// warehouse.js - Многоскладской учет
console.log('warehouse.js загружен');

class WarehouseManager {
    constructor() {
        this.warehouses = [];
        this.inventory = [];
        this.movements = [];
        this.loadData();
    }
    
    loadData() {
        const db = DB;
        this.warehouses = db.data.warehouses || [];
        this.inventory = db.data.inventory || [];
        this.movements = db.data.inventory_movements || [];
    }
    
    saveData() {
        DB.data.warehouses = this.warehouses;
        DB.data.inventory = this.inventory;
        DB.data.inventory_movements = this.movements;
        DB.saveData();
    }
    
    // Управление складами
    getWarehouses(activeOnly = false) {
        if (activeOnly) {
            return this.warehouses.filter(w => w.is_active);
        }
        return this.warehouses;
    }
    
    getWarehouse(id) {
        return this.warehouses.find(w => w.id === id);
    }
    
    createWarehouse(warehouse) {
        warehouse.id = 'wh-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5);
        warehouse.created_at = new Date().toISOString();
        warehouse.is_active = true;
        
        this.warehouses.push(warehouse);
        
        // Создаем нулевые остатки для всех товаров на новом складе
        const products = DB.getProducts();
        products.forEach(product => {
            this.inventory.push({
                id: 'inv-' + Date.now() + '-' + Math.random(),
                warehouse_id: warehouse.id,
                product_id: product.id,
                quantity: 0,
                reserved: 0,
                min_stock: 5,
                max_stock: 50,
                updated_at: new Date().toISOString()
            });
        });
        
        this.saveData();
        
        // Логируем действие
        SecurityAudit.log('warehouse.create', {
            warehouse_id: warehouse.id,
            warehouse_name: warehouse.name
        });
        
        return warehouse;
    }
    
    updateWarehouse(id, updates) {
        const index = this.warehouses.findIndex(w => w.id === id);
        if (index !== -1) {
            this.warehouses[index] = { ...this.warehouses[index], ...updates };
            this.saveData();
            
            SecurityAudit.log('warehouse.update', {
                warehouse_id: id,
                updates: Object.keys(updates)
            });
            
            return this.warehouses[index];
        }
        return null;
    }
    
    deleteWarehouse(id) {
        // Проверяем, есть ли товары на складе
        const inventory = this.getWarehouseInventory(id);
        const hasItems = inventory.some(item => item.quantity > 0 || item.reserved > 0);
        
        if (hasItems) {
            throw new Error('Нельзя удалить склад с товарами. Сначала переместите товары.');
        }
        
        this.warehouses = this.warehouses.filter(w => w.id !== id);
        this.inventory = this.inventory.filter(i => i.warehouse_id !== id);
        this.saveData();
        
        SecurityAudit.log('warehouse.delete', { warehouse_id: id });
        
        return true;
    }
    
    // Управление остатками
    getWarehouseInventory(warehouseId) {
        return this.inventory.filter(i => i.warehouse_id === warehouseId);
    }
    
    getProductInventory(productId) {
        return this.inventory.filter(i => i.product_id === productId);
    }
    
    getStock(warehouseId, productId) {
        const item = this.inventory.find(i => 
            i.warehouse_id === warehouseId && i.product_id === productId
        );
        return item || { quantity: 0, reserved: 0 };
    }
    
    getAllStocks(productId) {
        const stocks = [];
        this.warehouses.forEach(warehouse => {
            const stock = this.getStock(warehouse.id, productId);
            stocks.push({
                warehouse: warehouse,
                quantity: stock.quantity || 0,
                reserved: stock.reserved || 0,
                available: (stock.quantity || 0) - (stock.reserved || 0)
            });
        });
        return stocks;
    }
    
    // Добавление товара на склад
    addStock(warehouseId, productId, quantity, reason, reference = null) {
        if (quantity <= 0) return false;
        
        let inventoryItem = this.inventory.find(i => 
            i.warehouse_id === warehouseId && i.product_id === productId
        );
        
        if (!inventoryItem) {
            inventoryItem = {
                id: 'inv-' + Date.now() + '-' + Math.random(),
                warehouse_id: warehouseId,
                product_id: productId,
                quantity: 0,
                reserved: 0,
                min_stock: 5,
                max_stock: 50,
                created_at: new Date().toISOString()
            };
            this.inventory.push(inventoryItem);
        }
        
        const oldQuantity = inventoryItem.quantity;
        inventoryItem.quantity += quantity;
        inventoryItem.updated_at = new Date().toISOString();
        
        // Создаем запись о движении
        this.createMovement({
            type: 'incoming',
            warehouse_id: warehouseId,
            product_id: productId,
            quantity: quantity,
            old_quantity: oldQuantity,
            new_quantity: inventoryItem.quantity,
            reason: reason,
            reference: reference,
            user_id: Utils.getItem('currentUser')?.id
        });
        
        this.saveData();
        
        // Проверяем минимальный остаток
        this.checkMinStock(warehouseId, productId);
        
        return true;
    }
    
    // Списание товара со склада
    removeStock(warehouseId, productId, quantity, reason, reference = null) {
        if (quantity <= 0) return false;
        
        const inventoryItem = this.inventory.find(i => 
            i.warehouse_id === warehouseId && i.product_id === productId
        );
        
        if (!inventoryItem) return false;
        
        const available = inventoryItem.quantity - inventoryItem.reserved;
        if (available < quantity) {
            throw new Error(`Недостаточно товара на складе. Доступно: ${available}`);
        }
        
        const oldQuantity = inventoryItem.quantity;
        inventoryItem.quantity -= quantity;
        inventoryItem.updated_at = new Date().toISOString();
        
        this.createMovement({
            type: 'outgoing',
            warehouse_id: warehouseId,
            product_id: productId,
            quantity: quantity,
            old_quantity: oldQuantity,
            new_quantity: inventoryItem.quantity,
            reason: reason,
            reference: reference,
            user_id: Utils.getItem('currentUser')?.id
        });
        
        this.saveData();
        
        // Проверяем минимальный остаток
        this.checkMinStock(warehouseId, productId);
        
        return true;
    }
    
    // Резервирование товара
    reserveStock(warehouseId, productId, quantity, orderId) {
        if (quantity <= 0) return false;
        
        const inventoryItem = this.inventory.find(i => 
            i.warehouse_id === warehouseId && i.product_id === productId
        );
        
        if (!inventoryItem) return false;
        
        const available = inventoryItem.quantity - inventoryItem.reserved;
        if (available < quantity) {
            throw new Error(`Недостаточно свободного товара. Доступно: ${available}`);
        }
        
        inventoryItem.reserved += quantity;
        inventoryItem.updated_at = new Date().toISOString();
        
        this.createMovement({
            type: 'reserve',
            warehouse_id: warehouseId,
            product_id: productId,
            quantity: quantity,
            old_reserved: inventoryItem.reserved - quantity,
            new_reserved: inventoryItem.reserved,
            reason: 'Резервирование под заказ',
            reference: { type: 'order', id: orderId },
            user_id: Utils.getItem('currentUser')?.id
        });
        
        this.saveData();
        return true;
    }
    
    // Отмена резервирования
    unreserveStock(warehouseId, productId, quantity, orderId) {
        if (quantity <= 0) return false;
        
        const inventoryItem = this.inventory.find(i => 
            i.warehouse_id === warehouseId && i.product_id === productId
        );
        
        if (!inventoryItem) return false;
        
        inventoryItem.reserved = Math.max(0, inventoryItem.reserved - quantity);
        inventoryItem.updated_at = new Date().toISOString();
        
        this.createMovement({
            type: 'unreserve',
            warehouse_id: warehouseId,
            product_id: productId,
            quantity: quantity,
            old_reserved: inventoryItem.reserved + quantity,
            new_reserved: inventoryItem.reserved,
            reason: 'Отмена резервирования',
            reference: { type: 'order', id: orderId },
            user_id: Utils.getItem('currentUser')?.id
        });
        
        this.saveData();
        return true;
    }
    
    // Перемещение между складами
    transferStock(fromWarehouseId, toWarehouseId, productId, quantity, reason) {
        if (quantity <= 0) return false;
        
        // Проверяем наличие
        const fromInventory = this.inventory.find(i => 
            i.warehouse_id === fromWarehouseId && i.product_id === productId
        );
        
        if (!fromInventory) return false;
        
        const available = fromInventory.quantity - fromInventory.reserved;
        if (available < quantity) {
            throw new Error(`Недостаточно товара на складе-отправителе. Доступно: ${available}`);
        }
        
        // Списание с первого склада
        fromInventory.quantity -= quantity;
        fromInventory.updated_at = new Date().toISOString();
        
        // Добавление на второй склад
        let toInventory = this.inventory.find(i => 
            i.warehouse_id === toWarehouseId && i.product_id === productId
        );
        
        if (!toInventory) {
            toInventory = {
                id: 'inv-' + Date.now() + '-' + Math.random(),
                warehouse_id: toWarehouseId,
                product_id: productId,
                quantity: 0,
                reserved: 0,
                min_stock: 5,
                max_stock: 50,
                created_at: new Date().toISOString()
            };
            this.inventory.push(toInventory);
        }
        
        toInventory.quantity += quantity;
        toInventory.updated_at = new Date().toISOString();
        
        // Создаем запись о перемещении
        const movementId = 'mov-' + Date.now() + '-' + Math.random();
        this.movements.push({
            id: movementId,
            type: 'transfer',
            from_warehouse: fromWarehouseId,
            to_warehouse: toWarehouseId,
            product_id: productId,
            quantity: quantity,
            reason: reason,
            created_at: new Date().toISOString(),
            user_id: Utils.getItem('currentUser')?.id
        });
        
        this.saveData();
        
        SecurityAudit.log('stock.transfer', {
            product_id: productId,
            from: fromWarehouseId,
            to: toWarehouseId,
            quantity: quantity,
            reason: reason
        });
        
        return movementId;
    }
    
    // Создание записи о движении
    createMovement(data) {
        this.movements.push({
            id: 'mov-' + Date.now() + '-' + Math.random(),
            ...data,
            created_at: new Date().toISOString()
        });
    }
    
    // Получение истории движений
    getMovements(filters = {}) {
        let movements = [...this.movements];
        
        if (filters.warehouse_id) {
            movements = movements.filter(m => 
                m.warehouse_id === filters.warehouse_id || 
                m.from_warehouse === filters.warehouse_id || 
                m.to_warehouse === filters.warehouse_id
            );
        }
        
        if (filters.product_id) {
            movements = movements.filter(m => m.product_id === filters.product_id);
        }
        
        if (filters.type) {
            movements = movements.filter(m => m.type === filters.type);
        }
        
        if (filters.date_from) {
            const from = new Date(filters.date_from);
            movements = movements.filter(m => new Date(m.created_at) >= from);
        }
        
        if (filters.date_to) {
            const to = new Date(filters.date_to);
            movements = movements.filter(m => new Date(m.created_at) <= to);
        }
        
        return movements.sort((a, b) => 
            new Date(b.created_at) - new Date(a.created_at)
        );
    }
    
    // Проверка минимального остатка
    checkMinStock(warehouseId, productId) {
        const inventoryItem = this.inventory.find(i => 
            i.warehouse_id === warehouseId && i.product_id === productId
        );
        
        if (!inventoryItem) return;
        
        const product = DB.getProducts().find(p => p.id === productId);
        if (!product) return;
        
        const warehouse = this.getWarehouse(warehouseId);
        
        if (inventoryItem.quantity <= inventoryItem.min_stock) {
            // Создаем уведомление
            NotificationSystem.create({
                type: 'stock.low',
                title: `Низкий остаток: ${product.name}`,
                message: `На складе ${warehouse.name} осталось ${inventoryItem.quantity} шт. товара ${product.name}`,
                recipients: ['admin', 'warehouse'],
                data: {
                    warehouse_id: warehouseId,
                    product_id: productId,
                    quantity: inventoryItem.quantity,
                    min_stock: inventoryItem.min_stock
                }
            });
            
            // Автоматически создаем заказ поставщику
            if (inventoryItem.quantity === 0) {
                ProcurementManager.createAutoOrder(productId, inventoryItem.max_stock);
            }
        }
    }
    
    // Получение статистики по складам
    getWarehouseStats(warehouseId = null) {
        const stats = [];
        
        const warehouses = warehouseId ? 
            [this.getWarehouse(warehouseId)] : 
            this.warehouses;
        
        warehouses.forEach(warehouse => {
            if (!warehouse) return;
            
            const inventory = this.getWarehouseInventory(warehouse.id);
            
            const totalItems = inventory.length;
            const totalQuantity = inventory.reduce((sum, i) => sum + i.quantity, 0);
            const totalReserved = inventory.reduce((sum, i) => sum + i.reserved, 0);
            const itemsLow = inventory.filter(i => i.quantity <= i.min_stock).length;
            const itemsOut = inventory.filter(i => i.quantity === 0).length;
            
            stats.push({
                warehouse: warehouse,
                total_items: totalItems,
                total_quantity: totalQuantity,
                total_reserved: totalReserved,
                items_low: itemsLow,
                items_out: itemsOut,
                fill_percent: totalItems > 0 ? 
                    ((totalItems - itemsOut) / totalItems * 100).toFixed(1) : 0
            });
        });
        
        return warehouseId ? stats[0] : stats;
    }
}

// Глобальный экземпляр
const WarehouseManagerInstance = new WarehouseManager();
// Добавьте в конец файла warehouse.js

// Показать модальное окно добавления склада
function showAddWarehouseModal() {
    const modalHtml = `
        <div id="warehouseModal" class="modal" style="display: block; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; background-color: rgba(0,0,0,0.5);">
            <div class="modal-content" style="background-color: white; margin: 10% auto; padding: 20px; border-radius: 10px; width: 400px; max-width: 90%;">
                <span onclick="closeWarehouseModal()" style="float: right; cursor: pointer; font-size: 24px;">&times;</span>
                <h3>➕ Добавить склад</h3>
                <form id="warehouseForm">
                    <div class="form-group">
                        <label>Название склада:</label>
                        <input type="text" id="whName" class="form-control" required>
                    </div>
                    <div class="form-group">
                        <label>Код склада:</label>
                        <input type="text" id="whCode" class="form-control" required>
                    </div>
                    <div class="form-group">
                        <label>Адрес:</label>
                        <input type="text" id="whAddress" class="form-control" required>
                    </div>
                    <div class="form-group">
                        <label>Заведующий:</label>
                        <input type="text" id="whManager" class="form-control" required>
                    </div>
                    <div class="form-group">
                        <label>Телефон:</label>
                        <input type="text" id="whPhone" class="form-control" required>
                    </div>
                    <div class="form-group">
                        <label>Тип склада:</label>
                        <select id="whType" class="form-control">
                            <option value="main">Основной</option>
                            <option value="reserve">Резервный</option>
                            <option value="retail">Торговый зал</option>
                        </select>
                    </div>
                    <button type="submit" class="btn btn-primary">Сохранить</button>
                    <button type="button" class="btn btn-danger" onclick="closeWarehouseModal()">Отмена</button>
                </form>
            </div>
        </div>
    `;
    
    // Удаляем старый модал если есть
    const oldModal = document.getElementById('warehouseModal');
    if (oldModal) oldModal.remove();
    
    // Добавляем новый
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    
    // Обработчик отправки
    document.getElementById('warehouseForm').addEventListener('submit', function(e) {
        e.preventDefault();
        
        const newWarehouse = {
            name: document.getElementById('whName').value,
            code: document.getElementById('whCode').value,
            address: document.getElementById('whAddress').value,
            manager: document.getElementById('whManager').value,
            phone: document.getElementById('whPhone').value,
            type: document.getElementById('whType').value,
            is_active: true
        };
        
        WarehouseManagerInstance.createWarehouse(newWarehouse);
        closeWarehouseModal();
        loadWarehousesData(); // Обновляем таблицу
        alert('✅ Склад успешно добавлен!');
    });
}

// Редактирование склада
function editWarehouse(id) {
    const warehouse = WarehouseManagerInstance.getWarehouse(id);
    if (!warehouse) return;
    
    const modalHtml = `
        <div id="warehouseModal" class="modal" style="display: block; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; background-color: rgba(0,0,0,0.5);">
            <div class="modal-content" style="background-color: white; margin: 10% auto; padding: 20px; border-radius: 10px; width: 400px; max-width: 90%;">
                <span onclick="closeWarehouseModal()" style="float: right; cursor: pointer; font-size: 24px;">&times;</span>
                <h3>✏️ Редактировать склад</h3>
                <form id="warehouseForm">
                    <input type="hidden" id="whId" value="${warehouse.id}">
                    <div class="form-group">
                        <label>Название склада:</label>
                        <input type="text" id="whName" class="form-control" value="${warehouse.name}" required>
                    </div>
                    <div class="form-group">
                        <label>Код склада:</label>
                        <input type="text" id="whCode" class="form-control" value="${warehouse.code}" required>
                    </div>
                    <div class="form-group">
                        <label>Адрес:</label>
                        <input type="text" id="whAddress" class="form-control" value="${warehouse.address}" required>
                    </div>
                    <div class="form-group">
                        <label>Заведующий:</label>
                        <input type="text" id="whManager" class="form-control" value="${warehouse.manager}" required>
                    </div>
                    <div class="form-group">
                        <label>Телефон:</label>
                        <input type="text" id="whPhone" class="form-control" value="${warehouse.phone}" required>
                    </div>
                    <div class="form-group">
                        <label>Тип склада:</label>
                        <select id="whType" class="form-control">
                            <option value="main" ${warehouse.type === 'main' ? 'selected' : ''}>Основной</option>
                            <option value="reserve" ${warehouse.type === 'reserve' ? 'selected' : ''}>Резервный</option>
                            <option value="retail" ${warehouse.type === 'retail' ? 'selected' : ''}>Торговый зал</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>
                            <input type="checkbox" id="whActive" ${warehouse.is_active ? 'checked' : ''}>
                            Активен
                        </label>
                    </div>
                    <button type="submit" class="btn btn-primary">Сохранить изменения</button>
                    <button type="button" class="btn btn-danger" onclick="closeWarehouseModal()">Отмена</button>
                </form>
            </div>
        </div>
    `;
    
    const oldModal = document.getElementById('warehouseModal');
    if (oldModal) oldModal.remove();
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    
    document.getElementById('warehouseForm').addEventListener('submit', function(e) {
        e.preventDefault();
        
        const updates = {
            name: document.getElementById('whName').value,
            code: document.getElementById('whCode').value,
            address: document.getElementById('whAddress').value,
            manager: document.getElementById('whManager').value,
            phone: document.getElementById('whPhone').value,
            type: document.getElementById('whType').value,
            is_active: document.getElementById('whActive').checked
        };
        
        WarehouseManagerInstance.updateWarehouse(warehouse.id, updates);
        closeWarehouseModal();
        loadWarehousesData();
        alert('✅ Склад обновлен!');
    });
}

// Удаление склада
function deleteWarehouse(id) {
    if (confirm('⚠️ Вы уверены, что хотите удалить этот склад?')) {
        try {
            WarehouseManagerInstance.deleteWarehouse(id);
            loadWarehousesData();
            alert('✅ Склад удален');
        } catch (error) {
            alert('❌ Ошибка: ' + error.message);
        }
    }
}

function closeWarehouseModal() {
    const modal = document.getElementById('warehouseModal');
    if (modal) modal.remove();
}

// Перемещение товаров между складами
function showTransferModal() {
    const products = DB.getProducts();
    const warehouses = WarehouseManagerInstance.getWarehouses(true);
    
    let productOptions = '<option value="">Выберите товар</option>';
    products.forEach(p => {
        productOptions += `<option value="${p.id}">${p.name}</option>`;
    });
    
    let warehouseOptions = '';
    warehouses.forEach(w => {
        warehouseOptions += `<option value="${w.id}">${w.name}</option>`;
    });
    
    const modalHtml = `
        <div id="transferModal" class="modal" style="display: block; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; background-color: rgba(0,0,0,0.5);">
            <div class="modal-content" style="background-color: white; margin: 10% auto; padding: 20px; border-radius: 10px; width: 450px;">
                <span onclick="closeTransferModal()" style="float: right; cursor: pointer;">&times;</span>
                <h3>📦 Переместить товар</h3>
                <form id="transferForm">
                    <div class="form-group">
                        <label>Товар:</label>
                        <select id="transferProduct" class="form-control" required>${productOptions}</select>
                    </div>
                    <div class="form-group">
                        <label>Откуда:</label>
                        <select id="transferFrom" class="form-control" required>${warehouseOptions}</select>
                    </div>
                    <div class="form-group">
                        <label>Куда:</label>
                        <select id="transferTo" class="form-control" required>${warehouseOptions}</select>
                    </div>
                    <div class="form-group">
                        <label>Количество:</label>
                        <input type="number" id="transferQuantity" min="1" class="form-control" required>
                    </div>
                    <div class="form-group">
                        <label>Причина:</label>
                        <input type="text" id="transferReason" class="form-control" placeholder="Например: пополнение">
                    </div>
                    <button type="submit" class="btn btn-primary">Переместить</button>
                    <button type="button" class="btn btn-danger" onclick="closeTransferModal()">Отмена</button>
                </form>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    
    document.getElementById('transferForm').addEventListener('submit', function(e) {
        e.preventDefault();
        
        const fromId = document.getElementById('transferFrom').value;
        const toId = document.getElementById('transferTo').value;
        const productId = document.getElementById('transferProduct').value;
        const quantity = parseInt(document.getElementById('transferQuantity').value);
        const reason = document.getElementById('transferReason').value;
        
        if (fromId === toId) {
            alert('❌ Склады должны быть разными!');
            return;
        }
        
        try {
            WarehouseManagerInstance.transferStock(fromId, toId, productId, quantity, reason);
            closeTransferModal();
            loadWarehousesData();
            alert('✅ Товар перемещен!');
        } catch (error) {
            alert('❌ Ошибка: ' + error.message);
        }
    });
}

function closeTransferModal() {
    const modal = document.getElementById('transferModal');
    if (modal) modal.remove();
}
// Добавить в конец файла warehouse.js (внутри класса WarehouseManager)

/**
 * Генерация штрих-кода для товара
 * @param {string} productId - ID товара
 * @returns {string} - Сгенерированный штрих-код
 */
generateBarcode(productId) {
    // Проверяем, есть ли уже штрих-код
    const product = DB.getProducts().find(p => p.id === productId);
    if (product?.barcode) {
        return product.barcode;
    }
    
    // Генерация EAN-13 (европейский стандарт)
    // Формат: 20 + ID товара (10 цифр) + контрольная сумма
    const paddedId = productId.replace(/\D/g, '').padStart(10, '0').slice(-10);
    const base = '20' + paddedId;
    
    // Расчет контрольной суммы для EAN-13
    let sum = 0;
    for (let i = 0; i < 12; i++) {
        sum += parseInt(base[i]) * (i % 2 === 0 ? 1 : 3);
    }
    const checksum = (10 - (sum % 10)) % 10;
    
    return base + checksum;
}

/**
 * Генерация QR-кода для товара
 * @param {string} productId - ID товара
 * @returns {string} - URL с QR-кодом (можно использовать API)
 */
generateQRCode(productId) {
    const product = DB.getProducts().find(p => p.id === productId);
    if (!product) return null;
    
    // Данные для QR-кода (можно использовать любой API)
    const qrData = {
        id: product.id,
        name: product.name,
        price: product.price,
        sku: product.sku || product.id
    };
    
    // Используем Google Charts API для генерации QR (бесплатно)
    const dataStr = JSON.stringify(qrData);
    return `https://chart.googleapis.com/chart?chs=150x150&cht=qr&chl=${encodeURIComponent(dataStr)}`;
}

/**
 * Поиск товара по штрих-коду
 * @param {string} barcode - Отсканированный штрих-код
 * @returns {object|null} - Найденный товар или null
 */
findProductByBarcode(barcode) {
    // Ищем по точному совпадению
    const product = DB.getProducts().find(p => p.barcode === barcode);
    
    if (product) {
        this.logBarcodeScan(barcode, product.id, 'success');
        return product;
    }
    
    // Если не нашли, пробуем по частичному совпадению (убираем контрольную сумму)
    const baseBarcode = barcode.slice(0, -1);
    const possibleProduct = DB.getProducts().find(p => 
        p.barcode?.startsWith(baseBarcode)
    );
    
    if (possibleProduct) {
        this.logBarcodeScan(barcode, possibleProduct.id, 'partial_match');
        return possibleProduct;
    }
    
    this.logBarcodeScan(barcode, null, 'not_found');
    return null;
}

/**
 * Логирование сканирования штрих-кода
 */
logBarcodeScan(barcode, productId, status) {
    const log = {
        timestamp: new Date().toISOString(),
        barcode: barcode,
        product_id: productId,
        status: status,
        user_id: Utils.getItem('currentUser')?.id
    };
    
    // Сохраняем в отдельную коллекцию
    if (!DB.data.barcode_logs) {
        DB.data.barcode_logs = [];
    }
    DB.data.barcode_logs.push(log);
    DB.saveData();
}

/**
 * Печать этикеток для товаров
 * @param {array} productIds - Массив ID товаров
 * @param {number} copies - Количество копий
 */
printLabels(productIds, copies = 1) {
    const products = DB.getProducts().filter(p => productIds.includes(p.id));
    
    let labels = [];
    for (let copy = 0; copy < copies; copy++) {
        products.forEach(product => {
            // Генерируем штрих-код если его нет
            if (!product.barcode) {
                product.barcode = this.generateBarcode(product.id);
                DB.updateProduct(product.id, { barcode: product.barcode });
            }
            
            labels.push({
                name: product.name,
                price: product.price,
                barcode: product.barcode,
                qr: this.generateQRCode(product.id)
            });
        });
    }
    
    // Открываем окно печати
    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
        <html>
        <head>
            <title>Печать этикеток</title>
            <style>
                body { font-family: Arial; padding: 20px; }
                .label { 
                    width: 50mm; 
                    height: 30mm; 
                    border: 1px solid #000;
                    margin: 5mm;
                    padding: 5px;
                    float: left;
                    text-align: center;
                }
                .barcode { font-family: 'Libre Barcode 39'; font-size: 24px; }
                @media print {
                    .no-print { display: none; }
                }
            </style>
        </head>
        <body>
            <button class="no-print" onclick="window.print()">Печать</button>
            <div style="display: flex; flex-wrap: wrap;">
                ${labels.map(label => `
                    <div class="label">
                        <strong>${label.name}</strong><br>
                        ${Utils.formatPrice(label.price)}<br>
                        <div class="barcode">${label.barcode}</div>
                        <img src="${label.qr}" width="50" height="50">
                    </div>
                `).join('')}
            </div>
        </body>
        </html>
    `);
    printWindow.document.close();
}

/**
 * Резервирование товара
 * @param {string} productId - ID товара
 * @param {number} quantity - Количество для резерва
 * @param {string} orderId - ID заказа
 * @param {string} warehouseId - ID склада
 */
reserveStock(productId, quantity, orderId, warehouseId = 'wh-1') {
    // Получаем текущие остатки
    const inventory = this.inventory.find(i => 
        i.warehouse_id === warehouseId && i.product_id === productId
    );
    
    if (!inventory) {
        throw new Error('Товар не найден на складе');
    }
    
    const available = inventory.quantity - inventory.reserved;
    if (available < quantity) {
        // Частичное резервирование
        if (available > 0) {
            inventory.reserved += available;
            this.createReservationLog(productId, available, orderId, 'partial');
            return { success: true, reserved: available, requested: quantity };
        }
        throw new Error(`Недостаточно товара. Доступно: ${available}`);
    }
    
    // Полное резервирование
    inventory.reserved += quantity;
    inventory.reserved_until = Date.now() + 30 * 60 * 1000; // 30 минут
    
    this.createReservationLog(productId, quantity, orderId, 'full');
    this.saveData();
    
    // Запускаем таймер для автоматического снятия резерва
    setTimeout(() => {
        this.releaseExpiredReservations(productId, orderId);
    }, 30 * 60 * 1000);
    
    return { success: true, reserved: quantity };
}

/**
 * Создание записи о резервировании
 */
createReservationLog(productId, quantity, orderId, type) {
    if (!DB.data.reservations) {
        DB.data.reservations = [];
    }
    
    DB.data.reservations.push({
        id: 'res-' + Date.now() + '-' + Math.random(),
        product_id: productId,
        quantity: quantity,
        order_id: orderId,
        type: type,
        created_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        user_id: Utils.getItem('currentUser')?.id
    });
    
    DB.saveData();
}

/**
 * Снятие просроченных резервов
 */
releaseExpiredReservations(productId, orderId) {
    const now = Date.now();
    const inventory = this.inventory.find(i => i.product_id === productId);
    
    if (inventory && inventory.reserved_until && inventory.reserved_until < now) {
        // Проверяем, не оформлен ли уже заказ
        const order = DB.getOrders().find(o => o.id === orderId);
        if (order && order.status === 'pending') {
            // Заказ еще не оформлен - снимаем резерв
            inventory.reserved = 0;
            delete inventory.reserved_until;
            
            this.createReservationLog(productId, inventory.reserved, orderId, 'expired');
            this.saveData();
            
            // Отправляем уведомление
            NotificationSystemInstance.create({
                type: 'reservation.expired',
                title: 'Резерв снят',
                message: `Резерв на товар освобожден`,
                recipients: ['manager'],
                data: { product_id: productId, order_id: orderId }
            });
        }
    }
}

/**
 * Проверка доступности товара на всех складах
 * @param {string} productId - ID товара
 * @returns {object} - Информация о доступности
 */
checkAvailability(productId) {
    const stocks = this.getAllStocks(productId);
    const totalAvailable = stocks.reduce((sum, s) => sum + s.available, 0);
    const totalReserved = stocks.reduce((sum, s) => sum + s.reserved, 0);
    const totalStock = stocks.reduce((sum, s) => sum + s.quantity, 0);
    
    return {
        product_id: productId,
        total_stock: totalStock,
        total_reserved: totalReserved,
        total_available: totalAvailable,
        by_warehouse: stocks.map(s => ({
            warehouse: s.warehouse.name,
            stock: s.quantity,
            reserved: s.reserved,
            available: s.available
        }))
    };
}

/**
 * Инвентаризация по QR-коду
 * @param {string} qrData - Данные из QR-кода
 */
async processInventoryScan(qrData) {
    try {
        const data = JSON.parse(qrData);
        const product = DB.getProducts().find(p => p.id === data.id);
        
        if (!product) {
            throw new Error('Товар не найден');
        }
        
        // Создаем сессию инвентаризации
        if (!DB.data.inventory_sessions) {
            DB.data.inventory_sessions = [];
        }
        
        const session = {
            id: 'inv-sess-' + Date.now(),
            product_id: product.id,
            expected_stock: this.getProductInventory(product.id)[0]?.quantity || 0,
            scanned_at: new Date().toISOString(),
            scanned_by: Utils.getItem('currentUser')?.id
        };
        
        DB.data.inventory_sessions.push(session);
        DB.saveData();
        
        return {
            success: true,
            product: product,
            session: session
        };
        
    } catch (error) {
        console.error('Ошибка инвентаризации:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Получение статистики по резервам
 */
getReservationStats() {
    const reservations = DB.data.reservations || [];
    const now = Date.now();
    
    const active = reservations.filter(r => 
        new Date(r.expires_at) > now && !r.completed
    );
    
    const expired = reservations.filter(r => 
        new Date(r.expires_at) <= now && !r.completed
    );
    
    return {
        total: reservations.length,
        active: active.length,
        expired: expired.length,
        by_product: active.reduce((acc, r) => {
            acc[r.product_id] = (acc[r.product_id] || 0) + r.quantity;
            return acc;
        }, {})
    };
}