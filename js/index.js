// index.js - Интерактивность для главной страницы
document.addEventListener('DOMContentLoaded', function() {
    console.log('Initializing main page...');
    
    // Проверяем, загружена ли база данных
    if (typeof DB === 'undefined') {
        console.error('Database not loaded!');
        setTimeout(() => {
            if (typeof DB !== 'undefined') {
                initializePage();
            }
        }, 1000);
        return;
    }
    
    initializePage();
});

function initializePage() {
    initializeAnimations();
    loadPopularProducts();
    initializeParticles();
    startCounters();
    initializeScrollAnimations();
}

// Анимации и интерактивность
function initializeAnimations() {
    // Анимация появления элементов при скролле
    const observerOptions = {
        threshold: 0.1,
        rootMargin: '0px 0px -50px 0px'
    };

    const observer = new IntersectionObserver(function(entries) {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.style.opacity = '1';
                entry.target.style.transform = 'translateY(0)';
                entry.target.style.animation = 'fadeInUp 0.8s ease forwards';
            }
        });
    }, observerOptions);

    // Наблюдаем за карточками фич и продуктов
    document.querySelectorAll('.feature-card, .featured-product').forEach(el => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(30px)';
        observer.observe(el);
    });
}

// Анимации при скролле
function initializeScrollAnimations() {
    const elements = document.querySelectorAll('.hero-text, .hero-visual, .section-title');
    
    const scrollObserver = new IntersectionObserver(function(entries) {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.style.animation = `${entry.target.classList.contains('hero-text') ? 'slideInLeft' : entry.target.classList.contains('hero-visual') ? 'slideInRight' : 'fadeInUp'} 1s ease forwards`;
            }
        });
    }, { threshold: 0.3 });

    elements.forEach(el => scrollObserver.observe(el));
}

// Загрузка популярных товаров
function loadPopularProducts() {
    try {
        const products = DB.getProducts().slice(0, 6);
        const productsGrid = document.getElementById('popularProducts');
        
        if (!productsGrid) return;
        
        productsGrid.innerHTML = '';

        if (products.length === 0) {
            productsGrid.innerHTML = `
                <div class="no-products" style="grid-column: 1 / -1; text-align: center; padding: 4rem; color: var(--text-muted);">
                    <i class="fas fa-box-open" style="font-size: 4rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                    <p style="font-size: 1.2rem;">Товары скоро появятся</p>
                </div>
            `;
            return;
        }

        products.forEach((product, index) => {
            const productCard = document.createElement('div');
            productCard.className = 'featured-product';
            productCard.style.animationDelay = `${index * 0.1}s`;
            productCard.innerHTML = `
                <div class="product-image">
                    <img src="${product.image || 'images/placeholder/product-placeholder.jpg'}" 
                         alt="${product.name}"
                         onerror="this.src='images/placeholder/product-placeholder.jpg'">
                    <div class="product-overlay">
                        <button class="btn btn-primary btn-sm" onclick="redirectToLogin()">
                            <i class="fas fa-shopping-cart"></i>
                            Купить
                        </button>
                    </div>
                </div>
                <div class="product-info">
                    <h4 class="product-title">${product.name}</h4>
                    <p class="product-description">${product.description}</p>
                    <div class="product-price">${Utils.formatPrice(product.price)}</div>
                    <div class="product-category">${product.category}</div>
                </div>
            `;
            productsGrid.appendChild(productCard);
        });

        console.log('Popular products loaded:', products.length);
    } catch (error) {
        console.error('Error loading popular products:', error);
    }
}

// Остальные функции остаются такими же, как в предыдущей версии...
// Перенаправление на страницу входа при попытке купить
function redirectToLogin() {
    showNotification('Для покупки товаров необходимо войти в систему', 'info');
    setTimeout(() => {
        window.location.href = 'login.html';
    }, 1500);
}

// Анимированные счетчики
function startCounters() {
    const statItems = document.querySelectorAll('.stat-item span');
    
    const observer = new IntersectionObserver(function(entries) {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const text = entry.target.textContent;
                if (text.includes('1000+')) {
                    animateCounter(entry.target, 0, 1000, 2000);
                } else if (text.includes('500+')) {
                    animateCounter(entry.target, 0, 500, 2000);
                }
                observer.unobserve(entry.target);
            }
        });
    });

    statItems.forEach(item => observer.observe(item));
}

function animateCounter(element, start, end, duration) {
    let startTimestamp = null;
    const originalText = element.textContent;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        const value = Math.floor(progress * (end - start) + start);
        
        const textParts = originalText.split('+ ');
        const afterText = textParts.length > 1 ? textParts[1] : '';
        element.textContent = value + '+ ' + afterText;
        
        if (progress < 1) {
            window.requestAnimationFrame(step);
        }
    };
    window.requestAnimationFrame(step);
}

// Система уведомлений
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <div class="notification-content">
            <i class="fas fa-${getNotificationIcon(type)}"></i>
            <span>${message}</span>
        </div>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => notification.classList.add('show'), 100);
    
    setTimeout(() => {
        notification.classList.remove('show');
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

function getNotificationIcon(type) {
    const icons = {
        success: 'check-circle',
        error: 'exclamation-circle',
        warning: 'exclamation-triangle',
        info: 'info-circle'
    };
    return icons[type] || 'info-circle';
}

// Простая система частиц для фона
function initializeParticles() {
    const bg = document.querySelector('.animated-bg');
    if (!bg) return;
    
    for (let i = 0; i < 20; i++) {
        createParticle(bg);
    }
}

function createParticle(container) {
    const particle = document.createElement('div');
    particle.className = 'particle';
    
    const size = Math.random() * 3 + 1;
    const posX = Math.random() * 100;
    const posY = Math.random() * 100;
    
    particle.style.cssText = `
        width: ${size}px;
        height: ${size}px;
        left: ${posX}%;
        top: ${posY}%;
        animation-duration: ${Math.random() * 15 + 10}s;
        animation-delay: ${Math.random() * 5}s;
        opacity: ${Math.random() * 0.2 + 0.1};
        background: rgba(255,255,255,0.3);
    `;
    
    container.appendChild(particle);
}

// Плавный скролл для якорных ссылок
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        e.preventDefault();
        const target = document.querySelector(this.getAttribute('href'));
        if (target) {
            target.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }
    });
});