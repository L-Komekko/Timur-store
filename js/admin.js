// admin.js - Полная версия админ-панели TimurStore
document.addEventListener('DOMContentLoaded', function() {
    console.log('Admin script loaded');
    initializeAdmin();
});

function initializeAdmin() {
    // Проверяем авторизацию и права
    const currentUser = checkAuth();
    if (!currentUser || currentUser.role !== 'admin') {
        window.location.href = 'login.html';
        return;
    }

    console.log('Admin authenticated:', currentUser.email);
    
    document.getElementById('adminEmail').textContent = currentUser.email;
    
    // Инициализируем вкладки
    initTabs();
    
    // Загружаем данные для ВСЕХ вкладок
    loadProducts();
    loadCustomers();
    loadSuppliersList();
    loadOrders();
    loadReturns();
    loadStatistics();
    
    // Загружаем данные для новых модулей
    loadSuppliers();
    loadImageGallery();

    // Обработчики форм
    const productForm = document.getElementById('productForm');
    const customerForm = document.getElementById('customerForm');
    const supplierForm = document.getElementById('supplierForm');
    const returnForm = document.getElementById('returnForm');
    
    if (productForm) productForm.addEventListener('submit', handleProductSubmit);
    if (customerForm) customerForm.addEventListener('submit', handleCustomerSubmit);
    if (supplierForm) supplierForm.addEventListener('submit', handleSupplierSubmit);
    if (returnForm) returnForm.addEventListener('submit', handleReturnSubmit);

    // Кнопка выхода
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', logout);
    
    // Добавляем кнопки в навигацию и на дашборд
    addQRButtonToNav();
    addImportButtons();

    console.log('Admin interface initialized');
}

// ========== ДОСТУПНЫЕ ИЗОБРАЖЕНИЯ ==========
const availableImages = [
    { name: 'laptop-dell.jpg', title: 'Ноутбук Dell' },
    { name: 'iphone-15.jpg', title: 'iPhone 15' },
    { name: 'office-chair.jpg', title: 'Офисное кресло' },
    { name: 'samsung-monitor.jpg', title: 'Монитор Samsung' },
    { name: 'office-table.jpg', title: 'Офисный стол' },
    { name: 'product-placeholder.jpg', title: 'Заглушка' }
];

function loadImageGallery() {
    const gallery = document.getElementById('imageGallery');
    if (!gallery) return;
    
    gallery.innerHTML = '';
    availableImages.forEach(image => {
        const imageItem = document.createElement('div');
        imageItem.className = 'image-item';
        imageItem.innerHTML = `
            <img src="images/products/${image.name}" alt="${image.title}" 
                 data-filename="${image.name}"
                 onerror="this.src='images/placeholder/product-placeholder.jpg'">
            <div class="image-title">${image.title}</div>
        `;
        imageItem.addEventListener('click', () => selectImage(imageItem, image.name, image.title));
        gallery.appendChild(imageItem);
    });
}

function selectImage(element, filename, title) {
    document.querySelectorAll('.image-item').forEach(item => item.classList.remove('selected'));
    element.classList.add('selected');
    document.getElementById('selectedImage').value = `images/products/${filename}`;
    
    const preview = document.getElementById('imagePreview');
    const previewImg = document.getElementById('previewImage');
    const previewFileName = document.getElementById('previewFileName');
    previewImg.src = `images/products/${filename}`;
    previewFileName.textContent = title;
    preview.style.display = 'block';
    previewImg.onerror = () => {
        previewImg.src = 'images/placeholder/product-placeholder.jpg';
        previewFileName.textContent = 'Изображение не найдено';
    };
}

function loadSuppliers() {
    try {
        const suppliers = DB.getSuppliers();
        const supplierSelect = document.getElementById('supplier');
        if (!supplierSelect) return;
        
        supplierSelect.innerHTML = '<option value="">Выберите поставщика</option>';
        suppliers.forEach(supplier => {
            const option = document.createElement('option');
            option.value = supplier.id;
            option.textContent = supplier.name;
            supplierSelect.appendChild(option);
        });
    } catch (error) {
        console.error('Error loading suppliers:', error);
    }
}

// ========== УПРАВЛЕНИЕ ТОВАРАМИ ==========
function loadProducts() {
    try {
        const products = DB.getProducts();
        const suppliers = DB.getSuppliers();
        const tbody = document.getElementById('productsTable');
        if (!tbody) return;
        
        tbody.innerHTML = '';
        if (!products || products.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" class="empty-table-message">Нет товаров</td></tr>';
            return;
        }

        products.forEach(product => {
            const supplier = suppliers.find(s => s.id === product.supplier_id);
            const row = document.createElement('tr');
            row.innerHTML = `
                <td><img src="${product.image || 'images/placeholder/product-placeholder.jpg'}" class="product-thumbnail" onerror="this.src='images/placeholder/product-placeholder.jpg'"></td>
                <td>${escapeHtml(product.name)}</td>
                <td class="description-cell">${escapeHtml(product.description)}</td>
                <td>${Utils.formatPrice(product.price)}</td>
                <td>${escapeHtml(product.category)}</td>
                <td>${product.stock}</td>
                <td>${supplier ? escapeHtml(supplier.name) : 'Не указан'}</td>
                <td>
                    <button class="btn btn-warning btn-sm" onclick="editProduct('${product.id}')">Редактировать</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteProduct('${product.id}')">Удалить</button>
                </td>
            `;
            tbody.appendChild(row);
        });
    } catch (error) {
        console.error('Error loading products:', error);
    }
}

function handleProductSubmit(e) {
    e.preventDefault();
    const product = {
        name: document.getElementById('productName').value,
        description: document.getElementById('productDescription').value,
        price: parseFloat(document.getElementById('productPrice').value),
        category: document.getElementById('productCategory').value,
        stock: parseInt(document.getElementById('productStock').value),
        supplier_id: document.getElementById('supplier').value,
        image: document.getElementById('selectedImage').value || 'images/placeholder/product-placeholder.jpg'
    };
    const productId = document.getElementById('productId').value;
    
    try {
        if (productId) {
            DB.updateProduct(productId, product);
            alert('Товар обновлен');
        } else {
            DB.createProduct(product);
            alert('Товар создан');
        }
        clearProductForm();
        loadProducts();
    } catch (error) {
        alert('Ошибка при сохранении товара');
    }
}

function editProduct(id) {
    const product = DB.getProducts().find(p => p.id === id);
    if (!product) return;
    
    document.getElementById('productId').value = product.id;
    document.getElementById('productName').value = product.name;
    document.getElementById('productDescription').value = product.description;
    document.getElementById('productPrice').value = product.price;
    document.getElementById('productCategory').value = product.category;
    document.getElementById('productStock').value = product.stock;
    document.getElementById('supplier').value = product.supplier_id || '';
    document.getElementById('selectedImage').value = product.image || '';
    
    if (product.image) {
        const filename = product.image.replace('images/products/', '');
        const img = document.querySelector(`.image-item img[data-filename="${filename}"]`);
        if (img) selectImage(img.closest('.image-item'), filename, img.alt);
        
        const preview = document.getElementById('imagePreview');
        preview.style.display = 'block';
        document.getElementById('previewImage').src = product.image;
        document.getElementById('previewFileName').textContent = product.name;
    }
    
    document.querySelector('[data-tab="products"]').click();
}

function deleteProduct(id) {
    if (confirm('Удалить товар?')) {
        DB.deleteProduct(id);
        loadProducts();
        alert('Товар удален');
    }
}

// ========== УПРАВЛЕНИЕ КЛИЕНТАМИ ==========
function loadCustomers() {
    try {
        const customers = DB.getCustomers();
        const tbody = document.getElementById('customersTable');
        if (!tbody) return;
        
        tbody.innerHTML = '';
        if (!customers || customers.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="empty-table-message">Нет клиентов</td></tr>';
            return;
        }

        customers.forEach(customer => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${escapeHtml(customer.full_name || '')}</td>
                <td>${escapeHtml(customer.email)}</td>
                <td>${escapeHtml(customer.phone || 'Не указан')}</td>
                <td>${escapeHtml(customer.address || 'Не указан')}</td>
                <td>
                    <button class="btn btn-warning btn-sm" onclick="editCustomer('${customer.id}')">Редактировать</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteCustomer('${customer.id}')">Удалить</button>
                </td>
            `;
            tbody.appendChild(row);
        });
    } catch (error) {
        console.error('Error loading customers:', error);
    }
}

function handleCustomerSubmit(e) {
    e.preventDefault();
    const customer = {
        full_name: document.getElementById('customerFullName').value,
        email: document.getElementById('customerEmail').value,
        phone: document.getElementById('customerPhone').value,
        address: document.getElementById('customerAddress').value
    };
    const customerId = document.getElementById('customerId').value;
    
    try {
        if (customerId) {
            DB.updateCustomer(customerId, customer);
            alert('Клиент обновлен');
        } else {
            DB.createCustomer(customer);
            alert('Клиент создан');
        }
        clearCustomerForm();
        loadCustomers();
    } catch (error) {
        alert('Ошибка при сохранении клиента');
    }
}

function editCustomer(id) {
    const customer = DB.getCustomers().find(c => c.id === id);
    if (!customer) return;
    
    document.getElementById('customerId').value = customer.id;
    document.getElementById('customerFullName').value = customer.full_name || '';
    document.getElementById('customerEmail').value = customer.email;
    document.getElementById('customerPhone').value = customer.phone || '';
    document.getElementById('customerAddress').value = customer.address || '';
    document.querySelector('[data-tab="customers"]').click();
}

function deleteCustomer(id) {
    if (confirm('Удалить клиента?')) {
        DB.deleteCustomer(id);
        loadCustomers();
        alert('Клиент удален');
    }
}

// ========== УПРАВЛЕНИЕ ПОСТАВЩИКАМИ ==========
function loadSuppliersList() {
    try {
        const suppliers = DB.getSuppliers();
        const tbody = document.getElementById('suppliersTable');
        if (!tbody) return;
        
        tbody.innerHTML = '';
        if (!suppliers || suppliers.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-table-message">Нет поставщиков</td></tr>';
            return;
        }

        suppliers.forEach(supplier => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${escapeHtml(supplier.name)}</td>
                <td>${escapeHtml(supplier.contact_person || '')}</td>
                <td>${escapeHtml(supplier.email)}</td>
                <td>${escapeHtml(supplier.phone)}</td>
                <td>${escapeHtml(supplier.address || '')}</td>
                <td>
                    <button class="btn btn-warning btn-sm" onclick="editSupplier('${supplier.id}')">Редактировать</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteSupplier('${supplier.id}')">Удалить</button>
                </td>
            `;
            tbody.appendChild(row);
        });
    } catch (error) {
        console.error('Error loading suppliers:', error);
    }
}

function handleSupplierSubmit(e) {
    e.preventDefault();
    const supplier = {
        name: document.getElementById('supplierName').value,
        contact_person: document.getElementById('supplierContact').value,
        email: document.getElementById('supplierEmail').value,
        phone: document.getElementById('supplierPhone').value,
        address: document.getElementById('supplierAddress').value
    };
    const supplierId = document.getElementById('supplierId').value;
    
    try {
        if (supplierId) {
            DB.updateSupplier(supplierId, supplier);
            alert('Поставщик обновлен');
        } else {
            DB.createSupplier(supplier);
            alert('Поставщик создан');
        }
        clearSupplierForm();
        loadSuppliersList();
        loadSuppliers();
    } catch (error) {
        alert('Ошибка при сохранении поставщика');
    }
}

function editSupplier(id) {
    const supplier = DB.getSuppliers().find(s => s.id === id);
    if (!supplier) return;
    
    document.getElementById('supplierId').value = supplier.id;
    document.getElementById('supplierName').value = supplier.name;
    document.getElementById('supplierContact').value = supplier.contact_person || '';
    document.getElementById('supplierEmail').value = supplier.email;
    document.getElementById('supplierPhone').value = supplier.phone;
    document.getElementById('supplierAddress').value = supplier.address || '';
    document.querySelector('[data-tab="suppliers"]').click();
}

function deleteSupplier(id) {
    if (confirm('Удалить поставщика?')) {
        DB.deleteSupplier(id);
        loadSuppliersList();
        loadSuppliers();
        alert('Поставщик удален');
    }
}

// ========== УПРАВЛЕНИЕ ЗАКАЗАМИ ==========
function loadOrders() {
    try {
        const orders = DB.getOrders();
        const customers = DB.getCustomers();
        const tbody = document.getElementById('ordersTable');
        if (!tbody) return;
        
        tbody.innerHTML = '';
        if (!orders || orders.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-table-message">Нет заказов</td></tr>';
            return;
        }

        orders.forEach(order => {
            const customer = customers.find(c => c.id === order.customer_id);
            const orderWithItems = DB.getOrderWithItems(order.id);
            const total = orderWithItems ? orderWithItems.total : 0;
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${order.id}</td>
                <td>${customer ? escapeHtml(customer.full_name) : 'Неизвестный клиент'}</td>
                <td>${Utils.formatPrice(total)}</td>
                <td>${formatOrderStatus(order.status)}</td>
                <td>${new Date(order.created_at).toLocaleDateString()}</td>
                <td>
                    <button class="btn btn-info btn-sm" onclick="viewOrderDetails('${order.id}')">Просмотр</button>
                    <button class="btn btn-warning btn-sm" onclick="updateOrderStatus('${order.id}')">Статус</button>
                </td>
            `;
            tbody.appendChild(row);
        });
    } catch (error) {
        console.error('Error loading orders:', error);
    }
}

function formatOrderStatus(status) {
    const map = { 'pending': 'Ожидание', 'processing': 'В обработке', 'completed': 'Завершен', 'cancelled': 'Отменен' };
    return map[status] || status;
}

function viewOrderDetails(orderId) {
    const order = DB.getOrderWithItems(orderId);
    if (!order) { alert('Заказ не найден'); return; }
    let details = `Заказ #${order.id}\nСтатус: ${formatOrderStatus(order.status)}\nДата: ${new Date(order.created_at).toLocaleString()}\n\nТовары:\n`;
    order.items.forEach(item => details += `- ${item.product_name} x${item.quantity} - ${Utils.formatPrice(item.product_price * item.quantity)}\n`);
    details += `\nИтого: ${Utils.formatPrice(order.total)}`;
    alert(details);
}

function updateOrderStatus(orderId) {
    const order = DB.getOrders().find(o => o.id === orderId);
    if (!order) return;
    const newStatus = prompt('Новый статус (pending, processing, completed, cancelled):', order.status);
    if (newStatus && ['pending', 'processing', 'completed', 'cancelled'].includes(newStatus)) {
        DB.updateOrder(orderId, { status: newStatus });
        loadOrders();
        alert('Статус обновлен');
    }
}

// ========== УПРАВЛЕНИЕ ВОЗВРАТАМИ ==========
function loadReturns() {
    try {
        const returns = DB.getReturns() || [];
        const orders = DB.getOrders();
        const products = DB.getProducts();
        const tbody = document.getElementById('returnsTable');
        if (!tbody) return;
        
        tbody.innerHTML = '';
        if (returns.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" class="empty-table-message">Нет заявок на возврат</td></tr>';
            return;
        }

        returns.forEach(returnItem => {
            const order = orders.find(o => o.id === returnItem.order_id);
            const product = products.find(p => p.id === returnItem.product_id);
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${returnItem.id}</td>
                <td>${order ? `Заказ #${order.id}` : 'Неизвестный'}</td>
                <td>${product ? escapeHtml(product.name) : 'Неизвестный'}</td>
                <td>${returnItem.quantity}</td>
                <td>${escapeHtml(returnItem.reason)}</td>
                <td>${formatReturnStatus(returnItem.status)}</td>
                <td>${new Date(returnItem.created_at).toLocaleDateString()}</td>
                <td><button class="btn btn-warning btn-sm" onclick="updateReturnStatus('${returnItem.id}')">Изменить статус</button></td>
            `;
            tbody.appendChild(row);
        });
    } catch (error) {
        console.error('Error loading returns:', error);
    }
}

function formatReturnStatus(status) {
    const map = { 'pending': 'На рассмотрении', 'approved': 'Одобрен', 'rejected': 'Отклонен', 'completed': 'Завершен' };
    return map[status] || status;
}

function handleReturnSubmit(e) {
    e.preventDefault();
    const returnData = {
        order_id: document.getElementById('returnOrder').value,
        product_id: document.getElementById('returnProduct').value,
        quantity: parseInt(document.getElementById('returnQuantity').value),
        reason: document.getElementById('returnReason').value,
        status: 'pending',
        user_id: checkAuth()?.id,
        created_at: new Date().toISOString()
    };
    try {
        DB.createReturn(returnData);
        alert('Заявка создана');
        document.getElementById('returnForm').reset();
        loadReturns();
    } catch (error) {
        alert('Ошибка при создании заявки');
    }
}

function updateReturnStatus(returnId) {
    const returnItem = DB.getReturns().find(r => r.id === returnId);
    if (!returnItem) return;
    const newStatus = prompt('Новый статус (pending, approved, rejected, completed):', returnItem.status);
    if (newStatus && ['pending', 'approved', 'rejected', 'completed'].includes(newStatus)) {
        DB.updateReturn(returnId, { status: newStatus });
        if (newStatus === 'approved') {
            const product = DB.getProducts().find(p => p.id === returnItem.product_id);
            if (product) DB.updateProduct(product.id, { stock: product.stock + returnItem.quantity });
        }
        loadReturns();
        loadProducts();
        alert('Статус обновлен');
    }
}

// ========== СТАТИСТИКА ==========
function loadStatistics() {
    try {
        const products = DB.getProducts();
        const orders = DB.getOrders();
        const customers = DB.getCustomers();
        const returns = DB.getReturns() || [];

        const totalRevenue = orders.filter(o => o.status === 'completed').reduce((sum, o) => {
            const orderWithItems = DB.getOrderWithItems(o.id);
            return sum + (orderWithItems ? orderWithItems.total : 0);
        }, 0);

        const stats = {
            totalProducts: products.length,
            totalOrders: orders.length,
            totalCustomers: customers.length,
            totalRevenue: totalRevenue,
            pendingReturns: returns.filter(r => r.status === 'pending').length
        };

        for (const [id, value] of Object.entries(stats)) {
            const el = document.getElementById(id);
            if (el) el.textContent = id === 'totalRevenue' ? Utils.formatPrice(value) : value;
        }

        const categoryStats = {};
        products.forEach(p => categoryStats[p.category] = (categoryStats[p.category] || 0) + 1);
        
        const categoryEl = document.getElementById('categoryStats');
        if (categoryEl) {
            categoryEl.innerHTML = '';
            Object.entries(categoryStats).forEach(([cat, count]) => {
                const div = document.createElement('div');
                div.className = 'stat-item';
                div.innerHTML = `<strong>${escapeHtml(cat)}:</strong> ${count} товаров`;
                categoryEl.appendChild(div);
            });
        }
    } catch (error) {
        console.error('Error loading statistics:', error);
    }
}

// ========== ОЧИСТКА ФОРМ ==========
function clearProductForm() {
    document.getElementById('productForm')?.reset();
    document.getElementById('productId').value = '';
    document.getElementById('imagePreview').style.display = 'none';
    document.getElementById('selectedImage').value = '';
    document.querySelectorAll('.image-item').forEach(i => i.classList.remove('selected'));
}

function clearCustomerForm() {
    document.getElementById('customerForm')?.reset();
    document.getElementById('customerId').value = '';
}

function clearSupplierForm() {
    document.getElementById('supplierForm')?.reset();
    document.getElementById('supplierId').value = '';
}

// ========== ВКЛАДКИ ==========
function initTabs() {
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach(tab => {
        tab.addEventListener('click', function() {
            tabs.forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            this.classList.add('active');
            const tabId = this.getAttribute('data-tab');
            const tabContent = document.getElementById(tabId);
            if (tabContent) tabContent.classList.add('active');
            
            setTimeout(() => {
                switch(tabId) {
                    case 'products': loadProducts(); loadSuppliers(); loadImageGallery(); break;
                    case 'customers': loadCustomers(); break;
                    case 'suppliers': loadSuppliersList(); break;
                    case 'orders': loadOrders(); break;
                    case 'returns': loadReturns(); break;
                    case 'stats': loadStatistics(); break;
                    case 'warehouses': if (typeof loadWarehousesData === 'function') loadWarehousesData(); break;
                    case 'crm': if (typeof loadCRMData === 'function') loadCRMData(); break;
                    case 'procurement': if (typeof loadProcurementData === 'function') loadProcurementData(); break;
                    case 'documents': if (typeof loadDocumentsData === 'function') loadDocumentsData(); break;
                    case 'notifications': if (typeof loadNotificationsData === 'function') loadNotificationsData(); break;
                    case 'security': if (typeof loadSecurityData === 'function') loadSecurityData(); break;
                }
            }, 100);
        });
    });
}

// ========== ВСПОМОГАТЕЛЬНЫЕ ==========
function checkAuth() { return Utils.getItem('currentUser'); }
function logout() { Utils.removeItem('currentUser'); window.location.href = 'login.html'; }
function escapeHtml(str) { if (!str) return ''; return str.replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m])); }
function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

// ========== QR-КОД ДЛЯ ВХОДА С ТЕЛЕФОНА ==========
function showQRCodeModal() {
    const baseUrl = window.location.origin;
    const modalHtml = `
        <div id="qrModal" class="modal" style="display: block; z-index: 10000;">
            <div class="modal-content" style="max-width: 400px; margin: 10% auto; text-align: center; background: white; border-radius: 15px; padding: 25px;">
                <span onclick="closeQRModal()" style="float: right; cursor: pointer; font-size: 28px; color: #999;">&times;</span>
                <h2 style="margin-top: 0;"><i class="fas fa-qrcode" style="color: #3498db;"></i> Подключение с телефона</h2>
                <p style="color: #666;">Отсканируйте QR-код камерой телефона</p>
                <div style="background: white; padding: 20px; border-radius: 15px; margin: 15px 0; display: inline-block; box-shadow: 0 5px 20px rgba(0,0,0,0.1);">
                    <div id="qrCodeDisplay" style="width: 220px; height: 220px; margin: 0 auto;"></div>
                </div>
                <div style="background: #f8f9fa; padding: 12px; border-radius: 10px; margin: 15px 0;">
                    <p style="margin: 0 0 5px 0;"><strong>или введите адрес:</strong></p>
                    <code style="font-size: 13px; word-break: break-all;">${baseUrl}</code>
                    <button class="btn btn-sm btn-primary" style="margin-top: 10px;" onclick="copySiteUrl()"><i class="fas fa-copy"></i> Копировать</button>
                </div>
                <div style="display: flex; gap: 10px; justify-content: center;">
                    <button class="btn btn-success btn-sm" onclick="printQRCode()"><i class="fas fa-print"></i> Печать</button>
                    <button class="btn btn-info btn-sm" onclick="downloadQRCodeImage()"><i class="fas fa-download"></i> Скачать</button>
                    <button class="btn btn-danger btn-sm" onclick="closeQRModal()">Закрыть</button>
                </div>
            </div>
        </div>
    `;
    const oldModal = document.getElementById('qrModal');
    if (oldModal) oldModal.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    setTimeout(() => generateQRCodeInBrowser(baseUrl), 100);
}

function generateQRCodeInBrowser(text) {
    if (typeof QRCode === 'undefined') {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js';
        script.onload = () => createQRCode(text);
        script.onerror = () => createQRCodeFallback(text);
        document.head.appendChild(script);
    } else {
        createQRCode(text);
    }
}

function createQRCode(text) {
    const container = document.getElementById('qrCodeDisplay');
    if (!container) return;
    container.innerHTML = '';
    try {
        new QRCode(container, { text: text, width: 200, height: 200, colorDark: '#000000', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.H });
    } catch (error) {
        createQRCodeFallback(text);
    }
}

function createQRCodeFallback(text) {
    const container = document.getElementById('qrCodeDisplay');
    if (!container) return;
    container.innerHTML = `<canvas id="qrCanvas" width="200" height="200"></canvas><p style="font-size:10px;">${text.substring(0, 50)}</p>`;
    const canvas = document.getElementById('qrCanvas');
    if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, 200, 200);
        ctx.fillStyle = '#000';
        for (let i = 0; i < 200; i += 10) for (let j = 0; j < 200; j += 10) if ((Math.floor(i / 10) + Math.floor(j / 10)) % 2 === 0) ctx.fillRect(i, j, 9, 9);
        ctx.fillRect(0, 0, 40, 40);
        ctx.fillRect(160, 0, 40, 40);
        ctx.fillRect(0, 160, 40, 40);
        ctx.fillStyle = '#fff';
        ctx.fillRect(8, 8, 24, 24);
        ctx.fillRect(168, 8, 24, 24);
        ctx.fillRect(8, 168, 24, 24);
    }
}

function copySiteUrl() {
    const url = window.location.origin;
    navigator.clipboard.writeText(url).then(() => showToast('✅ Ссылка скопирована!')).catch(() => { alert('Ссылка: ' + url); });
}

function printQRCode() {
    const container = document.getElementById('qrCodeDisplay');
    if (!container) return;
    const win = window.open('', '_blank');
    win.document.write(`<html><head><title>QR-код TimurStore</title><style>body{text-align:center;padding:50px;}</style></head><body><h1>TimurStore</h1><div>${container.innerHTML}</div><p>${window.location.origin}</p><button onclick="window.print()">Печать</button></body></html>`);
    win.document.close();
}

function downloadQRCodeImage() {
    const container = document.getElementById('qrCodeDisplay');
    if (!container) return;
    const canvas = container.querySelector('canvas');
    const img = container.querySelector('img');
    if (canvas) { const link = document.createElement('a'); link.download = 'timurstore-qr.png'; link.href = canvas.toDataURL(); link.click(); }
    else if (img && img.src) { const link = document.createElement('a'); link.download = 'timurstore-qr.png'; link.href = img.src; link.click(); }
    else showToast('❌ Не удалось сохранить', 'error');
}

function closeQRModal() { document.getElementById('qrModal')?.remove(); }
function showToast(msg, type = 'success') { alert(msg); }

function addQRButtonToNav() {
    const navLinks = document.querySelector('.nav-links');
    if (navLinks && !navLinks.querySelector('.qr-nav-btn')) {
        const btn = document.createElement('button');
        btn.className = 'btn btn-info qr-nav-btn';
        btn.style.cssText = 'background:rgba(255,255,255,0.2);margin-right:0.5rem;border:none;';
        btn.innerHTML = '<i class="fas fa-qrcode"></i> QR вход';
        btn.onclick = showQRCodeModal;
        const logoutBtn = navLinks.querySelector('#logoutBtn');
        if (logoutBtn) navLinks.insertBefore(btn, logoutBtn);
        else navLinks.appendChild(btn);
    }
}

// ========== ИМПОРТ ТОВАРОВ С OZON И WILDBERRIES ==========
const MarketplaceImporter = {
    getApiSettings(platform) { return Utils.getItem(`${platform}_api_settings`); },
    saveApiSettings(platform, settings) { Utils.setItem(`${platform}_api_settings`, settings); },
    
    async importFromOzon(limit = 20) {
        const settings = this.getApiSettings('ozon');
        if (!settings?.apiKey) throw new Error('Не настроены API ключи для Ozon');
        await delay(1000);
        const demoProducts = [
            { id: 'ozon_1001', name: 'Xiaomi Redmi Note 13 Pro', description: '8/256GB, 200MP камера', price: 29990, stock: 45, category: 'Смартфоны', image: 'images/products/xiaomi-redmi.jpg' },
            { id: 'ozon_1002', name: 'Sony WH-1000XM5', description: 'Беспроводные наушники', price: 27990, stock: 23, category: 'Аудиотехника', image: 'images/products/sony-headphones.jpg' },
            { id: 'ozon_1003', name: 'Yandex Station 2', description: 'Умная колонка с Алисой', price: 12990, stock: 67, category: 'Умный дом', image: 'images/products/yandex-station.jpg' },
            { id: 'ozon_1004', name: 'Mi Band 8', description: 'Фитнес-браслет', price: 3990, stock: 120, category: 'Гаджеты', image: 'images/products/miband.jpg' }
        ].slice(0, limit);
        return this.processProducts(demoProducts, 'ozon_id', 'ozon');
    },
    
    async importFromWildberries(query = '', limit = 20) {
        const settings = this.getApiSettings('wildberries');
        if (!settings?.apiKey) throw new Error('Не настроены API ключи для Wildberries');
        await delay(1000);
        let demoProducts = [
            { id: 'wb_2001', name: 'Honor MagicBook X16', description: '16", Intel Core i5, 16GB', price: 59990, stock: 28, category: 'Ноутбуки', image: 'images/products/honor-magicbook.jpg' },
            { id: 'wb_2002', name: 'Huawei MatePad 11', description: '11" 120Hz, 6GB RAM', price: 34990, stock: 34, category: 'Планшеты', image: 'images/products/huawei-matepad.jpg' },
            { id: 'wb_2003', name: 'Logitech G Pro X', description: 'Игровая мышь', price: 8990, stock: 52, category: 'Комплектующие', image: 'images/products/logitech-mouse.jpg' },
            { id: 'wb_2004', name: 'Samsung Odyssey G5', description: '34" изогнутый монитор', price: 39990, stock: 12, category: 'Мониторы', image: 'images/products/samsung-monitor.jpg' }
        ];
        if (query) demoProducts = demoProducts.filter(p => p.name.toLowerCase().includes(query.toLowerCase()));
        return this.processProducts(demoProducts.slice(0, limit), 'wildberries_id', 'wildberries');
    },
    
    processProducts(products, idField, marketplace) {
        let added = 0, updated = 0;
        for (const p of products) {
            const existing = DB.getProducts().find(prod => prod[idField] === p.id);
            const productData = { name: p.name, description: p.description, price: p.price, category: p.category, stock: p.stock, image: p.image, supplier_id: 'supplier-1', [idField]: p.id, marketplace: marketplace, last_sync: new Date().toISOString() };
            if (existing) { DB.updateProduct(existing.id, productData); updated++; }
            else { DB.createProduct(productData); added++; }
        }
        this.addImportLog(marketplace, added, updated);
        return { success: true, added, updated, total: products.length };
    },
    
    addImportLog(platform, added, updated) {
        if (!DB.data.import_logs) DB.data.import_logs = [];
        DB.data.import_logs.unshift({ id: 'import_' + Date.now(), platform, added, updated, timestamp: new Date().toISOString(), user_id: checkAuth()?.id });
        if (DB.data.import_logs.length > 100) DB.data.import_logs = DB.data.import_logs.slice(0, 100);
        DB.saveData();
    },
    
    showImportModal() {
        const logs = (DB.data.import_logs || []).slice(0, 10);
        const modalHtml = `
            <div id="importModal" class="modal" style="display: block;">
                <div class="modal-content" style="max-width: 500px; margin: 5% auto;">
                    <span onclick="closeImportModal()" style="float: right; cursor: pointer;">&times;</span>
                    <h2><i class="fas fa-download"></i> Импорт товаров</h2>
                    <div style="background:linear-gradient(135deg,#0050FF,#00A3FF);color:white;padding:15px;border-radius:10px;margin:15px 0;">
                        <h3 style="color:white;"><i class="fab fa-ozon"></i> Ozon</h3>
                        <input type="number" id="ozonLimit" class="form-control" value="20" min="1" max="100">
                        <button class="btn btn-primary" style="margin-top:10px;background:white;color:#0050FF;" onclick="startOzonImport()">Импортировать</button>
                    </div>
                    <div style="background:linear-gradient(135deg,#0073C8,#00A0E8);color:white;padding:15px;border-radius:10px;">
                        <h3 style="color:white;"><i class="fab fa-wildberries"></i> Wildberries</h3>
                        <input type="text" id="wbQuery" class="form-control" placeholder="Поиск">
                        <input type="number" id="wbLimit" class="form-control" value="20" min="1" max="100" style="margin-top:10px;">
                        <button class="btn btn-primary" style="margin-top:10px;background:white;color:#0073C8;" onclick="startWildberriesImport()">Импортировать</button>
                    </div>
                    <div id="importProgress" style="display:none;text-align:center;margin:20px;"><div class="spinner"></div><p>Импорт...</p></div>
                    <div style="max-height:200px;overflow-y:auto;margin-top:15px;">${logs.map(l => `<div style="padding:8px;border-bottom:1px solid #eee;">${new Date(l.timestamp).toLocaleString()} - ${l.platform} ➕ ${l.added} 🔄 ${l.updated}</div>`).join('')}</div>
                </div>
            </div>`;
        const old = document.getElementById('importModal');
        if (old) old.remove();
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    },
    
    showImportSettingsModal() {
        const ozon = this.getApiSettings('ozon') || {};
        const wb = this.getApiSettings('wildberries') || {};
        const modalHtml = `
            <div id="importSettingsModal" class="modal" style="display: block;">
                <div class="modal-content" style="max-width: 550px; margin: 5% auto;">
                    <span onclick="closeImportSettingsModal()" style="float: right; cursor: pointer;">&times;</span>
                    <h2><i class="fas fa-key"></i> API Ключи</h2>
                    <div style="padding:15px;background:#f8f9fa;border-radius:10px;margin:15px 0;">
                        <h3><i class="fab fa-ozon"></i> Ozon</h3>
                        <input type="text" id="ozonClientId" class="form-control" placeholder="Client-Id" value="${ozon.clientId || ''}">
                        <input type="password" id="ozonApiKey" class="form-control" style="margin-top:10px;" placeholder="API-Key" value="${ozon.apiKey || ''}">
                    </div>
                    <div style="padding:15px;background:#f8f9fa;border-radius:10px;">
                        <h3><i class="fab fa-wildberries"></i> Wildberries</h3>
                        <input type="password" id="wbApiKey" class="form-control" placeholder="API-Key" value="${wb.apiKey || ''}">
                    </div>
                    <button class="btn btn-success" style="margin-top:15px;" onclick="saveImportSettings()">Сохранить</button>
                    <button class="btn btn-secondary" onclick="closeImportSettingsModal()">Отмена</button>
                </div>
            </div>`;
        const old = document.getElementById('importSettingsModal');
        if (old) old.remove();
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    }
};

async function startOzonImport() {
    const limit = parseInt(document.getElementById('ozonLimit')?.value || 20);
    showImportProgress(true);
    try {
        const result = await MarketplaceImporter.importFromOzon(limit);
        alert(`✅ Импорт завершен!\nДобавлено: ${result.added}\nОбновлено: ${result.updated}`);
        loadProducts();
    } catch (e) { alert('❌ Ошибка: ' + e.message); }
    finally { showImportProgress(false); closeImportModal(); }
}

async function startWildberriesImport() {
    const query = document.getElementById('wbQuery')?.value || '';
    const limit = parseInt(document.getElementById('wbLimit')?.value || 20);
    showImportProgress(true);
    try {
        const result = await MarketplaceImporter.importFromWildberries(query, limit);
        alert(`✅ Импорт завершен!\nДобавлено: ${result.added}\nОбновлено: ${result.updated}`);
        loadProducts();
    } catch (e) { alert('❌ Ошибка: ' + e.message); }
    finally { showImportProgress(false); closeImportModal(); }
}

function saveImportSettings() {
    MarketplaceImporter.saveApiSettings('ozon', { clientId: document.getElementById('ozonClientId')?.value || '', apiKey: document.getElementById('ozonApiKey')?.value || '' });
    MarketplaceImporter.saveApiSettings('wildberries', { apiKey: document.getElementById('wbApiKey')?.value || '' });
    closeImportSettingsModal();
    alert('✅ Настройки сохранены!');
}

function showImportProgress(show) {
    const div = document.getElementById('importProgress');
    if (div) div.style.display = show ? 'block' : 'none';
}
function closeImportModal() { document.getElementById('importModal')?.remove(); }
function closeImportSettingsModal() { document.getElementById('importSettingsModal')?.remove(); }

function addImportButtons() {
    const dashboard = document.getElementById('dashboard');
    if (!dashboard) return;
    const actions = dashboard.querySelector('.quick-actions');
    if (actions && !actions.querySelector('.import-marketplace-btn')) {
        actions.insertAdjacentHTML('beforeend', `
            <button class="btn btn-info" onclick="MarketplaceImporter.showImportModal()" style="background:linear-gradient(135deg,#0050FF,#0073C8);"><i class="fas fa-cloud-download-alt"></i> Импорт товаров</button>
            <button class="btn btn-secondary" onclick="MarketplaceImporter.showImportSettingsModal()"><i class="fas fa-key"></i> API Ключи</button>
        `);
    }
}