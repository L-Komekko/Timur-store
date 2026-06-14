// documents.js - Документооборот
console.log('documents.js загружен');

class DocumentManager {
    constructor() {
        this.documents = [];
        this.templates = [];
        this.loadData();
    }
    
    loadData() {
        const db = DB;
        this.documents = db.data.documents || [];
        this.templates = db.data.document_templates || [];
    }
    
    saveData() {
        DB.data.documents = this.documents;
        DB.data.document_templates = this.templates;
        DB.saveData();
    }
    
    // Генерация счета
    generateInvoice(orderId) {
        const order = DB.getOrderWithItems(orderId);
        if (!order) return null;
        
        const customer = DB.getCustomers().find(c => c.id === order.customer_id);
        
        const document = {
            id: 'doc-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            type: 'invoice',
            number: this.generateDocumentNumber('INV'),
            order_id: orderId,
            customer_id: order.customer_id,
            customer_name: customer?.full_name || 'Неизвестно',
            items: order.items.map(item => ({
                name: item.product_name,
                quantity: item.quantity,
                price: item.price,
                total: item.quantity * item.price
            })),
            subtotal: order.total,
            tax: order.total * 0.2, // НДС 20%
            total: order.total * 1.2,
            status: 'draft',
            created_at: new Date().toISOString(),
            created_by: Utils.getItem('currentUser')?.id
        };
        
        this.documents.push(document);
        this.saveData();
        
        SecurityAudit.log('document.created', {
            document_id: document.id,
            type: 'invoice',
            order_id: orderId
        });
        
        return document;
    }
    
    // Генерация товарной накладной
    generateWaybill(orderId) {
        const order = DB.getOrderWithItems(orderId);
        if (!order) return null;
        
        const customer = DB.getCustomers().find(c => c.id === order.customer_id);
        const supplier = DB.getSuppliers()[0]; // Для демо
        
        const document = {
            id: 'doc-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            type: 'waybill',
            number: this.generateDocumentNumber('WB'),
            order_id: orderId,
            supplier: supplier?.name || 'ООО "ТимурСтор"',
            customer: customer?.full_name || 'Неизвестно',
            items: order.items.map(item => ({
                name: item.product_name,
                quantity: item.quantity,
                price: item.price,
                total: item.quantity * item.price
            })),
            total: order.total,
            status: 'draft',
            created_at: new Date().toISOString(),
            created_by: Utils.getItem('currentUser')?.id
        };
        
        this.documents.push(document);
        this.saveData();
        
        return document;
    }
    
    // Генерация договора
    generateContract(customerId, type = 'supply') {
        const customer = DB.getCustomers().find(c => c.id === customerId);
        if (!customer) return null;
        
        const document = {
            id: 'doc-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            type: 'contract',
            number: this.generateDocumentNumber('CTR'),
            customer_id: customerId,
            customer_name: customer.full_name,
            contract_type: type,
            start_date: new Date().toISOString(),
            end_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
            terms: {
                payment_delay: 14,
                delivery_days: 3,
                warranty_months: 12
            },
            status: 'draft',
            created_at: new Date().toISOString(),
            created_by: Utils.getItem('currentUser')?.id
        };
        
        this.documents.push(document);
        this.saveData();
        
        return document;
    }
    
    // Генерация уникального номера документа
    generateDocumentNumber(prefix) {
        const year = new Date().getFullYear();
        const month = String(new Date().getMonth() + 1).padStart(2, '0');
        const sequence = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
        return `${prefix}-${year}${month}-${sequence}`;
    }
    
    // Подписание документа
    signDocument(documentId, signature = null) {
        const document = this.documents.find(d => d.id === documentId);
        if (!document) return null;
        
        document.status = 'signed';
        document.signed_at = new Date().toISOString();
        document.signed_by = Utils.getItem('currentUser')?.id;
        
        if (signature) {
            document.signature = signature;
        }
        
        this.saveData();
        
        SecurityAudit.log('document.signed', {
            document_id: documentId,
            document_number: document.number
        });
        
        return document;
    }
    
    // Отмена документа
    cancelDocument(documentId, reason) {
        const document = this.documents.find(d => d.id === documentId);
        if (!document) return null;
        
        document.status = 'cancelled';
        document.cancelled_at = new Date().toISOString();
        document.cancellation_reason = reason;
        document.cancelled_by = Utils.getItem('currentUser')?.id;
        
        this.saveData();
        
        return document;
    }
    
    // Получение документов с фильтрацией
    getDocuments(filters = {}) {
        let results = [...this.documents];
        
        if (filters.type) {
            results = results.filter(d => d.type === filters.type);
        }
        
        if (filters.customer_id) {
            results = results.filter(d => d.customer_id === filters.customer_id);
        }
        
        if (filters.order_id) {
            results = results.filter(d => d.order_id === filters.order_id);
        }
        
        if (filters.status) {
            results = results.filter(d => d.status === filters.status);
        }
        
        if (filters.date_from) {
            const from = new Date(filters.date_from);
            results = results.filter(d => new Date(d.created_at) >= from);
        }
        
        if (filters.date_to) {
            const to = new Date(filters.date_to);
            results = results.filter(d => new Date(d.created_at) <= to);
        }
        
        return results.sort((a, b) => 
            new Date(b.created_at) - new Date(a.created_at)
        );
    }
    
    // Экспорт в PDF (заглушка)
    exportToPDF(documentId) {
        const document = this.documents.find(d => d.id === documentId);
        if (!document) return null;
        
        console.log('Экспорт документа в PDF:', document.number);
        
        // Здесь должна быть реальная генерация PDF
        return {
            url: `/api/documents/${documentId}/pdf`,
            document: document
        };
    }
    
    // Экспорт в Excel
    exportToExcel(documents) {
        console.log('Экспорт документов в Excel:', documents.length);
        
        // Здесь должна быть генерация Excel
        return {
            url: '/api/documents/export/excel',
            count: documents.length
        };
    }
    
    // Получение статистики
    getStats() {
        return {
            total: this.documents.length,
            by_type: this.documents.reduce((acc, d) => {
                acc[d.type] = (acc[d.type] || 0) + 1;
                return acc;
            }, {}),
            by_status: this.documents.reduce((acc, d) => {
                acc[d.status] = (acc[d.status] || 0) + 1;
                return acc;
            }, {})
        };
    }
}

// Глобальный экземпляр
const DocumentManagerInstance = new DocumentManager();
// Добавьте в конец файла documents.js

// Выбор заказа для генерации документа
function selectOrderForDocument(type) {
    const orders = DB.getOrders().filter(o => o.status === 'completed');
    
    let ordersHtml = '';
    orders.forEach(order => {
        const orderWithItems = DB.getOrderWithItems(order.id);
        ordersHtml += `
            <div onclick="generateDocument('${type}', '${order.id}')" 
                 style="cursor: pointer; padding: 10px; margin: 5px; border: 1px solid #ddd; border-radius: 5px;">
                <strong>Заказ #${order.id}</strong><br>
                Дата: ${new Date(order.created_at).toLocaleDateString()}<br>
                Сумма: ${Utils.formatPrice(orderWithItems?.total || 0)}
            </div>
        `;
    });
    
    const modalHtml = `
        <div id="selectOrderModal" class="modal" style="display: block; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; background-color: rgba(0,0,0,0.5);">
            <div class="modal-content" style="background-color: white; margin: 5% auto; padding: 20px; border-radius: 10px; width: 500px;">
                <span onclick="closeSelectOrderModal()" style="float: right; cursor: pointer;">&times;</span>
                <h3>Выберите заказ</h3>
                <div style="max-height: 400px; overflow-y: auto;">
                    ${ordersHtml}
                </div>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function generateDocument(type, orderId) {
    let document;
    
    switch(type) {
        case 'invoice':
            document = DocumentManagerInstance.generateInvoice(orderId);
            break;
        case 'waybill':
            document = DocumentManagerInstance.generateWaybill(orderId);
            break;
    }
    
    closeSelectOrderModal();
    loadDocumentsData();
    
    // Показываем документ
    showDocument(document);
}

function showDocument(doc) {
    let content = '';
    
    if (doc.type === 'invoice') {
        content = `
            <h2>СЧЕТ №${doc.number}</h2>
            <p>Дата: ${new Date(doc.created_at).toLocaleDateString()}</p>
            <p>Плательщик: ${doc.customer_name}</p>
            <table style="width: 100%; border-collapse: collapse;">
                <tr style="background: #f0f0f0;">
                    <th style="padding: 8px; border: 1px solid #ddd;">Товар</th>
                    <th style="padding: 8px; border: 1px solid #ddd;">Кол-во</th>
                    <th style="padding: 8px; border: 1px solid #ddd;">Цена</th>
                    <th style="padding: 8px; border: 1px solid #ddd;">Сумма</th>
                </tr>
                ${doc.items.map(item => `
                    <tr>
                        <td style="padding: 8px; border: 1px solid #ddd;">${item.name}</td>
                        <td style="padding: 8px; border: 1px solid #ddd;">${item.quantity}</td>
                        <td style="padding: 8px; border: 1px solid #ddd;">${Utils.formatPrice(item.price)}</td>
                        <td style="padding: 8px; border: 1px solid #ddd;">${Utils.formatPrice(item.total)}</td>
                    </tr>
                `).join('')}
            </table>
            <h3 style="text-align: right;">Итого: ${Utils.formatPrice(doc.subtotal)}</h3>
            <h3 style="text-align: right;">НДС 20%: ${Utils.formatPrice(doc.tax)}</h3>
            <h2 style="text-align: right;">Всего к оплате: ${Utils.formatPrice(doc.total)}</h2>
        `;
    }
    
    const modalHtml = `
        <div id="docModal" class="modal" style="display: block; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; background-color: rgba(0,0,0,0.5);">
            <div class="modal-content" style="background-color: white; margin: 5% auto; padding: 20px; border-radius: 10px; width: 800px; max-width: 95%;">
                <span onclick="closeDocModal()" style="float: right; cursor: pointer;">&times;</span>
                <div id="documentContent">
                    ${content}
                </div>
                <div style="margin-top: 20px; text-align: center;">
                    <button class="btn btn-success" onclick="signDocument('${doc.id}')">✍️ Подписать</button>
                    <button class="btn btn-primary" onclick="downloadPDF('${doc.id}')">📥 Скачать PDF</button>
                    <button class="btn btn-danger" onclick="closeDocModal()">Закрыть</button>
                </div>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function signDocument(docId) {
    if (confirm('Подтвердить подписание документа?')) {
        DocumentManagerInstance.signDocument(docId);
        closeDocModal();
        loadDocumentsData();
        alert('✅ Документ подписан');
    }
}

function downloadPDF(docId) {
    const doc = DocumentManagerInstance.documents.find(d => d.id === docId);
    alert(`📥 Скачивание документа ${doc?.number}`);
}

function closeSelectOrderModal() {
    const modal = document.getElementById('selectOrderModal');
    if (modal) modal.remove();
}

function closeDocModal() {
    const modal = document.getElementById('docModal');
    if (modal) modal.remove();
}