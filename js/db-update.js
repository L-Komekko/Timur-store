// db-update.js - Обновление структуры базы данных для новых модулей
console.log('db-update.js загружен');

class DatabaseUpdater {
    static updateSchema() {
        console.log('Обновление схемы базы данных...');
        
        const db = DB;
        const data = db.data;
        
        // Добавляем новые коллекции, если их нет
        if (!data.warehouses) data.warehouses = [];
        if (!data.inventory) data.inventory = [];
        if (!data.inventory_movements) data.inventory_movements = [];
        if (!data.crm_interactions) data.crm_interactions = [];
        if (!data.customer_segments) data.customer_segments = [];
        if (!data.supplier_orders) data.supplier_orders = [];
        if (!data.procurement_plans) data.procurement_plans = [];
        if (!data.notifications) data.notifications = [];
        if (!data.notification_templates) data.notification_templates = [];
        if (!data.documents) data.documents = [];
        if (!data.document_templates) data.document_templates = [];
        if (!data.audit_logs) data.audit_logs = [];
        if (!data.user_roles) data.user_roles = [];
        if (!data.user_permissions) data.user_permissions = [];
        if (!data.erp_connections) data.erp_connections = [];
        if (!data.erp_sync_logs) data.erp_sync_logs = [];
        if (!data.erp_mappings) data.erp_mappings = [];
        
        // Инициализируем начальные данные
        this.initWarehouses(data);
        this.initRoles(data);
        this.initNotificationTemplates(data);
        this.initDocumentTemplates(data);
        
        db.saveData();
        console.log('Схема базы данных обновлена');
    }
    
    static initWarehouses(data) {
        if (data.warehouses.length === 0) {
            data.warehouses = [
                {
                    id: 'wh-1',
                    name: 'Основной склад',
                    code: 'WH-MAIN',
                    address: 'г. Москва, ул. Ленина, 1',
                    manager: 'Иванов Иван',
                    phone: '+7 (495) 123-45-67',
                    type: 'main',
                    is_active: true,
                    created_at: new Date().toISOString()
                },
                {
                    id: 'wh-2',
                    name: 'Резервный склад',
                    code: 'WH-RESERVE',
                    address: 'г. Москва, ул. Промышленная, 10',
                    manager: 'Петров Петр',
                    phone: '+7 (495) 765-43-21',
                    type: 'reserve',
                    is_active: true,
                    created_at: new Date().toISOString()
                },
                {
                    id: 'wh-3',
                    name: 'Торговый зал',
                    code: 'WH-SHOP',
                    address: 'г. Москва, ТЦ "ГУМ", пав. 15',
                    manager: 'Сидорова Анна',
                    phone: '+7 (495) 555-55-55',
                    type: 'retail',
                    is_active: true,
                    created_at: new Date().toISOString()
                }
            ];
            
            // Создаем начальные остатки для всех товаров
            const products = data.products || [];
            products.forEach(product => {
                data.warehouses.forEach(warehouse => {
                    data.inventory.push({
                        id: 'inv-' + Date.now() + '-' + Math.random(),
                        warehouse_id: warehouse.id,
                        product_id: product.id,
                        quantity: product.stock || 0,
                        reserved: 0,
                        min_stock: 5,
                        max_stock: 50,
                        updated_at: new Date().toISOString()
                    });
                });
            });
        }
    }
    
    static initRoles(data) {
        if (data.user_roles.length === 0) {
            data.user_roles = [
                {
                    id: 'role-owner',
                    name: 'Владелец',
                    code: 'owner',
                    permissions: ['*'], // Все права
                    description: 'Полный доступ ко всем функциям',
                    created_at: new Date().toISOString()
                },
                {
                    id: 'role-admin',
                    name: 'Администратор',
                    code: 'admin',
                    permissions: ['products.*', 'orders.*', 'customers.*', 'suppliers.*', 'reports.*', 'settings.basic'],
                    description: 'Управление системой без финансовых настроек',
                    created_at: new Date().toISOString()
                },
                {
                    id: 'role-manager',
                    name: 'Менеджер',
                    code: 'manager',
                    permissions: ['products.view', 'products.edit', 'orders.*', 'customers.view', 'customers.edit', 'reports.view'],
                    description: 'Работа с заказами и клиентами',
                    created_at: new Date().toISOString()
                },
                {
                    id: 'role-warehouse',
                    name: 'Кладовщик',
                    code: 'warehouse',
                    permissions: ['products.view', 'inventory.*', 'orders.pack'],
                    description: 'Управление складом',
                    created_at: new Date().toISOString()
                },
                {
                    id: 'role-accountant',
                    name: 'Бухгалтер',
                    code: 'accountant',
                    permissions: ['orders.view', 'documents.*', 'reports.financial'],
                    description: 'Работа с документами и финансами',
                    created_at: new Date().toISOString()
                },
                {
                    id: 'role-viewer',
                    name: 'Просмотр',
                    code: 'viewer',
                    permissions: ['products.view', 'orders.view', 'customers.view', 'reports.view'],
                    description: 'Только просмотр данных',
                    created_at: new Date().toISOString()
                }
            ];
            
            // Назначаем роли существующим пользователям
            data.users.forEach(user => {
                if (user.email === 'admin@example.com') {
                    user.role_id = 'role-admin';
                } else {
                    user.role_id = 'role-manager';
                }
            });
        }
    }
    
    static initNotificationTemplates(data) {
        if (data.notification_templates.length === 0) {
            data.notification_templates = [
                {
                    id: 'nt-1',
                    code: 'order.created',
                    name: 'Новый заказ',
                    subject: 'Новый заказ #{order_id}',
                    content: 'Здравствуйте! Ваш заказ #{order_id} на сумму {total} руб. принят и передан в обработку.',
                    channels: ['email', 'sms'],
                    created_at: new Date().toISOString()
                },
                {
                    id: 'nt-2',
                    code: 'order.status_changed',
                    name: 'Изменение статуса заказа',
                    subject: 'Статус заказа #{order_id} изменен',
                    content: 'Здравствуйте! Статус вашего заказа #{order_id} изменен на "{status}"',
                    channels: ['email', 'sms'],
                    created_at: new Date().toISOString()
                },
                {
                    id: 'nt-3',
                    code: 'stock.low',
                    name: 'Низкий остаток',
                    subject: 'Низкий остаток товара {product_name}',
                    content: 'На складе {warehouse} осталось {quantity} шт. товара {product_name}. Минимальный порог: {min_stock}',
                    channels: ['email', 'telegram'],
                    created_at: new Date().toISOString()
                },
                {
                    id: 'nt-4',
                    code: 'supplier.order',
                    name: 'Заказ поставщику',
                    subject: 'Новый заказ поставщику #{order_id}',
                    content: 'Создан заказ поставщику {supplier_name} на сумму {total} руб.',
                    channels: ['email'],
                    created_at: new Date().toISOString()
                }
            ];
        }
    }
    
    static initDocumentTemplates(data) {
        if (data.document_templates.length === 0) {
            data.document_templates = [
                {
                    id: 'dt-1',
                    code: 'invoice',
                    name: 'Счет на оплату',
                    template: 'Счет №{number} от {date}\n\nПлательщик: {customer}\nСумма: {total} руб.\n\nТовары:\n{items}',
                    created_at: new Date().toISOString()
                },
                {
                    id: 'dt-2',
                    code: 'waybill',
                    name: 'Товарная накладная',
                    template: 'Товарная накладная №{number} от {date}\n\nПоставщик: {supplier}\nПокупатель: {customer}\n\nТовары:\n{items}',
                    created_at: new Date().toISOString()
                },
                {
                    id: 'dt-3',
                    code: 'contract',
                    name: 'Договор поставки',
                    template: 'ДОГОВОР ПОСТАВКИ №{number}\nг. {city}\n{date}\n\n...',
                    created_at: new Date().toISOString()
                }
            ];
        }
    }
}

// Запускаем обновление
DatabaseUpdater.updateSchema();