// db.js - Надежная база данных
console.log('db.js загружается...');

class Database {
    constructor() {
        console.log('Database constructor started');
        this.storageKey = 'ecommerce_database';
        this.data = this.loadData();
        console.log('Database initialized with:', {
            users: this.data.users.length,
            products: this.data.products.length
        });
        this.init();
    }

    loadData() {
        try {
            const stored = localStorage.getItem(this.storageKey);
            if (stored) {
                console.log('Loading existing data from localStorage');
                return JSON.parse(stored);
            }
        } catch (error) {
            console.error('Error loading data:', error);
        }
        
        console.log('Creating default data structure');
        // Возвращаем структуру по умолчанию
        return {
            users: [],
            products: [],
            customers: [],
            suppliers: [],
            orders: [],
            order_items: [],
            returns: [],
            finance_transactions: [],
            finance_categories: [],
            bank_accounts: [],
            tax_rates: []
            };
        if (!this.data.barcode_logs) {
    this.data.barcode_logs = [];
}
if (!this.data.reservations) {
    this.data.reservations = [];
}
if (!this.data.inventory_sessions) {
    this.data.inventory_sessions = [];
}
    }

    saveData() {
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(this.data));
            console.log('Data saved to localStorage');
            return true;
        } catch (error) {
            console.error('Error saving data:', error);
            return false;
        }
    }

    init() {
        console.log('Initializing database...');
        
        // Проверяем и создаем тестовые данные если нужно
        if (this.data.users.length === 0) {
            console.log('Creating sample data...');
            this.createSampleData();
        } else {
            console.log('Database already has data:', {
                users: this.data.users.length,
                products: this.data.products.length
            });
        }
    }

    createSampleData() {
        // Создаем администратора
        const adminUser = {
            id: 'admin-1',
            email: 'admin@example.com',
            password: 'admin123',
            role: 'admin',
            full_name: 'Администратор Системы',
            created_at: new Date().toISOString()
        };
        this.data.users.push(adminUser);

        // Создаем обычного пользователя
        const regularUser = {
            id: 'user-1',
            email: 'user@example.com',
            password: 'user123',
            role: 'user',
            full_name: 'Тестовый Пользователь',
            created_at: new Date().toISOString()
        };
        this.data.users.push(regularUser);

        // Создаем поставщиков
        const supplier1 = {
            id: 'supplier-1',
            name: 'ТехноПоставка',
            contact_person: 'Иван Петров',
            email: 'info@technosupply.ru',
            phone: '+7 (495) 123-45-67',
            address: 'Москва, ул. Техническая, 15'
        };
        this.data.suppliers.push(supplier1);

        const supplier2 = {
            id: 'supplier-2',
            name: 'ОфисМир',
            contact_person: 'Мария Сидорова',
            email: 'sales@officemir.ru',
            phone: '+7 (495) 765-43-21',
            address: 'Москва, пр. Офисный, 42'
        };
        this.data.suppliers.push(supplier2);

        // Создаем товары
        // Создаем товары (РАСШИРЕННЫЙ СПИСОК)
const products = [
    // Существующие товары
    {
        id: 'prod-1',
        name: 'Ноутбук Dell XPS 13',
        description: '13-дюймовый ноутбук с процессором Intel Core i7, 16GB RAM, 512GB SSD',
        price: 89990,
        category: 'Ноутбуки',
        stock: 15,
        supplier_id: 'supplier-1',
        image: 'images/products/laptop-dell.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-001',
        last_sync: new Date().toISOString()
    },
    {
        id: 'prod-2',
        name: 'iPhone 15 Pro',
        description: 'Смартфон Apple с камерой 48 МП, A17 Pro, 256GB',
        price: 99990,
        category: 'Смартфоны',
        stock: 8,
        supplier_id: 'supplier-1',
        image: 'images/products/iphone-15.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-002',
        last_sync: new Date().toISOString()
    },
    {
        id: 'prod-3',
        name: 'Офисное кресло',
        description: 'Эргономичное офисное кресло с поддержкой спины и подголовником',
        price: 15990,
        category: 'Мебель',
        stock: 25,
        supplier_id: 'supplier-2',
        image: 'images/products/office-chair.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-003',
        last_sync: new Date().toISOString()
    },
    
    // НОВЫЕ ТОВАРЫ:
    
    // Электронные часы
    {
        id: 'prod-4',
        name: 'Apple Watch Series 9',
        description: 'Умные часы с дисплеем Always-On, пульсометром и GPS',
        price: 34990,
        category: 'Электроника',
        stock: 12,
        supplier_id: 'supplier-1',
        image: 'images/products/apple-watch.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-004',
        last_sync: new Date().toISOString()
    },
    {
        id: 'prod-5',
        name: 'Samsung Galaxy Watch 6',
        description: 'Умные часы на Wear OS, измерение состава тела, GPS',
        price: 24990,
        category: 'Электроника',
        stock: 18,
        supplier_id: 'supplier-1',
        image: 'images/products/galaxy-watch.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-005',
        last_sync: new Date().toISOString()
    },
    {
        id: 'prod-6',
        name: 'Garmin Fenix 7',
        description: 'Многофункциональные спортивные часы с GPS и пульсометром',
        price: 54990,
        category: 'Электроника',
        stock: 5,
        supplier_id: 'supplier-1',
        image: 'images/products/garmin-fenix.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-006',
        last_sync: new Date().toISOString()
    },
    
    // Планшеты
    {
        id: 'prod-7',
        name: 'iPad Pro 12.9"',
        description: 'Планшет Apple с чипом M2, 128GB, поддержка Apple Pencil',
        price: 89990,
        category: 'Планшеты',
        stock: 7,
        supplier_id: 'supplier-1',
        image: 'images/products/ipad-pro.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-007',
        last_sync: new Date().toISOString()
    },
    {
        id: 'prod-8',
        name: 'Samsung Tab S9 Ultra',
        description: 'Планшет с 14.6" AMOLED экраном, S Pen в комплекте',
        price: 79990,
        category: 'Планшеты',
        stock: 6,
        supplier_id: 'supplier-1',
        image: 'images/products/samsung-tab.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-008',
        last_sync: new Date().toISOString()
    },
    {
        id: 'prod-9',
        name: 'Xiaomi Pad 6',
        description: 'Бюджетный планшет с 11" экраном 144Hz',
        price: 24990,
        category: 'Планшеты',
        stock: 20,
        supplier_id: 'supplier-1',
        image: 'images/products/xiaomi-pad.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-009',
        last_sync: new Date().toISOString()
    },
    
    // Системные блоки
    {
        id: 'prod-10',
        name: 'Игровой ПК RTX 4070',
        description: 'Системный блок с Intel i7, 32GB RAM, RTX 4070, 1TB SSD',
        price: 149990,
        category: 'Компьютеры',
        stock: 4,
        supplier_id: 'supplier-1',
        image: 'images/products/gaming-pc.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-010',
        last_sync: new Date().toISOString()
    },
    {
        id: 'prod-11',
        name: 'Офисный ПК Intel i5',
        description: 'Системный блок для работы, 16GB RAM, 512GB SSD',
        price: 45990,
        category: 'Компьютеры',
        stock: 10,
        supplier_id: 'supplier-1',
        image: 'images/products/office-pc.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-011',
        last_sync: new Date().toISOString()
    },
    {
        id: 'prod-12',
        name: 'Mac Studio M2 Max',
        description: 'Мощный мини-компьютер для профессионалов',
        price: 199990,
        category: 'Компьютеры',
        stock: 3,
        supplier_id: 'supplier-1',
        image: 'images/products/mac-studio.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-012',
        last_sync: new Date().toISOString()
    },
    
    // Принтеры
    {
        id: 'prod-13',
        name: 'Принтер HP LaserJet',
        description: 'Лазерный принтер для офиса, двусторонняя печать',
        price: 18990,
        category: 'Оргтехника',
        stock: 8,
        supplier_id: 'supplier-2',
        image: 'images/products/hp-printer.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-013',
        last_sync: new Date().toISOString()
    },
    {
        id: 'prod-14',
        name: 'МФУ Canon Pixma',
        description: 'Многофункциональное устройство: печать, сканирование, копирование',
        price: 12990,
        category: 'Оргтехника',
        stock: 12,
        supplier_id: 'supplier-2',
        image: 'images/products/canon-mfu.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-014',
        last_sync: new Date().toISOString()
    },
    {
        id: 'prod-15',
        name: '3D принтер Creality',
        description: '3D принтер для печати моделей и прототипов',
        price: 29990,
        category: 'Оргтехника',
        stock: 5,
        supplier_id: 'supplier-2',
        image: 'images/products/3d-printer.jpg',
        created_at: new Date().toISOString(),
        erp_id: 'ERP-PROD-015',
        last_sync: new Date().toISOString()
    }
];

        products.forEach(product => {
            this.data.products.push(product);
        });

        // Создаем клиентов для тестовых пользователей
        this.data.customers.push({
            id: 'customer-1',
            email: 'admin@example.com',
            full_name: 'Администратор Системы',
            phone: '',
            address: '',
            created_at: new Date().toISOString()
        });

        this.data.customers.push({
            id: 'customer-2',
            email: 'user@example.com',
            full_name: 'Тестовый Пользователь',
            phone: '',
            address: '',
            created_at: new Date().toISOString()
        });

        // Сохраняем данные
        this.saveData();
        console.log('Sample data created successfully');
    }

    // Users methods
    createUser(user) {
        if (!user.id) user.id = 'user-' + Date.now();
        if (!user.created_at) user.created_at = new Date().toISOString();
        
        this.data.users.push(user);
        this.saveData();
        return user;
    }

    getUserByEmail(email) {
        const user = this.data.users.find(u => u.email === email);
        console.log(`DB: Looking for user with email "${email}", found:`, user);
        return user;
    }

    getUsers() {
        return this.data.users;
    }

    // Products methods
    createProduct(product) {
        if (!product.id) product.id = 'prod-' + Date.now();
        if (!product.created_at) product.created_at = new Date().toISOString();
        
        this.data.products.push(product);
        this.saveData();
        return product;
    }

    getProducts() {
        return this.data.products;
    }

    updateProduct(id, updates) {
        const index = this.data.products.findIndex(p => p.id === id);
        if (index !== -1) {
            this.data.products[index] = { ...this.data.products[index], ...updates };
            this.saveData();
            return this.data.products[index];
        }
        return null;
    }

    deleteProduct(id) {
        this.data.products = this.data.products.filter(p => p.id !== id);
        this.saveData();
        return true;
    }

    // Customers methods
    createCustomer(customer) {
        if (!customer.id) customer.id = 'customer-' + Date.now();
        if (!customer.created_at) customer.created_at = new Date().toISOString();
        
        this.data.customers.push(customer);
        this.saveData();
        return customer;
    }

    getCustomers() {
        return this.data.customers;
    }

    updateCustomer(id, updates) {
        const index = this.data.customers.findIndex(c => c.id === id);
        if (index !== -1) {
            this.data.customers[index] = { ...this.data.customers[index], ...updates };
            this.saveData();
            return this.data.customers[index];
        }
        return null;
    }

    deleteCustomer(id) {
        this.data.customers = this.data.customers.filter(c => c.id !== id);
        this.saveData();
        return true;
    }

    // Suppliers methods
    createSupplier(supplier) {
        if (!supplier.id) supplier.id = 'supplier-' + Date.now();
        this.data.suppliers.push(supplier);
        this.saveData();
        return supplier;
    }

    getSuppliers() {
        return this.data.suppliers;
    }

    updateSupplier(id, updates) {
        const index = this.data.suppliers.findIndex(s => s.id === id);
        if (index !== -1) {
            this.data.suppliers[index] = { ...this.data.suppliers[index], ...updates };
            this.saveData();
            return this.data.suppliers[index];
        }
        return null;
    }

    deleteSupplier(id) {
        this.data.suppliers = this.data.suppliers.filter(s => s.id !== id);
        this.saveData();
        return true;
    }

    // Orders methods
    createOrder(order) {
        if (!order.id) order.id = 'order-' + Date.now();
        if (!order.created_at) order.created_at = new Date().toISOString();
        order.status = order.status || 'pending';
        
        this.data.orders.push(order);
        this.saveData();
        return order;
    }

    getOrders() {
        return this.data.orders;
    }

    updateOrder(id, updates) {
        const index = this.data.orders.findIndex(o => o.id === id);
        if (index !== -1) {
            this.data.orders[index] = { ...this.data.orders[index], ...updates };
            this.saveData();
            return this.data.orders[index];
        }
        return null;
    }

    getOrdersByUser(userId) {
        return this.data.orders.filter(order => order.user_id === userId);
    }

    // Order Items methods
    createOrderItem(orderItem) {
        if (!orderItem.id) orderItem.id = 'order-item-' + Date.now();
        this.data.order_items.push(orderItem);
        this.saveData();
        return orderItem;
    }

    getOrderItems() {
        return this.data.order_items;
    }

    getOrderItemsByOrder(orderId) {
        return this.data.order_items.filter(oi => oi.order_id === orderId);
    }

    getOrderWithItems(orderId) {
        const order = this.data.orders.find(o => o.id === orderId);
        if (!order) return null;

        const orderItems = this.getOrderItemsByOrder(orderId);
        const products = this.getProducts();

        const itemsWithDetails = orderItems.map(oi => {
            const product = products.find(p => p.id === oi.product_id);
            return {
                ...oi,
                product_name: product ? product.name : 'Товар не найден',
                product_price: product ? product.price : 0,
                product_data: product
            };
        });

        const total = itemsWithDetails.reduce((sum, item) => sum + (item.quantity * item.product_price), 0);

        return {
            ...order,
            items: itemsWithDetails,
            total: total
        };
    }

    getUserOrders(userId) {
        const orders = this.getOrdersByUser(userId);
        return orders.map(order => this.getOrderWithItems(order.id));
    }

    // Returns methods
    createReturn(returnData) {
        if (!returnData.id) returnData.id = 'return-' + Date.now();
        if (!returnData.created_at) returnData.created_at = new Date().toISOString();
        
        this.data.returns.push(returnData);
        this.saveData();
        return returnData;
    }

    getReturns() {
        return this.data.returns || [];
    }

    updateReturn(id, updates) {
        if (!this.data.returns) return null;
        
        const index = this.data.returns.findIndex(r => r.id === id);
        if (index !== -1) {
            this.data.returns[index] = { ...this.data.returns[index], ...updates };
            this.saveData();
            return this.data.returns[index];
        }
        return null;
    }

    // Debug method
    debug() {
        console.log('=== DATABASE DEBUG INFO ===');
        console.log('Total users:', this.data.users.length);
        console.log('Users:', this.data.users);
        console.log('Total products:', this.data.products.length);
        console.log('Storage key:', this.storageKey);
        console.log('===========================');
    }
}

// Создаем глобальный экземпляр базы данных
console.log('Creating database instance...');
const DB = new Database();
console.log('Database created successfully');

// Добавляем глобальную функцию для отладки
window.debugDatabase = function() {
    DB.debug();
};