// erp-integration.js - Модуль интеграции с ERP-системой
class ERPIntegration {
    constructor() {
        this.apiBaseUrl = 'https://api.erp-system.com/v1';
        this.apiKey = '';
        this.syncInterval = 300000; // 5 минут
        this.syncEnabled = false;
    }

    // Инициализация интеграции
    init(config) {
        if (config.apiKey) {
            this.apiKey = config.apiKey;
            this.syncEnabled = config.autoSync || false;
            
            console.log('ERP Integration initialized');
            
            if (this.syncEnabled) {
                this.startAutoSync();
            }
            
            return true;
        }
        return false;
    }

    // Аутентификация в ERP-системе
    async authenticate(credentials) {
        try {
            const response = await fetch(`${this.apiBaseUrl}/auth/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(credentials)
            });

            if (response.ok) {
                const data = await response.json();
                this.apiKey = data.token;
                Utils.setItem('erpToken', data.token);
                return { success: true, token: data.token };
            }
            
            return { success: false, error: 'Authentication failed' };
        } catch (error) {
            console.error('ERP Authentication error:', error);
            return { success: false, error: error.message };
        }
    }

    // Синхронизация товаров
    async syncProducts() {
        console.log('Starting products sync with ERP...');
        
        try {
            // Получаем товары из ERP
            const erpProducts = await this.getERPProducts();
            
            // Получаем локальные товары
            const localProducts = DB.getProducts();
            
            // Сравниваем и обновляем
            let added = 0;
            let updated = 0;
            
            for (const erpProduct of erpProducts) {
                const existingProduct = localProducts.find(p => p.erp_id === erpProduct.id);
                
                if (existingProduct) {
                    // Обновляем существующий товар
                    DB.updateProduct(existingProduct.id, {
                        name: erpProduct.name,
                        description: erpProduct.description,
                        price: erpProduct.price,
                        category: erpProduct.category,
                        stock: erpProduct.quantity,
                        erp_id: erpProduct.id,
                        last_sync: new Date().toISOString()
                    });
                    updated++;
                } else {
                    // Добавляем новый товар
                    DB.createProduct({
                        name: erpProduct.name,
                        description: erpProduct.description,
                        price: erpProduct.price,
                        category: erpProduct.category,
                        stock: erpProduct.quantity,
                        erp_id: erpProduct.id,
                        image: erpProduct.image || 'images/placeholder/product-placeholder.jpg',
                        supplier_id: 'erp-supplier',
                        created_at: new Date().toISOString(),
                        last_sync: new Date().toISOString()
                    });
                    added++;
                }
            }
            
            console.log(`Products sync completed: ${added} added, ${updated} updated`);
            return { success: true, added, updated };
            
        } catch (error) {
            console.error('Products sync error:', error);
            return { success: false, error: error.message };
        }
    }

    // Синхронизация заказов
    async syncOrders() {
        console.log('Starting orders sync with ERP...');
        
        try {
            // Получаем заказы из ERP
            const erpOrders = await this.getERPOrders();
            
            // Получаем локальные заказы
            const localOrders = DB.getOrders();
            
            let synced = 0;
            
            for (const erpOrder of erpOrders) {
                // Проверяем, существует ли заказ
                const existingOrder = localOrders.find(o => o.erp_id === erpOrder.id);
                
                if (!existingOrder) {
                    // Создаем новый заказ
                    const order = DB.createOrder({
                        erp_id: erpOrder.id,
                        customer_name: erpOrder.customer,
                        total: erpOrder.total,
                        status: this.mapERPStatus(erpOrder.status),
                        created_at: erpOrder.date,
                        notes: erpOrder.notes
                    });
                    
                    // Добавляем товары заказа
                    if (erpOrder.items && erpOrder.items.length > 0) {
                        erpOrder.items.forEach(item => {
                            DB.createOrderItem({
                                order_id: order.id,
                                product_id: this.findProductByERPId(item.product_id),
                                quantity: item.quantity,
                                price: item.price
                            });
                        });
                    }
                    
                    synced++;
                }
            }
            
            console.log(`Orders sync completed: ${synced} orders synced`);
            return { success: true, synced };
            
        } catch (error) {
            console.error('Orders sync error:', error);
            return { success: false, error: error.message };
        }
    }

    // Синхронизация клиентов
    async syncCustomers() {
        console.log('Starting customers sync with ERP...');
        
        try {
            const erpCustomers = await this.getERPCustomers();
            const localCustomers = DB.getCustomers();
            
            let added = 0;
            let updated = 0;
            
            for (const erpCustomer of erpCustomers) {
                const existingCustomer = localCustomers.find(c => c.email === erpCustomer.email);
                
                if (existingCustomer) {
                    DB.updateCustomer(existingCustomer.id, {
                        full_name: erpCustomer.name,
                        phone: erpCustomer.phone,
                        address: erpCustomer.address,
                        erp_id: erpCustomer.id,
                        last_sync: new Date().toISOString()
                    });
                    updated++;
                } else {
                    DB.createCustomer({
                        full_name: erpCustomer.name,
                        email: erpCustomer.email,
                        phone: erpCustomer.phone,
                        address: erpCustomer.address,
                        erp_id: erpCustomer.id,
                        created_at: new Date().toISOString(),
                        last_sync: new Date().toISOString()
                    });
                    
                    // Также создаем пользователя
                    DB.createUser({
                        email: erpCustomer.email,
                        password: Utils.generateId().substring(0, 8),
                        role: 'user',
                        full_name: erpCustomer.name,
                        created_at: new Date().toISOString()
                    });
                    
                    added++;
                }
            }
            
            console.log(`Customers sync completed: ${added} added, ${updated} updated`);
            return { success: true, added, updated };
            
        } catch (error) {
            console.error('Customers sync error:', error);
            return { success: false, error: error.message };
        }
    }

    // Экспорт заказа в ERP
    async exportOrderToERP(orderId) {
        try {
            const order = DB.getOrderWithItems(orderId);
            if (!order) {
                throw new Error('Order not found');
            }
            
            const erpOrderData = {
                order_number: order.id,
                customer_email: order.customer_email,
                items: order.items.map(item => ({
                    product_id: item.erp_id || item.product_id,
                    quantity: item.quantity,
                    price: item.price
                })),
                total: order.total,
                status: 'pending',
                notes: 'Exported from TimurStore'
            };
            
            const response = await fetch(`${this.apiBaseUrl}/orders`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(erpOrderData)
            });
            
            if (response.ok) {
                const result = await response.json();
                
                // Обновляем заказ с ERP ID
                DB.updateOrder(orderId, {
                    erp_id: result.order_id,
                    erp_exported: true,
                    erp_export_date: new Date().toISOString()
                });
                
                return { success: true, erp_order_id: result.order_id };
            }
            
            return { success: false, error: 'Export failed' };
            
        } catch (error) {
            console.error('Order export error:', error);
            return { success: false, error: error.message };
        }
    }

    // Полная синхронизация
    async fullSync() {
        console.log('Starting full sync with ERP system...');
        
        const results = {
            products: null,
            customers: null,
            orders: null,
            exports: null
        };
        
        try {
            // Синхронизируем в правильном порядке
            results.customers = await this.syncCustomers();
            results.products = await this.syncProducts();
            results.orders = await this.syncOrders();
            
            // Экспортируем локальные заказы в ERP
            results.exports = await this.exportLocalOrders();
            
            console.log('Full sync completed successfully');
            return { success: true, results };
            
        } catch (error) {
            console.error('Full sync error:', error);
            return { success: false, error: error.message, results };
        }
    }

    // Вспомогательные методы
    async getERPProducts() {
        // Заглушка для реального API вызова
        return [
            {
                id: 'erp-prod-001',
                name: 'Ноутбук HP EliteBook',
                description: '14-дюймовый бизнес-ноутбук',
                price: 75990,
                category: 'Электроника',
                quantity: 12,
                sku: 'HP-ELITE-001'
            },
            // ... больше товаров
        ];
    }

    async getERPOrders() {
        // Заглушка для реального API вызова
        return [];
    }

    async getERPCustomers() {
        // Заглушка для реального API вызова
        return [];
    }

    mapERPStatus(erpStatus) {
        const statusMap = {
            'new': 'pending',
            'processing': 'processing',
            'completed': 'completed',
            'cancelled': 'cancelled'
        };
        return statusMap[erpStatus] || 'pending';
    }

    findProductByERPId(erpId) {
        const products = DB.getProducts();
        const product = products.find(p => p.erp_id === erpId);
        return product ? product.id : null;
    }

    async exportLocalOrders() {
        const orders = DB.getOrders().filter(o => !o.erp_exported);
        let exported = 0;
        
        for (const order of orders) {
            const result = await this.exportOrderToERP(order.id);
            if (result.success) {
                exported++;
            }
        }
        
        return { exported, total: orders.length };
    }

    // Автоматическая синхронизация
    startAutoSync() {
        console.log('Starting auto-sync every 5 minutes');
        
        this.syncIntervalId = setInterval(() => {
            this.fullSync().then(result => {
                console.log('Auto-sync completed:', result.success ? 'Success' : 'Failed');
            });
        }, this.syncInterval);
        
        // Первая синхронизация сразу
        setTimeout(() => this.fullSync(), 5000);
    }

    stopAutoSync() {
        if (this.syncIntervalId) {
            clearInterval(this.syncIntervalId);
            console.log('Auto-sync stopped');
        }
    }

    // Получение статистики синхронизации
    getSyncStats() {
        const products = DB.getProducts();
        const orders = DB.getOrders();
        const customers = DB.getCustomers();
        
        return {
            products: {
                total: products.length,
                synced: products.filter(p => p.erp_id).length,
                last_synced: products.reduce((latest, p) => 
                    p.last_sync && p.last_sync > latest ? p.last_sync : latest, '')
            },
            orders: {
                total: orders.length,
                exported: orders.filter(o => o.erp_exported).length,
                pending_export: orders.filter(o => !o.erp_exported).length
            },
            customers: {
                total: customers.length,
                synced: customers.filter(c => c.erp_id).length
            }
        };
    }
}

// Создаем глобальный экземпляр
const ERP = new ERPIntegration();
console.log('ERP Integration module loaded');