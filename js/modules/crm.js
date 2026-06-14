// crm.js - Расширенное управление клиентами
console.log('crm.js загружен');

class CRMManager {
    constructor() {
        this.customers = [];
        this.interactions = [];
        this.segments = [];
        this.loadData();
    }
    
    loadData() {
        const db = DB;
        this.customers = db.data.customers || [];
        this.interactions = db.data.crm_interactions || [];
        this.segments = db.data.customer_segments || [];
    }
    
    saveData() {
        DB.data.customers = this.customers;
        DB.data.crm_interactions = this.interactions;
        DB.data.customer_segments = this.segments;
        DB.saveData();
    }
    
    // Сегменты клиентов
    getSegments() {
        return this.segments;
    }
    
    createSegment(segment) {
        segment.id = 'seg-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5);
        segment.created_at = new Date().toISOString();
        segment.customer_count = 0;
        
        this.segments.push(segment);
        this.saveData();
        
        SecurityAudit.log('segment.create', { segment_id: segment.id, name: segment.name });
        
        return segment;
    }
    
    updateSegment(id, updates) {
        const index = this.segments.findIndex(s => s.id === id);
        if (index !== -1) {
            this.segments[index] = { ...this.segments[index], ...updates };
            this.saveData();
            return this.segments[index];
        }
        return null;
    }
    
    deleteSegment(id) {
        this.segments = this.segments.filter(s => s.id !== id);
        this.saveData();
        return true;
    }
    
    // Автоматическое распределение по сегментам
    assignToSegments(customerId) {
        const customer = this.getCustomer(customerId);
        if (!customer) return;
        
        const now = new Date();
        const customerDate = new Date(customer.created_at);
        const daysSinceCreation = Math.floor((now - customerDate) / (1000 * 60 * 60 * 24));
        
        // Получаем заказы клиента
        const orders = DB.getOrders().filter(o => o.customer_id === customerId);
        const totalOrders = orders.length;
        const totalSpent = orders.reduce((sum, o) => {
            const orderWithItems = DB.getOrderWithItems(o.id);
            return sum + (orderWithItems?.total || 0);
        }, 0);
        
        // Определяем сегменты
        const customerSegments = [];
        
        // VIP (большие покупки)
        if (totalSpent > 100000) {
            customerSegments.push('vip');
        }
        
        // Новые клиенты
        if (daysSinceCreation < 30) {
            customerSegments.push('new');
        }
        
        // Постоянные клиенты
        if (totalOrders >= 3) {
            customerSegments.push('regular');
        }
        
        // Неактивные
        const lastOrder = orders.sort((a, b) => 
            new Date(b.created_at) - new Date(a.created_at)
        )[0];
        
        if (lastOrder) {
            const daysSinceLastOrder = Math.floor((now - new Date(lastOrder.created_at)) / (1000 * 60 * 60 * 24));
            if (daysSinceLastOrder > 90) {
                customerSegments.push('inactive');
            }
        }
        
        // Сохраняем сегменты
        customer.segments = customerSegments;
        this.saveData();
        
        return customerSegments;
    }
    
    // История взаимодействий
    addInteraction(customerId, type, data) {
        const interaction = {
            id: 'int-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            customer_id: customerId,
            type: type,
            data: data,
            created_at: new Date().toISOString(),
            user_id: Utils.getItem('currentUser')?.id
        };
        
        this.interactions.push(interaction);
        this.saveData();
        
        // Обновляем последний контакт у клиента
        const customer = this.getCustomer(customerId);
        if (customer) {
            customer.last_contact = new Date().toISOString();
            this.saveData();
        }
        
        return interaction;
    }
    
    getCustomerInteractions(customerId) {
        return this.interactions
            .filter(i => i.customer_id === customerId)
            .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }
    
    // Получение клиента с расширенной информацией
    getCustomer(id) {
        return this.customers.find(c => c.id === id);
    }
    
    getCustomerWithDetails(id) {
        const customer = this.getCustomer(id);
        if (!customer) return null;
        
        const orders = DB.getOrders().filter(o => o.customer_id === id);
        const orderDetails = orders.map(o => DB.getOrderWithItems(o.id));
        
        const totalOrders = orders.length;
        const totalSpent = orderDetails.reduce((sum, o) => sum + (o?.total || 0), 0);
        const averageOrder = totalOrders > 0 ? totalSpent / totalOrders : 0;
        
        const interactions = this.getCustomerInteractions(id);
        
        return {
            ...customer,
            orders: orderDetails,
            statistics: {
                total_orders: totalOrders,
                total_spent: totalSpent,
                average_order: averageOrder,
                first_order: orders.sort((a, b) => 
                    new Date(a.created_at) - new Date(b.created_at)
                )[0]?.created_at,
                last_order: orders.sort((a, b) => 
                    new Date(b.created_at) - new Date(a.created_at)
                )[0]?.created_at
            },
            interactions: interactions,
            segments: customer.segments || []
        };
    }
    
    // Поиск клиентов с фильтрацией
    searchCustomers(filters = {}) {
        let results = [...this.customers];
        
        if (filters.search) {
            const search = filters.search.toLowerCase();
            results = results.filter(c => 
                c.full_name?.toLowerCase().includes(search) ||
                c.email?.toLowerCase().includes(search) ||
                c.phone?.includes(search)
            );
        }
        
        if (filters.segment) {
            results = results.filter(c => c.segments?.includes(filters.segment));
        }
        
        if (filters.date_from) {
            const from = new Date(filters.date_from);
            results = results.filter(c => new Date(c.created_at) >= from);
        }
        
        if (filters.date_to) {
            const to = new Date(filters.date_to);
            results = results.filter(c => new Date(c.created_at) <= to);
        }
        
        if (filters.has_orders !== undefined) {
            results = results.filter(c => {
                const orders = DB.getOrders().filter(o => o.customer_id === c.id);
                return filters.has_orders ? orders.length > 0 : orders.length === 0;
            });
        }
        
        // Добавляем статистику к каждому результату
        results = results.map(c => this.getCustomerWithDetails(c.id));
        
        return results;
    }
    
    // Массовые операции
    async sendBulkEmail(segmentId, subject, message) {
        const segment = this.segments.find(s => s.id === segmentId);
        if (!segment) return;
        
        const customers = this.customers.filter(c => 
            segment.conditions ? this.evaluateConditions(c, segment.conditions) : true
        );
        
        // Создаем задачу для отправки
        const task = {
            id: 'task-' + Date.now(),
            type: 'bulk_email',
            segment_id: segmentId,
            recipient_count: customers.length,
            subject: subject,
            message: message,
            status: 'pending',
            created_at: new Date().toISOString(),
            user_id: Utils.getItem('currentUser')?.id
        };
        
        // Здесь должна быть реальная отправка через API
        console.log(`Отправка email ${customers.length} клиентам сегмента ${segment.name}`);
        
        SecurityAudit.log('bulk_email.sent', {
            segment_id: segmentId,
            segment_name: segment.name,
            recipients: customers.length
        });
        
        return task;
    }
    
    evaluateConditions(customer, conditions) {
        // Простая реализация - можно расширить
        for (const [key, value] of Object.entries(conditions)) {
            if (customer[key] !== value) return false;
        }
        return true;
    }
    
    // Аналитика по клиентам
    getAnalytics() {
        const now = new Date();
        const monthAgo = new Date(now.setMonth(now.getMonth() - 1));
        
        const newCustomers = this.customers.filter(c => 
            new Date(c.created_at) >= monthAgo
        ).length;
        
        const customersWithOrders = this.customers.filter(c => {
            const orders = DB.getOrders().filter(o => o.customer_id === c.id);
            return orders.length > 0;
        }).length;
        
        const segments = {};
        this.customers.forEach(c => {
            (c.segments || []).forEach(seg => {
                segments[seg] = (segments[seg] || 0) + 1;
            });
        });
        
        return {
            total_customers: this.customers.length,
            new_customers_last_month: newCustomers,
            active_customers: customersWithOrders,
            conversion_rate: this.customers.length > 0 ? 
                (customersWithOrders / this.customers.length * 100).toFixed(1) : 0,
            segments: segments
        };
    }
}

// Глобальный экземпляр
const CRMManagerInstance = new CRMManager();
// Добавьте в конец файла crm.js

// Добавление сегмента
function showAddSegmentModal() {
    const modalHtml = `
        <div id="segmentModal" class="modal" style="display: block; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; background-color: rgba(0,0,0,0.5);">
            <div class="modal-content" style="background-color: white; margin: 10% auto; padding: 20px; border-radius: 10px; width: 400px;">
                <span onclick="closeSegmentModal()" style="float: right; cursor: pointer;">&times;</span>
                <h3>👥 Новый сегмент клиентов</h3>
                <form id="segmentForm">
                    <div class="form-group">
                        <label>Название сегмента:</label>
                        <input type="text" id="segName" class="form-control" required>
                    </div>
                    <div class="form-group">
                        <label>Код:</label>
                        <input type="text" id="segCode" class="form-control" required>
                    </div>
                    <div class="form-group">
                        <label>Описание:</label>
                        <textarea id="segDesc" class="form-control" rows="3"></textarea>
                    </div>
                    <div class="form-group">
                        <label>Условия (JSON):</label>
                        <textarea id="segConditions" class="form-control" rows="5" placeholder='{"total_spent": 100000}'></textarea>
                    </div>
                    <button type="submit" class="btn btn-primary">Создать</button>
                    <button type="button" class="btn btn-danger" onclick="closeSegmentModal()">Отмена</button>
                </form>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    
    document.getElementById('segmentForm').addEventListener('submit', function(e) {
        e.preventDefault();
        
        const segment = {
            name: document.getElementById('segName').value,
            code: document.getElementById('segCode').value,
            description: document.getElementById('segDesc').value,
            conditions: JSON.parse(document.getElementById('segConditions').value || '{}')
        };
        
        CRMManagerInstance.createSegment(segment);
        closeSegmentModal();
        loadCRMData();
        alert('✅ Сегмент создан!');
    });
}

// Добавление взаимодействия с клиентом
function showAddInteractionModal(customerId) {
    const customer = CRMManagerInstance.getCustomer(customerId);
    
    const modalHtml = `
        <div id="interactionModal" class="modal" style="display: block; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; background-color: rgba(0,0,0,0.5);">
            <div class="modal-content" style="background-color: white; margin: 10% auto; padding: 20px; border-radius: 10px; width: 450px;">
                <span onclick="closeInteractionModal()" style="float: right; cursor: pointer;">&times;</span>
                <h3>📞 Взаимодействие с ${customer?.full_name || 'клиентом'}</h3>
                <form id="interactionForm">
                    <input type="hidden" id="intCustomerId" value="${customerId}">
                    <div class="form-group">
                        <label>Тип взаимодействия:</label>
                        <select id="intType" class="form-control">
                            <option value="call">📞 Звонок</option>
                            <option value="email">📧 Email</option>
                            <option value="meeting">🤝 Встреча</option>
                            <option value="note">📝 Заметка</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Результат:</label>
                        <textarea id="intResult" class="form-control" rows="4" placeholder="Опишите результат..."></textarea>
                    </div>
                    <div class="form-group">
                        <label>Следующий контакт:</label>
                        <input type="datetime-local" id="intNextContact" class="form-control">
                    </div>
                    <button type="submit" class="btn btn-primary">Сохранить</button>
                    <button type="button" class="btn btn-danger" onclick="closeInteractionModal()">Отмена</button>
                </form>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    
    document.getElementById('interactionForm').addEventListener('submit', function(e) {
        e.preventDefault();
        
        const data = {
            type: document.getElementById('intType').value,
            result: document.getElementById('intResult').value,
            next_contact: document.getElementById('intNextContact').value
        };
        
        CRMManagerInstance.addInteraction(customerId, data.type, data);
        closeInteractionModal();
        loadCRMData();
        alert('✅ Взаимодействие сохранено!');
    });
}

function closeSegmentModal() {
    const modal = document.getElementById('segmentModal');
    if (modal) modal.remove();
}

function closeInteractionModal() {
    const modal = document.getElementById('interactionModal');
    if (modal) modal.remove();
}