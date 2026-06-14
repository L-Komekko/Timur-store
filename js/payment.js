// payment.js - Система платежей и чеков
console.log('payment.js загружен');

// Класс для работы с платежами
class PaymentSystem {
    constructor() {
        this.payments = [];
        this.receipts = [];
        this.loadData();
    }

    loadData() {
        const db = DB;
        if (!db.data.payments) db.data.payments = [];
        if (!db.data.receipts) db.data.receipts = [];
        if (!db.data.payment_methods) db.data.payment_methods = [];
        
        this.payments = db.data.payments;
        this.receipts = db.data.receipts;
        this.initPaymentMethods();
    }

    saveData() {
        DB.data.payments = this.payments;
        DB.data.receipts = this.receipts;
        DB.saveData();
    }

    // Инициализация способов оплаты
    initPaymentMethods() {
        if (DB.data.payment_methods.length === 0) {
            DB.data.payment_methods = [
                {
                    id: 'card',
                    name: 'Банковская карта',
                    icon: 'fa-credit-card',
                    description: 'Visa, MasterCard, МИР',
                    is_active: true
                },
                {
                    id: 'sbp',
                    name: 'СБП',
                    icon: 'fa-mobile-alt',
                    description: 'Система быстрых платежей',
                    is_active: true
                },
                {
                    id: 'yookassa',
                    name: 'ЮKassa',
                    icon: 'fa-building-columns',
                    description: 'Прием платежей онлайн',
                    is_active: true
                },
                {
                    id: 'cash',
                    name: 'Наличные',
                    icon: 'fa-money-bill',
                    description: 'Оплата при получении',
                    is_active: true
                }
            ];
            DB.saveData();
        }
    }

    // Создание платежа для заказа
    createPayment(orderId, method, amount = null) {
        const order = DB.getOrderWithItems(orderId);
        if (!order) {
            throw new Error('Заказ не найден');
        }

        const paymentAmount = amount || order.total;
        const currentUser = Utils.getItem('currentUser');

        const payment = {
            id: 'pay_' + Date.now() + '_' + Math.random().toString(36).substr(2, 8),
            order_id: orderId,
            user_id: currentUser.id,
            user_email: currentUser.email,
            amount: paymentAmount,
            method: method,
            status: 'pending',
            created_at: new Date().toISOString(),
            expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 24 часа
            payment_url: this.generatePaymentUrl(paymentAmount, orderId),
            qr_code: this.generateQRCode(paymentAmount, orderId)
        };

        this.payments.push(payment);
        this.saveData();

        // Создаем чек в статусе "ожидает оплаты"
        this.createReceipt(order, payment, 'pending');

        SecurityAudit.log('payment.created', {
            payment_id: payment.id,
            order_id: orderId,
            amount: paymentAmount,
            method: method
        });

        return payment;
    }

    // Генерация URL для оплаты (имитация)
    generatePaymentUrl(amount, orderId) {
        // В реальном проекте здесь был бы вызов API платежной системы
        return `https://pay.timurstore.ru/pay?order=${orderId}&amount=${amount}`;
    }

    // Генерация QR-кода для оплаты
    generateQRCode(amount, orderId) {
        const paymentData = {
            order_id: orderId,
            amount: amount,
            recipient: "ООО 'ТимурСтор'",
            inn: "1234567890",
            purpose: `Оплата заказа №${orderId}`
        };
        
        // Используем Google Charts API для генерации QR
        return `https://chart.googleapis.com/chart?chs=200x200&cht=qr&chl=${encodeURIComponent(JSON.stringify(paymentData))}`;
    }

    // Подтверждение оплаты
    confirmPayment(paymentId, transactionId = null) {
        const payment = this.payments.find(p => p.id === paymentId);
        if (!payment) {
            throw new Error('Платеж не найден');
        }

        if (payment.status === 'completed') {
            throw new Error('Платеж уже подтвержден');
        }

        payment.status = 'completed';
        payment.paid_at = new Date().toISOString();
        payment.transaction_id = transactionId || 'txn_' + Date.now();

        // Обновляем статус заказа
        DB.updateOrder(payment.order_id, { 
            status: 'processing',
            payment_id: payment.id,
            paid_at: payment.paid_at
        });

        this.saveData();

        // Обновляем чек
        this.updateReceiptStatus(payment.order_id, 'completed');

        SecurityAudit.log('payment.confirmed', {
            payment_id: paymentId,
            transaction_id: payment.transaction_id
        });

        // Отправляем уведомление
        NotificationSystemInstance?.create({
            type: 'payment.success',
            title: 'Оплата получена',
            message: `Заказ №${payment.order_id} оплачен на сумму ${Utils.formatPrice(payment.amount)}`,
            recipients: ['user', 'admin'],
            data: { payment_id: paymentId, order_id: payment.order_id }
        });

        return payment;
    }

    // Отмена платежа
    cancelPayment(paymentId, reason = '') {
        const payment = this.payments.find(p => p.id === paymentId);
        if (!payment) {
            throw new Error('Платеж не найден');
        }

        if (payment.status !== 'pending') {
            throw new Error('Невозможно отменить завершенный платеж');
        }

        payment.status = 'cancelled';
        payment.cancelled_at = new Date().toISOString();
        payment.cancel_reason = reason;

        this.saveData();

        SecurityAudit.log('payment.cancelled', {
            payment_id: paymentId,
            reason: reason
        });

        return payment;
    }

    // Создание чека (ФФД 1.2)
    createReceipt(order, payment, status = 'pending') {
        const currentUser = Utils.getItem('currentUser');
        
        const receipt = {
            id: 'rcpt_' + Date.now() + '_' + Math.random().toString(36).substr(2, 8),
            order_id: order.id,
            payment_id: payment.id,
            user_id: currentUser.id,
            user_email: currentUser.email,
            receipt_number: this.generateReceiptNumber(),
            fiscal_number: this.generateFiscalNumber(),
            fiscal_attribute: this.generateFiscalAttribute(),
            created_at: new Date().toISOString(),
            payment_date: payment.paid_at || null,
            status: status,
            items: order.items.map(item => ({
                name: item.product_name,
                quantity: item.quantity,
                price: item.price,
                amount: item.quantity * item.price,
                vat: 20, // НДС 20%
                vat_amount: (item.quantity * item.price) * 0.2
            })),
            totals: {
                subtotal: order.total,
                vat_total: order.total * 0.2,
                total: order.total * 1.2
            },
            seller: {
                name: "ООО 'ТимурСтор'",
                inn: "1234567890",
                kpp: "123456789",
                address: "г. Москва, ул. Тверская, д. 1",
                phone: "+7 (495) 123-45-67"
            },
            payment_method: payment.method,
            payment_amount: payment.amount
        };

        this.receipts.push(receipt);
        this.saveData();

        SecurityAudit.log('receipt.created', {
            receipt_id: receipt.id,
            order_id: order.id,
            receipt_number: receipt.receipt_number
        });

        return receipt;
    }

    // Обновление статуса чека
    updateReceiptStatus(orderId, status) {
        const receipt = this.receipts.find(r => r.order_id === orderId);
        if (receipt) {
            receipt.status = status;
            if (status === 'completed') {
                receipt.payment_date = new Date().toISOString();
            }
            this.saveData();
        }
    }

    // Генерация номера чека
    generateReceiptNumber() {
        const date = new Date();
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const sequence = String(this.receipts.length + 1).padStart(6, '0');
        return `${year}${month}${day}-${sequence}`;
    }

    // Генерация фискального номера
    generateFiscalNumber() {
        return 'ФД-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6).toUpperCase();
    }

    // Генерация фискального признака
    generateFiscalAttribute() {
        return Math.floor(Math.random() * 1000000000000000).toString();
    }

    // Получение чека по заказу
    getReceiptByOrder(orderId) {
        return this.receipts.find(r => r.order_id === orderId);
    }

    // Получение чека по ID
    getReceiptById(receiptId) {
        return this.receipts.find(r => r.id === receiptId);
    }

    // Получение всех платежей пользователя
    getUserPayments(userId = null) {
        const currentUser = userId ? { id: userId } : Utils.getItem('currentUser');
        if (!currentUser) return [];
        
        return this.payments
            .filter(p => p.user_id === currentUser.id)
            .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    // Получение статистики платежей пользователя
    getUserPaymentStats(userId = null) {
        const payments = this.getUserPayments(userId);
        
        const completed = payments.filter(p => p.status === 'completed');
        const pending = payments.filter(p => p.status === 'pending');
        const cancelled = payments.filter(p => p.status === 'cancelled');
        
        const totalSpent = completed.reduce((sum, p) => sum + p.amount, 0);
        
        return {
            total_payments: payments.length,
            completed_count: completed.length,
            pending_count: pending.length,
            cancelled_count: cancelled.length,
            total_spent: totalSpent,
            average_payment: completed.length > 0 ? totalSpent / completed.length : 0
        };
    }

    // Получение HTML для чека
    getReceiptHTML(receipt) {
        if (!receipt) return '<p>Чек не найден</p>';

        return `
            <div class="receipt-preview">
                <div class="receipt-header">
                    <h3>Чек №${receipt.receipt_number}</h3>
                    <p>Фискальный номер: ${receipt.fiscal_number}</p>
                    <p>Фискальный признак: ${receipt.fiscal_attribute}</p>
                    <p>Дата: ${new Date(receipt.created_at).toLocaleString()}</p>
                    ${receipt.payment_date ? `<p>Оплачено: ${new Date(receipt.payment_date).toLocaleString()}</p>` : ''}
                </div>
                
                <div class="receipt-seller">
                    <p><strong>${receipt.seller.name}</strong></p>
                    <p>ИНН: ${receipt.seller.inn} / КПП: ${receipt.seller.kpp}</p>
                    <p>${receipt.seller.address}</p>
                    <p>${receipt.seller.phone}</p>
                </div>
                
                <div style="margin: 1rem 0;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <thead>
                            <tr style="background: #f0f0f0;">
                                <th style="padding: 8px; text-align: left;">Товар</th>
                                <th style="padding: 8px; text-align: center;">Кол-во</th>
                                <th style="padding: 8px; text-align: right;">Цена</th>
                                <th style="padding: 8px; text-align: right;">Сумма</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${receipt.items.map(item => `
                                <tr>
                                    <td style="padding: 8px;">${item.name}</td>
                                    <td style="padding: 8px; text-align: center;">${item.quantity}</td>
                                    <td style="padding: 8px; text-align: right;">${Utils.formatPrice(item.price)}</td>
                                    <td style="padding: 8px; text-align: right;">${Utils.formatPrice(item.amount)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                        <tfoot>
                            <tr>
                                <td colspan="3" style="padding: 8px; text-align: right;"><strong>Подытог:</strong></td>
                                <td style="padding: 8px; text-align: right;">${Utils.formatPrice(receipt.totals.subtotal)}</td>
                            </tr>
                            <tr>
                                <td colspan="3" style="padding: 8px; text-align: right;"><strong>НДС 20%:</strong></td>
                                <td style="padding: 8px; text-align: right;">${Utils.formatPrice(receipt.totals.vat_total)}</td>
                            </tr>
                            <tr style="border-top: 2px solid #ddd;">
                                <td colspan="3" style="padding: 8px; text-align: right;"><strong>ИТОГО:</strong></td>
                                <td style="padding: 8px; text-align: right; font-size: 1.2rem; font-weight: bold;">
                                    ${Utils.formatPrice(receipt.totals.total)}
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
                
                <div style="text-align: center; margin-top: 1rem; padding-top: 1rem; border-top: 1px dashed #ddd;">
                    <p>Способ оплаты: ${this.getPaymentMethodName(receipt.payment_method)}</p>
                    <p>QR-код чека:</p>
                    <div class="qr-code">
                        <img src="${this.generateReceiptQR(receipt)}" alt="QR код чека">
                    </div>
                    <p style="font-size: 0.8rem; color: #666;">Спасибо за покупку!</p>
                </div>
            </div>
        `;
    }

    // Генерация QR-кода чека
    generateReceiptQR(receipt) {
        const receiptData = {
            receipt_number: receipt.receipt_number,
            fiscal_number: receipt.fiscal_number,
            total: receipt.totals.total,
            date: receipt.created_at
        };
        return `https://chart.googleapis.com/chart?chs=150x150&cht=qr&chl=${encodeURIComponent(JSON.stringify(receiptData))}`;
    }

    // Получение названия способа оплаты
    getPaymentMethodName(methodId) {
        const method = DB.data.payment_methods?.find(m => m.id === methodId);
        return method ? method.name : methodId;
    }

    // Получение статуса платежа
    getPaymentStatus(payment) {
        const statuses = {
            'pending': '<span class="status-badge status-pending"><i class="fas fa-clock"></i> Ожидает оплаты</span>',
            'completed': '<span class="status-badge status-paid"><i class="fas fa-check-circle"></i> Оплачено</span>',
            'cancelled': '<span class="status-badge status-failed"><i class="fas fa-times-circle"></i> Отменен</span>'
        };
        return statuses[payment.status] || payment.status;
    }

    // Симуляция оплаты (для тестирования)
    simulatePayment(paymentId) {
        console.log('Симуляция оплаты:', paymentId);
        setTimeout(() => {
            this.confirmPayment(paymentId, 'SIM_' + Date.now());
            if (window.location.pathname.includes('payment.html')) {
                showPaymentSuccess();
            }
        }, 2000);
    }
}

// Глобальный экземпляр
const PaymentSystemInstance = new PaymentSystem();

// ========== ФУНКЦИИ ДЛЯ СТРАНИЦЫ ОПЛАТЫ ==========

let currentPayment = null;
let currentOrder = null;

document.addEventListener('DOMContentLoaded', function() {
    const currentUser = checkAuth();
    if (!currentUser) return;

    document.getElementById('userEmail').textContent = currentUser.email;
    
    document.getElementById('logoutBtn').addEventListener('click', logout);
    
    initPaymentPage();
});

function initPaymentPage() {
    const urlParams = new URLSearchParams(window.location.search);
    const orderId = urlParams.get('order_id');
    
    if (!orderId) {
        showError('Заказ не указан');
        return;
    }
    
    currentOrder = DB.getOrderWithItems(orderId);
    
    if (!currentOrder) {
        showError('Заказ не найден');
        return;
    }
    
    renderPaymentPage();
}

function renderPaymentPage() {
    const app = document.getElementById('paymentApp');
    
    app.innerHTML = `
        <div class="order-summary">
            <h2><i class="fas fa-shopping-cart"></i> Заказ #${currentOrder.id}</h2>
            <div class="order-items">
                ${currentOrder.items.map(item => `
                    <div class="order-item">
                        <span>${item.product_name} × ${item.quantity}</span>
                        <span>${Utils.formatPrice(item.quantity * item.price)}</span>
                    </div>
                `).join('')}
            </div>
            <div class="total-row">
                <span>Итого к оплате:</span>
                <span style="font-size: 1.5rem; color: var(--primary-color);">
                    ${Utils.formatPrice(currentOrder.total)}
                </span>
            </div>
        </div>
        
        <div class="payment-details">
            <h3><i class="fas fa-credit-card"></i> Способ оплаты</h3>
            <div class="payment-methods" id="paymentMethods"></div>
            
            <div id="methodDetails"></div>
            
            <div class="action-buttons">
                <button class="btn btn-primary" id="payButton" disabled>
                    <i class="fas fa-lock"></i> Оплатить
                </button>
                <button class="btn btn-danger" onclick="window.location.href='user.html'">
                    <i class="fas fa-times"></i> Отмена
                </button>
            </div>
        </div>
    `;
    
    renderPaymentMethods();
    
    document.getElementById('payButton').addEventListener('click', startPayment);
}

function renderPaymentMethods() {
    const container = document.getElementById('paymentMethods');
    const methods = DB.data.payment_methods || [];
    
    container.innerHTML = methods.map(method => `
        <div class="payment-method" data-method="${method.id}">
            <i class="fas ${method.icon}"></i>
            <div class="method-name">${method.name}</div>
            <div class="method-desc">${method.description}</div>
        </div>
    `).join('');
    
    // Обработчики выбора метода
    document.querySelectorAll('.payment-method').forEach(el => {
        el.addEventListener('click', () => {
            document.querySelectorAll('.payment-method').forEach(m => m.classList.remove('selected'));
            el.classList.add('selected');
            
            const methodId = el.dataset.method;
            document.getElementById('payButton').disabled = false;
            currentPaymentMethod = methodId;
            
            showMethodDetails(methodId);
        });
    });
}

function showMethodDetails(methodId) {
    const container = document.getElementById('methodDetails');
    const method = DB.data.payment_methods.find(m => m.id === methodId);
    
    if (methodId === 'sbp') {
        container.innerHTML = `
            <div class="bank-details">
                <h4><i class="fas fa-qrcode"></i> Оплата через СБП</h4>
                <p>Отсканируйте QR-код в приложении вашего банка</p>
                <div class="qr-code">
                    <img id="sbpQR" src="" alt="QR-код для оплаты">
                </div>
                <p class="text-muted">Сумма: ${Utils.formatPrice(currentOrder.total)}</p>
            </div>
        `;
        // Генерируем QR для СБП
        const qrData = `bank.sbp.ru?amount=${currentOrder.total}&recipient=TimurStore&order=${currentOrder.id}`;
        document.getElementById('sbpQR').src = `https://chart.googleapis.com/chart?chs=200x200&cht=qr&chl=${encodeURIComponent(qrData)}`;
    } else if (methodId === 'card') {
        container.innerHTML = `
            <div class="bank-details">
                <h4><i class="fas fa-credit-card"></i> Оплата банковской картой</h4>
                <p>Вы будете перенаправлены на защищенную страницу оплаты</p>
                <p class="text-muted">Принимаются карты Visa, MasterCard, МИР</p>
            </div>
        `;
    } else if (methodId === 'cash') {
        container.innerHTML = `
            <div class="bank-details">
                <h4><i class="fas fa-money-bill"></i> Оплата наличными</h4>
                <p>Оплатите заказ при получении</p>
                <p class="text-muted">Курьер примет оплату наличными при доставке</p>
            </div>
        `;
    } else {
        container.innerHTML = `
            <div class="bank-details">
                <h4><i class="fas fa-building-columns"></i> Банковский перевод</h4>
                <p>Реквизиты для оплаты:</p>
                <p>ООО "ТимурСтор"</p>
                <p>ИНН: 1234567890</p>
                <p>КПП: 123456789</p>
                <p>р/с: 40702810123450001234</p>
                <p>БИК: 044525225</p>
                <p>Назначение: Оплата заказа №${currentOrder.id}</p>
            </div>
        `;
    }
}

function startPayment() {
    if (!currentPaymentMethod) {
        alert('Выберите способ оплаты');
        return;
    }
    
    const payButton = document.getElementById('payButton');
    payButton.disabled = true;
    payButton.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Обработка...';
    
    try {
        currentPayment = PaymentSystemInstance.createPayment(
            currentOrder.id,
            currentPaymentMethod,
            currentOrder.total
        );
        
        if (currentPaymentMethod === 'cash') {
            // Для наличных - сразу подтверждаем
            PaymentSystemInstance.confirmPayment(currentPayment.id);
            showPaymentSuccess();
        } else {
            // Для других способов - показываем инструкцию по оплате
            showPaymentInstructions();
        }
    } catch (error) {
        alert('Ошибка: ' + error.message);
        payButton.disabled = false;
        payButton.innerHTML = '<i class="fas fa-lock"></i> Оплатить';
    }
}

function showPaymentInstructions() {
    const app = document.getElementById('paymentApp');
    
    app.innerHTML = `
        <div class="payment-details">
            <div class="payment-loader" id="paymentLoader">
                <div class="spinner"></div>
                <p>Перенаправление на страницу оплаты...</p>
            </div>
            
            <div id="paymentInstructions" style="display: none;">
                <div class="payment-success">
                    <i class="fas fa-credit-card"></i>
                    <h3>Инструкция по оплате</h3>
                    <p>Для завершения оплаты перейдите по ссылке:</p>
                    <div class="bank-details">
                        <p><strong>Ссылка для оплаты:</strong></p>
                        <p><a href="${currentPayment.payment_url}" target="_blank">${currentPayment.payment_url}</a></p>
                        <p><strong>Сумма:</strong> ${Utils.formatPrice(currentPayment.amount)}</p>
                        <p><strong>Номер заказа:</strong> ${currentOrder.id}</p>
                        <p><strong>Статус:</strong> ${PaymentSystemInstance.getPaymentStatus(currentPayment)}</p>
                    </div>
                    <div class="action-buttons">
                        <button class="btn btn-primary" onclick="checkPaymentStatus()">
                            <i class="fas fa-sync"></i> Проверить оплату
                        </button>
                        <button class="btn btn-secondary" onclick="window.location.href='user.html'">
                            <i class="fas fa-home"></i> На главную
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    // Симуляция перехода (для демо)
    setTimeout(() => {
        document.getElementById('paymentLoader').style.display = 'none';
        document.getElementById('paymentInstructions').style.display = 'block';
        
        // Симулируем автоматическую оплату через 10 секунд (для демо)
        setTimeout(() => {
            if (currentPayment && currentPayment.status === 'pending') {
                PaymentSystemInstance.simulatePayment(currentPayment.id);
            }
        }, 10000);
    }, 2000);
}

function showPaymentSuccess() {
    const app = document.getElementById('paymentApp');
    const receipt = PaymentSystemInstance.getReceiptByOrder(currentOrder.id);
    
    app.innerHTML = `
        <div class="payment-success">
            <i class="fas fa-check-circle"></i>
            <h2>Оплата прошла успешно!</h2>
            <p>Спасибо за покупку. Ваш заказ принят в обработку.</p>
            
            <div class="receipt-preview" id="receiptPreview">
                ${PaymentSystemInstance.getReceiptHTML(receipt)}
            </div>
            
            <div class="action-buttons">
                <button class="btn btn-primary" onclick="printReceipt()">
                    <i class="fas fa-print"></i> Печать чека
                </button>
                <button class="btn btn-success" onclick="downloadReceiptPDF()">
                    <i class="fas fa-download"></i> Скачать чек
                </button>
                <a href="user.html" class="btn btn-secondary">
                    <i class="fas fa-home"></i> На главную
                </a>
            </div>
        </div>
    `;
    
    currentReceipt = receipt;
}

function checkPaymentStatus() {
    if (!currentPayment) return;
    
    const payment = PaymentSystemInstance.payments.find(p => p.id === currentPayment.id);
    
    if (payment && payment.status === 'completed') {
        showPaymentSuccess();
    } else {
        alert('Оплата пока не получена. Пожалуйста, проверьте позже.');
    }
}

// ========== ФУНКЦИИ ДЛЯ СТРАНИЦЫ ИСТОРИИ ==========

let currentReceipt = null;

function initPaymentsHistory() {
    const currentUser = Utils.getItem('currentUser');
    if (!currentUser) return;
    
    renderPaymentsHistory();
}

function renderPaymentsHistory() {
    const payments = PaymentSystemInstance.getUserPayments();
    const stats = PaymentSystemInstance.getUserPaymentStats();
    const container = document.getElementById('paymentsHistory');
    
    if (payments.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-credit-card"></i>
                <h3>У вас пока нет платежей</h3>
                <p>Совершите покупку в нашем магазине</p>
                <a href="user.html" class="btn btn-primary">Перейти в каталог</a>
            </div>
        `;
        return;
    }
    
    container.innerHTML = `
        <div class="stats-grid">
            <div class="stat-box">
                <div class="stat-number">${stats.total_payments}</div>
                <div>Всего платежей</div>
            </div>
            <div class="stat-box">
                <div class="stat-number">${stats.completed_count}</div>
                <div>Успешных</div>
            </div>
            <div class="stat-box">
                <div class="stat-number">${Utils.formatPrice(stats.total_spent)}</div>
                <div>Потрачено всего</div>
            </div>
            <div class="stat-box">
                <div class="stat-number">${Utils.formatPrice(stats.average_payment)}</div>
                <div>Средний чек</div>
            </div>
        </div>
        
        <div class="filter-bar">
            <select id="statusFilter">
                <option value="all">Все платежи</option>
                <option value="completed">Оплаченные</option>
                <option value="pending">Ожидают оплаты</option>
                <option value="cancelled">Отмененные</option>
            </select>
            <input type="month" id="monthFilter" placeholder="Месяц">
        </div>
        
        <div id="paymentsList"></div>
    `;
    
    renderPaymentsList(payments);
    
    document.getElementById('statusFilter').addEventListener('change', () => filterPayments());
    document.getElementById('monthFilter').addEventListener('change', () => filterPayments());
}

function renderPaymentsList(payments) {
    const container = document.getElementById('paymentsList');
    
    if (payments.length === 0) {
        container.innerHTML = '<div class="empty-state"><p>Платежи не найдены</p></div>';
        return;
    }
    
    container.innerHTML = payments.map(payment => {
        const order = DB.getOrderWithItems(payment.order_id);
        
        return `
            <div class="payment-card">
                <div class="payment-header">
                    <div>
                        <span class="payment-amount">${Utils.formatPrice(payment.amount)}</span>
                        <span class="payment-method-badge">
                            <i class="fas ${getMethodIcon(payment.method)}"></i>
                            ${PaymentSystemInstance.getPaymentMethodName(payment.method)}
                        </span>
                    </div>
                    <div>${PaymentSystemInstance.getPaymentStatus(payment)}</div>
                </div>
                
                <div class="payment-details">
                    <div class="payment-detail-item">
                        <span class="payment-detail-label">Номер платежа</span>
                        <span class="payment-detail-value">${payment.id}</span>
                    </div>
                    <div class="payment-detail-item">
                        <span class="payment-detail-label">Заказ</span>
                        <span class="payment-detail-value">#${payment.order_id}</span>
                    </div>
                    <div class="payment-detail-item">
                        <span class="payment-detail-label">Дата создания</span>
                        <span class="payment-detail-value">${new Date(payment.created_at).toLocaleString()}</span>
                    </div>
                    ${payment.paid_at ? `
                        <div class="payment-detail-item">
                            <span class="payment-detail-label">Дата оплаты</span>
                            <span class="payment-detail-value">${new Date(payment.paid_at).toLocaleString()}</span>
                        </div>
                    ` : ''}
                </div>
                
                <div style="display: flex; gap: 0.5rem; margin-top: 1rem;">
                    <button class="btn btn-sm btn-primary" onclick="viewReceipt('${payment.order_id}')">
                        <i class="fas fa-receipt"></i> Чек
                    </button>
                    <button class="btn btn-sm btn-info" onclick="viewOrder('${payment.order_id}')">
                        <i class="fas fa-shopping-cart"></i> Заказ
                    </button>
                    ${payment.status === 'pending' ? `
                        <button class="btn btn-sm btn-success" onclick="retryPayment('${payment.id}')">
                            <i class="fas fa-sync"></i> Повторить
                        </button>
                        <button class="btn btn-sm btn-danger" onclick="cancelPayment('${payment.id}')">
                            <i class="fas fa-times"></i> Отменить
                        </button>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

function getMethodIcon(methodId) {
    const icons = {
        'card': 'fa-credit-card',
        'sbp': 'fa-mobile-alt',
        'yookassa': 'fa-building-columns',
        'cash': 'fa-money-bill'
    };
    return icons[methodId] || 'fa-credit-card';
}

function filterPayments() {
    const statusFilter = document.getElementById('statusFilter').value;
    const monthFilter = document.getElementById('monthFilter').value;
    
    let payments = PaymentSystemInstance.getUserPayments();
    
    if (statusFilter !== 'all') {
        payments = payments.filter(p => p.status === statusFilter);
    }
    
    if (monthFilter) {
        const [year, month] = monthFilter.split('-');
        payments = payments.filter(p => {
            const date = new Date(p.created_at);
            return date.getFullYear() == year && date.getMonth() + 1 == month;
        });
    }
    
    renderPaymentsList(payments);
}

function viewReceipt(orderId) {
    const receipt = PaymentSystemInstance.getReceiptByOrder(orderId);
    if (!receipt) {
        alert('Чек не найден');
        return;
    }
    
    currentReceipt = receipt;
    
    const modal = document.getElementById('receiptModal');
    const content = document.getElementById('receiptContent');
    
    content.innerHTML = PaymentSystemInstance.getReceiptHTML(receipt);
    modal.style.display = 'block';
}

function viewOrder(orderId) {
    window.location.href = `user.html?order=${orderId}`;
}

function retryPayment(paymentId) {
    const payment = PaymentSystemInstance.payments.find(p => p.id === paymentId);
    if (payment) {
        window.location.href = `payment.html?order_id=${payment.order_id}`;
    }
}

function cancelPayment(paymentId) {
    if (confirm('Отменить платеж?')) {
        PaymentSystemInstance.cancelPayment(paymentId);
        renderPaymentsHistory();
    }
}

function closeReceiptModal() {
    document.getElementById('receiptModal').style.display = 'none';
}

function printReceipt() {
    const receiptContent = document.getElementById('receiptContent').innerHTML;
    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
        <html>
        <head>
            <title>Чек</title>
            <style>
                body { font-family: Arial; padding: 20px; }
                @media print {
                    body { margin: 0; padding: 0; }
                }
            </style>
        </head>
        <body>${receiptContent}</body>
        </html>
    `);
    printWindow.document.close();
    printWindow.print();
}

function downloadReceiptPDF() {
    alert('Функция скачивания PDF будет доступна в следующей версии');
}

// Экспорт функций в глобальную область
window.initPaymentsHistory = initPaymentsHistory;
window.viewReceipt = viewReceipt;
window.viewOrder = viewOrder;
window.retryPayment = retryPayment;
window.cancelPayment = cancelPayment;
window.closeReceiptModal = closeReceiptModal;
window.printReceipt = printReceipt;
window.downloadReceiptPDF = downloadReceiptPDF;
window.checkPaymentStatus = checkPaymentStatus;

// Инициализация
if (window.location.pathname.includes('payments-history.html')) {
    document.addEventListener('DOMContentLoaded', initPaymentsHistory);
}