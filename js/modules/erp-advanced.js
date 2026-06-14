// erp-advanced.js - Полноценная ERP интеграция с реальной логикой
console.log('🚀 ERP Advanced module loading...');

class AdvancedERPIntegration {
    constructor() {
        this.connections = [];
        this.syncLogs = [];
        this.syncQueue = [];
        this.webhooks = [];
        this.syncIntervals = {};
        this.isProcessingQueue = false;
        this.loadData();
        this.startQueueProcessor();
    }
    
    loadData() {
        const db = DB;
        this.connections = db.data.erp_connections || [];
        this.syncLogs = db.data.erp_sync_logs || [];
        this.syncQueue = db.data.erp_sync_queue || [];
        this.webhooks = db.data.erp_webhooks || [];
        this.initDefaultConnections();
    }
    
    saveData() {
        DB.data.erp_connections = this.connections;
        DB.data.erp_sync_logs = this.syncLogs;
        DB.data.erp_sync_queue = this.syncQueue;
        DB.data.erp_webhooks = this.webhooks;
        DB.saveData();
    }
    
    initDefaultConnections() {
        if (this.connections.length === 0) {
            this.connections = [
                {
                    id: 'erp-1c',
                    name: '1С:Предприятие',
                    type: '1c',
                    api_url: 'https://api.1c.company.ru/odata/standard.odata',
                    api_key: '',
                    username: 'exchange_user',
                    password: btoa(''),
                    use_ssl: true,
                    timeout: 30000,
                    sync_settings: {
                        products: true,
                        customers: true,
                        orders: true,
                        inventory: true,
                        documents: true
                    },
                    sync_interval: 300,
                    is_active: false,
                    last_sync: null,
                    created_at: new Date().toISOString(),
                    created_by: 'system'
                },
                {
                    id: 'erp-sap',
                    name: 'SAP ERP',
                    type: 'sap',
                    api_url: 'https://api.sap.com/erp/v1',
                    api_key: '',
                    username: 'service_user',
                    password: btoa(''),
                    use_ssl: true,
                    timeout: 45000,
                    sync_settings: {
                        products: true,
                        customers: true,
                        orders: true,
                        inventory: true,
                        documents: true
                    },
                    sync_interval: 600,
                    is_active: false,
                    last_sync: null,
                    created_at: new Date().toISOString(),
                    created_by: 'system'
                }
            ];
            this.saveData();
        }
    }
    
    // ========== УПРАВЛЕНИЕ ПОДКЛЮЧЕНИЯМИ ==========
    
    addConnection(config) {
        const connection = {
            id: 'erp-conn-' + Date.now() + '-' + Math.random().toString(36).substr(2, 8),
            name: config.name,
            type: config.type,
            api_url: config.api_url,
            api_key: config.api_key,
            username: config.username,
            password: config.password ? btoa(config.password) : null,
            use_ssl: config.use_ssl !== false,
            timeout: config.timeout || 30000,
            sync_settings: config.sync_settings || {
                products: true,
                customers: true,
                orders: true,
                inventory: true,
                documents: true
            },
            sync_interval: config.sync_interval || 300,
            is_active: true,
            last_sync: null,
            created_at: new Date().toISOString(),
            created_by: Utils.getItem('currentUser')?.id
        };
        
        this.connections.push(connection);
        this.saveData();
        
        if (connection.is_active) {
            this.startAutoSync(connection.id);
        }
        
        this.logSync(connection.id, 'info', `Подключение "${connection.name}" создано`);
        
        SecurityAudit?.log('erp.connection_added', {
            connection_id: connection.id,
            name: connection.name,
            type: connection.type
        });
        
        return connection;
    }
    
    updateConnection(id, updates) {
        const index = this.connections.findIndex(c => c.id === id);
        if (index === -1) return null;
        
        // Останавливаем старую автосинхронизацию
        this.stopAutoSync(id);
        
        this.connections[index] = { ...this.connections[index], ...updates };
        
        // Если пароль обновлен и не зашифрован
        if (updates.password && !updates.password.startsWith('Basic')) {
            this.connections[index].password = btoa(updates.password);
        }
        
        this.saveData();
        
        // Запускаем новую автосинхронизацию
        if (this.connections[index].is_active) {
            this.startAutoSync(id);
        }
        
        this.logSync(id, 'info', `Подключение обновлено: ${Object.keys(updates).join(', ')}`);
        
        return this.connections[index];
    }
    
    deleteConnection(id) {
        const connection = this.connections.find(c => c.id === id);
        if (!connection) return false;
        
        this.stopAutoSync(id);
        this.connections = this.connections.filter(c => c.id !== id);
        this.saveData();
        
        this.logSync(id, 'info', `Подключение "${connection.name}" удалено`);
        
        return true;
    }
    
    // ========== ТЕСТИРОВАНИЕ ПОДКЛЮЧЕНИЙ ==========
    
    async testConnection(connectionId) {
        const connection = this.connections.find(c => c.id === connectionId);
        if (!connection) {
            return { success: false, error: 'Connection not found' };
        }
        
        this.logSync(connectionId, 'info', 'Тестирование подключения...');
        
        const startTime = Date.now();
        
        try {
            let result;
            
            switch (connection.type) {
                case '1c':
                    result = await this.test1CConnection(connection);
                    break;
                case 'sap':
                    result = await this.testSAPConnection(connection);
                    break;
                case 'odoo':
                    result = await this.testOdooConnection(connection);
                    break;
                default:
                    result = await this.testGenericConnection(connection);
            }
            
            const latency = Date.now() - startTime;
            
            if (result.success) {
                this.logSync(connectionId, 'success', 
                    `✅ Подключение успешно. Задержка: ${latency}ms, версия: ${result.version || 'unknown'}`);
                
                // Обновляем статус подключения
                connection.last_test = new Date().toISOString();
                connection.last_test_success = true;
                this.saveData();
            } else {
                this.logSync(connectionId, 'error', `❌ Ошибка: ${result.error}`);
                connection.last_test = new Date().toISOString();
                connection.last_test_success = false;
                this.saveData();
            }
            
            return { ...result, latency, timestamp: new Date().toISOString() };
            
        } catch (error) {
            this.logSync(connectionId, 'error', `❌ Исключение: ${error.message}`);
            return { success: false, error: error.message };
        }
    }
    
    async test1CConnection(connection) {
        // Реальный запрос к 1С через HTTP-сервис
        const url = `${connection.api_url}/catalog/product?$top=1`;
        
        try {
            const response = await fetch(url, {
                method: 'GET',
                headers: this.getAuthHeaders(connection),
                signal: AbortSignal.timeout(connection.timeout)
            });
            
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            
            const data = await response.json();
            
            return {
                success: true,
                version: data['odata.version'] || '1.0',
                data_format: 'OData'
            };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }
    
    async testSAPConnection(connection) {
        // SAP OData запрос
        const url = `${connection.api_url}/ProductSet?$top=1`;
        
        try {
            const response = await fetch(url, {
                method: 'GET',
                headers: this.getAuthHeaders(connection),
                signal: AbortSignal.timeout(connection.timeout)
            });
            
            if (!response.ok) {
                throw new Error(`SAP error: ${response.status}`);
            }
            
            return { success: true, version: 'SAP Gateway' };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }
    
    async testOdooConnection(connection) {
        // Odoo JSON-RPC
        const url = connection.api_url;
        const payload = {
            jsonrpc: '2.0',
            method: 'call',
            params: {
                service: 'common',
                method: 'version',
                args: []
            },
            id: Date.now()
        };
        
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                signal: AbortSignal.timeout(connection.timeout)
            });
            
            const data = await response.json();
            
            if (data.result) {
                return { success: true, version: data.result.server_version };
            }
            
            return { success: false, error: 'Invalid response from Odoo' };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }
    
    async testGenericConnection(connection) {
        const url = `${connection.api_url}/health`;
        
        try {
            const response = await fetch(url, {
                method: 'GET',
                headers: this.getAuthHeaders(connection),
                signal: AbortSignal.timeout(connection.timeout)
            });
            
            if (response.ok) {
                return { success: true };
            }
            
            return { success: false, error: `HTTP ${response.status}` };
        } catch (error) {
            // Пробуем без /health
            try {
                const response = await fetch(connection.api_url, {
                    method: 'GET',
                    headers: this.getAuthHeaders(connection),
                    signal: AbortSignal.timeout(connection.timeout)
                });
                return { success: response.ok, error: response.ok ? null : `HTTP ${response.status}` };
            } catch (e) {
                return { success: false, error: e.message };
            }
        }
    }
    
    getAuthHeaders(connection) {
        const headers = {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
        };
        
        if (connection.api_key) {
            headers['Authorization'] = `Bearer ${connection.api_key}`;
        } else if (connection.username && connection.password) {
            const decodedPass = atob(connection.password);
            headers['Authorization'] = 'Basic ' + btoa(`${connection.username}:${decodedPass}`);
        }
        
        return headers;
    }
    
    // ========== ОЧЕРЕДЬ СИНХРОНИЗАЦИИ ==========
    
    addToQueue(type, connectionId, data, priority = 'normal') {
        const queueItem = {
            id: 'queue-' + Date.now() + '-' + Math.random().toString(36).substr(2, 8),
            type: type,
            connection_id: connectionId,
            data: data,
            priority: priority,
            status: 'pending',
            retry_count: 0,
            max_retries: 3,
            created_at: new Date().toISOString(),
            scheduled_for: new Date().toISOString()
        };
        
        this.syncQueue.push(queueItem);
        this.saveData();
        
        this.logSync(connectionId, 'info', `📋 Добавлено в очередь: ${type} (${priority})`);
        
        return queueItem;
    }
    
    async startQueueProcessor() {
        if (this.isProcessingQueue) return;
        
        this.isProcessingQueue = true;
        
        while (true) {
            try {
                // Получаем следующее задание по приоритету
                const nextItem = this.getNextQueueItem();
                
                if (!nextItem) {
                    await this.delay(5000);
                    continue;
                }
                
                await this.processQueueItem(nextItem);
                
            } catch (error) {
                console.error('Queue processor error:', error);
                await this.delay(1000);
            }
        }
    }
    
    getNextQueueItem() {
        const priorityOrder = { high: 0, normal: 1, low: 2 };
        
        const pending = this.syncQueue
            .filter(item => item.status === 'pending' && new Date(item.scheduled_for) <= new Date())
            .sort((a, b) => {
                if (a.priority !== b.priority) {
                    return priorityOrder[a.priority] - priorityOrder[b.priority];
                }
                return new Date(a.created_at) - new Date(b.created_at);
            });
        
        return pending[0] || null;
    }
    
    async processQueueItem(item) {
        this.logSync(item.connection_id, 'info', `🔄 Обработка: ${item.type}`);
        
        item.status = 'processing';
        item.started_at = new Date().toISOString();
        this.saveData();
        
        try {
            let result;
            
            switch (item.type) {
                case 'sync_products':
                    result = await this.syncProducts(item.connection_id, item.data);
                    break;
                case 'sync_customers':
                    result = await this.syncCustomers(item.connection_id, item.data);
                    break;
                case 'sync_orders':
                    result = await this.syncOrders(item.connection_id, item.data);
                    break;
                case 'export_order':
                    result = await this.exportOrderToERP(item.connection_id, item.data.orderId);
                    break;
                default:
                    throw new Error(`Unknown queue type: ${item.type}`);
            }
            
            item.status = 'completed';
            item.completed_at = new Date().toISOString();
            item.result = result;
            
            this.logSync(item.connection_id, 'success', `✅ Завершено: ${item.type}`);
            
        } catch (error) {
            item.retry_count++;
            item.last_error = error.message;
            
            if (item.retry_count >= item.max_retries) {
                item.status = 'failed';
                this.logSync(item.connection_id, 'error', `❌ Провал после ${item.retry_count} попыток: ${item.type} - ${error.message}`);
            } else {
                // Повторная попытка с экспоненциальной задержкой
                const delayMs = Math.pow(2, item.retry_count) * 10000;
                item.status = 'pending';
                item.scheduled_for = new Date(Date.now() + delayMs).toISOString();
                this.logSync(item.connection_id, 'warning', `⏳ Повторная попытка #${item.retry_count} через ${delayMs/1000}с: ${item.type}`);
            }
        }
        
        this.saveData();
    }
    
    // ========== СИНХРОНИЗАЦИЯ ТОВАРОВ ==========
    
    async syncProducts(connectionId, options = {}) {
        const connection = this.connections.find(c => c.id === connectionId);
        if (!connection) throw new Error('Connection not found');
        
        this.logSync(connectionId, 'info', '📦 Начало синхронизации товаров');
        
        const lastSync = options.lastSync || connection.last_sync;
        let page = 0;
        let pageSize = options.pageSize || 50;
        let totalAdded = 0;
        let totalUpdated = 0;
        
        try {
            while (true) {
                const products = await this.fetchProductsFromERP(connection, page, pageSize, lastSync);
                
                if (products.length === 0) break;
                
                for (const erpProduct of products) {
                    const result = await this.processProductSync(erpProduct, connection);
                    totalAdded += result.added ? 1 : 0;
                    totalUpdated += result.updated ? 1 : 0;
                }
                
                page++;
                
                if (products.length < pageSize) break;
            }
            
            connection.last_sync = new Date().toISOString();
            this.saveData();
            
            this.logSync(connectionId, 'success', `✅ Товары: +${totalAdded} добавлено, 🔄${totalUpdated} обновлено`);
            
            return { added: totalAdded, updated: totalUpdated };
            
        } catch (error) {
            this.logSync(connectionId, 'error', `❌ Ошибка синхронизации товаров: ${error.message}`);
            throw error;
        }
    }
    
    async fetchProductsFromERP(connection, page, pageSize, lastSync) {
        let url;
        
        switch (connection.type) {
            case '1c':
                url = `${connection.api_url}/catalog/product?$top=${pageSize}&$skip=${page * pageSize}`;
                if (lastSync) {
                    url += `&$filter=ModifiedDate ge datetime'${lastSync}'`;
                }
                break;
            case 'sap':
                url = `${connection.api_url}/ProductSet?$top=${pageSize}&$skip=${page * pageSize}`;
                break;
            default:
                url = `${connection.api_url}/products?limit=${pageSize}&offset=${page * pageSize}`;
                if (lastSync) url += `&updated_after=${lastSync}`;
        }
        
        const response = await fetch(url, {
            method: 'GET',
            headers: this.getAuthHeaders(connection),
            signal: AbortSignal.timeout(connection.timeout)
        });
        
        if (!response.ok) {
            throw new Error(`ERP returned ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        
        // Нормализуем данные из разных ERP
        return this.normalizeProductsData(data, connection.type);
    }
    
    normalizeProductsData(data, erpType) {
        let products = [];
        
        switch (erpType) {
            case '1c':
                products = (data.value || []).map(p => ({
                    id: p['Ref_Key'] || p.id,
                    sku: p['Артикул'] || p.sku,
                    name: p['Наименование'] || p.name,
                    description: p['Описание'] || p.description || '',
                    price: parseFloat(p['Цена'] || p.price || 0),
                    category: p['Категория'] || p.category || '',
                    quantity: parseInt(p['Остаток'] || p.quantity || 0),
                    unit: p['Единица'] || 'шт',
                    vat_rate: parseInt(p['СтавкаНДС'] || 20),
                    is_active: p['ПометкаУдаления'] !== true
                }));
                break;
                
            case 'sap':
                products = (data.d?.results || []).map(p => ({
                    id: p.ProductID,
                    sku: p.ProductID,
                    name: p.ProductName,
                    description: p.Description || '',
                    price: parseFloat(p.Price),
                    category: p.CategoryName || '',
                    quantity: parseInt(p.QuantityOnHand || 0),
                    unit: p.UnitOfMeasure || 'шт',
                    vat_rate: parseInt(p.TaxTariffCode || 20),
                    is_active: p.IsActive === 'X'
                }));
                break;
                
            default:
                products = (Array.isArray(data) ? data : (data.items || data.products || [])).map(p => ({
                    id: p.id,
                    sku: p.sku || p.article,
                    name: p.name,
                    description: p.description,
                    price: parseFloat(p.price),
                    category: p.category,
                    quantity: parseInt(p.stock || p.quantity || 0),
                    unit: p.unit || 'шт',
                    vat_rate: parseInt(p.vat || 20),
                    is_active: p.is_active !== false
                }));
        }
        
        return products;
    }
    
    async processProductSync(erpProduct, connection) {
        // Ищем товар по ERP ID
        let existingProduct = DB.getProducts().find(p => 
            p.erp_id === erpProduct.id || p.erp_id === erpProduct.sku
        );
        
        const productData = {
            name: erpProduct.name,
            description: erpProduct.description,
            price: erpProduct.price,
            category: erpProduct.category,
            stock: erpProduct.quantity,
            erp_id: erpProduct.id,
            erp_sku: erpProduct.sku,
            erp_type: connection.type,
            last_sync: new Date().toISOString(),
            is_active: erpProduct.is_active !== false
        };
        
        // Добавляем изображение из ERP если есть
        if (erpProduct.image_url) {
            productData.image = erpProduct.image_url;
        }
        
        if (existingProduct) {
            DB.updateProduct(existingProduct.id, productData);
            return { updated: true };
        } else {
            // Ищем поставщика по умолчанию
            const suppliers = DB.getSuppliers();
            productData.supplier_id = suppliers[0]?.id;
            
            DB.createProduct(productData);
            return { added: true };
        }
    }
    
    // ========== СИНХРОНИЗАЦИЯ КЛИЕНТОВ ==========
    
    async syncCustomers(connectionId, options = {}) {
        const connection = this.connections.find(c => c.id === connectionId);
        if (!connection) throw new Error('Connection not found');
        
        this.logSync(connectionId, 'info', '👥 Начало синхронизации клиентов');
        
        let page = 0;
        let pageSize = options.pageSize || 50;
        let totalAdded = 0;
        let totalUpdated = 0;
        
        try {
            while (true) {
                const customers = await this.fetchCustomersFromERP(connection, page, pageSize);
                
                if (customers.length === 0) break;
                
                for (const erpCustomer of customers) {
                    const result = await this.processCustomerSync(erpCustomer, connection);
                    totalAdded += result.added ? 1 : 0;
                    totalUpdated += result.updated ? 1 : 0;
                }
                
                page++;
                if (customers.length < pageSize) break;
            }
            
            this.logSync(connectionId, 'success', `✅ Клиенты: +${totalAdded} добавлено, 🔄${totalUpdated} обновлено`);
            
            return { added: totalAdded, updated: totalUpdated };
            
        } catch (error) {
            this.logSync(connectionId, 'error', `❌ Ошибка синхронизации клиентов: ${error.message}`);
            throw error;
        }
    }
    
    async fetchCustomersFromERP(connection, page, pageSize) {
        let url;
        
        switch (connection.type) {
            case '1c':
                url = `${connection.api_url}/catalog/counterparty?$top=${pageSize}&$skip=${page * pageSize}`;
                break;
            case 'sap':
                url = `${connection.api_url}/BusinessPartnerSet?$top=${pageSize}&$skip=${page * pageSize}`;
                break;
            default:
                url = `${connection.api_url}/customers?limit=${pageSize}&offset=${page * pageSize}`;
        }
        
        const response = await fetch(url, {
            method: 'GET',
            headers: this.getAuthHeaders(connection),
            signal: AbortSignal.timeout(connection.timeout)
        });
        
        if (!response.ok) {
            throw new Error(`ERP returned ${response.status}`);
        }
        
        const data = await response.json();
        
        return this.normalizeCustomersData(data, connection.type);
    }
    
    normalizeCustomersData(data, erpType) {
        let customers = [];
        
        switch (erpType) {
            case '1c':
                customers = (data.value || []).map(c => ({
                    id: c['Ref_Key'],
                    name: c['Наименование'],
                    email: c['Email'] || '',
                    phone: c['Телефон'] || '',
                    address: c['ЮридическийАдрес'] || '',
                    inn: c['ИНН'] || '',
                    kpp: c['КПП'] || ''
                }));
                break;
                
            default:
                customers = (Array.isArray(data) ? data : (data.items || data.customers || [])).map(c => ({
                    id: c.id,
                    name: c.name,
                    email: c.email,
                    phone: c.phone,
                    address: c.address
                }));
        }
        
        return customers;
    }
    
    async processCustomerSync(erpCustomer, connection) {
        let existingCustomer = DB.getCustomers().find(c => 
            c.erp_id === erpCustomer.id || c.email === erpCustomer.email
        );
        
        const customerData = {
            full_name: erpCustomer.name,
            email: erpCustomer.email,
            phone: erpCustomer.phone || '',
            address: erpCustomer.address || '',
            erp_id: erpCustomer.id,
            erp_type: connection.type,
            last_sync: new Date().toISOString()
        };
        
        if (existingCustomer) {
            DB.updateCustomer(existingCustomer.id, customerData);
            return { updated: true };
        } else {
            DB.createCustomer(customerData);
            return { added: true };
        }
    }
    
    // ========== ЭКСПОРТ ЗАКАЗА В ERP ==========
    
    async exportOrderToERP(connectionId, orderId) {
        const connection = this.connections.find(c => c.id === connectionId);
        if (!connection) throw new Error('Connection not found');
        
        const order = DB.getOrderWithItems(orderId);
        if (!order) throw new Error('Order not found');
        
        this.logSync(connectionId, 'info', `📦 Экспорт заказа ${orderId}`);
        
        const erpOrderData = this.formatOrderForERP(order, connection.type);
        
        let url;
        let method = 'POST';
        
        switch (connection.type) {
            case '1c':
                url = `${connection.api_url}/Document/СчетНаОплату`;
                break;
            case 'sap':
                url = `${connection.api_url}/SalesOrderSet`;
                break;
            default:
                url = `${connection.api_url}/orders`;
        }
        
        try {
            const response = await fetch(url, {
                method: method,
                headers: this.getAuthHeaders(connection),
                body: JSON.stringify(erpOrderData),
                signal: AbortSignal.timeout(connection.timeout)
            });
            
            if (!response.ok) {
                throw new Error(`ERP returned ${response.status}: ${response.statusText}`);
            }
            
            const result = await response.json();
            const erpOrderId = result.id || result.OrderID || result['Ref_Key'];
            
            // Обновляем заказ с ERP ID
            DB.updateOrder(orderId, {
                erp_id: erpOrderId,
                erp_exported: true,
                erp_export_date: new Date().toISOString(),
                erp_connection_id: connectionId
            });
            
            this.logSync(connectionId, 'success', `✅ Заказ ${orderId} экспортирован в ERP, ID: ${erpOrderId}`);
            
            return { success: true, erp_order_id: erpOrderId };
            
        } catch (error) {
            this.logSync(connectionId, 'error', `❌ Ошибка экспорта заказа: ${error.message}`);
            throw error;
        }
    }
    
    formatOrderForERP(order, erpType) {
        const baseOrder = {
            external_id: order.id,
            date: order.created_at,
            customer: {
                name: order.customer_name || 'Unknown',
                email: order.customer_email
            },
            items: order.items.map(item => ({
                product_id: item.erp_id || item.product_id,
                name: item.product_name,
                quantity: item.quantity,
                price: item.price,
                amount: item.quantity * item.price
            })),
            total: order.total,
            currency: 'RUB',
            status: this.mapOrderStatusToERP(order.status, erpType)
        };
        
        // Специфичные форматы для разных ERP
        switch (erpType) {
            case '1c':
                return {
                    'Order_No': baseOrder.external_id,
                    'Date': baseOrder.date,
                    'Counterparty': baseOrder.customer.name,
                    'Sum': baseOrder.total,
                    'Products': baseOrder.items.map(i => ({
                        'Product': i.name,
                        'Quantity': i.quantity,
                        'Price': i.price
                    }))
                };
            default:
                return baseOrder;
        }
    }
    
    mapOrderStatusToERP(status, erpType) {
        const mapping = {
            '1c': {
                pending: 'Проведен',
                processing: 'В обработке',
                completed: 'Завершен',
                cancelled: 'Отменен'
            },
            'sap': {
                pending: 'A',
                processing: 'B',
                completed: 'C',
                cancelled: 'X'
            }
        };
        
        return mapping[erpType]?.[status] || status;
    }
    
    // ========== ВЕБХУКИ ==========
    
    registerWebhook(connectionId, event, url, secret = null) {
        const webhook = {
            id: 'webhook-' + Date.now() + '-' + Math.random().toString(36).substr(2, 8),
            connection_id: connectionId,
            event: event,
            url: url,
            secret: secret,
            is_active: true,
            created_at: new Date().toISOString()
        };
        
        this.webhooks.push(webhook);
        this.saveData();
        
        return webhook;
    }
    
    async triggerWebhook(event, data) {
        const relevantWebhooks = this.webhooks.filter(w => 
            w.is_active && w.event === event
        );
        
        const results = [];
        
        for (const webhook of relevantWebhooks) {
            try {
                const response = await fetch(webhook.url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(webhook.secret ? { 'X-Webhook-Secret': webhook.secret } : {})
                    },
                    body: JSON.stringify({
                        event: event,
                        timestamp: new Date().toISOString(),
                        data: data
                    })
                });
                
                results.push({
                    webhook_id: webhook.id,
                    success: response.ok,
                    status: response.status
                });
                
            } catch (error) {
                results.push({
                    webhook_id: webhook.id,
                    success: false,
                    error: error.message
                });
            }
        }
        
        return results;
    }
    
    // ========== АВТОМАТИЧЕСКАЯ СИНХРОНИЗАЦИЯ ==========
    
    startAutoSync(connectionId) {
        const connection = this.connections.find(c => c.id === connectionId);
        if (!connection) return;
        
        if (this.syncIntervals[connectionId]) {
            clearInterval(this.syncIntervals[connectionId]);
        }
        
        const intervalMs = connection.sync_interval * 60 * 1000;
        
        this.syncIntervals[connectionId] = setInterval(() => {
            if (connection.is_active) {
                this.fullSync(connectionId);
            }
        }, intervalMs);
        
        this.logSync(connectionId, 'info', `🔄 Автосинхронизация запущена (интервал: ${connection.sync_interval} мин)`);
    }
    
    stopAutoSync(connectionId) {
        if (this.syncIntervals[connectionId]) {
            clearInterval(this.syncIntervals[connectionId]);
            delete this.syncIntervals[connectionId];
            this.logSync(connectionId, 'info', '⏹️ Автосинхронизация остановлена');
        }
    }
    
    async fullSync(connectionId) {
        const connection = this.connections.find(c => c.id === connectionId);
        if (!connection) return { success: false, error: 'Connection not found' };
        
        this.logSync(connectionId, 'info', '🚀 Начало полной синхронизации');
        
        const results = {
            products: null,
            customers: null,
            orders: null
        };
        
        try {
            // Синхронизация товаров
            if (connection.sync_settings.products) {
                results.products = await this.syncProducts(connectionId);
            }
            
            // Синхронизация клиентов
            if (connection.sync_settings.customers) {
                results.customers = await this.syncCustomers(connectionId);
            }
            
            connection.last_sync = new Date().toISOString();
            this.saveData();
            
            this.logSync(connectionId, 'success', '✅ Полная синхронизация завершена');
            
            return { success: true, results };
            
        } catch (error) {
            this.logSync(connectionId, 'error', `❌ Ошибка полной синхронизации: ${error.message}`);
            return { success: false, error: error.message };
        }
    }
    
    // ========== ЛОГИРОВАНИЕ ==========
    
    logSync(connectionId, level, message) {
        const log = {
            id: 'sync-log-' + Date.now() + '-' + Math.random().toString(36).substr(2, 8),
            connection_id: connectionId,
            level: level,
            message: message,
            timestamp: new Date().toISOString()
        };
        
        this.syncLogs.unshift(log);
        
        // Ограничиваем размер логов
        if (this.syncLogs.length > 5000) {
            this.syncLogs = this.syncLogs.slice(0, 5000);
        }
        
        this.saveData();
        
        console.log(`[ERP ${level.toUpperCase()}]`, message);
        
        // Уведомления об ошибках
        if (level === 'error' && typeof NotificationSystemInstance !== 'undefined') {
            NotificationSystemInstance.create({
                type: 'erp.sync.error',
                title: `Ошибка синхронизации ERP`,
                message: message.substring(0, 200),
                recipients: ['admin'],
                data: { connection_id: connectionId }
            });
        }
    }
    
    getSyncLogs(connectionId = null, limit = 100, level = null) {
        let logs = this.syncLogs;
        
        if (connectionId) {
            logs = logs.filter(l => l.connection_id === connectionId);
        }
        
        if (level) {
            logs = logs.filter(l => l.level === level);
        }
        
        return logs.slice(0, limit);
    }
    
    getQueueStats() {
        return {
            pending: this.syncQueue.filter(q => q.status === 'pending').length,
            processing: this.syncQueue.filter(q => q.status === 'processing').length,
            completed: this.syncQueue.filter(q => q.status === 'completed').length,
            failed: this.syncQueue.filter(q => q.status === 'failed').length,
            by_type: this.syncQueue.reduce((acc, q) => {
                acc[q.type] = (acc[q.type] || 0) + 1;
                return acc;
            }, {})
        };
    }
    
    getConnectionsStats() {
        return this.connections.map(conn => {
            const recentLogs = this.getSyncLogs(conn.id, 1);
            const queueItems = this.syncQueue.filter(q => q.connection_id === conn.id);
            
            return {
                id: conn.id,
                name: conn.name,
                type: conn.type,
                is_active: conn.is_active,
                last_sync: conn.last_sync,
                last_test_success: conn.last_test_success,
                sync_count: this.syncLogs.filter(l => l.connection_id === conn.id).length,
                pending_queue: queueItems.filter(q => q.status === 'pending').length,
                failed_queue: queueItems.filter(q => q.status === 'failed').length,
                last_log: recentLogs[0]
            };
        });
    }
    
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// Глобальный экземпляр
const AdvancedERPIntegrationInstance = new AdvancedERPIntegration();
console.log('✅ ERP Advanced module loaded');