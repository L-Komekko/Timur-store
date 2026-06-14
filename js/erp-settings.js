// erp-settings.js - Полная страница настроек ERP интеграции
console.log('erp-settings.js loaded');

let currentUser = null;

document.addEventListener('DOMContentLoaded', function() {
    initializeERPSettings();
});

function initializeERPSettings() {
    currentUser = Utils.getItem('currentUser');
    
    if (!currentUser || currentUser.role !== 'admin') {
        window.location.href = 'login.html';
        return;
    }
    
    document.getElementById('adminEmail').textContent = currentUser.email;
    
    initTabs();
    loadConnectionsList();
    loadSyncStats();
    loadQueueStats();
    startAutoRefresh();
    
    // Обработчики
    document.getElementById('logoutBtn')?.addEventListener('click', logout);
    document.getElementById('refreshStatsBtn')?.addEventListener('click', () => {
        loadSyncStats();
        loadQueueStats();
    });
    document.getElementById('clearLogsBtn')?.addEventListener('click', clearAllLogs);
}

function initTabs() {
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach(tab => {
        tab.addEventListener('click', function() {
            tabs.forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            this.classList.add('active');
            const tabId = this.getAttribute('data-tab');
            document.getElementById(tabId).classList.add('active');
            
            if (tabId === 'logs') loadSyncLogs();
            if (tabId === 'queue') loadQueueDetails();
            if (tabId === 'webhooks') loadWebhooks();
        });
    });
}

// ========== УПРАВЛЕНИЕ ПОДКЛЮЧЕНИЯМИ ==========

function loadConnectionsList() {
    const connections = AdvancedERPIntegrationInstance.getConnectionsStats();
    const container = document.getElementById('connectionsList');
    
    if (!container) return;
    
    if (connections.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <p>Нет настроенных подключений к ERP</p>
                <button class="btn btn-primary" onclick="showAddConnectionModal()">
                    <i class="fas fa-plus"></i> Добавить подключение
                </button>
            </div>
        `;
        return;
    }
    
    container.innerHTML = connections.map(conn => `
        <div class="connection-card card">
            <div class="connection-header">
                <div class="connection-info">
                    <h3>
                        <i class="fas ${getConnectionIcon(conn.type)}"></i>
                        ${escapeHtml(conn.name)}
                        <span class="connection-status ${conn.is_active ? 'active' : 'inactive'}">
                            ${conn.is_active ? '🟢 Активно' : '🔴 Неактивно'}
                        </span>
                    </h3>
                    <p>Тип: ${getConnectionTypeName(conn.type)}</p>
                    <p>Последняя синхронизация: ${conn.last_sync ? new Date(conn.last_sync).toLocaleString() : 'Никогда'}</p>
                    <p>В очереди: ${conn.pending_queue} / Ошибок: ${conn.failed_queue}</p>
                </div>
                <div class="connection-actions">
                    <button class="btn btn-sm btn-info" onclick="testConnection('${conn.id}')">
                        <i class="fas fa-vial"></i> Тест
                    </button>
                    <button class="btn btn-sm btn-success" onclick="startFullSync('${conn.id}')">
                        <i class="fas fa-sync"></i> Синхр.
                    </button>
                    <button class="btn btn-sm btn-warning" onclick="editConnection('${conn.id}')">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-sm btn-danger" onclick="deleteConnection('${conn.id}')">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
            <div class="connection-stats">
                <div class="stat">📊 Синхронизаций: ${conn.sync_count}</div>
                ${conn.last_log ? `<div class="stat">📋 Последний лог: ${conn.last_log.message}</div>` : ''}
            </div>
        </div>
    `).join('');
}

function getConnectionIcon(type) {
    const icons = {
        '1c': 'fa-building',
        'sap': 'fa-database',
        'odoo': 'fa-cube',
        'custom': 'fa-plug'
    };
    return icons[type] || 'fa-cloud';
}

function getConnectionTypeName(type) {
    const names = {
        '1c': '1С:Предприятие',
        'sap': 'SAP ERP',
        'odoo': 'Odoo',
        'custom': 'Custom API'
    };
    return names[type] || type;
}

function showAddConnectionModal() {
    const modalHtml = `
        <div id="connectionModal" class="modal" style="display: block;">
            <div class="modal-content" style="max-width: 550px;">
                <span onclick="closeConnectionModal()" style="float: right; cursor: pointer;">&times;</span>
                <h2><i class="fas fa-plug"></i> Новое подключение к ERP</h2>
                <form id="connectionForm">
                    <div class="form-group">
                        <label>Название подключения:</label>
                        <input type="text" id="connName" class="form-control" required>
                    </div>
                    <div class="form-group">
                        <label>Тип ERP:</label>
                        <select id="connType" class="form-control" onchange="onConnectionTypeChange()">
                            <option value="1c">1С:Предприятие</option>
                            <option value="sap">SAP ERP</option>
                            <option value="odoo">Odoo</option>
                            <option value="custom">Custom API</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>API URL:</label>
                        <input type="url" id="connApiUrl" class="form-control" placeholder="https://api.erp.company.com/v1" required>
                    </div>
                    <div class="form-group">
                        <label>API Key (Bearer токен):</label>
                        <input type="password" id="connApiKey" class="form-control">
                    </div>
                    <div class="form-group">
                        <label>Имя пользователя:</label>
                        <input type="text" id="connUsername" class="form-control">
                    </div>
                    <div class="form-group">
                        <label>Пароль:</label>
                        <input type="password" id="connPassword" class="form-control">
                    </div>
                    <div class="form-group">
                        <label>Таймаут (мс):</label>
                        <input type="number" id="connTimeout" class="form-control" value="30000">
                    </div>
                    <div class="form-group">
                        <label>Интервал синхронизации (минут):</label>
                        <input type="number" id="connInterval" class="form-control" value="300">
                    </div>
                    <div class="form-group">
                        <label>Синхронизировать:</label>
                        <label><input type="checkbox" id="syncProducts" checked> Товары</label>
                        <label><input type="checkbox" id="syncCustomers" checked> Клиенты</label>
                        <label><input type="checkbox" id="syncOrders" checked> Заказы</label>
                    </div>
                    <div class="form-group">
                        <label><input type="checkbox" id="connActive" checked> Активно</label>
                    </div>
                    <button type="submit" class="btn btn-primary">Создать подключение</button>
                    <button type="button" class="btn btn-danger" onclick="closeConnectionModal()">Отмена</button>
                </form>
            </div>
        </div>
    `;
    
    const oldModal = document.getElementById('connectionModal');
    if (oldModal) oldModal.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    
    document.getElementById('connectionForm').addEventListener('submit', function(e) {
        e.preventDefault();
        
        const connection = {
            name: document.getElementById('connName').value,
            type: document.getElementById('connType').value,
            api_url: document.getElementById('connApiUrl').value,
            api_key: document.getElementById('connApiKey').value,
            username: document.getElementById('connUsername').value,
            password: document.getElementById('connPassword').value,
            timeout: parseInt(document.getElementById('connTimeout').value),
            sync_interval: parseInt(document.getElementById('connInterval').value),
            sync_settings: {
                products: document.getElementById('syncProducts').checked,
                customers: document.getElementById('syncCustomers').checked,
                orders: document.getElementById('syncOrders').checked
            },
            is_active: document.getElementById('connActive').checked
        };
        
        AdvancedERPIntegrationInstance.addConnection(connection);
        closeConnectionModal();
        loadConnectionsList();
        showToast('✅ Подключение создано', 'success');
    });
}

function onConnectionTypeChange() {
    const type = document.getElementById('connType').value;
    const apiUrlHint = {
        '1c': 'https://api.1c.company.ru/odata/standard.odata',
        'sap': 'https://api.sap.com/erp/v1',
        'odoo': 'https://odoo.company.com/jsonrpc',
        'custom': 'https://api.erp.company.com/v1'
    };
    document.getElementById('connApiUrl').placeholder = apiUrlHint[type] || 'https://api.erp.company.com/v1';
}

async function testConnection(connectionId) {
    showToast('🔍 Тестирование подключения...', 'info');
    
    const result = await AdvancedERPIntegrationInstance.testConnection(connectionId);
    
    if (result.success) {
        showToast(`✅ Подключение работает! Задержка: ${result.latency}ms`, 'success');
    } else {
        showToast(`❌ Ошибка: ${result.error}`, 'error');
    }
    
    loadConnectionsList();
}

async function startFullSync(connectionId) {
    if (!confirm('Запустить полную синхронизацию? Это может занять несколько минут.')) return;
    
    showToast('🚀 Синхронизация запущена...', 'info');
    
    try {
        const result = await AdvancedERPIntegrationInstance.fullSync(connectionId);
        
        if (result.success) {
            showToast('✅ Синхронизация завершена успешно!', 'success');
        } else {
            showToast(`❌ Ошибка: ${result.error}`, 'error');
        }
        
        loadSyncStats();
        loadConnectionsList();
    } catch (error) {
        showToast(`❌ Ошибка: ${error.message}`, 'error');
    }
}

function editConnection(connectionId) {
    const connection = AdvancedERPIntegrationInstance.connections.find(c => c.id === connectionId);
    if (!connection) return;
    
    const modalHtml = `
        <div id="connectionModal" class="modal" style="display: block;">
            <div class="modal-content" style="max-width: 550px;">
                <span onclick="closeConnectionModal()" style="float: right; cursor: pointer;">&times;</span>
                <h2><i class="fas fa-edit"></i> Редактирование: ${connection.name}</h2>
                <form id="connectionForm">
                    <input type="hidden" id="connId" value="${connection.id}">
                    <div class="form-group">
                        <label>Название подключения:</label>
                        <input type="text" id="connName" class="form-control" value="${escapeHtml(connection.name)}" required>
                    </div>
                    <div class="form-group">
                        <label>API URL:</label>
                        <input type="url" id="connApiUrl" class="form-control" value="${escapeHtml(connection.api_url)}" required>
                    </div>
                    <div class="form-group">
                        <label>API Key:</label>
                        <input type="password" id="connApiKey" class="form-control" value="${connection.api_key || ''}">
                    </div>
                    <div class="form-group">
                        <label>Имя пользователя:</label>
                        <input type="text" id="connUsername" class="form-control" value="${escapeHtml(connection.username || '')}">
                    </div>
                    <div class="form-group">
                        <label>Новый пароль:</label>
                        <input type="password" id="connPassword" class="form-control" placeholder="Оставьте пустым, чтобы не менять">
                    </div>
                    <div class="form-group">
                        <label>Таймаут (мс):</label>
                        <input type="number" id="connTimeout" class="form-control" value="${connection.timeout}">
                    </div>
                    <div class="form-group">
                        <label>Интервал синхронизации (минут):</label>
                        <input type="number" id="connInterval" class="form-control" value="${connection.sync_interval}">
                    </div>
                    <div class="form-group">
                        <label><input type="checkbox" id="connActive" ${connection.is_active ? 'checked' : ''}> Активно</label>
                    </div>
                    <button type="submit" class="btn btn-primary">Сохранить</button>
                    <button type="button" class="btn btn-danger" onclick="closeConnectionModal()">Отмена</button>
                </form>
            </div>
        </div>
    `;
    
    const oldModal = document.getElementById('connectionModal');
    if (oldModal) oldModal.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    
    document.getElementById('connectionForm').addEventListener('submit', function(e) {
        e.preventDefault();
        
        const updates = {
            name: document.getElementById('connName').value,
            api_url: document.getElementById('connApiUrl').value,
            api_key: document.getElementById('connApiKey').value,
            username: document.getElementById('connUsername').value,
            timeout: parseInt(document.getElementById('connTimeout').value),
            sync_interval: parseInt(document.getElementById('connInterval').value),
            is_active: document.getElementById('connActive').checked
        };
        
        const newPassword = document.getElementById('connPassword').value;
        if (newPassword) {
            updates.password = newPassword;
        }
        
        AdvancedERPIntegrationInstance.updateConnection(connection.id, updates);
        closeConnectionModal();
        loadConnectionsList();
        showToast('✅ Подключение обновлено', 'success');
    });
}

function deleteConnection(connectionId) {
    if (!confirm('Удалить подключение? Все связанные данные будут потеряны.')) return;
    
    AdvancedERPIntegrationInstance.deleteConnection(connectionId);
    loadConnectionsList();
    showToast('✅ Подключение удалено', 'success');
}

// ========== СТАТИСТИКА ==========

function loadSyncStats() {
    const stats = AdvancedERPIntegrationInstance.getConnectionsStats();
    const container = document.getElementById('syncStats');
    
    if (!container) return;
    
    const totalConnections = stats.length;
    const activeConnections = stats.filter(s => s.is_active).length;
    const totalSyncs = stats.reduce((sum, s) => sum + s.sync_count, 0);
    const pendingQueue = stats.reduce((sum, s) => sum + s.pending_queue, 0);
    
    container.innerHTML = `
        <div class="stats-grid">
            <div class="stat-card">
                <div class="stat-number">${totalConnections}</div>
                <div>Всего подключений</div>
            </div>
            <div class="stat-card">
                <div class="stat-number">${activeConnections}</div>
                <div>Активных</div>
            </div>
            <div class="stat-card">
                <div class="stat-number">${totalSyncs}</div>
                <div>Синхронизаций</div>
            </div>
            <div class="stat-card">
                <div class="stat-number">${pendingQueue}</div>
                <div>В очереди</div>
            </div>
        </div>
    `;
}

function loadQueueStats() {
    const stats = AdvancedERPIntegrationInstance.getQueueStats();
    const container = document.getElementById('queueStats');
    
    if (!container) return;
    
    container.innerHTML = `
        <div class="stats-grid">
            <div class="stat-card" style="background: #3498db;">
                <div class="stat-number">${stats.pending}</div>
                <div>В ожидании</div>
            </div>
            <div class="stat-card" style="background: #f39c12;">
                <div class="stat-number">${stats.processing}</div>
                <div>В обработке</div>
            </div>
            <div class="stat-card" style="background: #27ae60;">
                <div class="stat-number">${stats.completed}</div>
                <div>Завершено</div>
            </div>
            <div class="stat-card" style="background: #e74c3c;">
                <div class="stat-number">${stats.failed}</div>
                <div>Ошибок</div>
            </div>
        </div>
        <div class="queue-types">
            <h4>По типам операций:</h4>
            ${Object.entries(stats.by_type).map(([type, count]) => 
                `<span class="badge">${type}: ${count}</span>`
            ).join('')}
        </div>
    `;
}

// ========== ЛОГИ ==========

function loadSyncLogs() {
    const logs = AdvancedERPIntegrationInstance.getSyncLogs(null, 200);
    const container = document.getElementById('logsList');
    const filter = document.getElementById('logFilter')?.value;
    
    if (!container) return;
    
    let filteredLogs = logs;
    if (filter && filter !== 'all') {
        filteredLogs = logs.filter(l => l.level === filter);
    }
    
    if (filteredLogs.length === 0) {
        container.innerHTML = '<div class="empty-state">Логов пока нет</div>';
        return;
    }
    
    container.innerHTML = filteredLogs.map(log => {
        const connection = AdvancedERPIntegrationInstance.connections.find(c => c.id === log.connection_id);
        const levelClass = log.level === 'error' ? 'log-error' : 
                          log.level === 'success' ? 'log-success' : 
                          log.level === 'warning' ? 'log-warning' : 'log-info';
        const levelIcon = log.level === 'error' ? '❌' : 
                         log.level === 'success' ? '✅' : 
                         log.level === 'warning' ? '⚠️' : 'ℹ️';
        
        return `
            <div class="log-entry ${levelClass}">
                <div class="log-time">${new Date(log.timestamp).toLocaleString()}</div>
                <div class="log-connection">${connection?.name || 'Unknown'}</div>
                <div class="log-message">${levelIcon} ${escapeHtml(log.message)}</div>
            </div>
        `;
    }).join('');
}

function clearAllLogs() {
    if (!confirm('Очистить все логи синхронизации?')) return;
    
    AdvancedERPIntegrationInstance.syncLogs = [];
    AdvancedERPIntegrationInstance.saveData();
    loadSyncLogs();
    showToast('✅ Логи очищены', 'success');
}

function exportLogs() {
    const logs = AdvancedERPIntegrationInstance.getSyncLogs(null, 5000);
    const dataStr = JSON.stringify(logs, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `erp-logs-${new Date().toISOString()}.json`;
    a.click();
    URL.revokeObjectURL(url);
}

// ========== ОЧЕРЕДЬ ==========

function loadQueueDetails() {
    const queue = AdvancedERPIntegrationInstance.syncQueue;
    const container = document.getElementById('queueList');
    
    if (!container) return;
    
    if (queue.length === 0) {
        container.innerHTML = '<div class="empty-state">Очередь пуста</div>';
        return;
    }
    
    container.innerHTML = queue.slice(0, 50).map(item => {
        const connection = AdvancedERPIntegrationInstance.connections.find(c => c.id === item.connection_id);
        const statusClass = item.status === 'pending' ? 'status-pending' :
                           item.status === 'processing' ? 'status-processing' :
                           item.status === 'completed' ? 'status-completed' : 'status-failed';
        
        return `
            <div class="queue-item">
                <div class="queue-header">
                    <span class="queue-type">${item.type}</span>
                    <span class="queue-status ${statusClass}">${item.status}</span>
                </div>
                <div class="queue-details">
                    <div>Подключение: ${connection?.name || item.connection_id}</div>
                    <div>Приоритет: ${item.priority}</div>
                    <div>Попыток: ${item.retry_count}/${item.max_retries}</div>
                    ${item.last_error ? `<div class="queue-error">Ошибка: ${escapeHtml(item.last_error)}</div>` : ''}
                    <div class="queue-time">Создано: ${new Date(item.created_at).toLocaleString()}</div>
                </div>
            </div>
        `;
    }).join('');
}

// ========== ВЕБХУКИ ==========

function loadWebhooks() {
    const webhooks = AdvancedERPIntegrationInstance.webhooks;
    const container = document.getElementById('webhooksList');
    
    if (!container) return;
    
    container.innerHTML = `
        <div class="card">
            <div class="quick-actions">
                <button class="btn btn-primary" onclick="showAddWebhookModal()">
                    <i class="fas fa-plus"></i> Добавить вебхук
                </button>
            </div>
            <table class="table">
                <thead>
                    <tr>
                        <th>Событие</th>
                        <th>URL</th>
                        <th>Активен</th>
                        <th>Действия</th>
                    </tr>
                </thead>
                <tbody>
                    ${webhooks.map(webhook => `
                        <tr>
                            <td>${webhook.event}</td>
                            <td><code>${escapeHtml(webhook.url)}</code></td>
                            <td>${webhook.is_active ? '✅ Да' : '❌ Нет'}</td>
                            <td>
                                <button class="btn btn-sm btn-danger" onclick="deleteWebhook('${webhook.id}')">
                                    <i class="fas fa-trash"></i>
                                </button>
                            </td>
                        </tr>
                    `).join('')}
                    ${webhooks.length === 0 ? '<tr><td colspan="4" class="empty-table-message">Нет вебхуков</td></tr>' : ''}
                </tbody>
            </table>
        </div>
    `;
}

function showAddWebhookModal() {
    const connections = AdvancedERPIntegrationInstance.connections;
    
    const modalHtml = `
        <div id="webhookModal" class="modal" style="display: block;">
            <div class="modal-content" style="max-width: 500px;">
                <span onclick="closeWebhookModal()" style="float: right; cursor: pointer;">&times;</span>
                <h2><i class="fas fa-webhook"></i> Новый вебхук</h2>
                <form id="webhookForm">
                    <div class="form-group">
                        <label>Подключение:</label>
                        <select id="webhookConnection" class="form-control" required>
                            ${connections.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Событие:</label>
                        <select id="webhookEvent" class="form-control">
                            <option value="sync.completed">Синхронизация завершена</option>
                            <option value="sync.failed">Ошибка синхронизации</option>
                            <option value="order.exported">Заказ экспортирован</option>
                            <option value="product.synced">Товар синхронизирован</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>URL:</label>
                        <input type="url" id="webhookUrl" class="form-control" placeholder="https://your-server.com/webhook" required>
                    </div>
                    <div class="form-group">
                        <label>Секрет (опционально):</label>
                        <input type="text" id="webhookSecret" class="form-control">
                    </div>
                    <button type="submit" class="btn btn-primary">Создать</button>
                    <button type="button" class="btn btn-danger" onclick="closeWebhookModal()">Отмена</button>
                </form>
            </div>
        </div>
    `;
    
    const oldModal = document.getElementById('webhookModal');
    if (oldModal) oldModal.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    
    document.getElementById('webhookForm').addEventListener('submit', function(e) {
        e.preventDefault();
        
        AdvancedERPIntegrationInstance.registerWebhook(
            document.getElementById('webhookConnection').value,
            document.getElementById('webhookEvent').value,
            document.getElementById('webhookUrl').value,
            document.getElementById('webhookSecret').value || null
        );
        
        closeWebhookModal();
        loadWebhooks();
        showToast('✅ Вебхук создан', 'success');
    });
}

function deleteWebhook(webhookId) {
    if (!confirm('Удалить вебхук?')) return;
    
    AdvancedERPIntegrationInstance.webhooks = AdvancedERPIntegrationInstance.webhooks.filter(w => w.id !== webhookId);
    AdvancedERPIntegrationInstance.saveData();
    loadWebhooks();
    showToast('✅ Вебхук удален', 'success');
}

function closeWebhookModal() {
    document.getElementById('webhookModal')?.remove();
}

// ========== ВСПОМОГАТЕЛЬНЫЕ ==========

function loadSyncStatsAndQueue() {
    loadSyncStats();
    loadQueueStats();
}

function startAutoRefresh() {
    setInterval(() => {
        const activeTab = document.querySelector('.tab.active');
        const tabId = activeTab?.getAttribute('data-tab');
        
        if (tabId === 'dashboard') {
            loadSyncStats();
            loadQueueStats();
        } else if (tabId === 'queue') {
            loadQueueDetails();
            loadQueueStats();
        } else if (tabId === 'logs') {
            loadSyncLogs();
        }
    }, 10000);
}

function closeConnectionModal() {
    document.getElementById('connectionModal')?.remove();
}

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `notification notification-${type}`;
    toast.innerHTML = `<div class="notification-content">${message}</div>`;
    toast.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        background: ${type === 'success' ? '#27ae60' : type === 'error' ? '#e74c3c' : '#3498db'};
        color: white;
        padding: 12px 20px;
        border-radius: 8px;
        z-index: 10000;
        animation: slideIn 0.3s ease;
    `;
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>]/g, m => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;'
    }[m]));
}

function logout() {
    Utils.removeItem('currentUser');
    window.location.href = 'login.html';
}

// Глобальные функции
window.testConnection = testConnection;
window.startFullSync = startFullSync;
window.editConnection = editConnection;
window.deleteConnection = deleteConnection;
window.showAddConnectionModal = showAddConnectionModal;
window.closeConnectionModal = closeConnectionModal;
window.onConnectionTypeChange = onConnectionTypeChange;
window.clearAllLogs = clearAllLogs;
window.exportLogs = exportLogs;
window.showAddWebhookModal = showAddWebhookModal;
window.deleteWebhook = deleteWebhook;
window.closeWebhookModal = closeWebhookModal;