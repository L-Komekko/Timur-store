// security.js - Безопасность и администрирование
console.log('security.js загружен');

class SecurityAudit {
    constructor() {
        this.auditLogs = [];
        this.userRoles = [];
        this.userPermissions = [];
        this.loginAttempts = {};
        this.loadData();
    }
    
    loadData() {
        const db = DB;
        this.auditLogs = db.data.audit_logs || [];
        this.userRoles = db.data.user_roles || [];
        this.userPermissions = db.data.user_permissions || [];
    }
    
    saveData() {
        DB.data.audit_logs = this.auditLogs;
        DB.data.user_roles = this.userRoles;
        DB.data.user_permissions = this.userPermissions;
        DB.saveData();
    }
    
    // Логирование действий
    log(action, details = {}) {
        const currentUser = Utils.getItem('currentUser');
        
        const logEntry = {
            id: 'audit-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            timestamp: new Date().toISOString(),
            user_id: currentUser?.id || 'system',
            user_email: currentUser?.email || 'system',
            user_role: currentUser?.role || 'system',
            action: action,
            details: details,
            ip_address: this.getClientIP(),
            user_agent: navigator.userAgent
        };
        
        this.auditLogs.push(logEntry);
        
        // Ограничиваем размер логов (храним последние 10000)
        if (this.auditLogs.length > 10000) {
            this.auditLogs = this.auditLogs.slice(-10000);
        }
        
        this.saveData();
        console.log(`[AUDIT] ${action}`, details);
        
        return logEntry;
    }
    
    // Получение логов с фильтрацией
    getLogs(filters = {}) {
        let logs = [...this.auditLogs];
        
        if (filters.user_id) {
            logs = logs.filter(l => l.user_id === filters.user_id);
        }
        
        if (filters.action) {
            logs = logs.filter(l => l.action.includes(filters.action));
        }
        
        if (filters.date_from) {
            const from = new Date(filters.date_from);
            logs = logs.filter(l => new Date(l.timestamp) >= from);
        }
        
        if (filters.date_to) {
            const to = new Date(filters.date_to);
            logs = logs.filter(l => new Date(l.timestamp) <= to);
        }
        
        return logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    }
    
    // Получение ролей пользователя
    getUserRole(userId) {
        const user = DB.getUsers().find(u => u.id === userId);
        if (!user) return null;
        
        return this.userRoles.find(r => r.code === user.role) || this.userRoles[0];
    }
    
    // Проверка прав доступа
    hasPermission(userId, permission) {
        const userRole = this.getUserRole(userId);
        if (!userRole) return false;
        
        // Админ имеет все права
        if (userRole.permissions.includes('*')) return true;
        
        // Проверяем конкретное право
        return userRole.permissions.some(p => {
            if (p === permission) return true;
            if (p.endsWith('.*')) {
                const base = p.replace('.*', '');
                return permission.startsWith(base);
            }
            return false;
        });
    }
    
    // Проверка нескольких прав
    hasAnyPermission(userId, permissions) {
        return permissions.some(p => this.hasPermission(userId, p));
    }
    
    hasAllPermissions(userId, permissions) {
        return permissions.every(p => this.hasPermission(userId, p));
    }
    
    // Создание новой роли
    createRole(roleData) {
        const role = {
            id: 'role-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            ...roleData,
            created_at: new Date().toISOString(),
            created_by: Utils.getItem('currentUser')?.id
        };
        
        this.userRoles.push(role);
        this.saveData();
        
        this.log('role.created', { role_id: role.id, role_name: role.name });
        
        return role;
    }
    
    // Обновление роли
    updateRole(roleId, updates) {
        const index = this.userRoles.findIndex(r => r.id === roleId);
        if (index !== -1) {
            this.userRoles[index] = { ...this.userRoles[index], ...updates };
            this.saveData();
            
            this.log('role.updated', { role_id: roleId, updates: Object.keys(updates) });
            
            return this.userRoles[index];
        }
        return null;
    }
    
    // Удаление роли
    deleteRole(roleId) {
        // Проверяем, есть ли пользователи с этой ролью
        const usersWithRole = DB.getUsers().filter(u => u.role === roleId);
        if (usersWithRole.length > 0) {
            throw new Error(`Невозможно удалить роль: ${usersWithRole.length} пользователей используют её`);
        }
        
        this.userRoles = this.userRoles.filter(r => r.id !== roleId);
        this.saveData();
        
        this.log('role.deleted', { role_id: roleId });
        
        return true;
    }
    
    // Защита от брутфорса
    checkLoginAttempts(email) {
        const now = Date.now();
        const attempts = this.loginAttempts[email] || [];
        
        // Очищаем старые попытки (старше 15 минут)
        const recentAttempts = attempts.filter(t => now - t < 15 * 60 * 1000);
        
        if (recentAttempts.length >= 5) {
            const oldestAttempt = recentAttempts[0];
            const timeToWait = 15 * 60 * 1000 - (now - oldestAttempt);
            
            if (timeToWait > 0) {
                return {
                    allowed: false,
                    waitMinutes: Math.ceil(timeToWait / 60000)
                };
            }
        }
        
        return { allowed: true };
    }
    
    // Регистрация попытки входа
    registerLoginAttempt(email, success) {
        if (!this.loginAttempts[email]) {
            this.loginAttempts[email] = [];
        }
        
        this.loginAttempts[email].push(Date.now());
        
        // Логируем неудачные попытки
        if (!success) {
            this.log('login.failed', { email });
            
            // Блокируем при 5+ попытках
            const { allowed, waitMinutes } = this.checkLoginAttempts(email);
            if (!allowed) {
                this.log('login.blocked', { 
                    email, 
                    reason: 'too_many_attempts',
                    wait_minutes: waitMinutes
                });
            }
        } else {
            // Очищаем попытки при успешном входе
            delete this.loginAttempts[email];
            this.log('login.success', { email });
        }
    }
    
    // Получение статистики безопасности
    getSecurityStats() {
        const now = new Date();
        const dayAgo = new Date(now.setDate(now.getDate() - 1));
        const weekAgo = new Date(now.setDate(now.getDate() - 7));
        
        const recentLogs = this.auditLogs.filter(l => new Date(l.timestamp) >= dayAgo);
        const weekLogs = this.auditLogs.filter(l => new Date(l.timestamp) >= weekAgo);
        
        const failedLogins = recentLogs.filter(l => 
            l.action === 'login.failed' || l.action === 'login.blocked'
        ).length;
        
        const criticalActions = recentLogs.filter(l => 
            ['user.deleted', 'role.deleted', 'settings.changed'].includes(l.action)
        ).length;
        
        return {
            total_logs: this.auditLogs.length,
            logs_today: recentLogs.length,
            logs_week: weekLogs.length,
            failed_logins_today: failedLogins,
            critical_actions_today: criticalActions,
            active_roles: this.userRoles.length,
            users_by_role: this.getUsersByRole()
        };
    }
    
    getUsersByRole() {
        const users = DB.getUsers();
        const stats = {};
        
        users.forEach(user => {
            const role = user.role || 'user';
            stats[role] = (stats[role] || 0) + 1;
        });
        
        return stats;
    }
    
    // Получение IP клиента (эмуляция)
    getClientIP() {
        // В реальном приложении берется из заголовков
        return '127.0.0.1';
    }
    
    // Двухфакторная аутентификация
    setup2FA(userId) {
        // Генерация секрета для Google Authenticator
        const secret = this.generateSecret();
        
        this.log('2fa.setup', { user_id: userId });
        
        return {
            secret: secret,
            qr_code: `otpauth://totp/TimurStore:${userId}?secret=${secret}&issuer=TimurStore`
        };
    }
    
    generateSecret() {
        // В реальном приложении используется crypto
        return Math.random().toString(36).substr(2, 16).toUpperCase();
    }
    
    verify2FA(userId, token) {
        // Здесь должна быть проверка кода
        this.log('2fa.verify', { user_id: userId, success: true });
        return true;
    }
    
    // Бэкап данных
    backupData() {
        const backup = {
            timestamp: new Date().toISOString(),
            data: DB.data,
            version: '1.0'
        };
        
        // Сохраняем в localStorage (в реальном приложении - на сервер)
        localStorage.setItem('backup_' + Date.now(), JSON.stringify(backup));
        
        this.log('backup.created', { size: JSON.stringify(backup).length });
        
        return backup;
    }
    
    // Восстановление из бэкапа
    restoreBackup(backupData) {
        try {
            DB.data = backupData.data;
            DB.saveData();
            
            this.log('backup.restored', { timestamp: backupData.timestamp });
            
            return true;
        } catch (error) {
            this.log('backup.restore_failed', { error: error.message });
            return false;
        }
    }
}

// Глобальный экземпляр
const SecurityAuditInstance = new SecurityAudit();

// Middleware для проверки прав
function checkPermission(permission) {
    return function(req, res, next) {
        const currentUser = Utils.getItem('currentUser');
        if (!currentUser) {
            window.location.href = 'login.html';
            return false;
        }
        
        if (!SecurityAuditInstance.hasPermission(currentUser.id, permission)) {
            alert('У вас нет прав для выполнения этого действия');
            return false;
        }
        
        return true;
    };
}