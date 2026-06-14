// user.js - Полная версия с формой оплаты картой
console.log('user.js загружен');

let currentUser = null;
let cart = {};
let currentReceipt = null;
let currentPayment = null;

// ========== ПЛАТЕЖНАЯ СИСТЕМА ==========
class BuiltInPaymentSystem {
    constructor() {
        this.initData();
    }
    
    initData() {
        if (!DB.data.payments) DB.data.payments = [];
        if (!DB.data.receipts) DB.data.receipts = [];
        DB.saveData();
    }
    
    getUserPayments() {
        const payments = DB.data.payments || [];
        return payments.filter(p => p.user_id === currentUser?.id);
    }
    
    getUserPaymentStats() {
        const payments = this.getUserPayments();
        const completed = payments.filter(p => p.status === 'completed');
        const totalSpent = completed.reduce((sum, p) => sum + p.amount, 0);
        
        return {
            total_payments: payments.length,
            completed_count: completed.length,
            pending_count: payments.filter(p => p.status === 'pending').length,
            cancelled_count: payments.filter(p => p.status === 'cancelled').length,
            total_spent: totalSpent,
            average_payment: completed.length > 0 ? totalSpent / completed.length : 0
        };
    }
    
    getReceiptByOrder(orderId) {
        const receipts = DB.data.receipts || [];
        return receipts.find(r => r.order_id === orderId);
    }
    
    createPayment(orderId, method, amount, cardData = null) {
        const payment = {
            id: 'pay_' + Date.now() + '_' + Math.random().toString(36).substr(2, 8),
            order_id: orderId,
            user_id: currentUser.id,
            user_email: currentUser.email,
            amount: amount,
            method: method,
            card_last4: cardData ? cardData.cardNumber.slice(-4) : null,
            status: 'pending',
            created_at: new Date().toISOString(),
            expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        };
        
        DB.data.payments.push(payment);
        DB.saveData();
        return payment;
    }
    
    confirmPayment(paymentId, cardData = null) {
        const payment = DB.data.payments.find(p => p.id === paymentId);
        if (payment) {
            payment.status = 'completed';
            payment.paid_at = new Date().toISOString();
            if (cardData) {
                payment.card_last4 = cardData.cardNumber.slice(-4);
                payment.card_type = this.getCardType(cardData.cardNumber);
            }
            DB.updateOrder(payment.order_id, { status: 'processing' });
            DB.saveData();
            this.createReceipt(payment);
        }
        return payment;
    }
    
    getCardType(cardNumber) {
        const firstDigit = cardNumber.charAt(0);
        if (firstDigit === '4') return 'Visa';
        if (firstDigit === '5') return 'MasterCard';
        if (firstDigit === '2') return 'Мир';
        return 'Card';
    }
    
    createReceipt(payment) {
        const order = DB.getOrderWithItems(payment.order_id);
        if (!order) return;
        
        const receipt = {
            id: 'rcpt_' + Date.now(),
            order_id: payment.order_id,
            payment_id: payment.id,
            user_id: currentUser.id,
            receipt_number: 'ЧЕК-' + Date.now(),
            fiscal_number: 'ФД-' + Date.now(),
            fiscal_attribute: Math.floor(Math.random() * 1000000000000000).toString(),
            created_at: new Date().toISOString(),
            payment_date: payment.paid_at,
            status: 'completed',
            items: order.items.map(item => ({
                name: item.product_name,
                quantity: item.quantity,
                price: item.price,
                amount: item.quantity * item.price,
                vat: 20,
                vat_amount: (item.quantity * item.price) * 0.2
            })),
            totals: {
                subtotal: order.total,
                vat_total: order.total * 0.2,
                total: order.total
            },
            seller: {
                name: "ООО 'ТимурСтор'",
                inn: "1234567890",
                kpp: "123456789",
                address: "г. Москва, ул. Тверская, д. 1",
                phone: "+7 (495) 123-45-67"
            },
            payment_method: payment.method,
            payment_amount: payment.amount,
            card_last4: payment.card_last4
        };
        
        DB.data.receipts.push(receipt);
        DB.saveData();
        return receipt;
    }
    
    getReceiptHTML(receipt) {
        if (!receipt) return '<p>Чек не найден</p>';
        
        const date = new Date(receipt.created_at);
        const formattedDate = date.toLocaleString('ru-RU', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
        
        return `
            <div class="receipt-preview" style="font-family: monospace; max-width: 400px; margin: 0 auto;">
                <div class="receipt-header" style="text-align: center; border-bottom: 1px dashed #ddd; padding-bottom: 1rem; margin-bottom: 1rem;">
                    <h3>ЧЕК</h3>
                    <p>${receipt.receipt_number}</p>
                    <p>${formattedDate}</p>
                </div>
                
                <div class="receipt-seller" style="background: #f8f9fa; padding: 0.75rem; border-radius: 8px; margin-bottom: 1rem; font-size: 0.9rem;">
                    <strong>${receipt.seller.name}</strong><br>
                    ИНН: ${receipt.seller.inn} / КПП: ${receipt.seller.kpp}<br>
                    ${receipt.seller.address}<br>
                    ${receipt.seller.phone}
                </div>
                
                <table style="width: 100%; border-collapse: collapse; margin: 1rem 0;">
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
                                <td style="padding: 8px; border-bottom: 1px solid #eee;">${item.name}</td>
                                <td style="padding: 8px; text-align: center; border-bottom: 1px solid #eee;">${item.quantity}</td>
                                <td style="padding: 8px; text-align: right; border-bottom: 1px solid #eee;">${Utils.formatPrice(item.price)}</td>
                                <td style="padding: 8px; text-align: right; border-bottom: 1px solid #eee;">${Utils.formatPrice(item.amount)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
                
                <div style="border-top: 1px solid #ddd; padding-top: 0.5rem; margin-top: 0.5rem;">
                    <div style="display: flex; justify-content: space-between;">
                        <span>Подытог:</span>
                        <span>${Utils.formatPrice(receipt.totals.subtotal)}</span>
                    </div>
                    <div style="display: flex; justify-content: space-between; font-size: 0.8rem; color: #666;">
                        <span>НДС 20%:</span>
                        <span>${Utils.formatPrice(receipt.totals.vat_total)}</span>
                    </div>
                    <div style="display: flex; justify-content: space-between; font-size: 1.2rem; font-weight: bold; margin-top: 0.5rem;">
                        <span>ИТОГО:</span>
                        <span>${Utils.formatPrice(receipt.totals.total)}</span>
                    </div>
                </div>
                
                <div style="margin-top: 1rem; padding-top: 1rem; border-top: 1px dashed #ddd; text-align: center; font-size: 0.8rem;">
                    <p>Фискальный номер: ${receipt.fiscal_number}</p>
                    <p>Фискальный признак: ${receipt.fiscal_attribute}</p>
                    ${receipt.card_last4 ? `<p>Оплата картой *${receipt.card_last4}</p>` : ''}
                    <p style="margin-top: 1rem;">Спасибо за покупку!</p>
                </div>
            </div>
        `;
    }
}

const PaymentSystem = new BuiltInPaymentSystem();

// ========== ИНИЦИАЛИЗАЦИЯ ==========
document.addEventListener('DOMContentLoaded', function() {
    console.log('DOM loaded');
    setTimeout(initUserPage, 100);
});

function initUserPage() {
    currentUser = Utils.getItem('currentUser');
    if (!currentUser) {
        window.location.href = 'login.html';
        return;
    }
    
    document.getElementById('userEmail').textContent = currentUser.email;
    
    initTabs();
    loadProducts();
    loadCategories();
    loadUserOrders();
    loadUserPayments();
    loadUserReturns();
    loadUserProfile();
    initCart();
    initReturnForm();
    
    document.getElementById('logoutBtn').onclick = () => {
        Utils.removeItem('currentUser');
        Utils.removeItem('cart');
        window.location.href = 'login.html';
    };
    
    document.getElementById('profileForm').onsubmit = (e) => { e.preventDefault(); saveProfile(); };
    document.getElementById('returnForm').onsubmit = (e) => { e.preventDefault(); createReturn(); };
    document.getElementById('searchInput').oninput = filterProducts;
    document.getElementById('categoryFilter').onchange = filterProducts;
}

function initTabs() {
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach(tab => {
        tab.onclick = function() {
            tabs.forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            this.classList.add('active');
            const tabId = this.getAttribute('data-tab');
            document.getElementById(tabId).classList.add('active');
            
            if (tabId === 'orders') loadUserOrders();
            if (tabId === 'payments') loadUserPayments();
            if (tabId === 'returns') { loadUserReturns(); initReturnForm(); }
            if (tabId === 'profile') loadUserProfile();
        };
    });
}

function switchTab(tabId) {
    const tab = document.querySelector(`[data-tab="${tabId}"]`);
    if (tab) tab.click();
}

// ========== ТОВАРЫ ==========
function loadProducts() {
    const container = document.getElementById('productsContainer');
    if (!container) return;
    
    try {
        const products = DB.getProducts();
        if (!products || products.length === 0) {
            container.innerHTML = '<p>Товары не найдены</p>';
            return;
        }
        
        container.innerHTML = products.map(product => `
            <div class="card product-card">
                <div class="product-image">
                    <img src="${product.image || 'images/placeholder/product-placeholder.jpg'}" 
                         alt="${product.name}" onerror="this.src='images/placeholder/product-placeholder.jpg'">
                </div>
                <div class="product-info">
                    <h3>${escapeHtml(product.name)}</h3>
                    <p class="product-description">${escapeHtml(product.description)}</p>
                    <p class="product-price"><strong>Цена:</strong> ${Utils.formatPrice(product.price)}</p>
                    <p class="product-stock ${product.stock === 0 ? 'out-of-stock' : 'in-stock'}">
                        <strong>В наличии:</strong> ${product.stock} шт.
                    </p>
                    <p class="product-category"><strong>Категория:</strong> ${product.category}</p>
                    <div class="quantity-controls">
                        <button onclick="decrementQty('${product.id}')">-</button>
                        <span id="qty-${product.id}">0</span>
                        <button onclick="incrementQty('${product.id}', ${product.stock})">+</button>
                    </div>
                    <button class="btn btn-primary add-to-cart-btn" onclick="addToCart('${product.id}')" ${product.stock === 0 ? 'disabled' : ''}>
                        ${product.stock === 0 ? 'Нет в наличии' : 'Добавить в корзину'}
                    </button>
                </div>
            </div>
        `).join('');
    } catch(e) {
        console.error(e);
        container.innerHTML = '<p>Ошибка загрузки товаров</p>';
    }
}

function loadCategories() {
    try {
        const products = DB.getProducts();
        const categories = [...new Set(products.map(p => p.category))];
        const filter = document.getElementById('categoryFilter');
        categories.forEach(cat => {
            const option = document.createElement('option');
            option.value = cat;
            option.textContent = cat;
            filter.appendChild(option);
        });
    } catch(e) {}
}

function filterProducts() {
    const search = document.getElementById('searchInput').value.toLowerCase();
    const category = document.getElementById('categoryFilter').value;
    const products = DB.getProducts();
    
    const filtered = products.filter(p => {
        const matchSearch = p.name.toLowerCase().includes(search) || p.description.toLowerCase().includes(search);
        const matchCategory = !category || p.category === category;
        return matchSearch && matchCategory;
    });
    
    const container = document.getElementById('productsContainer');
    if (filtered.length === 0) {
        container.innerHTML = '<p>Товары не найдены</p>';
    } else {
        container.innerHTML = filtered.map(product => `
            <div class="card product-card">
                <div class="product-image">
                    <img src="${product.image || 'images/placeholder/product-placeholder.jpg'}" alt="${product.name}">
                </div>
                <div class="product-info">
                    <h3>${escapeHtml(product.name)}</h3>
                    <p class="product-price"><strong>Цена:</strong> ${Utils.formatPrice(product.price)}</p>
                    <p class="product-stock"><strong>В наличии:</strong> ${product.stock} шт.</p>
                    <div class="quantity-controls">
                        <button onclick="decrementQty('${product.id}')">-</button>
                        <span id="qty-${product.id}">0</span>
                        <button onclick="incrementQty('${product.id}', ${product.stock})">+</button>
                    </div>
                    <button class="btn btn-primary" onclick="addToCart('${product.id}')">В корзину</button>
                </div>
            </div>
        `).join('');
    }
}

function incrementQty(id, max) {
    const span = document.getElementById(`qty-${id}`);
    let val = parseInt(span.textContent);
    if (val < max) span.textContent = val + 1;
}

function decrementQty(id) {
    const span = document.getElementById(`qty-${id}`);
    let val = parseInt(span.textContent);
    if (val > 0) span.textContent = val - 1;
}

// ========== КОРЗИНА ==========
function initCart() {
    const saved = Utils.getItem('cart');
    if (saved) cart = saved;
    updateCartDisplay();
}

function addToCart(productId) {
    const qtySpan = document.getElementById(`qty-${productId}`);
    const quantity = parseInt(qtySpan.textContent);
    
    if (quantity === 0) {
        alert('Выберите количество товара');
        return;
    }
    
    const products = DB.getProducts();
    const product = products.find(p => p.id === productId);
    
    if (cart[productId]) {
        cart[productId].quantity += quantity;
    } else {
        cart[productId] = { product: product, quantity: quantity };
    }
    
    qtySpan.textContent = '0';
    Utils.setItem('cart', cart);
    updateCartDisplay();
    alert('Товар добавлен в корзину');
}

function updateCartDisplay() {
    const items = Object.values(cart);
    const totalCount = items.reduce((s, i) => s + i.quantity, 0);
    const totalSum = items.reduce((s, i) => s + (i.product.price * i.quantity), 0);
    
    document.getElementById('cartCount').textContent = totalCount;
    document.getElementById('cartTotal').textContent = Utils.formatPrice(totalSum);
    
    const emptyDiv = document.getElementById('emptyCart');
    const contentDiv = document.getElementById('cartContent');
    const itemsDiv = document.getElementById('cartItems');
    
    if (items.length === 0) {
        emptyDiv.classList.remove('hidden');
        contentDiv.classList.add('hidden');
        return;
    }
    
    emptyDiv.classList.add('hidden');
    contentDiv.classList.remove('hidden');
    
    itemsDiv.innerHTML = items.map(item => `
        <div class="cart-item">
            <div class="cart-item-image">
                <img src="${item.product.image || 'images/placeholder/product-placeholder.jpg'}" alt="${item.product.name}">
            </div>
            <div class="cart-item-info">
                <h4>${escapeHtml(item.product.name)}</h4>
                <p>${Utils.formatPrice(item.product.price)} × ${item.quantity} = ${Utils.formatPrice(item.product.price * item.quantity)}</p>
            </div>
            <button class="btn btn-danger btn-sm" onclick="removeFromCart('${item.product.id}')">Удалить</button>
        </div>
    `).join('');
}

function removeFromCart(productId) {
    delete cart[productId];
    Utils.setItem('cart', cart);
    updateCartDisplay();
}

function clearCart() {
    if (confirm('Очистить корзину?')) {
        cart = {};
        Utils.setItem('cart', cart);
        updateCartDisplay();
    }
}

function checkout() {
    const items = Object.values(cart);
    if (items.length === 0) {
        alert('Корзина пуста');
        return;
    }
    
    try {
        const order = DB.createOrder({
            user_id: currentUser.id,
            customer_id: currentUser.id,
            status: 'pending',
            created_at: new Date().toISOString()
        });
        
        items.forEach(item => {
            DB.createOrderItem({
                order_id: order.id,
                product_id: item.product.id,
                quantity: item.quantity,
                price: item.product.price
            });
            
            const newStock = item.product.stock - item.quantity;
            DB.updateProduct(item.product.id, { stock: newStock });
        });
        
        clearCart();
        
        // Показываем форму оплаты
        showPaymentModal(order);
        
    } catch(e) {
        console.error(e);
        alert('Ошибка при оформлении заказа');
    }
}

// ========== МОДАЛЬНОЕ ОКНО ОПЛАТЫ ==========
function showPaymentModal(order) {
    const modalHtml = `
        <div id="paymentModal" class="modal" style="display: block;">
            <div class="modal-content" style="max-width: 450px; margin: 10% auto;">
                <span onclick="closePaymentModal()" style="float: right; cursor: pointer; font-size: 24px;">&times;</span>
                <h3 style="margin-bottom: 1rem;">💳 Оплата заказа #${order.id}</h3>
                <p style="margin-bottom: 1rem; font-size: 1.2rem;">Сумма к оплате: <strong>${Utils.formatPrice(order.total)}</strong></p>
                
                <form id="cardPaymentForm">
                    <div class="form-group">
                        <label>Номер карты</label>
                        <input type="text" id="cardNumber" class="form-control" placeholder="0000 0000 0000 0000" maxlength="19" required>
                    </div>
                    <div style="display: flex; gap: 1rem;">
                        <div class="form-group" style="flex: 1;">
                            <label>MM/YY</label>
                            <input type="text" id="cardExpiry" class="form-control" placeholder="12/25" maxlength="5" required>
                        </div>
                        <div class="form-group" style="flex: 1;">
                            <label>CVV</label>
                            <input type="password" id="cardCvv" class="form-control" placeholder="123" maxlength="4" required>
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Владелец карты</label>
                        <input type="text" id="cardHolder" class="form-control" placeholder="IVAN IVANOV" required>
                    </div>
                    <button type="submit" class="btn btn-success" style="width: 100%;">Оплатить ${Utils.formatPrice(order.total)}</button>
                </form>
                
                <p style="margin-top: 1rem; font-size: 0.8rem; color: #666; text-align: center;">
                    <i class="fas fa-lock"></i> Безопасный платеж
                </p>
            </div>
        </div>
    `;
    
    // Удаляем старый модал если есть
    const oldModal = document.getElementById('paymentModal');
    if (oldModal) oldModal.remove();
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    
    // Форматирование номера карты
    const cardNumberInput = document.getElementById('cardNumber');
    cardNumberInput.oninput = function(e) {
        let value = e.target.value.replace(/\D/g, '');
        if (value.length > 16) value = value.slice(0, 16);
        let formatted = '';
        for (let i = 0; i < value.length; i++) {
            if (i > 0 && i % 4 === 0) formatted += ' ';
            formatted += value[i];
        }
        e.target.value = formatted;
    };
    
    // Форматирование срока действия
    const expiryInput = document.getElementById('cardExpiry');
    expiryInput.oninput = function(e) {
        let value = e.target.value.replace(/\D/g, '');
        if (value.length > 4) value = value.slice(0, 4);
        if (value.length >= 3) {
            e.target.value = value.slice(0, 2) + '/' + value.slice(2);
        } else {
            e.target.value = value;
        }
    };
    
    // Обработчик отправки формы
    document.getElementById('cardPaymentForm').onsubmit = function(e) {
        e.preventDefault();
        processCardPayment(order);
    };
}

function processCardPayment(order) {
    const cardNumber = document.getElementById('cardNumber').value.replace(/\s/g, '');
    const cardExpiry = document.getElementById('cardExpiry').value;
    const cardCvv = document.getElementById('cardCvv').value;
    const cardHolder = document.getElementById('cardHolder').value;
    
    // Простая валидация
    if (cardNumber.length !== 16) {
        alert('Введите корректный номер карты (16 цифр)');
        return;
    }
    
    if (!cardExpiry.match(/^\d{2}\/\d{2}$/)) {
        alert('Введите корректную дату (MM/YY)');
        return;
    }
    
    if (cardCvv.length < 3) {
        alert('Введите корректный CVV код');
        return;
    }
    
    if (!cardHolder.trim()) {
        alert('Введите имя владельца карты');
        return;
    }
    
    // Показываем процесс оплаты
    const submitBtn = document.querySelector('#cardPaymentForm button[type="submit"]');
    const originalText = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Обработка...';
    submitBtn.disabled = true;
    
    // Симуляция обработки платежа
    setTimeout(() => {
        const payment = PaymentSystem.createPayment(order.id, 'card', order.total, {
            cardNumber: cardNumber,
            cardHolder: cardHolder,
            cardExpiry: cardExpiry
        });
        
        PaymentSystem.confirmPayment(payment.id, {
            cardNumber: cardNumber,
            cardHolder: cardHolder
        });
        
        closePaymentModal();
        alert('✅ Оплата прошла успешно! Чек сформирован.');
        
        loadUserOrders();
        loadUserPayments();
        switchTab('orders');
        
    }, 2000);
}

function closePaymentModal() {
    const modal = document.getElementById('paymentModal');
    if (modal) modal.remove();
}

// ========== ЗАКАЗЫ ==========
function loadUserOrders() {
    const container = document.getElementById('ordersContainer');
    if (!container) return;
    
    try {
        const orders = DB.getUserOrders(currentUser.id);
        
        if (orders.length === 0) {
            container.innerHTML = '<p>У вас пока нет заказов</p>';
            return;
        }
        
        container.innerHTML = orders.map(order => {
            const receipt = PaymentSystem.getReceiptByOrder(order.id);
            const statusClass = order.status === 'pending' ? 'status-pending' : 
                               order.status === 'processing' ? 'status-processing' : 
                               order.status === 'completed' ? 'status-completed' : 'status-cancelled';
            const statusText = order.status === 'pending' ? 'Ожидание' : 
                              order.status === 'processing' ? 'В обработке' : 
                              order.status === 'completed' ? 'Завершен' : 'Отменен';
            
            return `
                <div class="card order-card">
                    <h3>Заказ #${order.id}</h3>
                    <p><strong>Статус:</strong> <span class="${statusClass}">${statusText}</span></p>
                    <p><strong>Дата:</strong> ${Utils.formatDate(order.created_at)}</p>
                    <p><strong>Общая сумма:</strong> ${Utils.formatPrice(order.total)}</p>
                    <h4>Товары:</h4>
                    <div class="order-items">
                        ${order.items.map(item => `
                            <div class="order-item">
                                <div class="order-item-image">
                                    <img src="${item.product_data?.image || 'images/placeholder/product-placeholder.jpg'}" alt="${item.product_name}">
                                </div>
                                <div class="order-item-info">
                                    <strong>${escapeHtml(item.product_name)}</strong><br>
                                    ${item.quantity} × ${Utils.formatPrice(item.product_price)}
                                </div>
                                <div class="order-item-total">
                                    ${Utils.formatPrice(item.quantity * item.product_price)}
                                </div>
                            </div>
                        `).join('')}
                    </div>
                    <div class="cart-actions" style="margin-top: 1rem;">
                        ${receipt ? 
                            `<button class="btn btn-primary" onclick="viewReceipt('${order.id}')">🧾 Посмотреть чек</button>` : 
                            order.status === 'pending' ?
                            `<button class="btn btn-success" onclick="payForOrder('${order.id}')">💰 Оплатить заказ</button>` : ''
                        }
                        <button class="btn btn-info" onclick="viewOrderDetails('${order.id}')">📄 Детали заказа</button>
                    </div>
                </div>
            `;
        }).join('');
    } catch(e) {
        console.error(e);
        container.innerHTML = '<p>Ошибка загрузки заказов</p>';
    }
}

function payForOrder(orderId) {
    const order = DB.getOrderWithItems(orderId);
    if (!order) return;
    showPaymentModal(order);
}

function viewOrderDetails(orderId) {
    const order = DB.getOrderWithItems(orderId);
    if (!order) return;
    
    let details = `Заказ #${order.id}\n\n`;
    details += `Статус: ${order.status === 'pending' ? 'Ожидание' : order.status === 'processing' ? 'В обработке' : order.status === 'completed' ? 'Завершен' : 'Отменен'}\n`;
    details += `Дата: ${new Date(order.created_at).toLocaleString()}\n\n`;
    details += 'Товары:\n';
    order.items.forEach(item => {
        details += `- ${item.product_name} x${item.quantity} - ${Utils.formatPrice(item.quantity * item.product_price)}\n`;
    });
    details += `\nИтого: ${Utils.formatPrice(order.total)}`;
    alert(details);
}

// ========== ПЛАТЕЖИ ==========
function loadUserPayments() {
    const container = document.getElementById('userPaymentsList');
    const statsContainer = document.getElementById('paymentStats');
    
    if (!container) return;
    
    try {
        const payments = PaymentSystem.getUserPayments();
        const stats = PaymentSystem.getUserPaymentStats();
        
        if (statsContainer) {
            statsContainer.innerHTML = `
                <div class="stat-card">
                    <div class="stat-number">${stats.total_payments}</div>
                    <div>Всего платежей</div>
                </div>
                <div class="stat-card" style="background: linear-gradient(135deg, #27ae60, #2ecc71);">
                    <div class="stat-number">${stats.completed_count}</div>
                    <div>Успешных</div>
                </div>
                <div class="stat-card" style="background: linear-gradient(135deg, #3498db, #2980b9);">
                    <div class="stat-number">${Utils.formatPrice(stats.total_spent)}</div>
                    <div>Потрачено</div>
                </div>
            `;
        }
        
        if (payments.length === 0) {
            container.innerHTML = '<p>У вас пока нет платежей</p>';
            return;
        }
        
        container.innerHTML = payments.slice(0, 5).map(payment => `
            <div class="payment-item">
                <div>
                    <strong>${Utils.formatPrice(payment.amount)}</strong><br>
                    <small>${new Date(payment.created_at).toLocaleDateString()}</small>
                    ${payment.card_last4 ? `<small> Карта *${payment.card_last4}</small>` : ''}
                </div>
                <div>
                    <span class="payment-status ${payment.status}">
                        ${payment.status === 'completed' ? '✅ Оплачено' : 
                          payment.status === 'pending' ? '⏳ Ожидает' : '❌ Отменен'}
                    </span>
                </div>
                <div>
                    ${payment.status === 'completed' ? 
                        `<button class="btn btn-primary btn-sm" onclick="viewReceipt('${payment.order_id}')">🧾 Чек</button>` : 
                        payment.status === 'pending' ?
                        `<button class="btn btn-success btn-sm" onclick="payForOrder('${payment.order_id}')">💳 Оплатить</button>` :
                        ''
                    }
                </div>
            </div>
        `).join('');
    } catch(e) {
        console.error(e);
        container.innerHTML = '<p>Ошибка загрузки платежей</p>';
    }
}

// ========== ЧЕКИ ==========
function viewReceipt(orderId) {
    const receipt = PaymentSystem.getReceiptByOrder(orderId);
    if (!receipt) {
        alert('Чек не найден');
        return;
    }
    
    currentReceipt = receipt;
    
    const modal = document.getElementById('receiptModal');
    const content = document.getElementById('receiptContent');
    
    content.innerHTML = PaymentSystem.getReceiptHTML(receipt);
    modal.style.display = 'block';
}

function closeReceiptModal() {
    document.getElementById('receiptModal').style.display = 'none';
}

function printReceipt() {
    const content = document.getElementById('receiptContent').innerHTML;
    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
        <html>
        <head>
            <title>Чек</title>
            <style>
                body { font-family: 'Courier New', monospace; padding: 20px; }
                .receipt-preview { max-width: 350px; margin: 0 auto; }
                .receipt-header { text-align: center; border-bottom: 1px dashed #000; }
                table { width: 100%; border-collapse: collapse; }
                th, td { padding: 5px; text-align: left; }
                @media print {
                    body { margin: 0; padding: 0; }
                }
            </style>
        </head>
        <body>${content}</body>
        </html>
    `);
    printWindow.document.close();
    printWindow.print();
}

// ========== ВОЗВРАТЫ ==========
function initReturnForm() {
    const orders = DB.getOrders().filter(o => 
        o.user_id === currentUser.id && 
        (o.status === 'completed' || o.status === 'processing')
    );
    
    const orderSelect = document.getElementById('returnOrder');
    if (!orderSelect) return;
    
    orderSelect.innerHTML = '<option value="">Выберите заказ</option>';
    
    orders.forEach(order => {
        const option = document.createElement('option');
        option.value = order.id;
        option.textContent = `Заказ #${order.id} от ${Utils.formatDate(order.created_at)}`;
        orderSelect.appendChild(option);
    });
    
    orderSelect.onchange = function() {
        updateReturnProducts(this.value);
    };
}

function updateReturnProducts(orderId) {
    const productSelect = document.getElementById('returnProduct');
    if (!productSelect) return;
    
    productSelect.innerHTML = '<option value="">Выберите товар</option>';
    
    if (!orderId) return;
    
    const order = DB.getOrderWithItems(orderId);
    if (!order || !order.items) return;
    
    order.items.forEach(item => {
        const option = document.createElement('option');
        option.value = item.product_id;
        option.textContent = `${item.product_name} (доступно: ${item.quantity} шт.)`;
        option.dataset.maxQty = item.quantity;
        productSelect.appendChild(option);
    });
    
    productSelect.onchange = function() {
        const max = parseInt(this.options[this.selectedIndex]?.dataset.maxQty || 1);
        const qtyInput = document.getElementById('returnQuantity');
        if (qtyInput) qtyInput.max = max;
    };
}

function loadUserReturns() {
    const table = document.getElementById('returnsTable');
    if (!table) return;
    
    try {
        const returns = DB.getReturns().filter(r => r.user_id === currentUser.id);
        
        if (returns.length === 0) {
            table.innerHTML = '<tr><td colspan="7">Нет заявок на возврат</td></tr>';
            return;
        }
        
        table.innerHTML = returns.map(r => {
            const order = DB.getOrders().find(o => o.id === r.order_id);
            const product = DB.getProducts().find(p => p.id === r.product_id);
            const statusText = r.status === 'pending' ? 'На рассмотрении' : 
                              r.status === 'approved' ? 'Одобрен' : 
                              r.status === 'completed' ? 'Завершен' : 'Отклонен';
            return `
                <tr>
                    <td>${r.id}</td>
                    <td>#${r.order_id}</td>
                    <td>${product?.name || '—'}</td>
                    <td>${r.quantity}</td>
                    <td>${escapeHtml(r.reason)}</td>
                    <td class="status-${r.status}">${statusText}</td>
                    <td>${Utils.formatDate(r.created_at)}</td>
                </tr>
            `;
        }).join('');
    } catch(e) {
        console.error(e);
    }
}

function createReturn() {
    const formData = new FormData(document.getElementById('returnForm'));
    
    const returnData = {
        order_id: formData.get('order_id'),
        product_id: formData.get('product_id'),
        quantity: parseInt(formData.get('quantity')),
        reason: formData.get('reason'),
        status: 'pending',
        user_id: currentUser.id,
        created_at: new Date().toISOString()
    };
    
    if (!returnData.order_id || !returnData.product_id || !returnData.quantity || !returnData.reason) {
        alert('Заполните все поля формы');
        return;
    }
    
    try {
        DB.createReturn(returnData);
        alert('Заявка на возврат создана успешно!');
        document.getElementById('returnForm').reset();
        loadUserReturns();
        initReturnForm();
    } catch(e) {
        console.error(e);
        alert('Ошибка при создании заявки');
    }
}

// ========== ПРОФИЛЬ ==========
function loadUserProfile() {
    try {
        const customers = DB.getCustomers();
        const customer = customers.find(c => c.email === currentUser.email);
        
        document.getElementById('profileEmail').value = currentUser.email;
        
        if (customer) {
            document.getElementById('profileName').value = customer.full_name || '';
            document.getElementById('profilePhone').value = customer.phone || '';
            document.getElementById('profileAddress').value = customer.address || '';
        }
    } catch(e) {}
}

function saveProfile() {
    const data = {
        full_name: document.getElementById('profileName').value,
        email: currentUser.email,
        phone: document.getElementById('profilePhone').value,
        address: document.getElementById('profileAddress').value
    };
    
    try {
        const customers = DB.getCustomers();
        const existing = customers.find(c => c.email === currentUser.email);
        
        if (existing) {
            DB.updateCustomer(existing.id, data);
        } else {
            DB.createCustomer(data);
        }
        alert('Профиль успешно обновлен');
    } catch(e) {
        alert('Ошибка при обновлении профиля');
    }
}

// ========== ВСПОМОГАТЕЛЬНЫЕ ==========
function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    });
}

// Глобальные функции
window.switchTab = switchTab;
window.incrementQty = incrementQty;
window.decrementQty = decrementQty;
window.addToCart = addToCart;
window.removeFromCart = removeFromCart;
window.clearCart = clearCart;
window.checkout = checkout;
window.payForOrder = payForOrder;
window.viewOrderDetails = viewOrderDetails;
window.viewReceipt = viewReceipt;
window.closeReceiptModal = closeReceiptModal;
window.printReceipt = printReceipt;
window.closePaymentModal = closePaymentModal;