function initBootAnimation() {
    const loader = document.getElementById('intro-loader');
    if (!loader) return;

    loader.style.display = 'flex';
    loader.classList.remove('finished');

    refreshDateConstraints();
    loadBookingPrefill();

    setTimeout(() => {
        if (loader && !loader.classList.contains('finished')) {
            loader.classList.add('exiting');
            setTimeout(() => {
                if (loader && !loader.classList.contains('finished')) {
                    loader.classList.add('finished');
                    const navbar = document.getElementById('navbar');
                    if (navbar) navbar.classList.add('nav-visible');
                    triggerReveals();
                }
            }, 350);
        }
    }, 1100);
}

function refreshDateConstraints() {
    const dateInp = document.getElementById('inp-date');
    if (dateInp) {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        dateInp.min = `${yyyy}-${mm}-${dd}`;
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBootAnimation);
} else {
    initBootAnimation();
}

function triggerReveals() {
    const items = document.querySelectorAll('.page-section.active .reveal-item');
    items.forEach((el, i) => setTimeout(() => el.classList.add('revealed'), Math.min(i, 10) * 60));
}

let isTransitioning = false;
let currentPage = 'home';

function navigateTo(pageId) {
    if (isTransitioning || currentPage === pageId) return;
    isTransitioning = true;
    currentPage = pageId;
    const pageTitle = getPageTitle(pageId);
    window.history.pushState({ page: pageId }, pageTitle, '#' + pageId);
    if (pageId === 'booking') refreshDateConstraints();
    performPageTransition(pageId);
}

function performPageTransition(pageId) {
    document.querySelectorAll('.page-section').forEach(s => { s.classList.remove('active'); s.style.opacity = '0'; });
    const target = document.getElementById('page-' + pageId);
    if (target) {
        target.classList.add('active');
        window.scrollTo({ top: 0, behavior: 'instant' });
        if (pageId === 'account' && window.KBAccount) KBAccount.render();
        target.style.transition = 'none';
        target.style.opacity = '0';
        requestAnimationFrame(() => requestAnimationFrame(() => {
            target.style.transition = 'opacity 0.25s ease';
            target.style.opacity = '1';
            target.querySelectorAll('.reveal-item').forEach((el, i) => {
                el.classList.remove('revealed');
                setTimeout(() => el.classList.add('revealed'), 30 + Math.min(i, 10) * 45);
            });
        }));
    }
    const cartEl = document.getElementById('cart-summary');
    if (cartEl) { cartEl.classList.remove('expanded'); cartEl.classList.add('collapsed'); }
    document.querySelectorAll('#navbar [data-page]').forEach(a => a.classList.toggle('is-active', a.dataset.page === pageId));
    document.title = getPageTitle(pageId);
    isTransitioning = false;
    if (window.kbCloseMenu) kbCloseMenu();
}

// Einstieg von der Startseite direkt in den passenden Behandlungs-Reiter
function openTreatment(tabId) {
    if (currentPage !== 'behandlungen') navigateTo('behandlungen');
    const b = document.querySelector('.treatment-tab[onclick*="\'' + tabId + '\'"]');
    if (b) switchTab(tabId, b);
}

function getPageTitle(pageId) {
    const titles = {
        'home': 'Kristina Beauty – Beauty-Studio in Wedel',
        'treatments': 'Preisliste – Kristina Beauty',
        'behandlungen': 'Behandlungen – Kristina Beauty',
        'booking': 'Termin buchen – Kristina Beauty',
        'reviews': 'Bewertungen – Kristina Beauty',
        'calendar': 'Kalender – Kristina Beauty',
        'contact': 'Kontakt – Kristina Beauty',
        'legal': 'Impressum – Kristina Beauty',
        'datenschutz': 'Datenschutz – Kristina Beauty',
        'account': 'Mein Konto – Kristina Beauty',
        'widerruf': 'Widerruf – Kristina Beauty',
        'manage': 'Termin verwalten – Kristina Beauty'
    };
    return titles[pageId] || 'Kristina Beauty';
}

window.addEventListener('popstate', (e) => {
    const hh = location.hash.slice(1);
    const pageId = e.state?.page || (/^(community|comunety)$/i.test(hh) ? 'account' : (hh && document.getElementById('page-' + hh) ? hh : 'home'));   // Hash von Hand geändert → passende Seite
    currentPage = pageId;
    isTransitioning = true;
    performPageTransition(pageId);
});

window.addEventListener('load', () => {
    let hash = window.location.hash.slice(1) || 'home';
    const urlHash = /^(community|comunety)$/i.test(hash) ? 'community' : hash;   // #community = Seite „Konto“ in der Community-Ansicht
    if (urlHash === 'community') hash = 'account';
    if (hash !== 'home') {
        currentPage = hash;
        const target = document.getElementById('page-' + hash);
        if (target) {
            document.querySelectorAll('.page-section').forEach(s => s.classList.remove('active'));
            target.classList.add('active');
            window.history.replaceState({ page: hash }, getPageTitle(hash), '#' + urlHash);
            document.title = getPageTitle(hash);
            document.querySelectorAll('#navbar [data-page]').forEach(a => a.classList.toggle('is-active', a.dataset.page === hash));
            if (window.KBAccount) KBAccount.render();
        }
        
        if(hash === 'calendar') {
            renderCalMonth();
        }
    } else {
        window.history.replaceState({ page: 'home' }, getPageTitle('home'), '#home');
    }
});

document.getElementById('mobile-menu-btn').onclick = () => window.kbToggleMenu && kbToggleMenu();

function toggleCartDrawer() {
    const cart = document.getElementById('cart-summary');
    if (!cart) return;
    if (cart.classList.contains('collapsed')) {
        cart.classList.remove('collapsed');
        cart.classList.add('expanded');
    } else {
        cart.classList.remove('expanded');
        cart.classList.add('collapsed');
    }
}

let toastTimeout = null;
function showToast(title, sub) {
    const toast = document.getElementById('validation-toast');
    document.getElementById('toast-title').textContent = title || 'Bitte alles ausfüllen';
    document.getElementById('toast-sub').textContent = sub || 'Markierte Felder sind Pflichtfelder.';
    toast.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => hideToast(), 5000);
}
function hideToast() {
    document.getElementById('validation-toast').classList.remove('show');
}

let successToastTimeout = null;
function showSuccessToast() {
    const toast = document.getElementById('success-toast');
    toast.classList.add('show');
    clearTimeout(successToastTimeout);
    successToastTimeout = setTimeout(() => toast.classList.remove('show'), 5000);
}

function switchTab(tabId, btn) {
    document.querySelectorAll('.treatment-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.treatment-tab').forEach(t => t.classList.remove('active'));
    document.getElementById('tab-' + tabId).classList.add('active');
    btn.classList.add('active');
}
function toggleFaq(btn) {
    const item = btn.parentElement;
    const isOpen = item.classList.contains('open');
    item.parentElement.querySelectorAll('.faq-item').forEach(i => i.classList.remove('open'));
    if (!isOpen) item.classList.add('open');
}

let openTip = null, tipHideTimeout = null;
function showTip(id) { clearTimeout(tipHideTimeout); if (openTip && openTip !== id) hideTip(openTip); const el = document.getElementById(id); if (el) { el.classList.remove('hidden'); el.classList.add('visible'); } openTip = id; }
function hideTip(id) { tipHideTimeout = setTimeout(() => { const el = document.getElementById(id); if (el) { el.classList.add('hidden'); el.classList.remove('visible'); } if (openTip === id) openTip = null; }, 150); }
function toggleTip(id) { const el = document.getElementById(id); if (!el) return; if (el.classList.contains('hidden')) showTip(id); else { el.classList.add('hidden'); el.classList.remove('visible'); } openTip = null; }
document.addEventListener('click', (e) => { if (openTip && !e.target.closest('.price-item')) { const el = document.getElementById(openTip); if (el) { el.classList.add('hidden'); el.classList.remove('visible'); } openTip = null; } });

const fullPriceListData = [
    { category: "Lashes Neuauflage", items: [
        { name: "1:1 Classic Lashes", price: "75€" },
        { name: "Hybrid Lashes", price: "80€" },
        { name: "Wet Look | Angel Set", price: "85€" },
        { name: "Volume Lashes", price: "85€" },
        { name: "Mega Volume", price: "100€", oldPrice: "90€" },
        { name: "Foxy Lashes", price: "100€", oldPrice: "90€" },
        { name: "Wispy (Aufpreis)", price: "+ 5€", details: ["Aufpreis auf jedes beliebige Set. Beispiel: Classic + Wispy = 80€"] }
    ]},
    { category: "Refill", items: [
        { name: "Bis zu 2 Wochen", price: "45€" },
        { name: "Bis zu 3 Wochen", price: "52€" },
        { name: "Bis zu 4 Wochen", price: "58€" },
        { name: "Wimpern entfernen", price: "10€" }
    ]},
    { category: "Liftings", items: [
        { name: "Browlifting inkl. Farbe", price: "45€" },
        { name: "Lashlifting inkl. Farbe", price: "55€" },
        { name: "Korean Lashlifting", price: "78€", isNew: true },
        { name: "Kombilifting", price: "90€" },
        { name: "Farbe", price: "6€" },
        { name: "Shape", price: "6€" },
        { name: "Shape & Farbe", price: "10€" }
    ]},
    { category: "Permanent Make Up", items: [
        { name: "Powderbrows", price: "160€" },
        { name: "Ombrebrows", price: "160€" },
        { name: "Kombibrows", price: "180€" },
        { name: "Aquarellips", price: "160€" },
        { name: "Velvetlips", price: "170€" },
        { name: "Ombrelips", price: "160€" }
    ]},
    { category: "Facials", items: [
        { name: "Microneedling 45min", price: "85€", details: ["Reinigung", "Enzympeeling", "Serum", "Maske", "Abschlusspflege"] },
        { name: "Microneedling Deluxe 70min", price: "95€", details: ["Reinigung – Dopple Cleansing", "Skin-Scrubber", "Enzym / Fruchtsäurepeeling", "Serum", "Maske", "Gesichts- und Kopfmassage", "Abschlusspflege", "inkl. Heimpflege"] },
        { name: "Microneedling mit Lachs-DNA", price: "135€", isNew: true, details: ["Reinigung", "Enzympeeling", "Lachs-DNA-Serum", "Maske", "Abschlusspflege"] },
        { name: "Aquafacial 60min", price: "90€", details: ["Reinigung", "Skin-Scrubber", "Peeling", "Serum", "Maske", "Abschlusspflege", "Gesichts- und Kopfmassage", "inkl. Heimpflege"] },
        { name: "BB Glow Augenringe", price: "36€" },
        { name: "BB Glow Gesicht", price: "80€" }
    ]},
    { category: "Facials Pakete", items: [
        { name: "Kombipaket Aquafacial & Microneedling", price: "150€" },
        { name: "Microneedling 3er Paket", price: "225€" },
        { name: "Microneedling 6er Paket", price: "485€" }
    ]},
    { category: "Remover / Tattooentfernung", items: [
        { name: "Erste Removerbehandlung", price: "105€" },
        { name: "Jede weitere Behandlung", price: "80€" },
        { name: "Tattooentfernung (bis 10cm)", price: "Nach Anfrage" }
    ]}
];

const priceListContainer = document.getElementById('full-price-list');
fullPriceListData.forEach(({ category, items }, ci) => {
    const card = document.createElement('div');
    card.className = "bg-white p-6 sm:p-8 md:p-10 lg:p-12 rounded-[2rem] md:rounded-[3rem] shadow-sm border border-gray-100 price-card reveal-item";
    card.style.transitionDelay = (ci * 0.08) + 's';
    card.innerHTML = `
        <div class="mb-7 md:mb-10 text-center">
            <h3 class="text-[11px] font-bold tracking-[0.4em] uppercase text-brand-gold mb-2">${category}</h3>
            <div class="w-8 h-[1px] bg-brand-gold/30 mx-auto"></div>
        </div>
        <div class="flex flex-col flex-grow">
            ${items.map(i => {
                const hasDetails = i.details && i.details.length > 0;
                const tooltipId = 'tip-' + Math.random().toString(36).substr(2,8);
                return `
                <div class="price-item group relative${hasDetails ? ' cursor-pointer' : ''}" ${hasDetails ? `onclick="toggleTip('${tooltipId}')" onmouseenter="showTip('${tooltipId}')" onmouseleave="hideTip('${tooltipId}')"` : ''}>
                    <span class="font-medium text-[10px] uppercase tracking-wider text-gray-700 flex items-center gap-1.5 flex-shrink-0">
                        ${i.name}
                        ${i.isNew ? `<span class="price-new">Neu</span>` : ''}${i.oldPrice ? `<span class="price-new price-changed">Neuer Preis</span>` : ''}
                        ${hasDetails ? `<span class="inline-flex items-center justify-center w-4 h-4 rounded-full bg-brand-gold/15 text-brand-gold text-[9px] font-bold flex-shrink-0">i</span>` : ''}
                    </span>
                    <div class="price-dots"></div>
                    <span class="font-serif text-brand-gold font-bold text-lg whitespace-nowrap flex-shrink-0">${i.oldPrice ? `<s class="price-old">${i.oldPrice}</s> ` : ''}${i.price}</span>
                    ${hasDetails ? `
                    <div id="${tooltipId}" class="price-tooltip hidden absolute left-0 top-full mt-2 z-50 bg-white border border-brand-gold/20 rounded-2xl shadow-xl p-4 min-w-[200px] max-w-[280px]" onclick="event.stopPropagation()">
                        <p class="text-[9px] font-bold tracking-[0.3em] uppercase text-brand-gold mb-3">Enthält</p>
                        <ul class="space-y-1.5">
                            ${i.details.map(d => `<li class="flex items-center gap-2 text-xs text-gray-600 font-light"><span class="w-1 h-1 rounded-full bg-brand-gold flex-shrink-0"></span>${d}</li>`).join('')}
                        </ul>
                    </div>` : ''}
                </div>`;
            }).join('')}
        </div>`;
    priceListContainer.appendChild(card);
});

let appliedCodes = [];

function onDiscountInput(input) {
    const val = input.value.trim();
    const btn = document.getElementById('discount-apply-btn');
    const errEl = document.getElementById('discount-msg-error');
    if (btn) btn.style.display = val.length > 0 ? '' : 'none';
    input.classList.remove('has-error');
    if (errEl) errEl.style.display = 'none';
}

async function applyDiscountCode() {
    const input = document.getElementById('inp-discount');
    const errEl = document.getElementById('discount-msg-error');
    const code  = input.value.trim().toUpperCase();
    if (!code) return;
    if (appliedCodes.some(item => item.code === code)) { showDiscountError('Code bereits eingelöst'); return; }
    if (input) input.disabled = true;
    const result = await CouponManager.validateCoupon(code);
    if (input) input.disabled = false;
    if (!result.success || result.redeemed) { showDiscountError(result.message || 'Gutschein ungültig oder bereits verwendet'); return; }
    appliedCodes.push({
        code: result.code,
        discount: result.discount || 0,
        label: result.label || result.code,
        requiresCat: result.requiresCat || null
    });
    input.classList.remove('has-error');
    if (errEl) errEl.style.display = 'none';
    const btn = document.getElementById('discount-apply-btn');
    if (btn) btn.style.display = 'none';
    renderDiscountChips();
    updateCart();
}

function removeDiscountCode(code) {
    appliedCodes = appliedCodes.filter(item => item.code !== code);
    renderDiscountChips();
    updateCart();
}

function renderDiscountChips() {
    const container = document.getElementById('discount-chips');
    if (!container) return;
    if (appliedCodes.length === 0) {
        container.style.setProperty('display', 'none', 'important');
        container.innerHTML = '';
        return;
    }
    container.style.removeProperty('display');
    container.style.display = 'flex';
    container.innerHTML = appliedCodes.map(item => {
        return `<span class="discount-chip">
            <i class="fas fa-tag" style="font-size:9px;opacity:0.7;"></i>
            ${item.code}
            <span style="font-size:10px;font-weight:400;opacity:0.75;">−${item.discount} €</span>
            <button class="discount-chip-remove" onclick="removeDiscountCode('${item.code}')" title="Entfernen">
                <i class="fas fa-times" style="font-size:9px;"></i>
            </button>
        </span>`;
    }).join('');
}

function showDiscountError(msg) {
    const input = document.getElementById('inp-discount');
    const errEl = document.getElementById('discount-msg-error');
    if (input) input.classList.add('has-error');
    if (errEl) { errEl.innerHTML = `<i class="fas fa-circle-exclamation text-[10px]"></i> ${msg}`; errEl.style.display = 'flex'; }
}

function validateDiscountCode(input) { onDiscountInput(input); }

const STORAGE_KEY_LOCAL = 'kristina_beauty_bookings';
const PREFILL_KEY = 'kristina_beauty_booking_prefill';

function buildCalendarKey(dateIso) {
    const [y, m, d] = dateIso.split('-').map(Number);
    return `${y}-${m-1}-${d}`;
}

function getStoredBookings() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY_LOCAL) || '{}';
        const stored = JSON.parse(raw);
        const normalized = {};
        
        const entries = (Array.isArray(stored) ? stored : Object.values(stored)).flat();
        
        entries.forEach(b => {
            if (!b || !b.date || (b.status !== 'confirmed' && b.status !== 'pending')) return;
            const key = b.key || buildCalendarKey(b.date);
            if (!normalized[key]) normalized[key] = [];
            normalized[key].push(b);
        });
        return normalized;
    } catch (err) {
        console.warn('Konnte gespeicherte Buchungen nicht laden', err);
        return {};
    }
}

function saveStoredBookings(bookings) {
    localStorage.setItem(STORAGE_KEY_LOCAL, JSON.stringify(bookings));
}


function loadBookingPrefill() {
    try {
        const raw = localStorage.getItem(PREFILL_KEY);
        if (!raw) return;
        const data = JSON.parse(raw);
        localStorage.removeItem(PREFILL_KEY);
        if (data.date) {
            const dateInp = document.getElementById('inp-date');
            if (dateInp) {
                dateInp.value = data.date;
            }
        }
        if (data.time) {
            const timeSel = document.getElementById('inp-time');
            if (timeSel) {
                timeSel.value = data.time.endsWith(' Uhr') ? data.time : `${data.time} Uhr`;
            }
        }
    } catch (err) {
        console.warn('Konnte Vorbelegung nicht laden', err);
    }
}

const bookingServices = [
    { cat: "Lashes Neuauflage", name: "1:1 Classic Lashes", price: 75 },
    { cat: "Lashes Neuauflage", name: "Hybrid Lashes", price: 80 },
    { cat: "Lashes Neuauflage", name: "Wet Look / Angel Set", price: 85 },
    { cat: "Lashes Neuauflage", name: "Volume Lashes", price: 85 },
    { cat: "Lashes Neuauflage", name: "Mega Volume", price: 100 },
    { cat: "Lashes Neuauflage", name: "Foxy Lashes", price: 100 },
    { cat: "Refill", name: "Refill bis 2 Wochen", price: 45 },
    { cat: "Refill", name: "Refill bis 3 Wochen", price: 52 },
    { cat: "Refill", name: "Refill bis 4 Wochen", price: 58 },
    { cat: "Refill", name: "Wimpern entfernen", price: 10 },
    { cat: "Liftings", name: "Browlifting inkl. Farbe", price: 45 },
    { cat: "Liftings", name: "Lashlifting inkl. Farbe", price: 55 },
    { cat: "Liftings", name: "Korean Lashlifting", price: 78 },
    { cat: "Liftings", name: "Kombilifting", price: 90 },
    { cat: "Liftings", name: "Farbe", price: 6 },
    { cat: "Liftings", name: "Shape", price: 6 },
    { cat: "Liftings", name: "Shape & Farbe", price: 10 },
    { cat: "Permanent Make Up", name: "Powderbrows", price: 160 },
    { cat: "Permanent Make Up", name: "Ombrebrows", price: 160 },
    { cat: "Permanent Make Up", name: "Kombibrows", price: 180 },
    { cat: "Permanent Make Up", name: "Aquarellips", price: 160 },
    { cat: "Permanent Make Up", name: "Velvetlips", price: 170 },
    { cat: "Permanent Make Up", name: "Ombrelips", price: 160 },
    { cat: "Facials", name: "Microneedling 45min", price: 85 },
    { cat: "Facials", name: "Microneedling Deluxe 70min", price: 95 },
    { cat: "Facials", name: "Microneedling mit Lachs-DNA", price: 135 },
    { cat: "Facials", name: "Aquafacial 60min", price: 90 },
    { cat: "Facials", name: "BB Glow Augenringe", price: 36 },
    { cat: "Facials", name: "BB Glow Gesicht", price: 80 },
    { cat: "Facials Pakete", name: "Kombipaket Aquafacial & Microneedling", price: 150 },
    { cat: "Facials Pakete", name: "Microneedling 3er Paket", price: 225 },
    { cat: "Facials Pakete", name: "Microneedling 6er Paket", price: 485 },
    { cat: "Remover", name: "Erste Removerbehandlung", price: 105 },
    { cat: "Remover", name: "Jede weitere Removerbehandlung", price: 80 },
];

const quantities = {};
bookingServices.forEach((_, i) => quantities[i] = 0);

function getCategories() {
    const cats = [];
    bookingServices.forEach(s => { if (!cats.includes(s.cat)) cats.push(s.cat); });
    return cats;
}

function renderBookingServices() {
    const container = document.getElementById('booking-services');
    container.innerHTML = '';
    const cats = getCategories();
    cats.forEach(cat => {
        const servicesInCat = bookingServices.filter(s => s.cat === cat);
        const catIndices = servicesInCat.map(s => bookingServices.indexOf(s));
        const catTotal = catIndices.reduce((sum, i) => sum + quantities[i], 0);
        const wrapper = document.createElement('div');
        wrapper.className = 'booking-category';
        const header = document.createElement('button');
        header.type = 'button';
        header.className = 'booking-category-header' + (catTotal > 0 ? ' has-items' : '');
        header.setAttribute('data-cat', cat);
        header.innerHTML = `
            <div class="flex items-center gap-3">
                <span class="text-[10px] font-bold tracking-[0.3em] uppercase text-brand-dark">${cat}</span>
                ${catTotal > 0 ? `<span class="cat-item-badge">${catTotal}</span>` : ''}
            </div>
            <i class="fas fa-chevron-down text-xs text-gray-400 transition-transform duration-300" style="transform: rotate(0deg)"></i>`;
        header.onclick = () => toggleCategory(cat);
        const body = document.createElement('div');
        body.className = 'booking-category-body';
        body.setAttribute('id', 'catbody-' + cat.replace(/\s+/g,'_'));
        servicesInCat.forEach(service => {
            const idx = bookingServices.indexOf(service);
            const line = document.createElement('div');
            line.className = 'service-line';
            line.innerHTML = `
                <div class="service-line-name">${service.name}</div>
                <div class="service-line-price">${service.price} €</div>
                <div class="qty-stepper">
                    <button type="button" class="qty-btn" onclick="changeQty(${idx}, -1)" ${quantities[idx] === 0 ? 'disabled' : ''}>−</button>
                    <div class="qty-num" id="qty-${idx}">${quantities[idx]}</div>
                    <button type="button" class="qty-btn" onclick="changeQty(${idx}, 1)">+</button>
                </div>`;
            body.appendChild(line);
        });
        wrapper.appendChild(header);
        wrapper.appendChild(body);
        container.appendChild(wrapper);
    });
}

let openCategories = new Set();
function toggleCategory(cat) {
    const bodyId = 'catbody-' + cat.replace(/\s+/g,'_');
    const body = document.getElementById(bodyId);
    if (!body) return;
    const isOpen = body.classList.contains('open');
    if (isOpen) { body.classList.remove('open'); openCategories.delete(cat); }
    else { body.classList.add('open'); openCategories.add(cat); }
    document.querySelectorAll('.booking-category-header').forEach(h => {
        if (h.getAttribute('data-cat') === cat) {
            const icon = h.querySelector('.fa-chevron-down');
            if (icon) icon.style.transform = isOpen ? 'rotate(0deg)' : 'rotate(180deg)';
        }
    });
}

function changeQty(idx, delta) {
    quantities[idx] = Math.max(0, quantities[idx] + delta);
    const hasItems = Object.values(quantities).some(q => q > 0);
    const warning = document.getElementById('no-service-warning');
    if (hasItems && warning) warning.classList.remove('show');
    renderBookingServices();
    openCategories.forEach(cat => {
        const bodyId = 'catbody-' + cat.replace(/\s+/g,'_');
        const body = document.getElementById(bodyId);
        if (body) {
            body.classList.add('open');
            document.querySelectorAll('.booking-category-header').forEach(h => {
                if (h.getAttribute('data-cat') === cat) {
                    const icon = h.querySelector('.fa-chevron-down');
                    if (icon) icon.style.transform = 'rotate(180deg)';
                }
            });
        }
    });
    updateCart();
}

function updateCart() {
    setTimeout(() => { try { updateBookingTimes(); kbWlHighlight(); } catch (_) {} }, 0);
    let total = 0;
    let html = '';
    let itemCount = 0;
    bookingServices.forEach((s, i) => {
        if (quantities[i] > 0) {
            const lineTotal = s.price * quantities[i];
            total += lineTotal;
            itemCount += quantities[i];
            html += `<div class="cart-line">
                <div>
                    <div class="cart-line-name">${s.name}</div>
                    <span class="cart-line-qty">${quantities[i]}× ${s.price} €</span>
                </div>
                <div class="cart-line-price">${lineTotal} €</div>
            </div>`;
        }
    });
    const hasLiftings = bookingServices.some((s, i) => quantities[i] > 0 && s.cat === 'Liftings');
    let discountAmount = 0;
    (typeof appliedCodes !== 'undefined' ? appliedCodes : []).forEach(item => {
        if (!item.requiresCat || hasLiftings) discountAmount += item.discount;
    });
    const discountActive = discountAmount > 0 && itemCount > 0;
    const finalTotal = discountActive ? Math.max(0, total - discountAmount) : total;

    const hasItems = itemCount > 0;
    const countText = hasItems ? itemCount + (itemCount === 1 ? ' Behandlung' : ' Behandlungen') : '';
    const emptyD = document.getElementById('cart-empty-desktop');
    const linesD = document.getElementById('cart-lines-desktop');
    const totalWD = document.getElementById('cart-total-wrapper-desktop');
    const totalD = document.getElementById('cart-total-desktop');
    const countD = document.getElementById('cart-count-desktop');
    const discD  = document.getElementById('cart-discount-line-desktop');
    if (emptyD) emptyD.style.display = hasItems ? 'none' : '';
    if (linesD) { linesD.classList.toggle('hidden', !hasItems); if (hasItems) linesD.innerHTML = html; }
    if (totalWD) totalWD.classList.toggle('hidden', !hasItems);
    if (totalD) totalD.textContent = finalTotal + ' €';
    if (countD) countD.textContent = countText;
    if (discD) {
        discD.classList.toggle('hidden', !discountActive);
        if (discountActive) discD.innerHTML = `<span class="text-[10px] font-bold tracking-[0.2em] uppercase text-green-600">Rabatt</span><span class="text-[13px] font-bold text-green-600">− ${discountAmount} €</span>`;
    }
    const emptyM = document.getElementById('cart-empty-mobile');
    const linesM = document.getElementById('cart-lines-mobile');
    const totalWM = document.getElementById('cart-total-wrapper-mobile');
    const totalMF = document.getElementById('cart-total-mobile-full');
    const totalMB = document.getElementById('cart-total-mobile');
    const countM = document.getElementById('cart-count-mobile');
    const discM  = document.getElementById('cart-discount-line-mobile');
    if (emptyM) emptyM.style.display = hasItems ? 'none' : '';
    if (linesM) { linesM.classList.toggle('hidden', !hasItems); if (hasItems) linesM.innerHTML = html; }
    if (totalWM) totalWM.classList.toggle('hidden', !hasItems);
    if (totalMF) totalMF.textContent = finalTotal + ' €';
    if (totalMB) totalMB.textContent = hasItems ? finalTotal + ' €' : '';
    if (countM) countM.textContent = hasItems ? '(' + itemCount + ')' : '';
    if (discM) {
        discM.classList.toggle('hidden', !discountActive);
        if (discountActive) discM.innerHTML = `<span class="text-[10px] font-bold tracking-[0.2em] uppercase text-green-600">Rabatt</span><span class="text-[13px] font-bold text-green-600">− ${discountAmount} €</span>`;
    }
    if (hasItems && window.innerWidth < 768) {
        const cart = document.getElementById('cart-summary');
        if (cart && cart.classList.contains('collapsed')) {
            cart.classList.remove('collapsed');
            cart.classList.add('expanded');
        }
    }
}

function setFieldError(inputId, errorId, hasError) {
    const inp = document.getElementById(inputId);
    const err = document.getElementById(errorId);
    if (!inp || !err) return;
    if (hasError) {
        inp.classList.add('has-error');
        err.classList.add('show');
        inp.addEventListener('input', () => {
            inp.classList.remove('has-error');
            err.classList.remove('show');
        }, { once: true });
    } else {
        inp.classList.remove('has-error');
        err.classList.remove('show');
    }
}

function clearAllErrors() {
    ['inp-vorname','inp-nachname','inp-phone','inp-email','inp-date','inp-time'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.remove('has-error');
    });
    
    const errDate = document.getElementById('err-date');
    if (errDate) errDate.innerHTML = `<i class="fas fa-circle-exclamation text-[10px]"></i> Bitte Datum auswählen`;
    const errTime = document.getElementById('err-time');
    if (errTime) errTime.innerHTML = `<i class="fas fa-circle-exclamation text-[10px]"></i> Bitte Zeit auswählen`;

    ['err-vorname','err-nachname','err-phone','err-email','err-date','err-time'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.remove('show');
    });
    const w = document.getElementById('no-service-warning');
    if (w) w.classList.remove('show');
}

function setBtnsLoading(loading) {
    ['submit-btn', 'submit-btn-mobile'].forEach(id => {
        const btn = document.getElementById(id);
        if (!btn) return;
        if (loading) {
            btn.disabled = true;
            btn.classList.add('btn-sending');
            btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2 text-xs"></i> Wird gesendet …';
        } else {
            btn.disabled = false;
            btn.classList.remove('btn-sending');
            btn.innerHTML = '<i class="fas fa-paper-plane mr-2 text-xs"></i> Anfrage absenden';
        }
    });
}

async function verifyPhoneNumber(phone) {
    try {
        const res = await fetch('/.netlify/functions/verify-phone', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone })
        });
        return await res.json();
    } catch (e) {
        console.warn('Telefon-Verifizierung nicht erreichbar, fahre ohne Prüfung fort', e);
        return { valid: true, skipped: true };
    }
}

async function submitBooking() {
    clearAllErrors();
    hideToast();
    const vorname  = document.getElementById('inp-vorname').value.trim();
    const nachname = document.getElementById('inp-nachname').value.trim();
    const email    = document.getElementById('inp-email').value.trim();
    const phone    = document.getElementById('inp-phone').value.trim();
    const datum    = document.getElementById('inp-date').value;
    const zeit     = document.getElementById('inp-time').value;
    const notes    = document.getElementById('inp-notes').value.trim();

    if (datum) {
        const dt = new Date(datum);
        const year = dt.getFullYear(), month = dt.getMonth(), day = dt.getDate();
        const dow = dt.getDay();
        const holidays = getGermanHolidays(year);
        const holidayName = holidays[`${year}-${month}-${day}`];

        if (holidayName || !CAL_HOURS[dow]) {
            const errDate = document.getElementById('err-date');
            errDate.innerHTML = `<i class="fas fa-circle-exclamation text-[10px]"></i> An diesem Tag ist geschlossen`;
            setFieldError('inp-date', 'err-date', true);
            showToast('Geschlossen', 'An diesem Tag ist leider geschlossen (' + (holidayName || 'Kein Arbeitstag') + ').');
            return;
        }
    }

    const hasItems = Object.values(quantities).some(q => q > 0);
    const errors = [];
    if (!hasItems) errors.push('service');
    if (!vorname)  errors.push('vorname');
    if (!nachname) errors.push('nachname');
    if (!phone)    errors.push('phone');
    if (!email)    errors.push('email');
    if (!datum)    errors.push('date');
    if (!zeit)     errors.push('time');
    if (errors.length > 0) {
        if (!hasItems) document.getElementById('no-service-warning').classList.add('show');
        setFieldError('inp-vorname', 'err-vorname', !vorname);
        setFieldError('inp-nachname', 'err-nachname', !nachname);
        setFieldError('inp-phone', 'err-phone', !phone);
        setFieldError('inp-email', 'err-email', !email);
        setFieldError('inp-date', 'err-date', !datum);
        setFieldError('inp-time', 'err-time', !zeit);
        const missing = [];
        if (!hasItems) missing.push('Behandlung');
        if (!vorname || !nachname) missing.push('Name');
        if (!phone) missing.push('Telefon');
        if (!email) missing.push('E-Mail');
        if (!datum) missing.push('Datum');
        if (!zeit) missing.push('Zeit');
        showToast('Bitte alles ausfüllen', 'Fehlend: ' + missing.join(', '));
        ['submit-btn', 'submit-btn-mobile'].forEach(id => {
            const btn = document.getElementById(id);
            if (btn) {
                btn.classList.remove('shake');
                void btn.offsetWidth;
                btn.classList.add('shake');
                btn.addEventListener('animationend', () => btn.classList.remove('shake'), { once: true });
            }
        });
        if (!hasItems) {
            document.getElementById('booking-services').scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
            const firstErr = document.querySelector('.form-input.has-error');
            if (firstErr) firstErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
    }

    setBtnsLoading(true);
    const phoneCheck = await verifyPhoneNumber(phone);
    if (phoneCheck && phoneCheck.valid === false) {
        setBtnsLoading(false);
        const errPhone = document.getElementById('err-phone');
        errPhone.innerHTML = `<i class="fas fa-circle-exclamation text-[10px]"></i> Diese Telefonnummer scheint ungültig zu sein`;
        setFieldError('inp-phone', 'err-phone', true);
        showToast('Ungültige Telefonnummer', 'Bitte überprüfe deine Telefonnummer.');
        return;
    }

    await loadLiveBookings();
    calendarData = getNormalizedCalendarData();
    const dt = new Date(datum);
    const calKey = `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;
    const timeClean = zeit.replace(/\s*Uhr$/, '');
    const isTaken = (calendarData[calKey] || []).some(b => b.status === 'confirmed' && b.time === timeClean);

    if (isTaken) {
        const errTime = document.getElementById('err-time');
        errTime.innerHTML = `<i class="fas fa-circle-exclamation text-[10px]"></i> Konflikt mit einem anderen Termin`;
        setFieldError('inp-time', 'err-time', true);
        showToast('Terminkonflikt', 'Diese Uhrzeit ist leider bereits belegt.');
        return;
    }

    let behandlungLines = [];
    let total = 0;
    bookingServices.forEach((s, i) => {
        if (quantities[i] > 0) {
            behandlungLines.push(`${quantities[i]}× ${s.name} (${s.price * quantities[i]} €)`);
            total += s.price * quantities[i];
        }
    });
    const behandlung = behandlungLines.join('\n');
    const preis      = total + ' €';
    const name       = vorname + ' ' + nachname;
    const hasLiftings   = bookingServices.some((s, i) => quantities[i] > 0 && s.cat === 'Liftings');
    let discountAmount = 0;
    appliedCodes.forEach(item => {
        if (!item.requiresCat || hasLiftings) discountAmount += item.discount;
    });
    const finalTotal    = Math.max(0, total - discountAmount);
    const rabatt        = appliedCodes.length > 0 ? appliedCodes.map(item => item.code).join(', ') + ` (− ${discountAmount} €)` : 'Kein Rabattcode';
    const storedServices = bookingServices
        .map((s, i) => ({ ...s, quantity: quantities[i] }))
        .filter(s => s.quantity > 0);
    const bookingObj = {
        id: `b_${Date.now()}_${Math.random().toString(36).slice(2,8)}`,
        key: buildCalendarKey(datum),
        date: datum,
        time: zeit.replace(/\s*Uhr$/, ''),
        name,
        email,
        phone,
        services: storedServices,
        service: storedServices.map(s => `${s.name}${s.quantity > 1 ? ' x' + s.quantity : ''}`).join(', '),
        notes: notes || '',
        status: 'pending',
        createdAt: new Date().toISOString(),
        total: finalTotal,
        appliedDiscountCodes: appliedCodes.map(item => ({ code: item.code, discount: (!item.requiresCat || hasLiftings) ? item.discount : 0 }))
    };
    setBtnsLoading(true);
    (async () => {
        if (appliedCodes.length > 0) {
            const redeemResult = await CouponManager.redeemCoupons(appliedCodes.map(item => item.code), name);
            if (!redeemResult.success) {
                setBtnsLoading(false);
                showToast('Rabatt-Fehler', redeemResult.message || 'Gutschein konnte nicht eingelöst werden.');
                return;
            }
        }
        const saved = await addBookingToStorage(bookingObj);
        if (saved.conflict) {
            await CouponManager.releaseCoupons(appliedCodes.map(i => i.code), name);
            setBtnsLoading(false);
            const errTime = document.getElementById('err-time');
            if (errTime) errTime.innerHTML = '<i class="fas fa-circle-exclamation text-[10px]"></i> Konflikt mit einem anderen Termin';
            setFieldError('inp-time', 'err-time', true);
            updateBookingTimes();
            showToast('Terminkonflikt', saved.message || 'Diese Uhrzeit ist leider bereits belegt.');
            return;
        }
        // E-Mails (Eingang an dich, Info an Kristina) verschickt der Server über Resend, sobald die Buchung gespeichert ist.
        if (!saved.ok) {
            await CouponManager.releaseCoupons(appliedCodes.map(i => i.code), name);
            setBtnsLoading(false);
            showDiscountError('Buchung konnte nicht abgeschlossen werden. Bitte versuche es später erneut.');
            return;
        }
        localStorage.setItem('kristina_beauty_last_booking', JSON.stringify(bookingObj));
        setBtnsLoading(false);
        document.getElementById('booking-form-wrapper').style.display = 'none';
        const cartEl = document.getElementById('cart-summary');
        if (cartEl) cartEl.style.display = 'none';
        document.getElementById('booking-success').style.display = 'block';
        kbShowManageLink(saved.token);
        showSuccessToast();
        openCalExportModal(bookingObj);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    })();
}

renderBookingServices();
function openSocialModal(platform) {
    const overlay = document.getElementById('social-modal-overlay');
    const icon    = document.getElementById('modal-icon');
    const label   = document.getElementById('modal-platform');
    const handle  = document.getElementById('modal-handle');
    const content = document.getElementById('modal-embed-content');
    const extLink = document.getElementById('modal-external-link');
    if (platform === 'instagram') {
        icon.style.background = 'linear-gradient(135deg,#833ab4,#fd1d1d,#fcb045)';
        icon.innerHTML = '<i class="fab fa-instagram"></i>';
        label.textContent  = 'Instagram';
        handle.textContent = '@kristina.beauty.kb';
        extLink.href = 'https://www.instagram.com/kristina.beauty.kb/';
        content.innerHTML = `<blockquote class="instagram-media" data-instgrm-permalink="https://www.instagram.com/kristina.beauty.kb/" data-instgrm-version="14" style="background:#FFF; border:0; border-radius:12px; margin:0; padding:0; width:100%;"></blockquote>`;
        if (window.instgrm) setTimeout(() => window.instgrm.Embeds.process(), 150);
        else { const s = document.createElement('script'); s.src = '//platform.instagram.com/en_US/embeds.js'; s.async = true; document.body.appendChild(s); }
    } else {
        icon.style.background = '#000';
        icon.innerHTML = '<i class="fab fa-tiktok"></i>';
        label.textContent  = 'TikTok';
        handle.textContent = '@kr1stiinaa';
        extLink.href = 'https://www.tiktok.com/@kr1stiinaa';
        content.innerHTML = `<blockquote class="tiktok-embed" cite="https://www.tiktok.com/@kr1stiinaa" data-unique-id="kr1stiinaa" data-embed-from="oembed" data-embed-type="creator" style="max-width:100%; min-width:0; width:100%;"><section><a target="_blank" href="https://www.tiktok.com/@kr1stiinaa?refer=creator_embed">@kr1stiinaa</a></section></blockquote>`;
        const s = document.createElement('script'); s.src = 'https://www.tiktok.com/embed.js'; s.async = true; document.body.appendChild(s);
    }
    overlay.style.display = 'flex';
    document.body.style.overflow = 'hidden';
}
function closeSocialModal() {
    document.getElementById('social-modal-overlay').style.display = 'none';
    document.getElementById('modal-embed-content').innerHTML = '';
    document.body.style.overflow = '';
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSocialModal(); });

function copyDiscountCode() {}

/* ═══════════════════════════════════════════════════════════════
   CALENDAR LOGIC
═══════════════════════════════════════════════════════════════ */
const CAL_MONTHS = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];

function getGermanHolidays(year) {
    const holidays = {};
    const add = (d, m, n) => { holidays[`${year}-${String(m-1).padStart(1)}?${d}`] = n; holidays[`${year}-${String(m-1)}-${d}`] = n; };
    
    add(1, 1, "Neujahr");
    add(1, 5, "Tag der Arbeit");
    add(3, 10, "Tag der Deutschen Einheit");
    add(31, 10, "Reformationstag");
    add(25, 12, "1. Weihnachtstag");
    add(26, 12, "2. Weihnachtstag");

    const a = year % 19, b = year % 4, c = year % 7, k = Math.floor(year / 100),
          p = Math.floor((13 + 8 * k) / 25), q = Math.floor(k / 4),
          M = (15 - p + k - q) % 30, N = (4 + k - q) % 7,
          d = (19 * a + M) % 30, e = (2 * b + 4 * c + 6 * d + N) % 7;
    let day = 22 + d + e, month = 3;
    if (day > 31) { day -= 31; month = 4; }
    
    const osterSonntag = new Date(year, month - 1, day);
    const addRel = (days, name) => {
        const dt = new Date(osterSonntag);
        dt.setDate(dt.getDate() + days);
        holidays[`${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`] = name;
    };

    addRel(-2, "Karfreitag");
    addRel(1, "Ostermontag");
    addRel(39, "Christi Himmelfahrt");
    addRel(50, "Pfingstmontag");
    return holidays;
}

function initCalendarUI() {
    const container = document.getElementById('calendar-wrapper');
    if (!container) return;
    
    if (document.getElementById('cal-grid')) return;

    container.innerHTML = `
        <div class="kb-page-head">
            <span class="kb-eyebrow">Studio Kalender</span>
            <h1 class="font-serif">Termine & Verfügbarkeit</h1>
            <p>Wähle einen freien Tag und eine Uhrzeit. Deine Anfrage geht direkt an mich.</p>
        </div>

        <div class="text-center mb-6">
            <div class="inline-block px-4 py-1.5 bg-white rounded-full border border-gray-100 shadow-sm text-[10px] text-brand-gold font-medium tracking-wider" id="cal-current-dt">Datum wird geladen…</div>
        </div>

        <div class="max-w-4xl mx-auto reveal-item">
            <div class="card bg-white rounded-[1.5rem] sm:rounded-[2rem] p-4 sm:p-6 md:p-10 shadow-sm border border-gray-100">
                <div class="cal-quick">
                    <button class="cal-chip" onclick="calGoToday()"><i class="fas fa-crosshairs"></i> Heute</button>
                    <button class="cal-chip" onclick="calNextFree()"><i class="fas fa-bolt"></i> Nächster freier Termin</button>
                </div>
                <div class="view-toggle">
                    <button class="view-btn active" id="btn-view-month" onclick="setCalView('month')"><i class="fas fa-calendar-alt"></i> Monat</button>
                    <button class="view-btn" id="btn-view-week" onclick="setCalView('week')"><i class="fas fa-calendar-week"></i> Woche</button>
                </div>
                
                <div id="cal-view-month" class="block">
                    <div class="nav-row flex items-center justify-between mb-5">
                        <button class="nav-arrow" onclick="changeCalMonth(-1)"><i class="fas fa-chevron-left"></i></button>
                        <span class="nav-label-cal font-serif text-xl" id="month-label"></span>
                        <button class="nav-arrow" onclick="changeCalMonth(1)"><i class="fas fa-chevron-right"></i></button>
                    </div>
                    <div class="cal-grid" id="cal-grid"></div>
                    <div class="legend mt-6">
                        <div class="legend-item"><div class="legend-dot" style="background:var(--gold)"></div> Ausgewählt</div>
                        <div class="legend-item"><div class="legend-dot" style="background:#27ae60"></div> Bestätigt</div>
                        <div class="legend-item"><div class="legend-dot" style="background:#e0a030"></div> Angefragt</div>
                        <div class="legend-item"><div class="legend-dot" style="background:var(--gold-light); border:1px solid var(--gold-border)"></div> Heute</div>
                        <div class="legend-item"><div class="legend-dot" style="background:#F7F4EF"></div> Geschlossen</div>
                    </div>
                </div>

                <div id="cal-view-week" class="hidden">
                    <div class="nav-row flex items-center justify-between mb-5">
                        <button class="nav-arrow" onclick="changeCalWeek(-1)"><i class="fas fa-chevron-left"></i></button>
                        <span class="nav-label-cal font-serif text-xl" id="week-label"></span>
                        <button class="nav-arrow" onclick="changeCalWeek(1)"><i class="fas fa-chevron-right"></i></button>
                    </div>
                    <div class="week-grid-wrap"><div class="week-grid" id="week-grid"></div></div>
                </div>

                <div class="day-panel" id="day-panel">
                    <div class="panel-label">Gewählter Tag</div>
                    <div class="panel-date text-xl font-serif mb-1" id="panel-date"></div>
                    <div class="panel-hours text-xs text-gray-400 mb-5" id="panel-hours"></div>
                    <div class="panel-label">Verfügbare Zeiten</div>
                    <div class="slots-grid" id="time-slots"></div>
                    <div id="day-bookings-container"></div>
                    <div class="flex gap-3 justify-end mt-5">
                        <button class="btn-beige btn-beige-outline !py-2 !px-6 !min-w-0" onclick="clearCalSelection()">Abbrechen</button>
                        <button class="btn-beige !py-2 !px-6 !min-w-0" onclick="goFromCalToBooking()">Termin anfragen</button>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    setTimeout(() => {
        container.querySelectorAll('.reveal-item').forEach(el => el.classList.add('revealed'));
    }, 50);
    updateCalClock();
}

function updateCalClock() {
    const el = document.getElementById('cal-current-dt');
    if (!el) return;
    const n = new Date();
    const days = ['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
    el.textContent = `${days[n.getDay()]}, ${String(n.getDate()).padStart(2,'0')}.${String(n.getMonth()+1).padStart(2,'0')}.${n.getFullYear()} – ${String(n.getHours()).padStart(2,'0')}:${String(n.getMinutes()).padStart(2,'0')} Uhr`;
}

const CAL_WEEKDAYS = ['Mo','Di','Mi','Do','Fr','Sa','So'];
const CAL_WD_LONG = ['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
const CAL_HOURS = { 0:{start:'09:30',end:'18:00'}, 1:null, 2:{start:'17:30',end:'20:00'}, 3:{start:'16:00',end:'18:00'}, 4:null, 5:{start:'09:30',end:'16:00'}, 6:{start:'09:30',end:'18:00'} };

let calCurYear = new Date().getFullYear();
let calCurMonth = new Date().getMonth();
let calSelDay = null;
let calSelTime = null;
let calWeekOff = 0;
let calCurrentView = 'month';
let calendarData = {};

async function loadLiveBookings() {
    try {
        const res = await fetch('/.netlify/functions/bookings', { cache: 'no-store' });
        if (!res.ok) throw new Error('Server Fehler ' + res.status);
        const data = await res.json();
        localStorage.setItem(STORAGE_KEY_LOCAL, JSON.stringify(data));
    } catch (e) {
        console.error('Live-Daten konnten nicht geladen werden', e);
    }
}

function getNormalizedCalendarData() {
    return getStoredBookings();
}

function refreshCalendarData() {
    initCalendarUI();
    calendarData = getNormalizedCalendarData();
    if(calCurrentView === 'month') renderCalMonth(); else renderCalWeek();
    if (calSelDay && calCurrentView === 'month') {
        renderCalSlots(calSelDay.d, calSelDay.m, calSelDay.y);
        renderCalDayBookings(calSelDay.d, calSelDay.m, calSelDay.y);
        if (calSelTime) {
            const keep = [...document.querySelectorAll('#time-slots .slot')].find(s => s.textContent === calSelTime && !s.classList.contains('taken'));
            if (keep) keep.classList.add('selected'); else calSelTime = null;
        }
    }
}

async function loadLiveCalendar() {
    refreshCalendarData();
    await loadLiveBookings();
    refreshCalendarData();
}

function renderCalMonth() {
    if (!document.getElementById('cal-grid')) initCalendarUI();
    const label = document.getElementById('month-label');
    if(!label) return;
    label.textContent = CAL_MONTHS[calCurMonth] + ' ' + calCurYear;
    const grid = document.getElementById('cal-grid');
    grid.innerHTML = '';
    CAL_WEEKDAYS.forEach(d => { const el = document.createElement('div'); el.className = 'cal-weekday'; el.textContent = d; grid.appendChild(el); });

    const first = new Date(calCurYear, calCurMonth, 1);
    const holidays = getGermanHolidays(calCurYear);
    let startDow = first.getDay(); startDow = startDow === 0 ? 6 : startDow - 1;
    for(let i=0; i<startDow; i++){ grid.appendChild(Object.assign(document.createElement('div'), {className:'cal-day empty'})); }

    const daysInMonth = new Date(calCurYear, calCurMonth + 1, 0).getDate();
    for(let d=1; d<=daysInMonth; d++){
        const el = document.createElement('div'); el.className = 'cal-day'; el.textContent = d; el.style.flexDirection = 'column';
        const dt = new Date(calCurYear, calCurMonth, d);
        const isToday = d===new Date().getDate() && calCurMonth===new Date().getMonth() && calCurYear===new Date().getFullYear();
        const isPast = dt < new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
        const dow = dt.getDay();
        const holidayName = holidays[`${calCurYear}-${calCurMonth}-${d}`];
        const isClosed = !CAL_HOURS[dow] || holidayName;
        const isSel = calSelDay && calSelDay.d===d && calSelDay.m===calCurMonth && calSelDay.y===calCurYear;

        if(isClosed) el.classList.add('closed'); else if(isPast) el.classList.add('past'); else if(isToday) el.classList.add('today','open'); else el.classList.add('open');
        if(isSel) el.classList.add('selected');

        if(!isClosed && !isPast) {
            el.onclick = () => selectCalDay(d, calCurMonth, calCurYear);
            const key = `${calCurYear}-${calCurMonth}-${d}`;
            const dayBookings = calendarData[key] || [];
            if(dayBookings.some(b => b.status === 'confirmed')) el.classList.add('has-booking');
            if(dayBookings.some(b => b.status === 'pending')) el.classList.add('has-pending');
        }
        if(holidayName) {
            el.title = holidayName;
            el.innerHTML = `${d}<span style="font-size:6px; opacity:0.6; position:absolute; bottom:2px;">Feiertag</span>`;
        }
        grid.appendChild(el);
    }
}

function selectCalDay(d,m,y) {
    calSelDay = {d,m,y}; calSelTime = null; renderCalMonth();
    const dt = new Date(y,m,d);
    document.getElementById('panel-date').textContent = CAL_WD_LONG[dt.getDay()] + ', ' + d + '. ' + CAL_MONTHS[m] + ' ' + y;
    document.getElementById('panel-hours').textContent = 'Öffnungszeiten: ' + (CAL_HOURS[dt.getDay()] ? `${CAL_HOURS[dt.getDay()].start} – ${CAL_HOURS[dt.getDay()].end} Uhr` : 'Geschlossen');
    renderCalSlots(d,m,y);
    renderCalDayBookings(d,m,y);
    document.getElementById('day-panel').classList.add('visible');
}

function renderCalSlots(d,m,y) {
    const dow = new Date(y,m,d).getDay();
    const container = document.getElementById('time-slots');
    container.innerHTML = '';
    const h = CAL_HOURS[dow]; if(!h) return;
    const key = `${y}-${m}-${d}`;
    const _conf = (calendarData[key]||[]).filter(b=>b.status === 'confirmed');
    const taken = { includes: (ts) => _conf.some(b => slotOverlap(ts, 30, b.time, b.dur || 60)) };
    const pendingTimes = (calendarData[key]||[]).filter(b=>b.status === 'pending').map(b=>b.time);
    
    for(let t = (parseInt(h.start.split(':')[0])*60 + parseInt(h.start.split(':')[1])); t < (parseInt(h.end.split(':')[0])*60 + parseInt(h.end.split(':')[1])); t += 30) {
        const timeStr = `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;
        const el = document.createElement('div'); el.className = 'slot'; el.textContent = timeStr;
        if(taken.includes(timeStr)) el.classList.add('taken');
        else if(pendingTimes.includes(timeStr)) { el.classList.add('pending'); el.title = 'Angefragt – noch nicht bestätigt'; el.onclick = () => { calSelTime = timeStr; container.querySelectorAll('.slot').forEach(s=>s.classList.remove('selected')); el.classList.add('selected'); }; }
        else { el.onclick = () => { calSelTime = timeStr; container.querySelectorAll('.slot').forEach(s=>s.classList.remove('selected')); el.classList.add('selected'); }; }
        container.appendChild(el);
    }
}

function renderCalDayBookings(d,m,y) {
    const container = document.getElementById('day-bookings-container');
    const key = `${y}-${m}-${d}`;
    const all = (calendarData[key] || []).filter(b => b.status === 'confirmed' || b.status === 'pending').sort((a,b) => a.time.localeCompare(b.time));
    if(!all.length) { container.innerHTML = ''; return; }
    container.innerHTML = `<div class="mt-4 pt-4 border-t border-gray-100"><div class="panel-label mb-3">Reservierte Zeiten</div>` + 
        all.map(b => `<div class="booking-item-cal"><div class="booking-time-cal">${b.time}</div><div><div class="booking-name-cal">${b.status === 'pending' ? 'Angefragt (noch nicht bestätigt)' : 'Termin belegt'}</div></div></div>`).join('') + `</div>`;
}

function calGoToday() {
    const t = new Date(); calCurYear = t.getFullYear(); calCurMonth = t.getMonth(); calWeekOff = 0;
    if (calCurrentView === 'month') renderCalMonth(); else renderCalWeek();
}

function calNextFree() {
    const holidaysCache = {};
    const now = new Date();
    for (let i = 0; i < 90; i++) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
        const h = CAL_HOURS[d.getDay()]; if (!h) continue;
        const y = d.getFullYear();
        if (!holidaysCache[y]) holidaysCache[y] = getGermanHolidays(y);
        if (holidaysCache[y][`${y}-${d.getMonth()}-${d.getDate()}`]) continue;
        const key = `${y}-${d.getMonth()}-${d.getDate()}`;
        const used = (calendarData[key] || []).filter(b => b.status === 'confirmed' || b.status === 'pending').map(b => b.time);
        const [sh, sm] = h.start.split(':').map(Number), [eh, em] = h.end.split(':').map(Number);
        for (let t = sh * 60 + sm; t < eh * 60 + em; t += 30) {
            const ts = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
            if (used.includes(ts) || new Date(y, d.getMonth(), d.getDate(), Math.floor(t / 60), t % 60) <= now) continue;
            setCalView('month'); calCurYear = y; calCurMonth = d.getMonth();
            selectCalDay(d.getDate(), d.getMonth(), y);
            const slot = [...document.querySelectorAll('#time-slots .slot')].find(s => s.textContent === ts);
            if (slot) slot.click();
            document.getElementById('day-panel').scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }
    }
}

function clearCalSelection() { calSelDay = null; calSelTime = null; renderCalMonth(); document.getElementById('day-panel').classList.remove('visible'); }

function setCalView(v) {
    calCurrentView = v;
    document.getElementById('cal-view-month').classList.toggle('hidden', v !== 'month');
    document.getElementById('cal-view-week').classList.toggle('hidden', v !== 'week');
    document.getElementById('btn-view-month').classList.toggle('active', v === 'month');
    document.getElementById('btn-view-week').classList.toggle('active', v === 'week');
    
    const panel = document.getElementById('day-panel');
    if(panel) panel.classList.remove('visible');

    if(v === 'month') renderCalMonth(); else renderCalWeek();
}

function changeCalMonth(dir) { calCurMonth += dir; if(calCurMonth > 11) { calCurMonth = 0; calCurYear++; } else if(calCurMonth < 0) { calCurMonth = 11; calCurYear--; } renderCalMonth(); }

function changeCalWeek(dir) { calWeekOff += dir; renderCalWeek(); }

function renderCalWeek() {
    const ws = new Date(); ws.setHours(0,0,0,0); ws.setDate(ws.getDate() - ((ws.getDay() + 6) % 7) + calWeekOff * 7);
    const we = new Date(ws); we.setDate(we.getDate() + 6);
    document.getElementById('week-label').textContent = ws.getDate() + '. ' + CAL_MONTHS[ws.getMonth()] + ' – ' + we.getDate() + '. ' + CAL_MONTHS[we.getMonth()];
    const grid = document.getElementById('week-grid'); grid.innerHTML = '';
    grid.appendChild(Object.assign(document.createElement('div'), {className:'wg-header'}));
    
    const holidays = getGermanHolidays(ws.getFullYear());
    if (we.getFullYear() !== ws.getFullYear()) { Object.assign(holidays, getGermanHolidays(we.getFullYear())); }

    for(let i=0; i<7; i++){
        const d = new Date(ws); d.setDate(d.getDate() + i);
        grid.appendChild(Object.assign(document.createElement('div'), {className:'wg-header' + (d.toDateString() === new Date().toDateString() ? ' today-col' : ''), innerHTML:`<span class="text-[8px]">${CAL_WEEKDAYS[i]}</span><br>${d.getDate()}`}));
    }
    for(let h=9; h<=19; h++) {
        [String(h).padStart(2,'0')+':00', String(h).padStart(2,'0')+':30'].forEach(t => {
            grid.appendChild(Object.assign(document.createElement('div'), {className:'wg-time', textContent:t}));
            for(let i=0; i<7; i++) {
                const d = new Date(ws); d.setDate(d.getDate() + i);
                const year = d.getFullYear(), month = d.getMonth(), day = d.getDate();
                const key = `${year}-${month}-${day}`;
                const cell = document.createElement('div'); cell.className = 'wg-cell';
                const dow = d.getDay();
                const holidayName = holidays[key];
                const slotStart = new Date(year, month, day, parseInt(t.slice(0,2)), parseInt(t.slice(3)));
                const open = CAL_HOURS[dow] && t >= CAL_HOURS[dow].start && t < CAL_HOURS[dow].end && !holidayName && slotStart > new Date();
                
                const books = (calendarData[key]||[]).filter(b => b.time === t && (b.status === 'confirmed' || b.status === 'pending'));
                const hasConfirmed = books.some(b => b.status === 'confirmed');
                if(!open) {
                    cell.classList.add('closed');
                    cell.setAttribute('data-label', holidayName ? 'Feiertag' : (CAL_HOURS[dow] && slotStart <= new Date() ? '' : 'Zu'));
                }
                else if(!hasConfirmed) { cell.classList.add('available'); cell.onclick = () => { calSelDay={d:d.getDate(),m:d.getMonth(),y:d.getFullYear()}; calSelTime=t; goFromCalToBooking(); }; }
                books.forEach(b => cell.appendChild(Object.assign(document.createElement('div'), {className: 'wg-event' + (b.status === 'pending' ? ' pending' : ''), textContent: b.status === 'pending' ? 'Angefragt' : 'Belegt'})));
                grid.appendChild(cell);
            }
        });
    }
}

function goFromCalToBooking() {
    if(!calSelDay) return;
    const ds = `${calSelDay.y}-${String(calSelDay.m+1).padStart(2,'0')}-${String(calSelDay.d).padStart(2,'0')}`;
    localStorage.setItem('kristina_beauty_booking_prefill', JSON.stringify({ date: ds, time: calSelTime ? calSelTime + ' Uhr' : '' }));
    navigateTo('booking');
}

function updateBookingTimes() {
    const dateInp = document.getElementById('inp-date');
    const timeSel = document.getElementById('inp-time');
    if (!dateInp || !timeSel) return;
    
    const selectedDate = dateInp.value;
    if (!selectedDate) return;
    
    const dt = new Date(selectedDate);
    const year = dt.getFullYear(), month = dt.getMonth(), day = dt.getDate();
    const dow = dt.getDay();
    const holidays = getGermanHolidays(year);
    const holidayName = holidays[`${year}-${month}-${day}`];
    
    timeSel.innerHTML = '<option value="">Bitte wählen …</option>';
    
    if (holidayName || !CAL_HOURS[dow]) {
        timeSel.innerHTML = `<option value="">GESCHLOSSEN (${holidayName || 'Kein Arbeitstag'})</option>`;
        return;
    }
    
    const h = CAL_HOURS[dow];
    const calKey = `${year}-${month}-${day}`;
    const _myDur = cartDuration(), _conf = (calendarData[calKey] || []).filter(b => b.status === 'confirmed');
    const taken = { includes: (ts) => _conf.some(b => slotOverlap(ts, _myDur, b.time, b.dur || 60)) };
    const pendingT = (calendarData[calKey] || []).filter(b => b.status === 'pending').map(b => b.time);
    
    for(let t = (parseInt(h.start.split(':')[0])*60 + parseInt(h.start.split(':')[1])); t < (parseInt(h.end.split(':')[0])*60 + parseInt(h.end.split(':')[1])); t += 30) {
        const timeStr = `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;
        const slotDt = new Date(year, month, day, Math.floor(t/60), t%60);
        const isTaken = taken.includes(timeStr) || slotDt <= new Date();
        const option = document.createElement('option');
        option.value = timeStr + ' Uhr';
        option.textContent = timeStr + ' Uhr' + (taken.includes(timeStr) ? ' (Bereits belegt)' : (isTaken ? ' (Vorbei)' : (pendingT.includes(timeStr) ? ' (Angefragt)' : '')));
        if (isTaken) option.disabled = true;
        timeSel.appendChild(option);
    }
}

function createIcsBlobUrl(booking) {
    const timeClean = booking.time.replace(' Uhr', '').trim();
    const [y, m, d] = booking.date.split('-').map(Number);
    const [hh, mm] = timeClean.split(':').map(Number);
    
    const start = new Date(y, m - 1, d, hh, mm);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    
    const pad = (n) => n.toString().padStart(2, '0');
    const fmt = (date) => date.getUTCFullYear() + pad(date.getUTCMonth() + 1) + pad(date.getUTCDate()) + 'T' + pad(date.getUTCHours()) + pad(date.getUTCMinutes()) + '00Z';

    const lines = [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kristina Beauty//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
        'BEGIN:VEVENT', `UID:${booking.id || Date.now()}@kristinabeauty.de`, `DTSTAMP:${fmt(new Date())}`,
        `DTSTART:${fmt(start)}`, `DTEND:${fmt(end)}`,
        'SUMMARY:Termin bei Kristina Beauty', `DESCRIPTION:Dein Termin für: ${booking.service || 'Behandlung'}`,
        'LOCATION:Werkstraße 10, 22880 Wedel', 'END:VEVENT', 'END:VCALENDAR'
    ];
    
    return 'data:text/calendar;charset=utf8,' + encodeURIComponent(lines.join('\r\n'));
}

function openCalExportModal(booking) {
    if (!booking || !booking.date || !booking.time) return;

    const dateStr = new Date(booking.date).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const timeClean = booking.time.replace(' Uhr', '').trim();
    document.getElementById('modal-booking-info').textContent = `${dateStr} · ${timeClean} Uhr`;
    
    const [y, m, d] = booking.date.split('-').map(Number);
    const [hh, mm] = timeClean.split(':').map(Number);
    const start = new Date(y, m - 1, d, hh, mm);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    
    const pad = (n) => n.toString().padStart(2, '0');
    const fmt = (date) => date.getUTCFullYear() + pad(date.getUTCMonth() + 1) + pad(date.getUTCDate()) + 'T' + pad(date.getUTCHours()) + pad(date.getUTCMinutes()) + '00Z';

    document.getElementById('cal-google').href = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=Kristina+Beauty+Termin&dates=${fmt(start)}/${fmt(end)}&details=Termin+bei+Kristina+Beauty&location=Werkstraße+10,+22880+Wedel`;
    
    const icsUrl = createIcsBlobUrl(booking);
    document.getElementById('cal-ics').href = icsUrl;
    document.getElementById('cal-outlook').href = icsUrl;

    document.getElementById('cal-modal-overlay').classList.add('open');
}
function closeCalExportModal() { document.getElementById('cal-modal-overlay').classList.remove('open'); }

async function addBookingToStorage(booking) {
    try {
        const response = await fetch('/.netlify/functions/bookings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(booking)
        });
        if (response.status === 409) {
            const data = await response.json().catch(() => ({}));
            loadLiveCalendar();
            return { ok: false, conflict: true, message: data.message };
        }
        if (!response.ok) throw new Error('Server Fehler ' + response.status);
        const _d = await response.json().catch(() => ({}));
        loadLiveCalendar();
        return { ok: true, token: _d.token };
    } catch (e) {
        console.error('Server-Speicherung fehlgeschlagen, speichere lokal:', e);
        try {
            const raw = JSON.parse(localStorage.getItem('kristina_beauty_pending_sync') || '[]');
            raw.push(booking);
            localStorage.setItem('kristina_beauty_pending_sync', JSON.stringify(raw));
        } catch (_) {}
        return { ok: false, conflict: false };
    }
}

const originalPerformPageTransition = performPageTransition;
performPageTransition = function(pageId) {
    if(pageId === 'calendar') loadLiveCalendar();
    originalPerformPageTransition(pageId);
}

loadLiveCalendar();
setInterval(updateCalClock, 30000);

setInterval(() => { if (!document.hidden) loadLiveCalendar(); }, 10000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) loadLiveCalendar(); });

// Fallback-Überprüfungs-Script für das Elfsight-Widget
const checkElfsightWidget = setInterval(() => {
    const widget = document.querySelector('.elfsight-app-ef64ae77-ec03-407f-86af-4366dacadcec');
    const fallback = document.getElementById('elfsight-fallback');
    if (widget && widget.children.length > 0 && fallback) {
        fallback.style.display = 'none';
        clearInterval(checkElfsightWidget);
    }
}, 500);
