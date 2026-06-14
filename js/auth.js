// auth.js - Аутентификация
console.log('auth.js загружен');

// Ждем полной загрузки DOM
document.addEventListener('DOMContentLoaded', function() {
    console.log('DOM загружен, инициализация auth...');
    
    // Небольшая задержка для гарантии загрузки всех зависимостей
    setTimeout(function() {
        initializeAuth();
    }, 100);
});

function initializeAuth() {
    console.log('Инициализация auth...');
    
    // Проверяем наличие зависимостей
    if (typeof Utils === 'undefined') {
        console.error('ОШИБКА: Utils не загружен!');
        alert('Ошибка загрузки модуля Utils');
        return;
    }
    
    if (typeof DB === 'undefined') {
        console.error('ОШИБКА: DB не загружен!');
        alert('Ошибка загрузки модуля DB');
        return;
    }
    
    console.log('Зависимости загружены: Utils и DB доступны');
    
    // Находим формы
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    
    console.log('Форма входа найдена:', !!loginForm);
    console.log('Форма регистрации найдена:', !!registerForm);
    
    // Привязываем обработчики к формам
    if (loginForm) {
        // Удаляем старый обработчик, если был
        loginForm.onsubmit = null;
        
        // Добавляем новый обработчик
        loginForm.onsubmit = function(event) {
            event.preventDefault();
            console.log('Форма входа отправлена');
            handleLogin(event);
            return false;
        };
        
        console.log('Обработчик для формы входа установлен');
    }
    
    if (registerForm) {
        // Удаляем старый обработчик, если был
        registerForm.onsubmit = null;
        
        // Добавляем новый обработчик
        registerForm.onsubmit = function(event) {
            event.preventDefault();
            console.log('Форма регистрации отправлена');
            handleRegister(event);
            return false;
        };
        
        console.log('Обработчик для формы регистрации установлен');
    }
    
    // Также привязываем обработчики к кнопкам (на случай прямого вызова)
    const loginBtn = document.querySelector('button[onclick="handleLoginButton()"]');
    const registerBtn = document.querySelector('button[onclick="handleRegisterButton()"]');
    
    if (loginBtn) {
        loginBtn.onclick = function(event) {
            event.preventDefault();
            handleLoginButton();
            return false;
        };
    }
    
    if (registerBtn) {
        registerBtn.onclick = function(event) {
            event.preventDefault();
            handleRegisterButton();
            return false;
        };
    }
}

// Функция входа
function handleLogin(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    
    console.log('=== ПОПЫТКА ВХОДА ===');
    
    // Получаем значения полей
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');
    
    if (!emailInput || !passwordInput) {
        console.error('Поля ввода не найдены');
        alert('Ошибка: поля ввода не найдены');
        return false;
    }
    
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    
    console.log('Email:', email);
    console.log('Пароль:', password ? '***' : 'пустой');
    
    // Валидация
    if (!email) {
        alert('Введите email');
        return false;
    }
    
    if (!Utils.validateEmail(email)) {
        alert('Введите корректный email адрес');
        return false;
    }
    
    if (!password) {
        alert('Введите пароль');
        return false;
    }
    
    // Ищем пользователя в базе
    console.log('Поиск пользователя в базе...');
    const user = DB.getUserByEmail(email);
    
    console.log('Результат поиска:', user ? 'Пользователь найден' : 'Пользователь не найден');
    
    if (!user) {
        alert('Пользователь с таким email не найден');
        return false;
    }
    
    // Проверяем пароль
    if (user.password !== password) {
        alert('Неверный пароль');
        return false;
    }
    
    console.log('Вход успешен! Роль:', user.role);
    
    // Сохраняем пользователя
    const currentUser = {
        id: user.id,
        email: user.email,
        role: user.role,
        full_name: user.full_name || ''
    };
    
    Utils.setItem('currentUser', currentUser);
    console.log('Пользователь сохранен в localStorage');
    
    alert('Вход выполнен успешно!');
    
    // Перенаправляем в зависимости от роли
    setTimeout(function() {
        if (user.role === 'admin') {
            console.log('Перенаправление на admin.html');
            window.location.href = 'admin.html';
        } else {
            console.log('Перенаправление на user.html');
            window.location.href = 'user.html';
        }
    }, 500);
    
    return false;
}

// Функция регистрации
function handleRegister(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    
    console.log('=== ПОПЫТКА РЕГИСТРАЦИИ ===');
    
    // Получаем значения полей
    const emailInput = document.getElementById('regEmail');
    const passwordInput = document.getElementById('regPassword');
    const confirmInput = document.getElementById('confirmPassword');
    
    if (!emailInput || !passwordInput || !confirmInput) {
        console.error('Поля ввода не найдены');
        alert('Ошибка: поля ввода не найдены');
        return false;
    }
    
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const confirmPassword = confirmInput.value;
    
    console.log('Email:', email);
    
    // Валидация
    if (!email) {
        alert('Введите email');
        return false;
    }
    
    if (!Utils.validateEmail(email)) {
        alert('Введите корректный email адрес');
        return false;
    }
    
    if (!password) {
        alert('Введите пароль');
        return false;
    }
    
    if (password !== confirmPassword) {
        alert('Пароли не совпадают');
        return false;
    }
    
    if (!Utils.validatePassword(password)) {
        alert('Пароль должен содержать минимум 6 символов');
        return false;
    }
    
    // Проверяем, не занят ли email
    console.log('Проверка существующего пользователя...');
    const existingUser = DB.getUserByEmail(email);
    
    if (existingUser) {
        alert('Пользователь с таким email уже существует');
        return false;
    }
    
    // Создаем нового пользователя
    const newUser = {
        id: 'user-' + Date.now(),
        email: email,
        password: password,
        role: 'user',
        full_name: '',
        phone: '',
        address: '',
        created_at: new Date().toISOString()
    };
    
    console.log('Создание пользователя:', newUser);
    DB.createUser(newUser);
    
    // Создаем запись клиента
    DB.createCustomer({
        id: 'customer-' + Date.now(),
        email: email,
        full_name: '',
        phone: '',
        address: '',
        created_at: new Date().toISOString()
    });
    
    console.log('Регистрация успешна');
    alert('Регистрация успешна! Сейчас вы будете перенаправлены на страницу входа.');
    
    // Очищаем форму
    emailInput.value = '';
    passwordInput.value = '';
    confirmInput.value = '';
    
    // Перенаправляем на страницу входа
    setTimeout(function() {
        window.location.href = 'login.html';
    }, 2000);
    
    return false;
}

// Функции для прямого вызова из кнопок
window.handleLoginButton = function() {
    console.log('Кнопка входа нажата напрямую');
    handleLogin(null);
};

window.handleRegisterButton = function() {
    console.log('Кнопка регистрации нажата напрямую');
    handleRegister(null);
};

// Функции для заполнения тестовых данных
window.fillAdminCredentials = function() {
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');
    
    if (emailInput && passwordInput) {
        emailInput.value = 'admin@example.com';
        passwordInput.value = 'admin123';
        showNotification('Данные администратора заполнены');
    }
};

window.fillUserCredentials = function() {
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');
    
    if (emailInput && passwordInput) {
        emailInput.value = 'user@example.com';
        passwordInput.value = 'user123';
        showNotification('Данные пользователя заполнены');
    }
};

function showNotification(message) {
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        padding: 1rem 1.5rem;
        border-radius: 10px;
        box-shadow: 0 5px 15px rgba(0,0,0,0.2);
        z-index: 10000;
        font-size: 14px;
        animation: slideIn 0.3s ease;
    `;
    notification.innerHTML = `<i class="fas fa-check-circle"></i> ${message}`;
    document.body.appendChild(notification);
    
    setTimeout(function() {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(function() {
            notification.remove();
        }, 300);
    }, 2000);
}

// Добавляем стили для анимации
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOut {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(100%);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);