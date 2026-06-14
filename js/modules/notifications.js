// notifications.js - Система уведомлений
console.log('notifications.js загружен');

class NotificationSystem {
    constructor() {
        this.notifications = [];
        this.templates = [];
        this.channels = {
            email: this.sendEmail.bind(this),
            sms: this.sendSMS.bind(this),
            telegram: this.sendTelegram.bind(this),
            push: this.sendPush.bind(this)
        };
        this.loadData();
    }
    
    loadData() {
        const db = DB;
        this.notifications = db.data.notifications || [];
        this.templates = db.data.notification_templates || [];
    }
    
    saveData() {
        DB.data.notifications = this.notifications;
        DB.data.notification_templates = this.templates;
        DB.saveData();
    }
    
    // Создание уведомления
    create(data) {
        const notification = {
            id: 'notif-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            type: data.type || 'info',
            title: data.title,
            message: data.message,
            recipients: data.recipients || [],
            data: data.data || {},
            is_read: false,
            is_sent: false,
            created_at: new Date().toISOString(),
            scheduled_for: data.scheduled_for || new Date().toISOString()
        };
        
        this.notifications.push(notification);
        this.saveData();
        
        // Отправляем немедленно, если не запланировано
        if (!data.scheduled_for) {
            this.send(notification.id);
        }
        
        return notification;
    }
    
    // Отправка уведомления
    async send(notificationId) {
        const notification = this.notifications.find(n => n.id === notificationId);
        if (!notification) return false;
        
        const template = this.templates.find(t => t.code === notification.type);
        const channels = template?.channels || ['email'];
        
        notification.sent_at = new Date().toISOString();
        notification.is_sent = true;
        
        // Отправляем по каждому каналу
        for (const channel of channels) {
            if (this.channels[channel]) {
                try {
                    await this.channels[channel](notification);
                    notification[`${channel}_sent`] = true;
                } catch (error) {
                    console.error(`Ошибка отправки через ${channel}:`, error);
                    notification[`${channel}_error`] = error.message;
                }
            }
        }
        
        this.saveData();
        return notification;
    }
    
    // Отправка по шаблону
    sendFromTemplate(templateCode, recipient, data) {
        const template = this.templates.find(t => t.code === templateCode);
        if (!template) return null;
        
        let message = template.content;
        let subject = template.subject;
        
        // Заменяем переменные в шаблоне
        Object.keys(data).forEach(key => {
            const regex = new RegExp(`{${key}}`, 'g');
            message = message.replace(regex, data[key]);
            subject = subject.replace(regex, data[key]);
        });
        
        return this.create({
            type: templateCode,
            title: subject,
            message: message,
            recipients: [recipient],
            data: data
        });
    }
    
    // Каналы отправки
    async sendEmail(notification) {
        // Здесь должна быть реальная отправка email
        console.log(`📧 Email отправлен: ${notification.title}`);
        console.log(`Кому: ${notification.recipients.join(', ')}`);
        console.log(`Сообщение: ${notification.message}`);
        
        // Эмулируем задержку отправки
        await new Promise(resolve => setTimeout(resolve, 500));
        
        return true;
    }
    
    async sendSMS(notification) {
        // Здесь должна быть интеграция с SMS-шлюзом
        console.log(`📱 SMS отправлено: ${notification.message}`);
        await new Promise(resolve => setTimeout(resolve, 300));
        return true;
    }
    
    async sendTelegram(notification) {
        // Здесь должна быть интеграция с Telegram ботом
        console.log(`✈️ Telegram: ${notification.message}`);
        await new Promise(resolve => setTimeout(resolve, 200));
        return true;
    }
    
    async sendPush(notification) {
        // Здесь должна быть отправка push-уведомлений в браузер
        if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(notification.title, {
                body: notification.message,
                icon: '/images/logo.png'
            });
        }
        return true;
    }
    
    // Получение непрочитанных уведомлений для пользователя
    getUnread(userRole) {
        return this.notifications
            .filter(n => !n.is_read && n.recipients.includes(userRole))
            .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }
    
    // Получение всех уведомлений для пользователя
    getUserNotifications(userRole, limit = 50) {
        return this.notifications
            .filter(n => n.recipients.includes(userRole))
            .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
            .slice(0, limit);
    }
    
    // Отметить как прочитанное
    markAsRead(notificationId) {
        const notification = this.notifications.find(n => n.id === notificationId);
        if (notification) {
            notification.is_read = true;
            notification.read_at = new Date().toISOString();
            this.saveData();
        }
    }
    
    // Отметить все как прочитанные для пользователя
    markAllAsRead(userRole) {
        this.notifications.forEach(n => {
            if (n.recipients.includes(userRole) && !n.is_read) {
                n.is_read = true;
                n.read_at = new Date().toISOString();
            }
        });
        this.saveData();
    }
    
    // Создание уведомления о событии в системе
    onOrderCreated(order) {
        return this.sendFromTemplate('order.created', order.customer_email, {
            order_id: order.id,
            total: Utils.formatPrice(order.total)
        });
    }
    
    onOrderStatusChanged(order, oldStatus, newStatus) {
        return this.sendFromTemplate('order.status_changed', order.customer_email, {
            order_id: order.id,
            old_status: oldStatus,
            status: newStatus
        });
    }
    
    onStockLow(product, warehouse, quantity, minStock) {
        return this.create({
            type: 'stock.low',
            title: `Низкий остаток: ${product.name}`,
            message: `На складе ${warehouse.name} осталось ${quantity} шт. Минимальный порог: ${minStock}`,
            recipients: ['admin', 'warehouse'],
            data: {
                product_id: product.id,
                warehouse_id: warehouse.id,
                quantity: quantity,
                min_stock: minStock
            }
        });
    }
    
    // Получение статистики
    getStats() {
        const now = new Date();
        const today = new Date(now.setHours(0, 0, 0, 0));
        
        const todayNotifications = this.notifications.filter(n => 
            new Date(n.created_at) >= today
        ).length;
        
        const unread = this.notifications.filter(n => !n.is_read).length;
        
        return {
            total: this.notifications.length,
            today: todayNotifications,
            unread: unread,
            by_type: this.notifications.reduce((acc, n) => {
                acc[n.type] = (acc[n.type] || 0) + 1;
                return acc;
            }, {})
        };
    }
}

// Глобальный экземпляр
const NotificationSystemInstance = new NotificationSystem();