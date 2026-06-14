// erp-debug.js - Инструменты для отладки ERP интеграции
console.log('🐞 ERP Debug module loaded');

const ERPDebug = {
    // Проверить всё и сразу
    fullDiagnostic() {
        console.group('🔍 ПОЛНАЯ ДИАГНОСТИКА ERP');
        
        // 1. Проверка модуля
        this.checkModule();
        
        // 2. Проверка подключений
        this.checkConnections();
        
        // 3. Проверка логов
        this.checkLogs();
        
        // 4. Тест синхронизации (без реальной отправки)
        this.testSync();
        
        console.groupEnd();
    },
    
    checkModule() {
        console.log('📦 Модуль ERP:', 
            typeof AdvancedERPIntegrationInstance !== 'undefined' ? '✅ ЗАГРУЖЕН' : '❌ НЕ ЗАГРУЖЕН');
    },
    
    checkConnections() {
        if (!AdvancedERPIntegrationInstance) return;
        
        const conns = AdvancedERPIntegrationInstance.connections;
        console.log('🔌 Подключения:', conns.length);
        
        conns.forEach((conn, i) => {
            console.log(`  ${i+1}. ${conn.name} (${conn.type})`);
            console.log(`     URL: ${conn.api_url}`);
            console.log(`     Статус: ${conn.is_active ? '✅ Активен' : '❌ Неактивен'}`);
            console.log(`     Последняя синхр.: ${conn.last_sync || 'никогда'}`);
        });
    },
    
    checkLogs() {
        if (!AdvancedERPIntegrationInstance) return;
        
        const logs = AdvancedERPIntegrationInstance.syncLogs || [];
        console.log('📋 Логи синхронизации:', logs.length);
        
        const errors = logs.filter(l => l.level === 'error').length;
        const warnings = logs.filter(l => l.level === 'warning').length;
        const success = logs.filter(l => l.level === 'success').length;
        
        console.log(`   ✅ Успешно: ${success}, ⚠️ Предупреждений: ${warnings}, ❌ Ошибок: ${errors}`);
        
        if (errors > 0) {
            console.log('   Последние ошибки:');
            logs.filter(l => l.level === 'error').slice(-3).forEach(e => {
                console.log(`     - ${e.message} (${new Date(e.timestamp).toLocaleString()})`);
            });
        }
    },
    
    testSync() {
        console.log('🔄 Тест синхронизации (имитация)...');
        
        if (!AdvancedERPIntegrationInstance) {
            console.log('❌ Невозможно тестировать: модуль не загружен');
            return;
        }
        
        // Просто проверяем, что методы существуют
        const methods = ['syncProducts', 'syncCustomers', 'syncOrders', 'fullSync'];
        methods.forEach(m => {
            if (typeof AdvancedERPIntegrationInstance[m] === 'function') {
                console.log(`   ✅ Метод ${m}() доступен`);
            } else {
                console.log(`   ❌ Метод ${m}() НЕ ДОСТУПЕН`);
            }
        });
    },
    
    // Мониторинг в реальном времени
    startMonitoring(interval = 5000) {
        console.log(`📊 Мониторинг запущен (интервал ${interval}ms)`);
        
        this.monitorInterval = setInterval(() => {
            console.clear();
            console.log(`🕐 ${new Date().toLocaleTimeString()} - Мониторинг ERP`);
            this.checkLogs();
            
            if (AdvancedERPIntegrationInstance?.connections?.length > 0) {
                console.log('Активные подключения:');
                AdvancedERPIntegrationInstance.connections.forEach(c => {
                    console.log(`   ${c.name}: ${c.is_active ? '✅' : '❌'}`);
                });
            }
        }, interval);
    },
    
    stopMonitoring() {
        if (this.monitorInterval) {
            clearInterval(this.monitorInterval);
            console.log('⏹️ Мониторинг остановлен');
        }
    },
    
    // Очистка логов
    clearAllLogs() {
        if (confirm('Очистить все логи синхронизации?')) {
            AdvancedERPIntegrationInstance.syncLogs = [];
            AdvancedERPIntegrationInstance.saveData();
            console.log('🗑️ Логи очищены');
        }
    },
    
    // Экспорт логов в файл
    exportLogs() {
        const logs = AdvancedERPIntegrationInstance?.syncLogs || [];
        const dataStr = JSON.stringify(logs, null, 2);
        const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
        
        const exportFileDefaultName = `erp-logs-${new Date().toISOString()}.json`;
        
        const linkElement = document.createElement('a');
        linkElement.setAttribute('href', dataUri);
        linkElement.setAttribute('download', exportFileDefaultName);
        linkElement.click();
        
        console.log(`📥 Логи экспортированы (${logs.length} записей)`);
    }
};

// Добавляем в глобальную область
window.ERPDebug = ERPDebug;

console.log('🐞 Используй ERPDebug.fullDiagnostic() для полной проверки');