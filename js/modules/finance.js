// finance.js - Финансовый модуль
console.log('💰 finance.js загружен');

class FinanceManager {
    constructor() {
        this.transactions = [];
        this.categories = [];
        this.bankAccounts = [];
        this.taxRates = [];
        this.loadData();
        this.initDefaultData();
    }
    
    loadData() {
        const db = DB;
        this.transactions = db.data.finance_transactions || [];
        this.categories = db.data.finance_categories || [];
        this.bankAccounts = db.data.bank_accounts || [];
        this.taxRates = db.data.tax_rates || [];
    }
    
    saveData() {
        DB.data.finance_transactions = this.transactions;
        DB.data.finance_categories = this.categories;
        DB.data.bank_accounts = this.bankAccounts;
        DB.data.tax_rates = this.taxRates;
        DB.saveData();
    }
    
    initDefaultData() {
        // Инициализация категорий расходов/доходов
        if (this.categories.length === 0) {
            this.categories = [
                { id: 'cat-1', name: 'Выручка от продаж', type: 'income', color: '#27ae60' },
                { id: 'cat-2', name: 'Закупка товаров', type: 'expense', color: '#e74c3c' },
                { id: 'cat-3', name: 'Аренда', type: 'expense', color: '#f39c12' },
                { id: 'cat-4', name: 'Зарплата', type: 'expense', color: '#3498db' },
                { id: 'cat-5', name: 'Налоги', type: 'expense', color: '#9b59b6' },
                { id: 'cat-6', name: 'Маркетинг', type: 'expense', color: '#1abc9c' },
                { id: 'cat-7', name: 'Транспорт', type: 'expense', color: '#e67e22' },
                { id: 'cat-8', name: 'Прочие расходы', type: 'expense', color: '#95a5a6' },
            ];
        }
        
        // Инициализация банковских счетов
        if (this.bankAccounts.length === 0) {
            this.bankAccounts = [
                {
                    id: 'bank-1',
                    name: 'Основной расчетный счет',
                    bank: 'Сбербанк',
                    account: '40702810123450001234',
                    bic: '044525225',
                    balance: 1500000,
                    currency: 'RUB',
                    is_active: true
                },
                {
                    id: 'bank-2',
                    name: 'Валютный счет',
                    bank: 'ВТБ',
                    account: '40702840123450004321',
                    bic: '044525745',
                    balance: 50000,
                    currency: 'USD',
                    is_active: true
                },
                {
                    id: 'bank-3',
                    name: 'Касса предприятия',
                    bank: 'Наличные',
                    account: 'CASH-001',
                    bic: '',
                    balance: 100000,
                    currency: 'RUB',
                    is_active: true
                }
            ];
        }
        
        // Инициализация налоговых ставок
        if (this.taxRates.length === 0) {
            this.taxRates = [
                { id: 'tax-1', name: 'НДС 20%', rate: 20, type: 'vat' },
                { id: 'tax-2', name: 'НДС 10%', rate: 10, type: 'vat' },
                { id: 'tax-3', name: 'Налог на прибыль', rate: 20, type: 'profit' },
                { id: 'tax-4', name: 'УСН 6%', rate: 6, type: 'usn' },
                { id: 'tax-5', name: 'УСН 15%', rate: 15, type: 'usn' },
                { id: 'tax-6', name: 'НДФЛ', rate: 13, type: 'personal' },
            ];
        }
        
        this.saveData();
    }
    
    // ========== ОСНОВНЫЕ ФИНАНСОВЫЕ ОТЧЕТЫ ==========
    
    /**
     * Отчет о прибылях и убытках (P&L)
     * @param {string} dateFrom - Начальная дата
     * @param {string} dateTo - Конечная дата
     * @returns {object} - Отчет P&L
     */
    getProfitLoss(dateFrom, dateTo) {
        const start = dateFrom ? new Date(dateFrom) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        const end = dateTo ? new Date(dateTo) : new Date();
        
        // Доходы
        const revenue = this.getRevenue(start, end);
        
        // Расходы
        const expenses = this.getExpenses(start, end);
        
        // Налоги
        const taxes = this.calculateTaxes(revenue - expenses);
        
        // Чистая прибыль
        const netProfit = revenue - expenses - taxes;
        
        // Маржинальность
        const margin = revenue > 0 ? (netProfit / revenue * 100).toFixed(2) : 0;
        
        // Разбивка по категориям
        const revenueByCategory = this.getTransactionsByCategory('income', start, end);
        const expensesByCategory = this.getTransactionsByCategory('expense', start, end);
        
        return {
            period: {
                from: start.toISOString().split('T')[0],
                to: end.toISOString().split('T')[0]
            },
            revenue: {
                total: revenue,
                by_category: revenueByCategory
            },
            expenses: {
                total: expenses,
                by_category: expensesByCategory
            },
            taxes: taxes,
            net_profit: netProfit,
            margin: margin + '%'
        };
    }
    
    /**
     * Получение выручки за период
     */
    getRevenue(start, end) {
        // Выручка из заказов
        const orders = DB.getOrders().filter(o => {
            const orderDate = new Date(o.created_at);
            return o.status === 'completed' && 
                   orderDate >= start && 
                   orderDate <= end;
        });
        
        let revenue = 0;
        orders.forEach(order => {
            const orderWithItems = DB.getOrderWithItems(order.id);
            revenue += orderWithItems?.total || 0;
        });
        
        // Добавляем ручные операции
        const manualIncome = this.transactions
            .filter(t => t.type === 'income' && 
                   new Date(t.date) >= start && 
                   new Date(t.date) <= end)
            .reduce((sum, t) => sum + t.amount, 0);
        
        return revenue + manualIncome;
    }
    
    /**
     * Получение расходов за период
     */
    getExpenses(start, end) {
        // Расходы на закупки
        const purchases = ProcurementManagerInstance?.supplierOrders
            .filter(o => o.status === 'completed' && 
                   new Date(o.created_at) >= start && 
                   new Date(o.created_at) <= end)
            .reduce((sum, o) => sum + o.total, 0) || 0;
        
        // Ручные расходы
        const manualExpenses = this.transactions
            .filter(t => t.type === 'expense' && 
                   new Date(t.date) >= start && 
                   new Date(t.date) <= end)
            .reduce((sum, t) => sum + t.amount, 0);
        
        return purchases + manualExpenses;
    }
    
    /**
     * Расчет налогов
     */
    calculateTaxes(profit) {
        if (profit <= 0) return 0;
        
        // Упрощенная система (можно заменить на реальные настройки)
        const taxRate = this.taxRates.find(t => t.type === 'usn')?.rate || 6;
        return profit * taxRate / 100;
    }
    
    /**
     * Получение транзакций по категориям
     */
    getTransactionsByCategory(type, start, end) {
        const result = {};
        
        this.transactions
            .filter(t => t.type === type && 
                   new Date(t.date) >= start && 
                   new Date(t.date) <= end)
            .forEach(t => {
                const catName = this.categories.find(c => c.id === t.category_id)?.name || 'Прочее';
                result[catName] = (result[catName] || 0) + t.amount;
            });
        
        return result;
    }
    
    // ========== ПЛАТЕЖНЫЙ КАЛЕНДАРЬ ==========
    
    /**
     * Платежный календарь
     * @param {number} days - Количество дней для прогноза
     * @returns {object} - Платежный календарь
     */
    getPaymentCalendar(days = 30) {
        const today = new Date();
        const calendar = [];
        
        for (let i = 0; i < days; i++) {
            const date = new Date(today);
            date.setDate(today.getDate() + i);
            const dateStr = date.toISOString().split('T')[0];
            
            calendar.push({
                date: dateStr,
                weekday: date.toLocaleDateString('ru-RU', { weekday: 'short' }),
                incoming: this.getPlannedIncoming(date),
                outgoing: this.getPlannedOutgoing(date),
                balance: 0 // будет рассчитано ниже
            });
        }
        
        // Расчет баланса накопительно
        let runningBalance = this.getCurrentBalance();
        calendar.forEach(day => {
            runningBalance += day.incoming - day.outgoing;
            day.balance = runningBalance;
        });
        
        return calendar;
    }
    
    /**
     * Планируемые поступления
     */
    getPlannedIncoming(date) {
        let total = 0;
        
        // Ожидаемые оплаты от клиентов
        const pendingOrders = DB.getOrders().filter(o => 
            o.status === 'pending' || o.status === 'processing'
        );
        
        pendingOrders.forEach(order => {
            const orderWithItems = DB.getOrderWithItems(order.id);
            if (orderWithItems) {
                // Предполагаем, что заказы оплачиваются в среднем через 3 дня
                const orderDate = new Date(order.created_at);
                const expectedPayDate = new Date(orderDate);
                expectedPayDate.setDate(orderDate.getDate() + 3);
                
                if (expectedPayDate.toDateString() === date.toDateString()) {
                    total += orderWithItems.total;
                }
            }
        });
        
        return total;
    }
    
    /**
     * Планируемые расходы
     */
    getPlannedOutgoing(date) {
        let total = 0;
        
        // Заказы поставщикам
        const supplierOrders = ProcurementManagerInstance?.supplierOrders
            .filter(o => o.status === 'pending') || [];
        
        supplierOrders.forEach(order => {
            if (order.expected_date) {
                const expectedDate = new Date(order.expected_date);
                if (expectedDate.toDateString() === date.toDateString()) {
                    total += order.total;
                }
            }
        });
        
        // Регулярные платежи (аренда, зарплата)
        const regularPayments = this.transactions
            .filter(t => t.is_regular && t.next_date);
        
        regularPayments.forEach(payment => {
            const nextDate = new Date(payment.next_date);
            if (nextDate.toDateString() === date.toDateString()) {
                total += payment.amount;
            }
        });
        
        return total;
    }
    
    /**
     * Текущий баланс
     */
    getCurrentBalance() {
        return this.bankAccounts.reduce((sum, acc) => sum + acc.balance, 0);
    }
    
    // ========== НАЛОГОВЫЙ КАЛЕНДАРЬ ==========
    
    /**
     * Налоговый календарь
     * @returns {array} - Список налоговых событий
     */
    getTaxCalendar() {
        const today = new Date();
        const events = [];
        
        // Основные налоговые даты (можно загружать из настроек)
        const taxDates = [
            { name: 'НДС за прошлый квартал', date: '20-04', amount: 0 },
            { name: 'Налог на прибыль', date: '28-03', amount: 0 },
            { name: 'Страховые взносы', date: '15-03', amount: 0 },
            { name: 'НДФЛ', date: '15-03', amount: 0 },
            { name: 'УСН за 1 квартал', date: '25-04', amount: 0 },
            { name: 'УСН за 2 квартал', date: '25-07', amount: 0 },
            { name: 'УСН за 3 квартал', date: '25-10', amount: 0 },
            { name: 'УСН за год', date: '31-03', amount: 0 },
        ];
        
        taxDates.forEach(tax => {
            const [day, month] = tax.date.split('-');
            const taxDate = new Date(today.getFullYear(), parseInt(month) - 1, parseInt(day));
            
            // Если дата уже прошла в этом году, берем следующий год
            if (taxDate < today) {
                taxDate.setFullYear(today.getFullYear() + 1);
            }
            
            // Расчет суммы налога (упрощенно)
            const profit = this.getProfitLoss(
                new Date(today.getFullYear(), 0, 1).toISOString(),
                today.toISOString()
            );
            let amount = 0;
            
            if (tax.name.includes('НДС')) {
                amount = profit.revenue.total * 0.2; // 20% от выручки
            } else if (tax.name.includes('прибыль')) {
                amount = profit.net_profit * 0.2;
            } else if (tax.name.includes('УСН')) {
                amount = profit.revenue.total * 0.06;
            }
            
            const daysUntil = Math.ceil((taxDate - today) / (1000 * 60 * 60 * 24));
            
            events.push({
                name: tax.name,
                date: taxDate.toISOString().split('T')[0],
                amount: amount,
                days_left: daysUntil,
                status: daysUntil < 7 ? 'urgent' : daysUntil < 30 ? 'warning' : 'normal',
                paid: false
            });
        });
        
        return events.sort((a, b) => a.days_left - b.days_left);
    }
    
    // ========== УПРАВЛЕНИЕ ТРАНЗАКЦИЯМИ ==========
    
    /**
     * Добавление транзакции
     */
    addTransaction(transaction) {
        const newTransaction = {
            id: 'trans-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            ...transaction,
            created_at: new Date().toISOString(),
            created_by: Utils.getItem('currentUser')?.id
        };
        
        this.transactions.push(newTransaction);
        
        // Обновляем баланс счета
        const account = this.bankAccounts.find(a => a.id === transaction.account_id);
        if (account) {
            if (transaction.type === 'income') {
                account.balance += transaction.amount;
            } else {
                account.balance -= transaction.amount;
            }
        }
        
        this.saveData();
        
        SecurityAudit.log('finance.transaction_added', {
            transaction_id: newTransaction.id,
            amount: transaction.amount,
            type: transaction.type
        });
        
        return newTransaction;
    }
    
    /**
     * Получение транзакций с фильтрацией
     */
    getTransactions(filters = {}) {
        let results = [...this.transactions];
        
        if (filters.type) {
            results = results.filter(t => t.type === filters.type);
        }
        
        if (filters.account_id) {
            results = results.filter(t => t.account_id === filters.account_id);
        }
        
        if (filters.category_id) {
            results = results.filter(t => t.category_id === filters.category_id);
        }
        
        if (filters.date_from) {
            const from = new Date(filters.date_from);
            results = results.filter(t => new Date(t.date) >= from);
        }
        
        if (filters.date_to) {
            const to = new Date(filters.date_to);
            results = results.filter(t => new Date(t.date) <= to);
        }
        
        return results.sort((a, b) => new Date(b.date) - new Date(a.date));
    }
    
    // ========== ИНТЕГРАЦИЯ С БАНКАМИ ==========
    
    /**
     * Импорт банковской выписки
     * @param {string} accountId - ID счета
     * @param {array} statement - Массив операций из банка
     */
    importBankStatement(accountId, statement) {
        const account = this.bankAccounts.find(a => a.id === accountId);
        if (!account) return { success: false, error: 'Счет не найден' };
        
        let imported = 0;
        let duplicates = 0;
        
        statement.forEach(op => {
            // Проверяем дубликаты
            const exists = this.transactions.some(t => 
                t.bank_ref === op.ref || 
                (t.amount === op.amount && 
                 new Date(t.date).toDateString() === new Date(op.date).toDateString() &&
                 t.description === op.description)
            );
            
            if (!exists) {
                this.addTransaction({
                    account_id: accountId,
                    type: op.amount > 0 ? 'income' : 'expense',
                    amount: Math.abs(op.amount),
                    category_id: this.autoCategorize(op),
                    date: op.date,
                    description: op.description,
                    bank_ref: op.ref,
                    counterparty: op.counterparty
                });
                imported++;
            } else {
                duplicates++;
            }
        });
        
        this.saveData();
        
        return {
            success: true,
            imported: imported,
            duplicates: duplicates,
            total: statement.length
        };
    }
    
    /**
     * Автоматическая категоризация операций
     */
    autoCategorize(operation) {
        const text = (operation.description + ' ' + (operation.counterparty || '')).toLowerCase();
        
        // Простые правила
        if (text.includes('зарплат') || text.includes('зп ')) {
            return 'cat-4'; // Зарплата
        }
        if (text.includes('аренд')) {
            return 'cat-3'; // Аренда
        }
        if (text.includes('налог') || text.includes('фнс')) {
            return 'cat-5'; // Налоги
        }
        if (text.includes('реклам') || text.includes('яндекс') || text.includes('google')) {
            return 'cat-6'; // Маркетинг
        }
        if (text.includes('доставк') || text.includes('трансп')) {
            return 'cat-7'; // Транспорт
        }
        if (text.includes('поставщ') || text.includes('закуп')) {
            return 'cat-2'; // Закупки
        }
        
        return 'cat-8'; // Прочее
    }
    
    /**
     * Выгрузка реестра платежей
     */
    exportPaymentRegistry(accountId, payments) {
        const account = this.bankAccounts.find(a => a.id === accountId);
        
        // Формируем XML для банка (формат 1С:Предприятие)
        let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
        xml += '<ПлатежныйДокумент>\n';
        xml += `  <Счет>${account.account}</Счет>\n`;
        xml += `  <БИК>${account.bic}</БИК>\n`;
        xml += `  <Дата>${new Date().toISOString().split('T')[0]}</Дата>\n`;
        xml += '  <Платежи>\n';
        
        payments.forEach(p => {
            xml += '    <Платеж>\n';
            xml += `      <Получатель>${p.recipient}</Получатель>\n`;
            xml += `      <ИНН>${p.inn || ''}</ИНН>\n`;
            xml += `      <Счет>${p.account}</Счет>\n`;
            xml += `      <Сумма>${p.amount}</Сумма>\n`;
            xml += `      <Назначение>${p.purpose}</Назначение>\n`;
            xml += '    </Платеж>\n';
        });
        
        xml += '  </Платежи>\n';
        xml += '</ПлатежныйДокумент>';
        
        return xml;
    }
    
    /**
     * Автоматическая сверка оплат
     */
    autoReconcile() {
        const orders = DB.getOrders().filter(o => o.status === 'pending');
        let reconciled = 0;
        
        orders.forEach(order => {
            // Ищем платеж, соответствующий заказу
            const payment = this.transactions.find(t => 
                t.type === 'income' &&
                Math.abs(t.amount - (DB.getOrderWithItems(order.id)?.total || 0)) < 0.01 &&
                new Date(t.date) >= new Date(order.created_at)
            );
            
            if (payment) {
                // Отмечаем заказ как оплаченный
                DB.updateOrder(order.id, { 
                    status: 'processing',
                    payment_id: payment.id,
                    paid_at: new Date().toISOString()
                });
                
                // Связываем платеж с заказом
                payment.order_id = order.id;
                reconciled++;
            }
        });
        
        this.saveData();
        
        return { reconciled };
    }
    
    // ========== СТАТИСТИКА ==========
    
    /**
     * Получение финансовой статистики
     */
    getStats() {
        const today = new Date();
        const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
        const yearStart = new Date(today.getFullYear(), 0, 1);
        
        const monthPL = this.getProfitLoss(monthStart, today);
        const yearPL = this.getProfitLoss(yearStart, today);
        
        const calendar = this.getPaymentCalendar(7);
        const criticalDays = calendar.filter(d => d.balance < 0);
        
        const taxCalendar = this.getTaxCalendar();
        const urgentTaxes = taxCalendar.filter(t => t.status === 'urgent');
        
        return {
            current_balance: this.getCurrentBalance(),
            month: {
                revenue: monthPL.revenue.total,
                expenses: monthPL.expenses.total,
                profit: monthPL.net_profit,
                margin: monthPL.margin
            },
            year: {
                revenue: yearPL.revenue.total,
                expenses: yearPL.expenses.total,
                profit: yearPL.net_profit,
                margin: yearPL.margin
            },
            risks: {
                negative_balance_days: criticalDays.length,
                urgent_taxes: urgentTaxes.length,
                upcoming_payments: calendar.filter(d => d.outgoing > 0).length
            },
            accounts: this.bankAccounts.map(a => ({
                name: a.name,
                balance: a.balance,
                currency: a.currency
            }))
        };
    }
}

// Глобальный экземпляр
const FinanceManagerInstance = new FinanceManager();