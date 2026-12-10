/* ============================================================================
   main.js — Portfolio runtime  |  Masoud Ghasemi (sorna-fast)
   ----------------------------------------------------------------------------
   لایه‌ها:
     00 Environment & utils      01 Core (Ticker / Visibility / Theme bus)
     02 Chrome (loading, noise, progress, nav, menu)
     03 Content (i18n, projects, skills, stars, reveal)
     04 Interaction (magnetic, tilt)
     05 Canvas FX (Certificates, CursorGrid, ClickSpark, PixelCard, GhostFibers, Hero)
     06 Boot
   ----------------------------------------------------------------------------
   اصول بهینه‌سازی:
     • یک requestAnimationFrame مشترک (Ticker) به‌جای چندین حلقه‌ی مستقل
     • هر افکت فقط وقتی «دیده می‌شود» + «تب فعال است» + «تم مربوطه فعال است» اجرا می‌شود
     • تعویض تم: بدون rebuild/allocate؛ فقط رنگ و uniform عوض می‌شود
     • بدون listener از نوع unload (حفظ bfcache) — همه‌جا pagehide/pageshow
     • بدون layout thrash: rect ها کش می‌شوند و خواندن/نوشتن در دو فاز جدا انجام می‌شود
   ========================================================================== */
'use strict';

/* ==========================================================================
   00. Environment & utils
   ========================================================================== */
const MQ = {
    mobile: window.matchMedia('(max-width: 768px)'),
    coarse: window.matchMedia('(hover: none), (pointer: coarse)'),
    reduce: window.matchMedia('(prefers-reduced-motion: reduce)')
};
const isMobile = () => MQ.mobile.matches;
const hasHover = () => !MQ.coarse.matches;
const reduceMotion = () => MQ.reduce.matches;

const raf = window.requestAnimationFrame.bind(window);
const caf = window.cancelAnimationFrame.bind(window);
const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

/** اجرای کار در زمان بیکاری مرورگر */
const idle = (fn, timeout) => {
    if (typeof window.requestIdleCallback === 'function') {
        return window.requestIdleCallback(fn, { timeout: timeout || 2000 });
    }
    return setTimeout(fn, 260);
};

const on = (target, type, fn, opts) => {
    target.addEventListener(type, fn, opts);
    return () => target.removeEventListener(type, fn, opts);
};

const ready = (fn) => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
};

const storage = {
    get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
    set(key, val) { try { localStorage.setItem(key, val); } catch (e) { /* private mode */ } }
};

const debounce = (fn, ms) => {
    let t = 0;
    return function () {
        const args = arguments;
        clearTimeout(t);
        t = setTimeout(() => fn.apply(null, args), ms);
    };
};

const injectStyle = (id, css) => {
    if (document.getElementById(id)) return;
    const el = document.createElement('style');
    el.id = id;
    el.textContent = css;
    document.head.appendChild(el);
};

const hexToRgb01 = (hex) => {
    const v = String(hex).trim().replace('#', '');
    const s = v.length === 3 ? v.replace(/./g, (c) => c + c) : v;
    const n = parseInt(s.slice(0, 6), 16);
    if (isNaN(n)) return [1, 1, 1];
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const hexToRgb255 = (hex) => {
    const v = String(hex).trim().replace('#', '');
    const s = v.length === 3 ? v.replace(/./g, (c) => c + c) : v;
    const n = parseInt(s.slice(0, 6), 16);
    if (isNaN(n)) return [255, 255, 255];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/* ==========================================================================
   01. Core — Ticker (یک حلقه‌ی rAF برای همه‌ی افکت‌ها)
   ========================================================================== */
const Ticker = (function () {
    const tasks = new Set();
    let id = 0;
    let suspended = false;

    const loop = (now) => {
        id = 0;
        tasks.forEach((task) => {
            if (tasks.has(task)) {
                try { task(now); } catch (e) { tasks.delete(task); console.error('[ticker]', e); }
            }
        });
        if (tasks.size && !suspended) id = raf(loop);
    };

    const kick = () => {
        if (!id && tasks.size && !suspended && !document.hidden) id = raf(loop);
    };

    return {
        add(task) { tasks.add(task); kick(); },
        remove(task) {
            tasks.delete(task);
            if (!tasks.size && id) { caf(id); id = 0; }
        },
        suspend() { suspended = true; if (id) { caf(id); id = 0; } },
        resume() { suspended = false; kick(); },
        get size() { return tasks.size; }
    };
})();

/* ==========================================================================
   01b. Core — Visibility (یک IntersectionObserver مشترک)
   ========================================================================== */
const Visibility = (function () {
    const registry = new Map();
    const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            const rec = registry.get(entry.target);
            if (!rec) return;
            const v = entry.isIntersecting;
            if (v === rec.visible) return;
            rec.visible = v;
            rec.callbacks.forEach((cb) => { try { cb(v); } catch (e) { console.error(e); } });
        });
    }, { rootMargin: '140px 0px', threshold: 0 });

    return {
        watch(el, cb) {
            if (!el) return () => { };
            let rec = registry.get(el);
            if (!rec) {
                rec = { visible: false, callbacks: new Set() };
                registry.set(el, rec);
                io.observe(el);
            }
            rec.callbacks.add(cb);
            cb(rec.visible);
            return () => {
                rec.callbacks.delete(cb);
                if (!rec.callbacks.size) { io.unobserve(el); registry.delete(el); }
            };
        },
        isVisible(el) {
            const rec = registry.get(el);
            return !!(rec && rec.visible);
        }
    };
})();

/** یک‌بار: وقتی المان به ویوپورت نزدیک شد fn را اجرا کن (ساخت تنبل افکت‌های سنگین) */
const whenNear = (el, fn, margin) => {
    if (!el) return;
    const io = new IntersectionObserver((entries, obs) => {
        if (entries.some((e) => e.isIntersecting)) { obs.disconnect(); fn(); }
    }, { rootMargin: margin || '320px 0px', threshold: 0 });
    io.observe(el);
};

/* ==========================================================================
   01c. Core — Theme
   ========================================================================== */
const THEME_STORAGE_KEY = 'site-theme';
const THEME_META_COLOR = { dark: '#070b14', light: '#ffffff' };
const THEME_TRANSITION_MS = 460;
const THEME_ACCENT = { dark: '#64ffda', light: '#1d4ed8' };

let themeTransitionTimer = 0;
const themeListeners = new Set();

function getTheme() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}
const isLightTheme = () => getTheme() === 'light';

/* لهجه‌ی رنگی تم از جدول ثابت خوانده می‌شود، نه getComputedStyle
   → هنگام تعویض تم هیچ style-recalc اجباری رخ نمی‌دهد */
function themeAccent() {
    return THEME_ACCENT[getTheme()] || THEME_ACCENT.dark;
}

function readThemeToken(name, fallback) {
    try {
        const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
        return v || fallback;
    } catch (e) { return fallback; }
}

function onTheme(fn) {
    themeListeners.add(fn);
    return () => themeListeners.delete(fn);
}

function emitTheme(theme) {
    themeListeners.forEach((fn) => { try { fn(theme); } catch (e) { console.error(e); } });
    document.dispatchEvent(new CustomEvent('themechange', { detail: { theme: theme } }));
}

function updateThemeColorMeta(theme) {
    const color = THEME_META_COLOR[theme] || THEME_META_COLOR.dark;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color));
}

function syncThemeToggleLabels() {
    const theme = getTheme();
    const key = theme === 'light' ? 'theme.toDark' : 'theme.toLight';
    let label = getTranslation(key);
    if (!label || label === key) label = theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme';
    document.querySelectorAll('.theme-toggle').forEach((btn) => {
        btn.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
        btn.setAttribute('aria-label', label);
        btn.setAttribute('title', label);
    });
}

function stripThemeParamFromUrl() {
    try {
        const url = new URL(window.location.href);
        if (!url.searchParams.has('theme')) return;
        url.searchParams.delete('theme');
        history.replaceState(history.state, '', url.href);
    } catch (e) { /* file:// */ }
}

function applyTheme(theme, options) {
    const opts = options || {};
    const next = theme === 'light' ? 'light' : 'dark';
    if (next === getTheme() && opts.force !== true) return;

    const commit = () => {
        document.documentElement.setAttribute('data-theme', next);
        if (opts.persist !== false) {
            storage.set(THEME_STORAGE_KEY, next);
            try { sessionStorage.setItem('site-theme-manual', '1'); } catch (e) { /* noop */ }
            stripThemeParamFromUrl();
        }
        updateThemeColorMeta(next);
        syncThemeToggleLabels();
        emitTheme(next);
    };

    if (opts.animate === true && !reduceMotion()) {
        document.documentElement.classList.add('theme-switching');
        commit();
        clearTimeout(themeTransitionTimer);
        themeTransitionTimer = setTimeout(() => {
            document.documentElement.classList.remove('theme-switching');
        }, THEME_TRANSITION_MS);
    } else {
        commit();
    }
}

function toggleTheme() {
    applyTheme(isLightTheme() ? 'dark' : 'light', { persist: true, animate: true });
}

function initTheme() {
    const toggle = document.getElementById('themeToggle');
    if (toggle) on(toggle, 'click', toggleTheme);
    updateThemeColorMeta(getTheme());
    syncThemeToggleLabels();
}

/* ==========================================================================
   02. Chrome — Loading screen (مارک‌آپ و CSS بحرانی داخل HTML است)
   ========================================================================== */
function initLoadingScreen() {
    const screen = document.getElementById('loading-screen');
    if (!screen) return;
    const t0 = performance.now();
    let finished = false;

    const finish = () => {
        if (finished) return;
        finished = true;
        const wait = Math.max(0, 420 - (performance.now() - t0));
        setTimeout(() => {
            screen.classList.add('done');
            setTimeout(() => screen.remove(), 700);
        }, wait);
    };

    if (document.readyState === 'complete') finish();
    else on(window, 'load', finish, { once: true });
    setTimeout(finish, 2600); // failsafe: هرگز روی صفحه قفل نمی‌شود
}

/* ==========================================================================
   02b. Chrome — Noise texture
   ========================================================================== */
function initNoise() {
    injectStyle('noise-styles', `
.noise-overlay{
position:fixed;inset:0;pointer-events:none;z-index:9998;
opacity:var(--noise-opacity,0.025);
contain:strict;
background-image:url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
background-repeat:repeat;background-size:256px 256px;
}`);
    if (document.querySelector('.noise-overlay')) return;
    const noise = document.createElement('div');
    noise.className = 'noise-overlay';
    noise.setAttribute('aria-hidden', 'true');
    document.body.appendChild(noise);
}

/* ==========================================================================
   02c. Chrome — Scroll progress + nav state (یک listener مشترک)
   ========================================================================== */
function initScrollUI() {
    injectStyle('progress-styles', `
#scroll-progress{
position:fixed;top:0;left:0;width:100%;height:2px;
background:var(--gradient-accent);
z-index:10001;pointer-events:none;
transform:scaleX(0);transform-origin:0 50%;
will-change:transform;contain:strict;
box-shadow:0 0 10px var(--accent-glow);
}`);
    let bar = document.getElementById('scroll-progress');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'scroll-progress';
        bar.setAttribute('aria-hidden', 'true');
        document.body.appendChild(bar);
    }
    const nav = document.getElementById('navbar');

    let maxScroll = 1;
    let ticking = false;
    let lastPct = -1;
    let lastScrolled = null;

    const measure = () => {
        maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    };

    const update = () => {
        ticking = false;
        const y = window.scrollY || window.pageYOffset || 0;
        const pct = clamp(y / maxScroll, 0, 1);
        if (Math.abs(pct - lastPct) > 0.0015) {
            bar.style.transform = 'scaleX(' + pct.toFixed(4) + ')';
            lastPct = pct;
        }
        const scrolled = y > 50;
        if (nav && scrolled !== lastScrolled) {
            nav.classList.toggle('scrolled', scrolled);
            lastScrolled = scrolled;
        }
    };

    const requestUpdate = () => { if (!ticking) { ticking = true; raf(update); } };

    on(window, 'scroll', requestUpdate, { passive: true });
    on(window, 'resize', () => { measure(); requestUpdate(); }, { passive: true });
    const ro = new ResizeObserver(() => { measure(); requestUpdate(); });
    ro.observe(document.body);

    measure();
    update();
}

/* ==========================================================================
   02d. Chrome — Mobile menu
   ========================================================================== */
function initMenu() {
    const hamburger = document.querySelector('.hamburger');
    const navLinks = document.querySelector('.nav-links');
    if (!hamburger || !navLinks) return;

    const body = document.body;
    const root = document.documentElement;
    let scrollPosition = 0;
    let open = false;

    const syncInert = () => {
        if (MQ.mobile.matches && !open) navLinks.setAttribute('inert', '');
        else navLinks.removeAttribute('inert');
    };

    const lock = () => {
        scrollPosition = window.pageYOffset;
        body.style.position = 'fixed';
        body.style.top = '-' + scrollPosition + 'px';
        body.style.width = '100%';
        body.style.overflow = 'hidden';
    };

    const unlock = () => {
        body.style.position = '';
        body.style.top = '';
        body.style.width = '';
        body.style.overflow = '';
        const prev = root.style.scrollBehavior;
        root.style.scrollBehavior = 'auto';
        window.scrollTo(0, scrollPosition);
        raf(() => { root.style.scrollBehavior = prev; });
    };

    const setOpen = (value) => {
        if (open === value) return;
        open = value;
        if (open) lock();
        navLinks.classList.toggle('active', open);
        hamburger.classList.toggle('active', open);
        hamburger.setAttribute('aria-expanded', open ? 'true' : 'false');
        syncInert();
        if (!open) unlock();
    };

    on(hamburger, 'click', () => setOpen(!open));
    on(hamburger, 'keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); setOpen(!open); }
    });
    navLinks.querySelectorAll('a').forEach((a) => on(a, 'click', () => setOpen(false)));
    on(document, 'keydown', (e) => { if (e.key === 'Escape' && open) setOpen(false); });
    MQ.mobile.addEventListener('change', () => { if (!MQ.mobile.matches) setOpen(false); syncInert(); });
    syncInert();
}

/* ==========================================================================
   03. Content — i18n
   ========================================================================== */
const translations = {
    en: {
        dir: 'ltr',
        pageTitle: 'Masoud Ghasemi',
        nav: { home: 'Home', experience: 'Experience', projects: 'Projects', certificates: 'Certificates', about: 'About', contact: 'Contact' },
        hero: {
            name: 'Masoud Ghasemi',
            title: 'Python Backend & AI Engineer',
            subtitle: 'Building scalable APIs and AI models',
            cta1: 'Work Experience',
            cta2: 'GitHub'
        },
        experience: {
            title: 'Work Experience',
            item1: { title: 'Django Backend Developer', company: 'Payvar Elevator Company', date: '2025', desc: 'Developed a comprehensive workflow management system using Django, implementing automated processes that increased operational efficiency by 25%.', link: 'View Project: SornaFlow' },
            item2: { title: 'Django Backend Developer', company: 'Royal Clinic', date: '2025', desc: 'Designed and developed a complete online appointment booking system for a medical clinic with HIPAA-compliant data handling.', link: 'View Project: Royal Clinic' },
            item3: { title: 'AI Instructor', company: 'Perjestegan Institute', date: '2025', desc: 'Teaching AI and Python programming courses. Developed comprehensive curriculum covering ML fundamentals, neural networks, and practical implementations.', link: 'Sample Project: Real Estate Prediction' },
            item4: {
                title: 'AI & Software Engineer',
                company: 'Khuzestan Province Industry, Mining and Trade Organization',
                date: 'Present - 2026',
                desc: 'Contributing to the development of an AI-powered intelligent system designed to support the digital transformation of the mining industry, starting in Khuzestan Province with the vision of nationwide implementation.',
                bullet1: 'Developing an AI-powered knowledge system based on mining industry laws, regulations, and domain-specific knowledge to provide intelligent guidance to industry professionals, companies, and stakeholders.',
                bullet2: 'Integrating statistical data and industry information to enable intelligent analysis, monitoring, and data-driven insights.',
                bullet3: 'Developing an intelligent assistant capable of answering domain-specific queries and supporting decision-making through regulatory knowledge and data analysis.',
                link: 'View LinkedIn Post: Bijan Project'
            }
        },
        projects: {
            title: 'Projects', viewAll: 'More Projects →', viewCode: 'View Code →',
            items: [
                { name: 'utkface-deep-learning-service', desc: 'A facial recognition project to predict age, gender, race, etc. The project is under construction.', tags: ['Deep Learning', 'TensorFlow', 'CNN', 'FastAPI'], url: 'https://github.com/sorna-fast/utkface-deep-learning-service' },
                { name: 'TB Chest X-Ray Classifier', desc: 'Deep learning model for Tuberculosis detection using CNN architecture with 99.5% accuracy and 0.999 AUC score.', tags: ['Deep Learning', 'TensorFlow', 'Tuberculosis detection', 'Computer vision', 'Medical AI', 'CNN', 'chest-xray', 'FastAPI'], url: 'https://github.com/sorna-fast/tb-chest-xray-classifier' },
                { name: 'super-resolution-cnn-cifar10', desc: 'Transform 16×16 low-resolution images to 32×32 high-quality versions using deep learning. Achieves PSNR 28.13 dB with lightweight CNN architecture.', tags: ['computer-vision', 'deep-learning', 'super-resolution', 'tensorflow/cnn'], url: 'https://github.com/sorna-fast/super-resolution-cnn-cifar10' },
                { name: 'EuroSAT CNN Classifier', desc: 'Satellite Image Classification using CNN — EuroSAT Dataset deep learning model achieving 96.4% accuracy in land use recognition, TensorFlow implementation with comprehensive analysis and visualizations.', tags: ['Python', 'TensorFlow', 'CNN', 'Data Augmentation', 'Image Processing'], url: 'https://github.com/sorna-fast/eurosat-cnn-classifier' },
                { name: 'Fraud-detection', desc: 'Predicting transaction fraud using classification algorithms such as Gradient Boosting, with a Streamlit user interface. Accuracy: 98% AUC-ROC.', tags: ['numpy', 'pandas-dataframe', 'gradientboostingclassifier', 'randomforestclassifier', 'xgbclassifier', 'adaboostclassifier', 'streamlit-webapp'], url: 'https://github.com/sorna-fast/fraud-detection' },
                { name: 'Django Online Shop', desc: 'Website project focusing on backend programming with various features.', tags: ['Django', 'ajax', 'mysql database', 'html css'], url: 'https://github.com/sorna-fast/django-online-shop' },
                { name: 'media-database-cs50sql', desc: 'Final project for CS50 SQL — a normalized media database to manage movies, series, contributors, users, comments, and views.', tags: ['SQL', 'SQL-SERVER', 'SQL-Queries', 'SQL-Schema'], url: 'https://github.com/sorna-fast/media-database-cs50sql' },
                { name: 'food-store-database-mongodb', desc: 'Food store database with all orders and database records.', tags: ['MongoDB', 'NoSQL Database', 'NoSQL Queries', 'Nosql store'], url: 'https://github.com/sorna-fast/food-store-database-mongodb' }
            ]
        },
        certificates: { title: 'Certificates', pause: '⏸ Pause', play: '▶ Play', speed: 'Speed Up', slow: 'Slow Down', viewAll: 'View All Certificates on GitHub →', allBtn: 'All Certificates', error: '⚠️ Certificate Loading Error', notFound: 'No certificates found', tryAll: 'Try selecting "All Certificates"' },
        about: {
            title: 'About Me', role: 'Backend & AI Developer',
            bio: 'Implementing scalable APIs, database management, and developing robust architectures using Python.<br>Proven track record in building machine learning models with over 98% accuracy in image processing and medical diagnostics, utilizing TensorFlow, Keras, and Scikit-learn.<br>Eager to collaborate in innovative teams to develop intelligent and scalable systems in the fields of data analytics and backend services.',
            education: { title: 'University Education', degree: 'Computer Engineering Student', university: 'Payam Noor University', level: "Bachelor's Degree (B.Sc.) - In Progress", period: '2023 - Present' },
            skillsTitle: 'Key Skills',
            skills: ['Python', 'Django', 'FastAPI', 'Ajax', 'TensorFlow/Keras', 'Scikit-Learn', 'SQL/SQLAlchemy', 'MongoDB', 'Pandas', 'NumPy', 'Data Analysis', 'Git', 'Docker']
        },
        contact: { title: 'Contact', email: 'Email', phone: 'Phone' },
        theme: { toLight: 'Switch to light theme', toDark: 'Switch to dark theme' },
        footer: { text: '© 2025 Masoud Ghasemi (sorna-fast).' }
    },

    fa: {
        dir: 'rtl',
        pageTitle: 'مسعود قاسمی',
        nav: { home: 'خانه', experience: 'تجربیات', projects: 'پروژه‌ها', certificates: 'گواهینامه‌ها', about: 'درباره من', contact: 'تماس' },
        hero: {
            name: 'مسعود قاسمی',
            title: 'مهندس بک‌اند پایتون و هوش مصنوعی',
            subtitle: 'ساخت APIهای مقیاس‌پذیر و مدل‌های هوش مصنوعی',
            cta1: 'تجربیات کاری',
            cta2: 'گیت‌هاب'
        },
        experience: {
            title: 'تجربیات کاری',
            item1: { title: 'توسعه‌دهنده بک‌اند جنگو', company: 'شرکت پایورآسانبر', date: '۲۰۲۵', desc: 'توسعه یک سیستم جامع مدیریت گردش کار با استفاده از جنگو و پیاده‌سازی فرآیندهای خودکار که کارایی عملیاتی را ۲۵٪ افزایش داد.', link: 'مشاهده پروژه: سورنافلو' },
            item2: { title: 'توسعه‌دهنده بک‌اند جنگو', company: 'کلینیک رویال', date: '۲۰۲۵', desc: 'طراحی و توسعه یک سیستم کامل نوبت‌دهی آنلاین برای کلینیک پزشکی با رعایت الزامات HIPAA در نگهداری داده‌ها.', link: 'مشاهده پروژه: کلینیک رویال' },
            item3: { title: 'مدرس هوش مصنوعی', company: 'مؤسسه برجستگان', date: '۲۰۲۵', desc: 'تدریس دوره‌های هوش مصنوعی و برنامه‌نویسی پایتون. توسعه سرفصل‌های جامع شامل مبانی یادگیری ماشین، شبکه‌های عصبی و پیاده‌سازی‌های عملی.', link: 'پروژه نمونه: پیش‌بینی قیمت املاک' },
            item4: {
                title: 'مهندس هوش مصنوعی و نرم‌افزار',
                company: 'اداره صنعت، معدن و تجارت استان خوزستان',
                date: 'اکنون - ۲۰۲۶',
                desc: 'مشارکت در توسعه یک سیستم هوشمند مبتنی بر هوش مصنوعی برای پشتیبانی از تحول دیجیتال صنعت معدن؛ آغاز شده از استان خوزستان با چشم‌انداز پیاده‌سازی در سطح کشور.',
                bullet1: 'توسعه یک سیستم دانش مبتنی بر هوش مصنوعی بر پایه قوانین، مقررات و دانش تخصصی صنعت معدن برای ارائه راهنمایی هوشمند به متخصصان، شرکت‌ها و ذی‌نفعان صنعت.',
                bullet2: 'یکپارچه‌سازی داده‌های آماری و اطلاعات صنعت برای امکان‌پذیر ساختن تحلیل هوشمند، پایش و بینش‌های مبتنی بر داده.',
                bullet3: 'توسعه یک دستیار هوشمند قادر به پاسخ‌گویی به پرسش‌های تخصصی و پشتیبانی از تصمیم‌گیری از طریق دانش آیین‌نامه‌ای و تحلیل داده‌ها.',
                link: 'دیدن پست لینکدین: پروژه بیژن'
            }
        },
        projects: {
            title: 'پروژه‌ها', viewAll: '→ پروژه‌های بیشتر', viewCode: '→ مشاهده کد',
            items: [
                { name: 'سرویس یادگیری عمیق چهره', desc: 'پروژه تشخیص چهره برای پیش‌بینی سن، جنسیت، نژاد و… این پروژه در حال ساخت است.', tags: ['یادگیری عمیق', 'تنسورفلو', 'CNN', 'FastAPI'], url: 'https://github.com/sorna-fast/utkface-deep-learning-service' },
                { name: 'دسته‌بند اشعه ایکس ریه (سل)', desc: 'مدل یادگیری عمیق برای تشخیص سل با معماری CNN با دقت ۹۹.۵٪ و امتیاز AUC برابر ۰.۹۹۹.', tags: ['یادگیری عمیق', 'تنسورفلو', 'تشخیص سل', 'بینایی ماشین', 'هوش مصنوعی پزشکی', 'CNN'], url: 'https://github.com/sorna-fast/tb-chest-xray-classifier' },
                { name: 'افزایش وضوح تصویر با CNN', desc: 'تبدیل تصاویر ۱۶×۱۶ با وضوح پایین به نسخه‌های ۳۲×۳۲ با کیفیت بالا با کمک یادگیری عمیق. دستیابی به PSNR برابر ۲۸.۱۳ دسی‌بل با معماری سبک CNN.', tags: ['بینایی ماشین', 'یادگیری عمیق', 'افزایش وضوح', 'تنسورفلو'], url: 'https://github.com/sorna-fast/super-resolution-cnn-cifar10' },
                { name: 'دسته‌بند تصاویر ماهواره‌ای', desc: 'دسته‌بندی تصاویر ماهواره‌ای با CNN روی دیتاست EuroSAT با دقت ۹۶.۴٪ در تشخیص کاربری زمین، پیاده‌سازی با تنسورفلو همراه با تحلیل و مصورسازی کامل.', tags: ['پایتون', 'تنسورفلو', 'CNN', 'افزایش داده', 'پردازش تصویر'], url: 'https://github.com/sorna-fast/eurosat-cnn-classifier' },
                { name: 'تشخیص تقلب', desc: 'پیش‌بینی تقلب در تراکنش‌ها با الگوریتم‌های دسته‌بندی مانند گرادیان بوستینگ و رابط کاربری استریم‌لیت. دقت: ۹۸٪ AUC-ROC.', tags: ['نام‌پای', 'پانداس', 'گرادیان بوستینگ', 'جنگل تصادفی', 'استریم‌لیت'], url: 'https://github.com/sorna-fast/fraud-detection' },
                { name: 'فروشگاه آنلاین جنگو', desc: 'پروژه وب‌سایت با تمرکز بر برنامه‌نویسی بک‌اند با امکانات متنوع.', tags: ['جنگو', 'آجاکس', 'دیتابیس MySQL', 'HTML/CSS'], url: 'https://github.com/sorna-fast/django-online-shop' },
                { name: 'دیتابیس رسانه CS50', desc: 'پروژه پایانی CS50 SQL — یک دیتابیس نرمال‌سازی‌شده برای مدیریت فیلم‌ها، سریال‌ها، مشارکت‌کنندگان، کاربران، نظرات و بازدیدها.', tags: ['SQL', 'SQL-SERVER', 'کوئری‌های SQL', 'اسکیما'], url: 'https://github.com/sorna-fast/media-database-cs50sql' },
                { name: 'دیتابیس فروشگاه مواد غذایی', desc: 'دیتابیس فروشگاه مواد غذایی به همراه تمام سفارش‌ها و رکوردهای دیتابیس.', tags: ['مانگودی‌بی', 'دیتابیس NoSQL', 'کوئری‌های NoSQL'], url: 'https://github.com/sorna-fast/food-store-database-mongodb' }
            ]
        },
        certificates: { title: 'گواهینامه‌ها', pause: '⏸ توقف', play: '▶ پخش', speed: 'افزایش سرعت', slow: 'کاهش سرعت', viewAll: '→ مشاهده همه گواهینامه‌ها در گیت‌هاب', allBtn: 'همه گواهینامه‌ها', error: '⚠️ خطا در بارگذاری', notFound: 'گواهینامه‌ای یافت نشد', tryAll: '«همه گواهینامه‌ها» را انتخاب کنید' },
        about: {
            title: 'درباره من', role: 'توسعه‌دهنده بک‌اند و هوش مصنوعی',
            bio: 'پیاده‌سازی APIهای مقیاس‌پذیر، مدیریت دیتابیس و توسعه معماری‌های قدرتمند با پایتون.<br>سابقه اثبات‌شده در ساخت مدل‌های یادگیری ماشین با دقت بیش از ۹۸٪ در پردازش تصویر و تشخیص پزشکی، با استفاده از تنسورفلو، کراس و سایکیت‌لرن.<br>مشتاق همکاری در تیم‌های نوآور برای توسعه سیستم‌های هوشمند و مقیاس‌پذیر در حوزه‌های تحلیل داده و سرویس‌های بک‌اند.',
            education: { title: 'تحصیلات دانشگاهی', degree: 'دانشجوی مهندسی کامپیوتر', university: 'دانشگاه پیام نور', level: 'کارشناسی - در حال تحصیل', period: '۱۴۰۲ - اکنون' },
            skillsTitle: 'مهارت‌های کلیدی',
            skills: ['Python', 'Django', 'FastAPI', 'Ajax', 'TensorFlow/Keras', 'Scikit-Learn', 'SQL/SQLAlchemy', 'MongoDB', 'Pandas', 'NumPy', 'Data Analysis', 'Git', 'Docker']
        },
        contact: { title: 'تماس', email: 'ایمیل', phone: 'تلفن' },
        theme: { toLight: 'تغییر به تم روشن', toDark: 'تغییر به تم تاریک' },
        footer: { text: '© ۲۰۲۵ مسعود قاسمی (sorna-fast).' }
    },

    de: {
        dir: 'ltr',
        pageTitle: 'Masoud Ghasemi',
        nav: { home: 'Startseite', experience: 'Erfahrung', projects: 'Projekte', certificates: 'Zertifikate', about: 'Über mich', contact: 'Kontakt' },
        hero: {
            name: 'Masoud Ghasemi',
            title: 'Python Backend & KI-Ingenieur',
            subtitle: 'Entwicklung skalierbarer APIs und KI-Modelle',
            cta1: 'Berufserfahrung',
            cta2: 'GitHub'
        },
        experience: {
            title: 'Berufserfahrung',
            item1: { title: 'Django Backend-Entwickler', company: 'Payvar Aufzug Unternehmen', date: '2025', desc: 'Entwicklung eines umfassenden Workflow-Management-Systems mit Django sowie automatisierter Prozesse, die die operative Effizienz um 25% steigerten.', link: 'Projekt ansehen: SornaFlow' },
            item2: { title: 'Django Backend-Entwickler', company: 'Royal Clinic', date: '2025', desc: 'Entwurf und Entwicklung eines kompletten Online-Terminbuchungssystems für eine medizinische Klinik mit HIPAA-konformer Datenverarbeitung.', link: 'Projekt ansehen: Royal Clinic' },
            item3: { title: 'KI-Dozent', company: 'Perjestegan Institut', date: '2025', desc: 'Unterrichten von KI- und Python-Programmierkursen. Entwicklung umfassender Lehrpläne zu ML-Grundlagen, neuronalen Netzen und praktischen Implementierungen.', link: 'Beispielprojekt: Immobilienpreisvorhersage' },
            item4: {
                title: 'KI- & Softwareingenieur',
                company: 'Industrie-, Bergbau- und Handelsorganisation der Provinz Khuzestan',
                date: 'Gegenwart - 2026',
                desc: 'Mitarbeit an der Entwicklung eines KI-gestützten intelligenten Systems zur Unterstützung der digitalen Transformation der Bergbauindustrie, beginnend in der Provinz Khuzestan mit der Vision einer landesweiten Umsetzung.',
                bullet1: 'Entwicklung eines KI-gestützten Wissenssystems auf Basis von Bergbaugesetzen, Vorschriften und domänenspezifischem Wissen zur intelligenten Beratung von Fachleuten, Unternehmen und Interessengruppen der Branche.',
                bullet2: 'Integration statistischer Daten und Brancheninformationen zur Ermöglichung intelligenter Analysen, Überwachung und datengesteuerter Erkenntnisse.',
                bullet3: 'Entwicklung eines intelligenten Assistenten, der domänenspezifische Anfragen beantworten und Entscheidungsprozesse durch regulatorisches Wissen und Datenanalyse unterstützen kann.',
                link: 'LinkedIn-Beitrag ansehen: Bijan-Projekt'
            }
        },
        projects: {
            title: 'Projekte', viewAll: 'Mehr Projekte →', viewCode: 'Code ansehen →',
            items: [
                { name: 'utkface-deep-learning-service', desc: 'Ein Gesichtserkennungsprojekt zur Vorhersage von Alter, Geschlecht, Ethnie usw. Das Projekt ist im Aufbau.', tags: ['Deep Learning', 'TensorFlow', 'CNN', 'FastAPI'], url: 'https://github.com/sorna-fast/utkface-deep-learning-service' },
                { name: 'TB Röntgen-Thorax-Klassifikator', desc: 'Deep-Learning-Modell zur Tuberkulose-Erkennung mit CNN-Architektur, 99,5% Genauigkeit und 0,999 AUC-Wert.', tags: ['Deep Learning', 'TensorFlow', 'Tuberkulose', 'Computer Vision', 'Medizinische KI', 'CNN'], url: 'https://github.com/sorna-fast/tb-chest-xray-classifier' },
                { name: 'super-resolution-cnn-cifar10', desc: 'Transformation von 16×16 niedrigauflösenden Bildern in 32×32 hochqualitative Versionen mit Deep Learning. PSNR 28,13 dB mit leichtgewichtiger CNN-Architektur.', tags: ['Computer Vision', 'Deep Learning', 'Super-Resolution', 'TensorFlow'], url: 'https://github.com/sorna-fast/super-resolution-cnn-cifar10' },
                { name: 'EuroSAT CNN-Klassifikator', desc: 'Satellitenbildklassifikation mit CNN — EuroSAT-Dataset, Deep-Learning-Modell mit 96,4% Genauigkeit bei der Landnutzungserkennung.', tags: ['Python', 'TensorFlow', 'CNN', 'Data Augmentation', 'Bildverarbeitung'], url: 'https://github.com/sorna-fast/eurosat-cnn-classifier' },
                { name: 'Betrugserkennung', desc: 'Vorhersage von Transaktionsbetrug mit Klassifikationsverfahren wie Gradient Boosting und einer Streamlit-Oberfläche. Genauigkeit: 98% AUC-ROC.', tags: ['NumPy', 'Pandas', 'Gradient Boosting', 'Random Forest', 'Streamlit'], url: 'https://github.com/sorna-fast/fraud-detection' },
                { name: 'Django Online-Shop', desc: 'Website-Projekt mit Fokus auf Backend-Programmierung mit verschiedenen Funktionen.', tags: ['Django', 'Ajax', 'MySQL', 'HTML/CSS'], url: 'https://github.com/sorna-fast/django-online-shop' },
                { name: 'media-database-cs50sql', desc: 'Abschlussprojekt für CS50 SQL — eine normalisierte Mediendatenbank zur Verwaltung von Filmen, Serien, Mitwirkenden, Nutzern und Kommentaren.', tags: ['SQL', 'SQL-SERVER', 'SQL-Queries', 'SQL-Schema'], url: 'https://github.com/sorna-fast/media-database-cs50sql' },
                { name: 'food-store-database-mongodb', desc: 'Lebensmittelgeschäft-Datenbank mit allen Bestellungen und Datenbankeinträgen.', tags: ['MongoDB', 'NoSQL-Datenbank', 'NoSQL-Queries'], url: 'https://github.com/sorna-fast/food-store-database-mongodb' }
            ]
        },
        certificates: { title: 'Zertifikate', pause: '⏸ Pause', play: '▶ Abspielen', speed: 'Schneller', slow: 'Langsamer', viewAll: 'Alle Zertifikate auf GitHub ansehen →', allBtn: 'Alle Zertifikate', error: '⚠️ Fehler beim Laden', notFound: 'Keine Zertifikate gefunden', tryAll: 'Wählen Sie „Alle Zertifikate“' },
        about: {
            title: 'Über mich', role: 'Backend & KI-Entwickler',
            bio: 'Implementierung skalierbarer APIs, Datenbankmanagement und Entwicklung robuster Architekturen mit Python.<br>Nachgewiesene Erfahrung beim Aufbau von Machine-Learning-Modellen mit über 98% Genauigkeit in Bildverarbeitung und medizinischer Diagnostik mit TensorFlow, Keras und Scikit-learn.<br>Interessiert an der Zusammenarbeit in innovativen Teams zur Entwicklung intelligenter und skalierbarer Systeme in den Bereichen Datenanalyse und Backend-Dienste.',
            education: { title: 'Hochschulbildung', degree: 'Student der Informatik', university: 'Payam Noor Universität', level: 'Bachelor (B.Sc.) - Laufend', period: '2023 - Gegenwart' },
            skillsTitle: 'Kernkompetenzen',
            skills: ['Python', 'Django', 'FastAPI', 'Ajax', 'TensorFlow/Keras', 'Scikit-Learn', 'SQL/SQLAlchemy', 'MongoDB', 'Pandas', 'NumPy', 'Datenanalyse', 'Git', 'Docker']
        },
        contact: { title: 'Kontakt', email: 'E-Mail', phone: 'Telefon' },
        theme: { toLight: 'Zum hellen Design wechseln', toDark: 'Zum dunklen Design wechseln' },
        footer: { text: '© 2025 Masoud Ghasemi (sorna-fast).' }
    }
};

let currentLang = storage.get('site-lang') || 'en';
if (!translations[currentLang]) currentLang = 'en';

function getTranslation(key) {
    const keys = String(key).split('.');
    const walk = (dict) => {
        let obj = dict;
        for (let i = 0; i < keys.length; i++) {
            if (obj && obj[keys[i]] !== undefined) obj = obj[keys[i]];
            else return undefined;
        }
        return obj;
    };
    const value = walk(translations[currentLang]);
    if (value !== undefined) return value;
    const fallback = walk(translations.en);
    return fallback !== undefined ? fallback : key;
}

/** فونت فارسی فقط وقتی لازم است دانلود می‌شود */
function ensurePersianFont() {
    if (document.getElementById('persian-font')) return;
    const link = document.createElement('link');
    link.id = 'persian-font';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Vazirmatn:wght@300;400;500;600;700;800&display=swap';
    document.head.appendChild(link);
}

function applyLanguage(lang) {
    if (!translations[lang]) lang = 'en';
    const changed = lang !== currentLang;
    currentLang = lang;
    storage.set('site-lang', lang);

    const dict = translations[lang];
    document.documentElement.setAttribute('dir', dict.dir);
    document.documentElement.setAttribute('lang', lang);
    document.title = dict.pageTitle || 'Masoud Ghasemi';
    if (dict.dir === 'rtl') ensurePersianFont();

    document.querySelectorAll('[data-i18n]').forEach((el) => {
        const value = getTranslation(el.getAttribute('data-i18n'));
        if (value === undefined || value === null) return;
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') el.placeholder = value;
        else el.innerHTML = value;
    });

    document.querySelectorAll('.lang-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.lang === lang);
    });

    syncThemeToggleLabels();

    const heroP = document.querySelector('.hero p[data-i18n="hero.subtitle"]');
    if (heroP) heroP.setAttribute('data-text', getTranslation('hero.subtitle'));

    populateContent();
    if (changed) Reveal.setupBioLines();

    const slider = window._certSliderInstance;
    if (slider) slider.syncLabels();
}

function initLanguageSwitcher() {
    const switcher = document.getElementById('langSwitcher');
    if (!switcher) return;
    switcher.querySelectorAll('.lang-btn').forEach((btn) => {
        on(btn, 'click', () => applyLanguage(btn.dataset.lang));
    });
    applyLanguage(currentLang);
}

/* ==========================================================================
   03b. Content — projects & skills
   ========================================================================== */
function populateContent() {
    const dict = translations[currentLang];

    const skillsList = document.getElementById('skillsList');
    if (skillsList && !skillsList.childElementCount) {
        // مهارت‌ها زبان‌مستقل‌اند → فقط یک‌بار ساخته می‌شوند
        skillsList.innerHTML = translations.en.about.skills
            .map((s) => '<span class="skill-item">' + s + '</span>').join('');
    }

    const grid = document.getElementById('projectsGrid');
    if (grid) {
        grid.innerHTML = dict.projects.items.map((p) => (
            '<div class="project-card">' +
            '<h3>' + p.name + '</h3>' +
            '<p>' + p.desc + '</p>' +
            '<div class="tags">' + p.tags.map((t) => '<span class="tag">' + t + '</span>').join('') + '</div>' +
            '<a href="' + p.url + '" target="_blank" rel="noopener noreferrer" class="project-link">' + dict.projects.viewCode + '</a>' +
            '</div>'
        )).join('');
        initTilt();
    }
}

/* ==========================================================================
   03c. Content — Stars (فقط وقتی بخش دیده می‌شود انیمیت می‌شوند)
   ========================================================================== */
const Stars = (function () {
    const sizes = ['small', 'small', 'small', 'small', 'medium', 'medium', 'large'];
    const tracked = [];

    const build = (container) => {
        const section = container.closest('section');
        if (!section) return;
        const w = section.offsetWidth || window.innerWidth;
        const h = section.offsetHeight || 600;
        const count = clamp(Math.floor((w * h) / 6000), 12, 260);
        const frag = document.createDocumentFragment();
        for (let i = 0; i < count; i++) {
            const star = document.createElement('div');
            star.className = 'star ' + sizes[(Math.random() * sizes.length) | 0];
            star.style.left = (Math.random() * 100).toFixed(2) + '%';
            star.style.top = (Math.random() * 100).toFixed(2) + '%';
            star.style.animationDelay = (Math.random() * 5).toFixed(2) + 's';
            star.style.animationDuration = (2 + Math.random() * 3).toFixed(2) + 's';
            frag.appendChild(star);
        }
        container.textContent = '';
        container.appendChild(frag);
    };

    return {
        init() {
            injectStyle('stars-styles', '.stars{contain:layout paint style}.stars.is-idle .star{animation-play-state:paused}');
            document.querySelectorAll('#about .stars, #contact .stars').forEach((container) => {
                const section = container.closest('section');
                build(container);
                tracked.push({ container: container, section: section, w: section.offsetWidth, h: section.offsetHeight });
                Visibility.watch(section, (visible) => container.classList.toggle('is-idle', !visible));
            });
            on(window, 'resize', debounce(() => {
                tracked.forEach((t) => {
                    const w = t.section.offsetWidth;
                    const h = t.section.offsetHeight;
                    if (Math.abs(w - t.w) > 40 || Math.abs(h - t.h) > 120) {
                        t.w = w; t.h = h;
                        build(t.container);
                    }
                });
            }, 400), { passive: true });
        },
        rebuild() { tracked.forEach((t) => build(t.container)); }
    };
})();

/* ==========================================================================
   03d. Content — Scroll reveal
   ========================================================================== */
const Reveal = (function () {
    injectStyle('reveal-styles', `
.reveal-hidden{opacity:0;transition:opacity .6s cubic-bezier(.22,1,.36,1),transform .6s cubic-bezier(.22,1,.36,1);will-change:opacity,transform;filter:blur(3px)}
.reveal-hidden[data-reveal="fade-up"]{transform:translateY(30px)}
.reveal-hidden[data-reveal="fade-down"]{transform:translateY(-30px)}
.reveal-hidden[data-reveal="fade-left"]{transform:translateX(-30px)}
.reveal-hidden[data-reveal="fade-right"]{transform:translateX(30px)}
.reveal-hidden[data-reveal="scale-in"]{transform:scale(.92);filter:blur(3px)}
.reveal-hidden[data-reveal="fade-in"]{transform:translate(0);filter:blur(5px)}
.reveal-hidden[data-reveal="slide-left"]{transform:translateX(40px)}
.reveal-hidden[data-reveal="slide-right"]{transform:translateX(-40px)}
.reveal-hidden[data-reveal="tilt-up"]{transform:perspective(800px) rotateX(15deg) translateY(40px);filter:blur(4px)}
.reveal-hidden[data-reveal="clip-circle"]{clip-path:circle(0% at 50% 50%);filter:blur(6px)}
.reveal-hidden[data-reveal="clip-reveal"]{clip-path:inset(0 100% 0 0);filter:blur(4px)}
.reveal-visible{opacity:1!important;transform:translate(0) scale(1) rotateX(0)!important;filter:blur(0)!important;clip-path:circle(100% at 50% 50%)!important}
.reveal-visible[data-reveal="clip-reveal"]{clip-path:inset(0 0% 0 0)!important}
.section-title.reveal-hidden{opacity:0;transform:translateY(20px);filter:blur(2px);transition:opacity .5s ease,transform .5s ease}
.section-title.reveal-visible{opacity:1!important;transform:translateY(0)!important;filter:blur(0)!important;animation:glitchText .4s ease .1s}
@keyframes glitchText{0%,100%{text-shadow:none}20%{text-shadow:2px 0 var(--accent),-2px 0 #ff6b6b}40%{text-shadow:-2px 0 var(--accent),2px 0 #ffc107}60%{text-shadow:1px 0 var(--accent),-1px 0 #ff6b6b}}
.section-title.reveal-hidden::after{transform:scaleX(0);transition:transform .6s cubic-bezier(.22,1,.36,1) .2s}
.section-title.reveal-visible::after{transform:scaleX(1)!important}
.timeline::before{transform-origin:top center;transition:transform 1.2s cubic-bezier(.22,1,.36,1)}
.timeline.reveal-hidden::before{transform:scaleY(0)}
.timeline.reveal-visible::before{transform:scaleY(1)!important}
.bio-line{display:block;opacity:0;transform:translateY(15px);filter:blur(2px);transition:opacity .5s ease,transform .5s ease}
.bio-line.reveal-visible{opacity:1!important;transform:translateY(0)!important;filter:blur(0)!important}
.contact-item.reveal-hidden{transform:translateY(40px);opacity:0;filter:blur(3px);transition:opacity .5s ease,transform .5s ease}
.contact-item.reveal-visible{opacity:1!important;transform:translateY(0)!important;filter:blur(0)!important}
.filter-btn.reveal-hidden{transform:perspective(400px) rotateY(-90deg);opacity:0;transition:transform .5s cubic-bezier(.22,1,.36,1),opacity .3s ease}
.filter-btn.reveal-visible{transform:perspective(400px) rotateY(0)!important;opacity:1!important}
@media (prefers-reduced-motion: reduce){
.reveal-hidden,.bio-line.reveal-hidden,.filter-btn.reveal-hidden,.timeline-marker.reveal-hidden,.section-title.reveal-hidden,.timeline.reveal-hidden::before,.timeline-item.reveal-hidden::before{opacity:1!important;transform:none!important;filter:none!important;clip-path:none!important;animation:none!important;transition:none!important}
}`);

    const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('reveal-visible');
            entry.target.classList.remove('reveal-hidden');
            io.unobserve(entry.target);
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -30px 0px' });

    const observe = (el) => {
        if (reduceMotion()) { el.classList.add('reveal-visible'); return; }
        el.classList.add('reveal-hidden');
        io.observe(el);
    };

    const MAP = [
        ['.section-title', 'fade-up', 0], ['.timeline', 'fade-in', 0],
        ['.timeline-item', 'fade-up', 120], ['.timeline-marker', 'scale-in', 120],
        ['.timeline-content', 'fade-up', 120], ['.timeline-header', 'fade-up', 0],
        ['.timeline-desc', 'fade-up', 60], ['.timeline-links', 'fade-up', 100],
        ['.project-card', 'tilt-up', 80], ['.certificate-card', 'slide-left', 60],
        ['.contact-item', 'fade-up', 80], ['.profile-img', 'scale-in', 0],
        ['.about-text > h3', 'fade-up', 0], ['.education-item', 'fade-left', 100],
        ['.skill-item', 'scale-in', 50], ['.about-content', 'fade-up', 0],
        ['.filter-btn', 'scale-in', 40], ['.view-all-link', 'fade-up', 0],
        ['.slider-controls', 'fade-up', 0]
    ];

    const autoApply = () => {
        MAP.forEach((row) => {
            document.querySelectorAll(row[0]).forEach((el, i) => {
                if (el.hasAttribute('data-reveal')) return;
                el.setAttribute('data-reveal', row[1]);
                if (row[2] > 0) el.style.transitionDelay = Math.min(i * row[2], 500) + 'ms';
                observe(el);
            });
        });
    };

    const setupBioLines = () => {
        const bioP = document.querySelector('.about-text > p');
        if (!bioP) return;
        const lines = bioP.innerHTML.split('<br>');
        bioP.textContent = '';
        lines.forEach((line, i) => {
            const span = document.createElement('span');
            span.className = 'bio-line';
            span.innerHTML = line;
            span.style.transitionDelay = (i * 120) + 'ms';
            bioP.appendChild(span);
            observe(span);
        });
    };

    return {
        init() {
            document.querySelectorAll('[data-reveal]').forEach(observe);
            autoApply();
            setupBioLines();
        },
        observe: observe,
        refresh: autoApply,
        setupBioLines: setupBioLines
    };
})();

/* ==========================================================================
   04. Interaction — Magnetic buttons (rect کش‌شده، بدون layout thrash)
   ========================================================================== */
function initMagnetic() {
    if (!hasHover() || reduceMotion()) return;
    injectStyle('magnetic-styles', '.magnetic{transition:transform .3s cubic-bezier(.22,1,.36,1)}');

    const TARGETS = '.btn, .project-link, .control-btn';
    const seen = new WeakSet();
    let items = [];
    let dirty = true;
    let pending = false;
    let px = 0, py = 0;

    const measure = () => {
        items = items.filter((it) => it.el.isConnected);
        items.forEach((it) => { it.rect = it.el.getBoundingClientRect(); });
        dirty = false;
    };

    const collect = () => {
        document.querySelectorAll(TARGETS).forEach((el) => {
            if (seen.has(el)) return;
            seen.add(el);
            el.classList.add('magnetic');
            items.push({ el: el, rect: null, moved: false });
        });
        dirty = true;
    };

    const apply = () => {
        pending = false;
        if (dirty) measure();
        const vh = window.innerHeight;
        const vw = window.innerWidth;
        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            const r = it.rect;
            if (!r || r.bottom < -80 || r.top > vh + 80 || r.right < -80 || r.left > vw + 80) {
                if (it.moved) { it.el.style.transform = ''; it.moved = false; }
                continue;
            }
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            const dx0 = px - cx, dy0 = py - cy;
            const dist = Math.sqrt(dx0 * dx0 + dy0 * dy0);
            if (dist < 80 && dist > 0.001) {
                const force = (1 - dist / 80) * 12;
                it.el.style.transform = 'translate(' + (dx0 / dist * force).toFixed(2) + 'px,' + (dy0 / dist * force).toFixed(2) + 'px)';
                it.moved = true;
            } else if (it.moved) {
                it.el.style.transform = '';
                it.moved = false;
            }
        }
    };

    on(document, 'pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        px = e.clientX; py = e.clientY;
        if (!pending) { pending = true; raf(apply); }
    }, { passive: true });

    const invalidate = () => { dirty = true; };
    on(window, 'scroll', invalidate, { passive: true });
    on(window, 'resize', invalidate, { passive: true });

    let scheduled = false;
    const mo = new MutationObserver(() => {
        if (scheduled) return;
        scheduled = true;
        idle(() => { scheduled = false; collect(); }, 400);
    });
    mo.observe(document.body, { childList: true, subtree: true });

    collect();
}

/* ==========================================================================
   04b. Interaction — Project 3D tilt
   ========================================================================== */
function initTilt() {
    if (!hasHover() || reduceMotion()) return;
    injectStyle('tilt-styles', `
.project-card{transform-style:preserve-3d;perspective:800px}
.project-card .tilt-inner{transition:transform .15s ease-out;transform-style:preserve-3d}`);

    document.querySelectorAll('.project-card').forEach((card) => {
        if (card.dataset.tiltBound === '1') return;
        card.dataset.tiltBound = '1';

        let inner = card.querySelector('.tilt-inner');
        if (!inner) {
            inner = document.createElement('div');
            inner.className = 'tilt-inner';
            while (card.firstChild) inner.appendChild(card.firstChild);
            card.appendChild(inner);
        }

        let rect = null;
        let queued = false;
        let lx = 0, ly = 0;

        const render = () => {
            queued = false;
            if (!rect) return;
            const x = (lx - rect.left) / rect.width;
            const y = (ly - rect.top) / rect.height;
            inner.style.transform = 'rotateX(' + ((y - 0.5) * -12).toFixed(2) + 'deg) rotateY(' + ((x - 0.5) * 12).toFixed(2) + 'deg) translateZ(20px)';
        };

        on(card, 'pointerenter', (e) => {
            if (e.pointerType === 'touch') return;
            rect = card.getBoundingClientRect();
        });
        on(card, 'pointermove', (e) => {
            if (e.pointerType === 'touch') return;
            if (!rect) rect = card.getBoundingClientRect();
            lx = e.clientX; ly = e.clientY;
            if (!queued) { queued = true; raf(render); }
        }, { passive: true });
        on(card, 'pointerleave', () => { rect = null; inner.style.transform = ''; });
        on(window, 'scroll', () => { rect = null; }, { passive: true });
    });
}

/* ==========================================================================
   05. Certificates — lazy, cached, parallel, viewport-aware
   ========================================================================== */
function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[ch]);
}

async function fetchJson(url, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs || 9000);
    try {
        const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/vnd.github+json' } });
        if (res.status === 403) {
            const err = await res.json().catch(() => ({}));
            throw new Error('GitHub API Rate Limit (403): ' + (err.message || 'Try again in 1 hour'));
        }
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return await res.json();
    } finally {
        clearTimeout(timer);
    }
}

async function mapLimit(list, limit, fn) {
    const out = new Array(list.length);
    let cursor = 0;
    const worker = async () => {
        while (cursor < list.length) {
            const index = cursor++;
            out[index] = await fn(list[index]);
        }
    };
    await Promise.all(new Array(Math.min(limit, list.length)).fill(0).map(worker));
    return out;
}

const CERT_CACHE_KEY = 'cert-cache-v1';
const CERT_CACHE_TTL = 15 * 60 * 1000;

class CertificateSlider {
    constructor() {
        this.slider = document.getElementById('certSlider');
        this.section = document.getElementById('certificates');
        if (!this.slider) return;

        this.isPaused = false;
        this.fast = false;
        this.speed = 90;
        this.allCertificates = [];
        this.filteredCertificates = [];
        this.errorMessage = null;
        this.inView = false;
        this.ready = false;

        window._certSliderInstance = this;

        injectStyle('cert-slider-styles', `
.certificates-track.is-paused{animation-play-state:paused}
.cert-pdf{display:flex;align-items:center;justify-content:center;height:100%;flex-direction:column}
.cert-pdf span:first-child{font-size:1.5rem;color:var(--accent)}
.cert-pdf span:last-child{font-size:.75rem;color:var(--text-muted)}`);

        this.setupControls();
        this.setupDelegation();

        Visibility.watch(this.section, (v) => { this.inView = v; this.updateAnimation(); });
        on(document, 'visibilitychange', () => this.updateAnimation());
        MQ.reduce.addEventListener('change', () => this.updateAnimation());

        // شبکه فقط وقتی کاربر به بخش گواهینامه‌ها نزدیک شد
        whenNear(this.section, () => this.init(), '420px 0px');
    }

    async init() {
        if (this.ready) return;
        this.ready = true;
        await this.loadCertificates();
        this.setupFilters();
        this.render();
    }

    readCache() {
        try {
            const raw = sessionStorage.getItem(CERT_CACHE_KEY);
            if (!raw) return null;
            const data = JSON.parse(raw);
            if (!data || !Array.isArray(data.items) || (Date.now() - data.t) > CERT_CACHE_TTL) return null;
            return data.items;
        } catch (e) { return null; }
    }

    writeCache(items) {
        try { sessionStorage.setItem(CERT_CACHE_KEY, JSON.stringify({ t: Date.now(), items: items })); } catch (e) { /* quota */ }
    }

    async loadCertificates() {
        const cached = this.readCache();
        if (cached && cached.length) {
            this.allCertificates = cached;
            this.filteredCertificates = cached.slice();
            return;
        }
        const base = 'https://api.github.com/repos/sorna-fast/sorna-fast/contents/';
        try {
            const folders = await fetchJson(base + 'Certificate');
            const dirs = folders.filter((f) => f.type === 'dir');
            if (!dirs.length) { this.errorMessage = 'No certificate folders found'; return; }

            const groups = await mapLimit(dirs, 4, async (folder) => {
                try {
                    const files = await fetchJson(base + folder.path);
                    return files
                        .filter((f) => /\.(jpg|jpeg|png|gif|webp|pdf)$/i.test(f.name))
                        .map((f) => ({
                            name: f.name.replace(/\.[^/.]+$/, ''),
                            url: f.html_url,
                            downloadUrl: /\.pdf$/i.test(f.name) ? null : f.download_url,
                            type: /\.pdf$/i.test(f.name) ? 'pdf' : 'image',
                            org: this.normalizeOrg(folder.name)
                        }));
                } catch (e) {
                    console.warn('[certificates]', folder.name, e.message);
                    return [];
                }
            });

            const all = groups.reduce((acc, g) => acc.concat(g), []);
            if (!all.length) { this.errorMessage = 'No PDF/Image files found'; return; }
            this.allCertificates = all;
            this.filteredCertificates = all.slice();
            this.writeCache(all);
        } catch (e) {
            this.errorMessage = 'Failed: ' + (e && e.message ? e.message : e);
        }
    }

    normalizeOrg(name) {
        const map = {
            'Iran-Technical-and-Vocational-Training-Organization-(TVTO)': 'TVTO',
            'LINKEDIN-LEARNING': 'LinkedIn', 'MSRT-of-Iran': 'MSRT', 'CS50': 'Harvard',
            'IRAN-DIGITAL': 'Iran Digital', 'Urbino-Carlo': 'Urbino', 'intellipaat': 'Intellipaat',
            'Daneshjooyar': 'Daneshjooyar', 'Faraders': 'Faraders', 'Kaggle': 'Kaggle'
        };
        return map[name] || name.replace(/[-_]/g, ' ');
    }

    setupFilters() {
        if (!this.allCertificates.length) return;
        const fc = document.querySelector('.filter-buttons');
        if (!fc) return;
        const orgs = Array.from(new Set(this.allCertificates.map((c) => c.org)));
        const frag = document.createDocumentFragment();

        const allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = 'filter-btn active';
        allBtn.dataset.org = 'all';
        allBtn.textContent = getTranslation('certificates.allBtn');
        frag.appendChild(allBtn);

        orgs.forEach((org) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'filter-btn';
            btn.dataset.org = org.toLowerCase();
            btn.textContent = org;
            frag.appendChild(btn);
        });

        fc.textContent = '';
        fc.appendChild(frag);
        Reveal.refresh();

        on(fc, 'click', (e) => {
            const btn = e.target.closest('.filter-btn');
            if (!btn || !fc.contains(btn)) return;
            fc.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            this.filter(btn.dataset.org);
        });
    }

    setupControls() {
        const pauseBtn = document.getElementById('pauseBtn');
        const speedBtn = document.getElementById('speedBtn');
        if (pauseBtn) on(pauseBtn, 'click', () => { this.isPaused = !this.isPaused; this.syncLabels(); this.updateAnimation(); });
        if (speedBtn) on(speedBtn, 'click', () => { this.fast = !this.fast; this.syncLabels(); this.updateAnimation(); });
    }

    setupDelegation() {
        on(this.slider, 'click', (e) => {
            const card = e.target.closest('.certificate-card');
            if (!card || !card.dataset.url) return;
            window.open(card.dataset.url, '_blank', 'noopener');
        });
    }

    syncLabels() {
        const pauseBtn = document.getElementById('pauseBtn');
        const speedBtn = document.getElementById('speedBtn');
        if (pauseBtn) pauseBtn.textContent = getTranslation(this.isPaused ? 'certificates.play' : 'certificates.pause');
        if (speedBtn) speedBtn.textContent = getTranslation(this.fast ? 'certificates.slow' : 'certificates.speed');
    }

    filter(org) {
        this.filteredCertificates = org === 'all'
            ? this.allCertificates.slice()
            : this.allCertificates.filter((c) => c.org.toLowerCase() === org);
        this.render();
    }

    showMessage(html, variant) {
        this.slider.classList.add('slider-message-wrap');
        this.slider.innerHTML = '<div class="slider-message ' + (variant || 'info') + '">' + html + '</div>';
    }

    render() {
        this.slider.classList.remove('slider-message-wrap');
        if (this.errorMessage) {
            this.showMessage('<h3>' + getTranslation('certificates.error') + '</h3><p>' + escapeHtml(this.errorMessage) + '</p>', 'error');
            return;
        }
        if (!this.filteredCertificates.length) {
            this.showMessage('<h3>' + getTranslation('certificates.notFound') + '</h3><p>' + getTranslation('certificates.tryAll') + '</p>', 'info');
            return;
        }

        const html = this.filteredCertificates.map((c) => {
            const name = escapeHtml(c.name);
            const org = escapeHtml(c.org.toUpperCase());
            const preview = c.downloadUrl
                ? '<img src="' + c.downloadUrl + '" alt="' + name + '" loading="lazy" decoding="async">'
                : '<div class="cert-pdf"><span>📄</span><span>PDF</span></div>';
            return '<div class="certificate-card" data-url="' + escapeHtml(c.url) + '">' +
                '<div class="cert-preview">' + preview + '</div>' +
                '<span class="org-tag">' + org + '</span>' +
                '<h4>' + name + '</h4>' +
                '<span class="cert-type">' + c.type.toUpperCase() + '</span></div>';
        }).join('');

        this.slider.innerHTML = html + html;
        this.updateAnimation();
    }

    updateAnimation() {
        if (!this.slider || this.slider.classList.contains('slider-message-wrap')) return;
        const base = Math.max(35, this.filteredCertificates.length * 4);
        this.speed = this.fast ? 35 : base;
        // فقط duration ست می‌شود تا animation-play-stateِ CSS (hover / pause) خراب نشود
        this.slider.style.animationDuration = this.speed + 's';
        const active = !this.isPaused && this.inView && !document.hidden && !reduceMotion();
        this.slider.classList.toggle('is-paused', !active);
    }
}

/* ==========================================================================
   05b. Canvas FX — CursorGrid (Experience)
   ========================================================================== */
function initCursorGrid() {
    const section = document.querySelector('.experience');
    if (!section || reduceMotion()) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'cursor-grid-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;border-radius:inherit';
    section.insertBefore(canvas, section.firstChild);

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) { canvas.remove(); return; }

    const PRESETS = {
        dark: { color: '#64ffda', maxOpacity: 0.5, gridOpacity: 0.04, fillOpacity: 0.03 },
        light: { color: '#1d4ed8', maxOpacity: 0.9, gridOpacity: 0.08, fillOpacity: 0.12 }
    };

    const CONFIG = {
        cellSize: isMobile() ? 100 : 70, radius: 180,
        holdTime: 400, fadeDuration: 800, lineWidth: 1.2, pulseSpeed: 600
    };

    let rgb = [100, 255, 218];
    const applyPreset = () => {
        const p = PRESETS[getTheme()] || PRESETS.dark;
        CONFIG.color = p.color;
        CONFIG.maxOpacity = p.maxOpacity;
        CONFIG.gridOpacity = p.gridOpacity;
        CONFIG.fillOpacity = p.fillOpacity;
        rgb = hexToRgb255(CONFIG.color);
    };
    applyPreset();

    let dpr = 1, cols = 0, rows = 0, offX = 0, offY = 0, w = 0, h = 0;
    let alphas = new Float32Array(0);
    let touched = new Float64Array(0);
    const pulses = [];
    let running = false, inView = false, lastFrame = 0;

    const rebuild = () => {
        dpr = Math.min(window.devicePixelRatio || 1, isMobile() ? 1.25 : 1.75);
        w = section.offsetWidth;
        h = section.offsetHeight;
        canvas.width = Math.max(1, Math.round(w * dpr));
        canvas.height = Math.max(1, Math.round(h * dpr));
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        cols = Math.ceil(w / CONFIG.cellSize) + 1;
        rows = Math.ceil(h / CONFIG.cellSize) + 1;
        offX = (w - cols * CONFIG.cellSize) / 2;
        offY = (h - rows * CONFIG.cellSize) / 2;
        alphas = new Float32Array(cols * rows);
        touched = new Float64Array(cols * rows);
    };

    const cellCenter = (i) => [
        offX + (i % cols) * CONFIG.cellSize + CONFIG.cellSize / 2,
        offY + Math.floor(i / cols) * CONFIG.cellSize + CONFIG.cellSize / 2
    ];

    const smooth = (t) => t * t * (3 - 2 * t);

    const energize = (x, y) => {
        const r = CONFIG.radius;
        const now = performance.now();
        const minCol = Math.max(0, Math.floor((x - r - offX) / CONFIG.cellSize));
        const maxCol = Math.min(cols - 1, Math.floor((x + r - offX) / CONFIG.cellSize));
        const minRow = Math.max(0, Math.floor((y - r - offY) / CONFIG.cellSize));
        const maxRow = Math.min(rows - 1, Math.floor((y + r - offY) / CONFIG.cellSize));
        for (let row = minRow; row <= maxRow; row++) {
            for (let col = minCol; col <= maxCol; col++) {
                const i = row * cols + col;
                const c = cellCenter(i);
                const dist = Math.hypot(c[0] - x, c[1] - y);
                if (dist > r) continue;
                const level = smooth(1 - dist / r) * CONFIG.maxOpacity;
                if (level > alphas[i]) { alphas[i] = level; touched[i] = now; }
                else if (level > 0) touched[i] = now;
            }
        }
    };

    const tick = (now) => {
        const dt = Math.min(now - lastFrame, 50);
        lastFrame = now;
        ctx.clearRect(0, 0, w, h);
        const cr = rgb[0], cg = rgb[1], cb = rgb[2];

        if (CONFIG.gridOpacity > 0) {
            ctx.strokeStyle = 'rgba(' + cr + ',' + cg + ',' + cb + ',' + CONFIG.gridOpacity + ')';
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let col = 0; col <= cols; col++) {
                const x = Math.round(offX + col * CONFIG.cellSize) + 0.5;
                ctx.moveTo(x, 0); ctx.lineTo(x, h);
            }
            for (let row = 0; row <= rows; row++) {
                const y = Math.round(offY + row * CONFIG.cellSize) + 0.5;
                ctx.moveTo(0, y); ctx.lineTo(w, y);
            }
            ctx.stroke();
        }

        for (let pi = pulses.length - 1; pi >= 0; pi--) {
            const pulse = pulses[pi];
            const ringR = ((now - pulse.t0) / 1000) * CONFIG.pulseSpeed;
            if (ringR > Math.hypot(w, h)) { pulses.splice(pi, 1); continue; }
            const band = CONFIG.cellSize;
            const minCol = Math.max(0, Math.floor((pulse.x - ringR - band - offX) / CONFIG.cellSize));
            const maxCol = Math.min(cols - 1, Math.floor((pulse.x + ringR + band - offX) / CONFIG.cellSize));
            const minRow = Math.max(0, Math.floor((pulse.y - ringR - band - offY) / CONFIG.cellSize));
            const maxRow = Math.min(rows - 1, Math.floor((pulse.y + ringR + band - offY) / CONFIG.cellSize));
            for (let row = minRow; row <= maxRow; row++) {
                for (let col = minCol; col <= maxCol; col++) {
                    const i = row * cols + col;
                    const c = cellCenter(i);
                    const dist = Math.hypot(c[0] - pulse.x, c[1] - pulse.y);
                    if (Math.abs(dist - ringR) < band / 2 && CONFIG.maxOpacity > alphas[i]) {
                        alphas[i] = CONFIG.maxOpacity; touched[i] = now;
                    }
                }
            }
        }

        let anyVisible = pulses.length > 0;
        const fadeStep = dt / Math.max(CONFIG.fadeDuration, 16);
        const half = CONFIG.cellSize / 2;
        const size = CONFIG.cellSize - 1;

        for (let i = 0; i < alphas.length; i++) {
            let a = alphas[i];
            if (a <= 0) continue;
            if (now - touched[i] > CONFIG.holdTime) {
                a = Math.max(0, a - fadeStep);
                alphas[i] = a;
                if (a <= 0) continue;
            }
            anyVisible = true;
            const c = cellCenter(i);
            const g = ctx.createRadialGradient(c[0], c[1], half * 0.1, c[0], c[1], CONFIG.cellSize);
            g.addColorStop(0, 'rgba(' + cr + ',' + cg + ',' + cb + ',' + a + ')');
            g.addColorStop(1, 'rgba(' + cr + ',' + cg + ',' + cb + ',0)');
            ctx.beginPath();
            ctx.rect(c[0] - half + 0.5, c[1] - half + 0.5, size, size);
            if (CONFIG.fillOpacity > 0) {
                ctx.fillStyle = 'rgba(' + cr + ',' + cg + ',' + cb + ',' + (a * CONFIG.fillOpacity) + ')';
                ctx.fill();
            }
            ctx.strokeStyle = g;
            ctx.lineWidth = CONFIG.lineWidth;
            ctx.stroke();
        }

        if (!anyVisible || !inView || document.hidden) {
            running = false;
            Ticker.remove(tick);
            if (CONFIG.gridOpacity <= 0) ctx.clearRect(0, 0, w, h);
        }
    };

    const wake = () => {
        if (running || !inView || document.hidden) return;
        running = true;
        lastFrame = performance.now();
        Ticker.add(tick);
    };

    const toLocal = (e) => {
        const rect = section.getBoundingClientRect();
        return [e.clientX - rect.left, e.clientY - rect.top];
    };

    on(section, 'pointermove', (e) => {
        if (!inView) return;
        const p = toLocal(e);
        energize(p[0], p[1]);
        wake();
    }, { passive: true });

    on(section, 'pointerdown', (e) => {
        if (!inView) return;
        const p = toLocal(e);
        pulses.push({ x: p[0], y: p[1], t0: performance.now() });
        wake();
    }, { passive: true });

    const ro = new ResizeObserver(debounce(() => { rebuild(); wake(); }, 180));
    ro.observe(section);
    rebuild();

    Visibility.watch(section, (v) => {
        inView = v;
        if (!v) { running = false; Ticker.remove(tick); }
    });
    on(document, 'visibilitychange', () => { if (document.hidden) { running = false; Ticker.remove(tick); } });

    // تعویض تم: فقط رنگ‌ها عوض می‌شوند، هیچ rebuild/allocate انجام نمی‌شود
    onTheme(() => { applyPreset(); if (inView) wake(); });
}

/* ==========================================================================
   05c. Canvas FX — ClickSpark
   ========================================================================== */
function initClickSpark() {
    if (reduceMotion()) return;

    const CONFIG = { sparkSize: 12, sparkRadius: 25, sparkCount: 10, duration: 500, lineWidth: 2 };
    const easeOut = (t) => t * (2 - t);

    const canvas = document.createElement('canvas');
    canvas.id = 'click-spark-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;pointer-events:none;z-index:99998;display:block;user-select:none';
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) { canvas.remove(); return; }

    const sparks = [];
    let running = false;
    let color = themeAccent();

    const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, isMobile() ? 1.25 : 1.75);
        canvas.width = Math.round(window.innerWidth * dpr);
        canvas.height = Math.round(window.innerHeight * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    on(window, 'resize', debounce(resize, 150), { passive: true });

    const tick = (timestamp) => {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        for (let i = sparks.length - 1; i >= 0; i--) {
            const s = sparks[i];
            const elapsed = timestamp - s.startTime;
            if (elapsed >= CONFIG.duration) { sparks.splice(i, 1); continue; }
            const eased = easeOut(elapsed / CONFIG.duration);
            const distance = eased * CONFIG.sparkRadius;
            const len = CONFIG.sparkSize * (1 - eased);
            const cos = Math.cos(s.angle), sin = Math.sin(s.angle);
            ctx.strokeStyle = color;
            ctx.globalAlpha = 1 - eased;
            ctx.lineWidth = CONFIG.lineWidth;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(s.x + distance * cos, s.y + distance * sin);
            ctx.lineTo(s.x + (distance + len) * cos, s.y + (distance + len) * sin);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
        if (!sparks.length) { running = false; Ticker.remove(tick); }
    };

    on(document, 'click', (e) => {
        if (document.hidden) return;
        color = themeAccent();
        const now = performance.now();
        for (let i = 0; i < CONFIG.sparkCount; i++) {
            sparks.push({ x: e.clientX, y: e.clientY, angle: (2 * Math.PI * i) / CONFIG.sparkCount, startTime: now });
        }
        if (!running) { running = true; Ticker.add(tick); }
    }, { passive: true });

    on(document, 'visibilitychange', () => {
        if (document.hidden) { sparks.length = 0; running = false; Ticker.remove(tick); }
    });
}

/* ==========================================================================
   05d. Canvas FX — PixelCard (Education)
   ========================================================================== */
function initEducationPixelCard() {
    const item = document.querySelector('.education-item');
    if (!item || reduceMotion()) return;

    const PALETTES = {
        dark: ['#e6f1ff', '#e6f1ff', '#e6f1ff', '#e6f1ff', '#e6f1ff', '#e6f1ff', '#94a3b8', '#94a3b8', '#64748b', '#64748b'],
        light: ['#1d4ed8', '#1d4ed8', '#1d4ed8', '#1d4ed8', '#1d4ed8', '#1d4ed8', '#3b82f6', '#3b82f6', '#0b1220', '#0b1220']
    };
    const palette = () => PALETTES[getTheme()] || PALETTES.dark;
    const GAP = isMobile() ? 10 : 6;
    const SPEED = 25 * 0.001;

    class Pixel {
        constructor(x, y, color, delay) {
            this.x = x; this.y = y; this.color = color;
            this.speed = (Math.random() * 0.8 + 0.1) * SPEED;
            this.size = 0;
            this.sizeStep = Math.random() * 0.4;
            this.minSize = 0.5;
            this.maxSize = Math.random() * 1.5 + 0.5;
            this.delay = delay;
            this.counter = 0;
            this.counterStep = Math.random() * 4 + delay * 0.02;
            this.isIdle = false;
            this.isReverse = false;
            this.isShimmer = false;
        }
        draw(ctx) {
            const off = 1 - this.size * 0.5;
            ctx.fillStyle = this.color;
            ctx.fillRect(this.x + off, this.y + off, this.size, this.size);
        }
        appear(ctx) {
            this.isIdle = false;
            if (this.counter <= this.delay) { this.counter += this.counterStep; return; }
            if (this.size >= this.maxSize) this.isShimmer = true;
            if (this.isShimmer) this.shimmer();
            else this.size += this.sizeStep;
            this.draw(ctx);
        }
        disappear(ctx) {
            this.isShimmer = false;
            this.counter = 0;
            if (this.size <= 0) { this.isIdle = true; return; }
            this.size -= 0.1;
            this.draw(ctx);
        }
        shimmer() {
            if (this.size >= this.maxSize) this.isReverse = true;
            else if (this.size <= this.minSize) this.isReverse = false;
            this.size += this.isReverse ? -this.speed : this.speed;
        }
    }

    const canvas = document.createElement('canvas');
    canvas.className = 'pixel-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block';
    item.insertBefore(canvas, item.firstChild);
    Array.from(item.children).forEach((child) => {
        if (child !== canvas) { child.style.position = 'relative'; child.style.zIndex = '1'; }
    });

    const ctx = canvas.getContext('2d');
    if (!ctx) { canvas.remove(); return; }

    let pixels = [];
    let cw = 0, ch = 0;
    let mode = 'disappear';
    let running = false;
    let inView = false;
    let lastTime = 0;

    const build = () => {
        const rect = item.getBoundingClientRect();
        const width = Math.floor(rect.width);
        const height = Math.floor(rect.height);
        if (width < 2 || height < 2) return;
        if (width === cw && height === ch) return;
        cw = width; ch = height;
        canvas.width = width; canvas.height = height;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        const colors = palette();
        const next = [];
        for (let x = 0; x < width; x += GAP) {
            for (let y = 0; y < height; y += GAP) {
                const dx = x - width / 2, dy = y - height / 2;
                const delay = Math.sqrt(dx * dx + dy * dy);
                next.push(new Pixel(x, y, colors[(Math.random() * colors.length) | 0], delay));
            }
        }
        pixels = next;
    };

    const tick = (now) => {
        if (!inView || document.hidden) { running = false; Ticker.remove(tick); return; }
        if (now - lastTime < 15.5) return;
        lastTime = now;
        ctx.clearRect(0, 0, cw, ch);
        let allIdle = true;
        for (let i = 0; i < pixels.length; i++) {
            const p = pixels[i];
            if (mode === 'appear') p.appear(ctx); else p.disappear(ctx);
            if (!p.isIdle) allIdle = false;
        }
        if (allIdle) { running = false; Ticker.remove(tick); }
    };

    const play = (name) => {
        mode = name;
        if (!inView || document.hidden) return;
        if (!running) { running = true; lastTime = 0; Ticker.add(tick); }
    };

    on(item, 'pointerenter', (e) => { if (e.pointerType !== 'touch') play('appear'); });
    on(item, 'pointerleave', (e) => { if (e.pointerType !== 'touch') play('disappear'); });
    on(item, 'focusin', () => play('appear'));
    on(item, 'focusout', (e) => { if (!item.contains(e.relatedTarget)) play('disappear'); });
    on(item, 'touchstart', () => play('appear'), { passive: true });
    on(item, 'touchend', () => setTimeout(() => play('disappear'), 800), { passive: true });

    const ro = new ResizeObserver(debounce(build, 200));
    ro.observe(item);
    idle(build, 800);

    Visibility.watch(item, (v) => {
        inView = v;
        if (!v) { running = false; Ticker.remove(tick); }
        else if (!pixels.length) build();
    });

    // تعویض تم: فقط رنگ پیکسل‌های موجود عوض می‌شود (بدون ساخت مجدد آرایه)
    onTheme(() => {
        const colors = palette();
        for (let i = 0; i < pixels.length; i++) pixels[i].color = colors[(Math.random() * colors.length) | 0];
        if (inView && running) play(mode);
    });
}

/* ==========================================================================
   05e. Canvas FX — GhostFibers (Certificates) [ساخت تنبل نزدیک ویوپورت]
   ========================================================================== */
function createGhostFibers(section) {
    const mobile = isMobile();
    const PALETTES = {
        dark: {
            lineColor: '#0d2b26', glowColor: '#1a6b5f', backgroundColor: '#0c1222', tintColor: '#8ab4f8',
            brightness: mobile ? 1.5 : 2, blueBoost: 1.1, glowIntensity: mobile ? 1.2 : 1.6,
            lightMode: 0, lightStrength: 0, canvasOpacity: mobile ? 0.4 : 0.6
        },
        light: {
            lineColor: '#dfe9fb', glowColor: '#b9d1f7', backgroundColor: '#f4f7fd', tintColor: '#a8c6f5',
            brightness: mobile ? 0.5 : 0.55, blueBoost: 1, glowIntensity: mobile ? 1 : 1.2,
            lightMode: 1, lightStrength: mobile ? 0.5 : 0.6, canvasOpacity: mobile ? 0.85 : 1
        }
    };
    const palette = () => PALETTES[getTheme()] || PALETTES.dark;

    const CONFIG = {
        speed: mobile ? 0.15 : 0.2, scale: mobile ? 2.5 : 2, rotation: 0,
        rotationSpeed: mobile ? 0.15 : 0.25, layers: mobile ? 3 : 4,
        waveAmplitude: mobile ? 0.01 : 0.015, waveFrequency: mobile ? 2.5 : 3,
        waveSpeed: mobile ? 0.1 : 0.15, layerSpeed: mobile ? 0.06 : 0.08,
        twist: mobile ? 0.08 : 0.1, twistFrequency: mobile ? 4 : 5, twistSpeed: mobile ? 1 : 1.2,
        lineFrequency: mobile ? 4 : 5, lineSpacing: mobile ? 1.5 : 2, lineSharpness: mobile ? 12 : 16,
        glowFalloff: mobile ? 8 : 10, vignette: mobile ? 0.9 : 0.8, grain: mobile ? 0.02 : 0.04,
        fps: mobile ? 30 : 45
    };

    const vertexShaderSource = `#version 300 es
in vec2 position;
void main() {
gl_Position = vec4(position, 0.0, 1.0);
}
`;

    const fragmentShaderSource = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uTime;
uniform float uSpeed;
uniform float uScale;
uniform float uRotation;
uniform float uLayers;
uniform float uWaveAmplitude;
uniform float uWaveFrequency;
uniform float uWaveSpeed;
uniform float uLayerSpeed;
uniform float uTwist;
uniform float uTwistFrequency;
uniform float uTwistSpeed;
uniform float uLineFrequency;
uniform float uLineSpacing;
uniform float uLineSharpness;
uniform float uGlowFalloff;
uniform float uGlowIntensity;
uniform float uBrightness;
uniform float uBlueBoost;
uniform float uVignette;
uniform float uGrain;
uniform float uRotationSpeed;
uniform vec3 uLineColor;
uniform vec3 uGlowColor;
uniform vec3 uBgColor;
uniform vec3 uTintColor;
uniform float uLightMode;
uniform float uLightStrength;
out vec4 fragColor;
#define MAX_LAYERS 10
mat2 rotate2d(float angle) {
float sine = sin(angle);
float cosine = cos(angle);
return mat2(cosine, -sine, sine, cosine);
}
float grainHash(vec2 point) {
point = floor(point);
float hash = 52.9829189 * fract(dot(point, vec2(0.065, 0.005)));
return fract(hash);
}
float layeredGrain(vec2 fragmentPixel) {
vec2 point = mod(fragmentPixel + vec2(uTime * 30.0, -uTime * 21.0), 1024.0);
vec2 rotated = mat2(0.8, -0.5, 0.5, 0.8) * point;
float grain = 0.0;
grain += 0.40 * grainHash(rotated);
grain += 0.25 * grainHash(rotated * 2.0 + 17.0);
grain += 0.20 * grainHash(rotated * 4.0 + 47.0);
grain += 0.10 * grainHash(rotated * 8.0 + 113.0);
grain += 0.05 * grainHash(rotated * 16.0 + 191.0);
return grain;
}
void main() {
vec2 resolution = max(uResolution, vec2(1.0));
vec2 uv = (2.0 * gl_FragCoord.xy - resolution) / resolution.y;
float time = uTime * uSpeed;
vec3 backdrop = uBgColor;
vec3 centerTone = max(uLineColor * 0.85567 - uGlowColor * 0.06186, vec3(0.0));
vec3 cloudTone = uLineColor * 0.19588 + uGlowColor * 0.2268;
vec2 p = uv;
p /= max(uScale, 0.05);
p = rotate2d(radians(uRotation) + time * uRotationSpeed) * p;
vec3 color = vec3(0.0);
float fiberField = 0.0;
for (int index = 0; index < MAX_LAYERS; index++) {
float fi = float(index) + 1.0;
if (fi > uLayers) break;
p += uWaveAmplitude * sin(p.yx * fi * uWaveFrequency + time * (uWaveSpeed + fi * uLayerSpeed));
float radius = length(p);
float polarAngle = atan(p.y, p.x);
polarAngle += sin(radius * uTwistFrequency - time * uTwistSpeed + fi) * uTwist;
p = vec2(cos(polarAngle), sin(polarAngle)) * radius;
float lines = abs(sin(p.x * (uLineFrequency + fi * uLineSpacing) + sin(p.y * 3.0 + time)));
lines = pow(max(0.0, 1.0 - lines), uLineSharpness);
fiberField += lines / fi;
color += uLineColor * lines / fi;
float glow = exp(-uGlowFalloff * abs(sin(p.x * 3.0 + time + fi)));
color += uGlowColor * glow * uGlowIntensity / (fi * 2.0);
}
float center = exp(-2.2 * dot(uv, uv));
color += centerTone * center;
float cloud = exp(-1.5 * length(uv + vec2(sin(time * 0.3) * 0.25, cos(time * 0.25) * 0.18)));
color += cloudTone * cloud;
float vignette = 1.0 - smoothstep(0.35, 1.45, length(uv));
color *= mix(1.0 - uVignette, 1.0, vignette);
vec3 tone = 1.0 - exp(-color * uBrightness);
tone.b *= uBlueBoost;
vec3 darkOutput = backdrop + tone;
float lightAmount = 1.0 - exp(-length(color) * uLightStrength);
vec3 lightOutput = mix(backdrop, uTintColor, clamp(lightAmount, 0.0, 1.0));
vec3 outputColor = mix(darkOutput, lightOutput, uLightMode);
float noise = (layeredGrain(gl_FragCoord.xy) - 0.5) * uGrain;
outputColor = clamp(outputColor + noise, 0.0, 1.0);
fragColor = vec4(outputColor, 1.0);
}
`;

    const canvas = document.createElement('canvas');
    canvas.className = 'ghost-fibers-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block';
    section.insertBefore(canvas, section.firstChild);
    Array.from(section.children).forEach((child) => {
        if (child !== canvas) { child.style.position = 'relative'; child.style.zIndex = '1'; }
    });

    const gl = canvas.getContext('webgl2', { antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) { canvas.remove(); return null; }

    const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
            console.error('[GhostFibers]', gl.getShaderInfoLog(sh));
            gl.deleteShader(sh);
            return null;
        }
        return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, vertexShaderSource);
    const fs = compile(gl.FRAGMENT_SHADER, fragmentShaderSource);
    if (!vs || !fs) { canvas.remove(); return null; }

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { canvas.remove(); return null; }
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const u = {};
    const uniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < uniformCount; i++) {
        const info = gl.getActiveUniform(program, i);
        if (info) u[info.name] = gl.getUniformLocation(program, info.name);
    }

    const applyPalette = () => {
        const p = palette();
        gl.uniform3fv(u.uLineColor, hexToRgb01(p.lineColor));
        gl.uniform3fv(u.uGlowColor, hexToRgb01(p.glowColor));
        gl.uniform3fv(u.uBgColor, hexToRgb01(p.backgroundColor));
        gl.uniform3fv(u.uTintColor, hexToRgb01(p.tintColor));
        gl.uniform1f(u.uBrightness, p.brightness);
        gl.uniform1f(u.uBlueBoost, p.blueBoost);
        gl.uniform1f(u.uGlowIntensity, p.glowIntensity);
        gl.uniform1f(u.uLightMode, p.lightMode);
        gl.uniform1f(u.uLightStrength, p.lightStrength);
        canvas.style.opacity = String(p.canvasOpacity);
    };

    const setStaticUniforms = () => {
        gl.uniform1f(u.uSpeed, CONFIG.speed);
        gl.uniform1f(u.uScale, CONFIG.scale);
        gl.uniform1f(u.uRotation, CONFIG.rotation);
        gl.uniform1f(u.uRotationSpeed, CONFIG.rotationSpeed);
        gl.uniform1f(u.uLayers, clamp(Math.round(CONFIG.layers), 1, 10));
        gl.uniform1f(u.uWaveAmplitude, CONFIG.waveAmplitude);
        gl.uniform1f(u.uWaveFrequency, CONFIG.waveFrequency);
        gl.uniform1f(u.uWaveSpeed, CONFIG.waveSpeed);
        gl.uniform1f(u.uLayerSpeed, CONFIG.layerSpeed);
        gl.uniform1f(u.uTwist, CONFIG.twist);
        gl.uniform1f(u.uTwistFrequency, CONFIG.twistFrequency);
        gl.uniform1f(u.uTwistSpeed, CONFIG.twistSpeed);
        gl.uniform1f(u.uLineFrequency, CONFIG.lineFrequency);
        gl.uniform1f(u.uLineSpacing, CONFIG.lineSpacing);
        gl.uniform1f(u.uLineSharpness, CONFIG.lineSharpness);
        gl.uniform1f(u.uGlowFalloff, CONFIG.glowFalloff);
        gl.uniform1f(u.uVignette, CONFIG.vignette);
        gl.uniform1f(u.uGrain, CONFIG.grain);
        applyPalette();
    };

    const draw = () => { gl.drawArrays(gl.TRIANGLES, 0, 3); };

    const resize = () => {
        const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 0.5), isMobile() ? 1 : 1.5);
        const rect = section.getBoundingClientRect();
        canvas.width = Math.max(1, Math.round(Math.max(1, Math.floor(rect.width)) * dpr));
        canvas.height = Math.max(1, Math.round(Math.max(1, Math.floor(rect.height)) * dpr));
        gl.viewport(0, 0, canvas.width, canvas.height);
        setStaticUniforms();
        gl.uniform2fv(u.uResolution, [canvas.width, canvas.height]);
        draw();
    };
    resize();

    let inView = false;
    let running = false;
    let elapsed = 0;
    let previous = 0;
    let lastRender = 0;
    const interval = 1000 / CONFIG.fps - 0.5;

    const tick = (now) => {
        if (!inView || document.hidden || reduceMotion()) { running = false; Ticker.remove(tick); return; }
        const delta = Math.min((now - previous) / 1000, 0.1);
        previous = now;
        elapsed += delta;
        if (now - lastRender >= interval) {
            gl.uniform1f(u.uTime, elapsed);
            draw();
            lastRender = now;
        }
    };

    const start = () => {
        if (running || !inView || document.hidden || reduceMotion()) return;
        running = true;
        previous = performance.now();
        Ticker.add(tick);
    };
    const stop = () => { running = false; Ticker.remove(tick); };

    const ro = new ResizeObserver(debounce(resize, 180));
    ro.observe(section);

    Visibility.watch(section, (v) => { inView = v; if (v) start(); else stop(); });
    on(document, 'visibilitychange', () => { if (document.hidden) stop(); else start(); });
    MQ.reduce.addEventListener('change', () => { if (reduceMotion()) { stop(); resize(); } else start(); });

    onTheme(() => {
        setStaticUniforms();
        gl.uniform2fv(u.uResolution, [canvas.width, canvas.height]);
        draw();
    });

    on(window, 'pagehide', stop);
    return { resize: resize };
}

/* ==========================================================================
   05f. Hero FX — Lightfall (dark) · کنترل کامل با کلاس .is-off
   ========================================================================== */
function createLightfall(hero) {
    const CONFIG = { speed: 0.5, streakCount: 3, streakWidth: 1, streakLength: 1, glow: 1, density: 0.6, twinkle: 1, zoom: 3 };
    const PALETTES = {
        dark: {
            colors: ['#64ffda', '#48c9b0', '#38b2a0', '#64ffda', '#48c9b0', '#38b2a0', '#64ffda', '#e6f1ff'],
            backgroundColor: '#0a192f', backgroundGlow: 0.5, opacity: 0.55, lightMode: 0, lightStrength: 0.55, tint: '#1e3a8a'
        },
        light: {
            colors: ['#1d4ed8', '#1e40af', '#2563eb', '#0b1220', '#3b82f6', '#1d4ed8', '#1e3a8a', '#2563eb'],
            backgroundColor: '#eef3ff', backgroundGlow: 0, opacity: 0.85, lightMode: 1, lightStrength: 0.85, tint: '#1e3a8a'
        }
    };
    const palette = () => PALETTES[getTheme()] || PALETTES.dark;
    const MAX_COLORS = 8;

    const prepColors = (input) => {
        const base = (input && input.length ? input : ['#64ffda']).slice(0, MAX_COLORS);
        const arr = [];
        for (let i = 0; i < MAX_COLORS; i++) arr.push(hexToRgb01(base[Math.min(i, base.length - 1)]));
        return { arr: arr, count: base.length };
    };

    const vertexShaderSource = `
attribute vec2 position;
attribute vec2 uv;
varying vec2 vUv;
void main() {
vUv = uv;
gl_Position = vec4(position, 0.0, 1.0);
}
`;

    const fragmentShaderSource = `
precision highp float;
uniform vec3  iResolution;
uniform float iTime;
uniform vec3  uColor0;
uniform vec3  uColor1;
uniform vec3  uColor2;
uniform vec3  uColor3;
uniform vec3  uColor4;
uniform vec3  uColor5;
uniform vec3  uColor6;
uniform vec3  uColor7;
uniform int   uColorCount;
uniform vec3  uBgColor;
uniform float uSpeed;
uniform int   uStreakCount;
uniform float uStreakWidth;
uniform float uStreakLength;
uniform float uGlow;
uniform float uDensity;
uniform float uTwinkle;
uniform float uZoom;
uniform float uBgGlow;
uniform float uOpacity;
uniform float uLightMode;
uniform float uLightStrength;
uniform vec3  uTintColor;
varying vec2 vUv;
vec3 palette(float h) {
int count = uColorCount;
if (count < 1) count = 1;
int idx = int(floor(clamp(h, 0.0, 0.999999) * float(count)));
if (idx <= 0) return uColor0;
if (idx == 1) return uColor1;
if (idx == 2) return uColor2;
if (idx == 3) return uColor3;
if (idx == 4) return uColor4;
if (idx == 5) return uColor5;
if (idx == 6) return uColor6;
return uColor7;
}
vec3 tanhv(vec3 x) {
vec3 e = exp(-2.0 * x);
return (1.0 - e) / (1.0 + e);
}
vec2 sceneC(vec2 frag, vec2 r) {
vec2 P = (frag + frag - r) / r.x;
float z = 0.0;
float d = 1e3;
vec4 O = vec4(0.0);
for (int k = 0; k < 39; k++) {
if (d <= 1e-4) break;
O = z * normalize(vec4(P, uZoom, 0.0)) - vec4(0.0, 4.0, 1.0, 0.0) / 4.5;
d = 1.0 - sqrt(length(O * O));
z += d;
}
return vec2(O.x, atan(O.z, O.y));
}
void mainImage(out vec4 o, vec2 C) {
vec2 r = iResolution.xy;
vec2 uv0 = (C + C - r) / r.x;
float T = 0.1 * iTime * uSpeed + 9.0;
float angRings = max(1.0, floor(6.28318530718 * max(uDensity, 0.05) + 0.5));
vec2 Y = vec2(5e-3, 6.28318530718 / angRings);
vec2 c0 = sceneC(C, r);
vec2 cdx = sceneC(C + vec2(1.0, 0.0), r);
vec2 cdy = sceneC(C + vec2(0.0, 1.0), r);
vec2 dCx = cdx - c0;
vec2 dCy = cdy - c0;
dCx.y -= 6.28318530718 * floor(dCx.y / 6.28318530718 + 0.5);
dCy.y -= 6.28318530718 * floor(dCy.y / 6.28318530718 + 0.5);
vec2 fw = abs(dCx) + abs(dCy);
C = c0;
vec2 P = vec2(2.0, 1.0) * uv0 - (r / r.x) * vec2(0.0, 1.0);
vec4 O = vec4(uBgColor * 90.0 * uBgGlow / (1e3 * dot(P, P) + 6.0), 0.0);
float zr = 5e-4 * uStreakWidth;
vec2 rr = vec2(max(length(fw), 1e-5));
float tail = 19.0 / max(uStreakLength, 0.05);
for (int m = 0; m < 16; m++) {
if (m >= uStreakCount) break;
float jf = float(m) + 1.0;
float ic = fract(sin(dot(vec2(jf, floor(C.x / Y.x + 0.5)), vec2(7.0, 11.0)) * 73.0));
vec2 Pp = C - (T + T * ic) * vec2(0.0, 1.0);
Pp -= floor(Pp / Y + 0.5) * Y;
float h = fract(8663.0 * ic);
vec3 col = palette(h);
float weight = mix(1.5, 1.0 + sin(T + 7.0 * h + 4.0), uTwinkle);
vec2 inner = vec2(length(max(Pp, vec2(-1.0, 0.0))), length(Pp) - zr) - zr;
vec2 sm = vec2(1.0) - smoothstep(-rr, rr, inner);
O.rgb += dot(sm, vec2(exp(tail * Pp.y), 3.0)) * col * weight;
C.x += Y.x / 8.0;
}
vec3 colr = sqrt(tanhv(max(O.rgb * uGlow - vec3(0.04, 0.08, 0.02), 0.0)));
float lightAmount = clamp(dot(colr, vec3(0.3333)) * uLightStrength, 0.0, 1.0);
vec3 lightOutput = mix(vec3(1.0), uTintColor, lightAmount);
vec3 finalColor = mix(colr, lightOutput, uLightMode);
o = vec4(finalColor, uOpacity);
}
void main() {
vec4 color;
mainImage(color, vUv * iResolution.xy);
gl_FragColor = color;
}
`;

    const canvas = document.createElement('canvas');
    canvas.className = 'lightfall-canvas is-off';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block';
    hero.insertBefore(canvas, hero.firstChild);

    const gl = canvas.getContext('webgl', {
        alpha: true, antialias: false, premultipliedAlpha: false,
        depth: false, stencil: false, powerPreference: 'low-power'
    });
    if (!gl) { canvas.remove(); return null; }

    const createShader = (type, source) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, source);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
            console.error('[Lightfall]', gl.getShaderInfoLog(sh));
            gl.deleteShader(sh);
            return null;
        }
        return sh;
    };
    const vs = createShader(gl.VERTEX_SHADER, vertexShaderSource);
    const fs = createShader(gl.FRAGMENT_SHADER, fragmentShaderSource);
    if (!vs || !fs) { canvas.remove(); return null; }

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { canvas.remove(); return null; }
    gl.useProgram(program);

    const bindAttrib = (name, data) => {
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    };
    bindAttrib('position', [-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
    bindAttrib('uv', [0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]);

    const uniforms = {};
    const activeUniforms = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < activeUniforms; i++) {
        const info = gl.getActiveUniform(program, i);
        if (info) uniforms[info.name] = gl.getUniformLocation(program, info.name);
    }

    const setStaticUniforms = () => {
        const p = palette();
        const prepared = prepColors(p.colors);
        for (let i = 0; i < MAX_COLORS; i++) gl.uniform3fv(uniforms['uColor' + i], prepared.arr[i]);
        gl.uniform1i(uniforms.uColorCount, prepared.count);
        gl.uniform3fv(uniforms.uBgColor, hexToRgb01(p.backgroundColor));
        gl.uniform1f(uniforms.uSpeed, CONFIG.speed);
        gl.uniform1i(uniforms.uStreakCount, clamp(Math.round(CONFIG.streakCount), 1, 16));
        gl.uniform1f(uniforms.uStreakWidth, CONFIG.streakWidth);
        gl.uniform1f(uniforms.uStreakLength, CONFIG.streakLength);
        gl.uniform1f(uniforms.uGlow, CONFIG.glow);
        gl.uniform1f(uniforms.uDensity, CONFIG.density);
        gl.uniform1f(uniforms.uTwinkle, CONFIG.twinkle);
        gl.uniform1f(uniforms.uZoom, CONFIG.zoom);
        gl.uniform1f(uniforms.uBgGlow, p.backgroundGlow);
        gl.uniform1f(uniforms.uOpacity, p.opacity);
        gl.uniform1f(uniforms.uLightMode, p.lightMode);
        gl.uniform1f(uniforms.uLightStrength, p.lightStrength);
        gl.uniform3fv(uniforms.uTintColor, hexToRgb01(p.tint));
    };

    const resize = () => {
        // شیدر Lightfall بسیار سنگین است (۳× raymarch با ۳۹ تکرار) → DPR کنترل‌شده
        const dpr = Math.min(window.devicePixelRatio || 1, isMobile() ? 1 : 1.5);
        const rect = hero.getBoundingClientRect();
        canvas.width = Math.max(1, Math.round(rect.width * dpr));
        canvas.height = Math.max(1, Math.round(rect.height * dpr));
        gl.viewport(0, 0, canvas.width, canvas.height);
        setStaticUniforms();
        gl.uniform3fv(uniforms.iResolution, [canvas.width, canvas.height, 1]);
    };
    resize();

    const drawOnce = () => {
        gl.uniform1f(uniforms.iTime, performance.now() * 0.001);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    /* پاک کردن آخرین فریم تا هیچ تصویر فریزشده‌ای روی بوم نماند */
    const clearFrame = () => {
        gl.disable(gl.BLEND);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
    };

    let themeActive = false;
    let visible = false;
    let running = false;
    let hideTimer = 0;
    let lastDraw = 0;
    let needsResize = false;
    const interval = 1000 / (isMobile() ? 30 : 42) - 0.5;

    const tick = (now) => {
        if (!themeActive || !visible || document.hidden) { running = false; Ticker.remove(tick); return; }
        if (now - lastDraw < interval) return;
        lastDraw = now;
        gl.uniform1f(uniforms.iTime, now * 0.001);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const start = () => {
        if (running || !themeActive || !visible || document.hidden) return;
        running = true;
        lastDraw = 0;
        Ticker.add(tick);
    };
    const stop = () => { running = false; Ticker.remove(tick); };

    const ro = new ResizeObserver(debounce(() => {
        if (themeActive && visible) { resize(); drawOnce(); }
        else needsResize = true;
    }, 160));
    ro.observe(hero);

    return {
        el: canvas,
        setThemeActive(active) {
            if (themeActive === active) return;
            themeActive = active;
            clearTimeout(hideTimer);
            if (active) {
                canvas.classList.remove('is-off');
                if (needsResize) { resize(); needsResize = false; }
                setStaticUniforms();
                gl.uniform3fv(uniforms.iResolution, [canvas.width, canvas.height, 1]);
                drawOnce();
                start();
            } else {
                stop();
                canvas.classList.add('is-off');
                hideTimer = setTimeout(clearFrame, 520);
            }
        },
        setVisible(v) { visible = v; if (v) start(); else stop(); },
        dispose() { stop(); clearTimeout(hideTimer); ro.disconnect(); }
    };
}

/* ==========================================================================
   05g. Hero FX — GradientASCII (light)
   ========================================================================== */
function createGradientASCII(hero) {
    const probeGl = document.createElement('canvas').getContext('webgl2');
    if (!probeGl) return null;
    const loseExt = probeGl.getExtension('WEBGL_lose_context');
    if (loseExt) loseExt.loseContext();

    const MAX_COLORS = 8, MAX_CLICKS = 4, MAX_TRAIL = 24;
    const CLICK_LIFE = 1.2, TRAIL_LIFE = 0.7, TRAIL_STEP = 0.015;
    const INTRO_SECONDS = 2.4;
    const ATLAS_CELL_W = 60, ATLAS_CELL_H = 100, ATLAS_COLUMNS = 16, FONT_SCALE = 0.78;
    const DEFAULT_COLORS = ['#1e3fd8', '#f6f8ff', '#a5d8ff', '#38bdf8'];
    const DEFAULT_CHARACTERS = ' =+xX0S8#@';
    const DEFAULT_FONT = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

    const VERTEX = `#version 300 es
out vec2 vUv;
void main() {
vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
vUv = p;
gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

    const COMMON = `
float hash12(vec2 p) {
vec3 q = fract(vec3(p.xyx) * 0.1031);
q += dot(q, q.yzx + 33.33);
return fract((q.x + q.y) * q.z);
}
`;

    const FIELD = `#version 300 es
precision highp float;
precision highp int;
uniform float uAspect;
uniform float uTime;
uniform int uShape;
uniform vec3 uRamp[8];
uniform int uCount;
uniform float uScale;
uniform float uSoftness;
uniform float uFlow;
uniform vec2 uSeed;
uniform vec4 uTrail[24];
uniform float uRadius;
uniform vec4 uClicks[4];
uniform int uClickEffect;
uniform float uIntro;
uniform float uFrame;
in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;
${COMMON}
vec2 hash22(vec2 p) {
vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
q += dot(q, q.yzx + 33.33);
return fract((q.xx + q.yz) * q.zy) * 2.0 - 1.0;
}
float noise(vec2 p) {
vec2 i = floor(p);
vec2 f = fract(p);
vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
float a = dot(hash22(i), f);
float b = dot(hash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
float c = dot(hash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
float d = dot(hash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
return 0.5 + 0.5 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
vec3 labToRgb(vec3 lab) {
float l = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
float m = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
float s = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
l = l * l * l;
m = m * m * m;
s = s * s * s;
return vec3(
4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
);
}
vec3 encode(vec3 c) {
c = clamp(c, 0.0, 1.0);
return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
vec3 horizon(vec2 p, float time, out float order) {
float span = 0.5 * max(uAspect, 1.0);
float x = p.x / span;
float arch = -0.17 - 0.2 * x * x + 0.02 * sin(time * 0.6);
float soft = mix(0.05, 0.22, uSoftness);
float edge = p.y - arch;
float rim = 0.38 * smoothstep(-soft, 0.42, edge);
vec2 sun = vec2(0.08 * sin(time * 0.31) * span, 0.58);
float spread = length((p - sun) / vec2(0.95 * span, 0.75));
float sky = mix(0.55, 1.0, smoothstep(0.2, 0.95, spread));
order = clamp(edge * 1.3, 0.0, 1.0);
return vec3(rim, sky, smoothstep(0.18, 0.62, edge));
}
vec3 pinch(vec2 p, float time, out float order) {
float span = 0.5 * max(uAspect, 0.75);
float x = p.x / span;
float sway = 0.02 * sin(x * 1.7 + time * 0.55);
float breathe = 1.0 + 0.06 * sin(time * 0.8);
float width = (0.13 + 0.22 * x * x) * breathe * mix(0.85, 1.2, uSoftness);
float y = abs(p.y - sway) / width;
float t = exp(-pow(y, 2.2)) * (0.42 + 0.58 * exp(-x * x * 1.8));
order = clamp(abs(p.y - sway) * 2.4 + abs(x) * 0.3, 0.0, 1.0);
return vec3(t, t, 0.0);
}
vec3 rise(vec2 p, float time, out float order) {
float wide = max(uAspect, 0.9);
vec2 center = vec2(0.05 * sin(time * 0.45) * wide, -0.7);
vec2 radius = vec2(0.82 * wide, 0.64 * (1.0 + 0.04 * sin(time * 0.8)));
float d = length((p - center) / radius);
float soft = mix(0.6, 1.15, uSoftness);
float t = clamp(pow(clamp(1.0 - d, 0.0, 1.0), soft) * 1.35, 0.0, 1.0);
order = clamp((d - 0.2) * 1.3, 0.0, 1.0);
return vec3(t, t, 0.0);
}
vec3 eclipse(vec2 p, float time, out float order) {
float fit = min(1.0, uAspect * 1.25);
float r = 0.23 * fit * (1.0 + 0.015 * sin(time * 0.9));
float angle = atan(p.y, p.x);
float rays = noise(vec2(cos(angle), sin(angle)) * 2.2 + time * 0.08) * 0.8 + 0.6;
float d = length(p) - r;
float reach = mix(0.07, 0.15, uSoftness) * rays * fit;
float t = smoothstep(-0.006, 0.006 + 0.02 * uSoftness, d) * exp(-max(d, 0.0) / reach);
order = clamp(d * 2.0, 0.0, 1.0);
return vec3(t, t, 0.0);
}
vec4 tone(float t) {
float x = smoothstep(0.3, 1.0, t) * float(uCount - 1);
int index = int(floor(x));
return vec4(mix(uRamp[index], uRamp[min(index + 1, uCount - 1)], fract(x)), smoothstep(0.0, 0.38, t));
}
void main() {
vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
float time = uTime;
vec2 q = p / uScale;
vec2 warp = vec2(
noise(q * 1.6 + uSeed + vec2(0.0, time * 0.3)),
noise(q * 1.6 + uSeed.yx + vec2(4.3, -time * 0.24))
) - 0.5;
q += warp * uFlow * (uShape == 3 ? 0.04 : 0.18);
float order = 0.0;
vec3 shape;
if (uShape == 0) shape = horizon(q, time, order);
else if (uShape == 1) shape = pinch(q, time, order);
else if (uShape == 2) shape = rise(q, time, order);
else shape = eclipse(q, time, order);
float reveal = clamp((uIntro * 1.45 - order) / 0.45, 0.0, 1.0);
reveal = reveal * reveal * (3.0 - 2.0 * reveal);
float scramble = 0.0;
for (int i = 0; i < 24; i++) {
vec4 point = uTrail[i];
if (point.z <= 0.0) continue;
vec2 d = p - point.xy;
scramble = max(scramble, point.z * exp(-dot(d, d) / (uRadius * uRadius)));
}
for (int i = 0; i < 4; i++) {
vec4 c = uClicks[i];
if (c.w <= 0.0) continue;
float d = length(p - c.xy);
if (uClickEffect == 1) {
scramble = max(scramble, exp(-pow((d - c.z * 0.75) / 0.06, 2.0)) * c.w);
} else if (uClickEffect == 2) {
float size = 0.08 + 0.22 * (1.0 - exp(-c.z * 5.0));
scramble = max(scramble, (1.0 - smoothstep(size * 0.6, size, d)) * c.w);
}
}
vec2 t = clamp(shape.xy * mix(0.7, 1.0, reveal), 0.0, 1.0);
vec4 mixed = mix(tone(t.x), tone(t.y), shape.z);
vec3 color = encode(labToRgb(mixed.rgb));
float alpha = mixed.a * reveal;
float dither = (hash12(gl_FragCoord.xy + uFrame * 13.7) - 0.5) / 255.0;
outColor = clamp(vec4(color * alpha + dither, alpha + dither), 0.0, 1.0);
outAux = vec4(reveal, scramble, 0.0, 1.0);
}`;

    const GLYPHS = `
uniform sampler2D uField;
uniform sampler2D uAux;
uniform sampler2D uAtlas;
uniform vec2 uResolution;
uniform vec2 uCell;
uniform vec2 uOffset;
uniform vec2 uAtlasGrid;
uniform float uCount;
uniform float uDensity;
uniform float uOpacity;
uniform float uFlicker;
uniform float uDepth;
uniform float uGlyphTime;
uniform float uSeedValue;
uniform float uLight;
${COMMON}
float sampleGlyph(float index, vec2 local, vec2 coord, float soft) {
float column = mod(index, uAtlasGrid.x);
float row = floor(index / uAtlasGrid.x);
vec2 atlasUv = vec2((column + local.x) / uAtlasGrid.x, (row + 1.0 - local.y) / uAtlasGrid.y);
vec2 continuous = coord / uAtlasGrid;
float scale = exp2(soft);
return textureGrad(uAtlas, atlasUv, dFdx(continuous) * scale, dFdy(continuous) * scale).a;
}
vec4 glyphAt(vec2 px) {
vec2 coord = (px - uOffset) / uCell;
vec2 cell = floor(coord);
vec2 local = coord - cell;
vec2 uv = clamp(((cell + 0.5) * uCell + uOffset) / uResolution, vec2(0.0), vec2(1.0));
vec4 field = texture(uField, uv);
vec4 aux = texture(uAux, uv);
vec3 visible = uLight > 0.5 ? field.rgb + (1.0 - field.a) : field.rgb;
float luma = dot(visible, vec3(0.2126, 0.7152, 0.0722));
float value = uLight > 0.5 ? clamp((1.0 - luma) * 1.5, 0.0, 1.0) : luma;
float pick = hash12(cell + uSeedValue * 7.31);
float level = hash12(cell * 1.73 + 4.1 + uSeedValue);
float tick = floor(uGlyphTime * 9.0 + level * 9.0);
float wobble = (hash12(cell * 2.31 + tick * 17.7) - 0.5) * uFlicker * 0.4 + (level - 0.5) * 0.1;
float tone = clamp(pow(value, 0.75) + wobble, 0.0, 1.0);
float index = floor(tone * (uCount - 1.0) + 0.5);
float decode = max(aux.g, 1.0 - aux.r);
if (decode > 0.02) {
float frame = floor(uGlyphTime * 20.0);
if (hash12(cell * 3.7 + frame * 5.3) < decode * 1.25) index = 1.0 + floor(hash12(cell + frame * 1.37) * (uCount - 1.0));
}
float present = step(pick, uDensity * mix(1.0, 0.3 + tone * 1.1, 0.55));
float cutoff = smoothstep(0.03, 0.1, value);
float focus = step(hash12(cell * 0.71 + 9.2 + uSeedValue), uDepth);
float coverage = sampleGlyph(index, local, coord, focus * 1.2);
float alpha = uOpacity * present * cutoff * coverage * mix(1.0, 0.35 + 0.65 * level, 0.55) * (1.0 - focus * 0.5);
if (uLight < 0.5) {
vec3 light = field.rgb * 0.55 + vec3(0.03) * field.a;
return vec4(light * alpha, 0.6 * field.a * alpha);
}
vec3 ink = visible * 0.8;
return vec4(ink * alpha, alpha);
}`;

    const HALO = `#version 300 es
precision highp float;
uniform float uDownscale;
in vec2 vUv;
out vec4 outColor;
${GLYPHS}
void main() {
outColor = glyphAt(gl_FragCoord.xy * uDownscale);
}`;

    const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uStep;
in vec2 vUv;
out vec4 outColor;
void main() {
vec4 sum = texture(uSource, vUv) * 0.2270270270;
sum += texture(uSource, vUv + uStep * 1.3846153846) * 0.3162162162;
sum += texture(uSource, vUv - uStep * 1.3846153846) * 0.3162162162;
sum += texture(uSource, vUv + uStep * 3.2307692308) * 0.0702702703;
sum += texture(uSource, vUv - uStep * 3.2307692308) * 0.0702702703;
outColor = sum;
}`;

    const COMPOSITE = `#version 300 es
precision highp float;
uniform sampler2D uHalo;
uniform float uGlow;
uniform float uGradient;
uniform float uGrain;
uniform float uFrame;
in vec2 vUv;
out vec4 outColor;
${GLYPHS}
void main() {
vec4 base = texture(uField, vUv) * uGradient;
vec4 glyph = glyphAt(gl_FragCoord.xy);
vec4 halo = texture(uHalo, vUv) * uGlow;
vec4 color;
if (uLight < 0.5) {
color = base + glyph + halo;
} else {
color = glyph + base * (1.0 - glyph.a);
color += halo * 0.6 * (1.0 - color.a);
}
float grain = (hash12(gl_FragCoord.xy + uFrame * vec2(17.0, 59.0)) + hash12(gl_FragCoord.xy * 1.31 + uFrame * 7.0) - 1.0) * uGrain;
float body = clamp(color.a, 0.0, 1.0);
color.rgb += grain * (0.25 + body) * 0.5;
color.a = clamp(color.a, 0.0, 1.0);
color.rgb = clamp(color.rgb, 0.0, color.a);
outColor = color;
}`;

    const SETTINGS = {
        colors: DEFAULT_COLORS, shape: 0, characters: DEFAULT_CHARACTERS,
        cellSize: 18, density: 0.8, glyphOpacity: 0.85, glow: 0.2, depthOfField: 0,
        flicker: 0.2, softness: 0.5, scale: 1, flow: 0.5, speed: 1,
        gradientOpacity: 0.9, grain: 0, variation: 0, mouseInteraction: true,
        scrambleRadius: 0.1, clickEffect: 1, intro: true, lightMode: true, fontFamily: DEFAULT_FONT
    };

    const canvas = document.createElement('canvas');
    canvas.className = 'gradient-ascii-canvas is-off';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block';
    hero.insertBefore(canvas, hero.firstChild);

    const gl = canvas.getContext('webgl2', {
        alpha: true, premultipliedAlpha: true, antialias: false,
        depth: false, stencil: false, powerPreference: 'low-power'
    });
    if (!gl) { canvas.remove(); return null; }

    const compile = (type, source) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            console.error('[GradientASCII]', gl.getShaderInfoLog(s));
            gl.deleteShader(s);
            return null;
        }
        return s;
    };

    const link = (src) => {
        const v = compile(gl.VERTEX_SHADER, VERTEX);
        const f = compile(gl.FRAGMENT_SHADER, src);
        if (!v || !f) return null;
        const p = gl.createProgram();
        gl.attachShader(p, v);
        gl.attachShader(p, f);
        gl.linkProgram(p);
        gl.deleteShader(v);
        gl.deleteShader(f);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { gl.deleteProgram(p); return null; }
        const uniforms = {};
        const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < n; i++) {
            const info = gl.getActiveUniform(p, i);
            if (!info) continue;
            const name = info.name.replace(/\[0\]$/, '');
            uniforms[name] = gl.getUniformLocation(p, name);
        }
        return { program: p, uniforms: uniforms };
    };

    const fieldP = link(FIELD);
    const haloP = link(HALO);
    const blurP = link(BLUR);
    const compositeP = link(COMPOSITE);
    if (!fieldP || !haloP || !blurP || !compositeP) { canvas.remove(); return null; }

    const vao = gl.createVertexArray();

    const createTarget = (count) => {
        const textures = [];
        for (let i = 0; i < count; i++) {
            const t = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, t);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            textures.push(t);
        }
        return { textures: textures, framebuffer: gl.createFramebuffer(), width: 0, height: 0 };
    };

    const sizeTarget = (target, w, h) => {
        if (target.width === w && target.height === h) return;
        target.width = w; target.height = h;
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
        target.textures.forEach((t, i) => {
            gl.bindTexture(gl.TEXTURE_2D, t);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
        });
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };

    const fieldTarget = createTarget(2);
    const haloA = createTarget(1);
    const haloB = createTarget(1);

    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const colorCache = new Map();
    const parseColor = (value) => {
        const key = String(value);
        if (colorCache.has(key)) return colorCache.get(key);
        let rgb = [0, 0, 0];
        if (probe) {
            probe.clearRect(0, 0, 1, 1);
            probe.fillStyle = '#000000';
            probe.fillStyle = key;
            probe.fillRect(0, 0, 1, 1);
            const d = probe.getImageData(0, 0, 1, 1).data;
            rgb = [d[0] / 255, d[1] / 255, d[2] / 255];
        }
        colorCache.set(key, rgb);
        return rgb;
    };
    const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    const toLab = (rgb) => {
        const lr = toLinear(rgb[0]), lg = toLinear(rgb[1]), lb = toLinear(rgb[2]);
        const L = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
        const M = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
        const S = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
        return [
            0.2104542553 * L + 0.793617785 * M - 0.0040720468 * S,
            1.9779984951 * L - 2.428592205 * M + 0.4505937099 * S,
            0.0259040371 * L + 0.7827717662 * M - 0.808675766 * S
        ];
    };

    const buildAtlas = (characters, fontFamily) => {
        const list = Array.from(new Set(Array.from(characters).filter((c) => c !== '\n' && c !== '\r')));
        if (!list.length) list.push(' ');
        const font = '300 ' + Math.round(ATLAS_CELL_H * FONT_SCALE) + 'px ' + fontFamily;
        const columns = Math.min(ATLAS_COLUMNS, list.length);
        const rows = Math.ceil(list.length / columns);
        const cv = document.createElement('canvas');
        cv.width = ATLAS_CELL_W * columns;
        cv.height = ATLAS_CELL_H * rows;
        const c2d = cv.getContext('2d');
        if (c2d) {
            c2d.font = font;
            c2d.textAlign = 'center';
            c2d.textBaseline = 'middle';
            c2d.fillStyle = '#fff';
            list.forEach((ch, i) => {
                const col = i % columns;
                const row = Math.floor(i / columns);
                c2d.fillText(ch, col * ATLAS_CELL_W + ATLAS_CELL_W / 2, row * ATLAS_CELL_H + ATLAS_CELL_H / 2 + 3);
            });
        }
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return { texture: tex, count: list.length, grid: [columns, rows] };
    };

    let atlas = buildAtlas(SETTINGS.characters, SETTINGS.fontFamily);
    let disposed = false;
    if (document.fonts && document.fonts.load) {
        document.fonts.load('300 64px ' + SETTINGS.fontFamily, SETTINGS.characters).then(() => {
            if (disposed) return;
            gl.deleteTexture(atlas.texture);
            atlas = buildAtlas(SETTINGS.characters, SETTINGS.fontFamily);
        }).catch(() => { });
    }

    const ramp = new Float32Array(MAX_COLORS * 3);
    SETTINGS.colors.forEach((c, i) => ramp.set(toLab(parseColor(c)), i * 3));

    const view = { width: 1, height: 1, ratio: 1 };
    const clicks = [];
    const trail = [];
    const clickData = new Float32Array(MAX_CLICKS * 4);
    const trailData = new Float32Array(MAX_TRAIL * 4);
    const pointer = { x: 0, y: 0, inside: false };
    const reduce = reduceMotion();

    let time = 0, glyphTime = 0, introClock = reduce ? 1 : 0, frameSeed = 0, grainClock = 0;
    let last = 0, lastDraw = 0;
    let themeActive = false, visible = false, running = false, needsResize = true;
    let hideTimer = 0;
    const interval = 1000 / (isMobile() ? 30 : 48) - 0.5;

    const bindGlyphs = (prog, w, h) => {
        const u = prog.uniforms;
        const cellH = SETTINGS.cellSize * view.ratio;
        const cellW = cellH * (ATLAS_CELL_W / ATLAS_CELL_H);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, fieldTarget.textures[0]);
        gl.uniform1i(u.uField, 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, fieldTarget.textures[1]);
        gl.uniform1i(u.uAux, 1);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, atlas.texture);
        gl.uniform1i(u.uAtlas, 2);
        gl.uniform2f(u.uResolution, w, h);
        gl.uniform2f(u.uCell, cellW, cellH);
        gl.uniform2f(u.uOffset,
            (w - Math.ceil(w / cellW) * cellW) / 2,
            (h - Math.ceil(h / cellH) * cellH) / 2);
        gl.uniform2f(u.uAtlasGrid, atlas.grid[0], atlas.grid[1]);
        gl.uniform1f(u.uCount, atlas.count);
        gl.uniform1f(u.uDensity, SETTINGS.density);
        gl.uniform1f(u.uOpacity, SETTINGS.glyphOpacity);
        gl.uniform1f(u.uFlicker, reduce ? 0 : SETTINGS.flicker);
        gl.uniform1f(u.uDepth, SETTINGS.depthOfField);
        gl.uniform1f(u.uGlyphTime, glyphTime);
        gl.uniform1f(u.uSeedValue, SETTINGS.variation);
        gl.uniform1f(u.uLight, 1);
    };

    const draw = () => {
        const aspect = view.width / view.height;
        gl.bindVertexArray(vao);
        gl.disable(gl.BLEND);

        gl.bindFramebuffer(gl.FRAMEBUFFER, fieldTarget.framebuffer);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        gl.viewport(0, 0, fieldTarget.width, fieldTarget.height);
        gl.useProgram(fieldP.program);
        const fu = fieldP.uniforms;
        gl.uniform1f(fu.uAspect, aspect);
        gl.uniform1f(fu.uTime, time);
        gl.uniform1i(fu.uShape, SETTINGS.shape);
        gl.uniform3fv(fu.uRamp, ramp);
        gl.uniform1i(fu.uCount, SETTINGS.colors.length);
        gl.uniform1f(fu.uScale, SETTINGS.scale);
        gl.uniform1f(fu.uSoftness, SETTINGS.softness);
        gl.uniform1f(fu.uFlow, SETTINGS.flow);
        gl.uniform2f(fu.uSeed, SETTINGS.variation * 3.17, SETTINGS.variation * 1.91);
        gl.uniform4fv(fu.uTrail, trailData);
        gl.uniform1f(fu.uRadius, SETTINGS.scrambleRadius);
        gl.uniform4fv(fu.uClicks, clickData);
        gl.uniform1i(fu.uClickEffect, SETTINGS.clickEffect);
        gl.uniform1f(fu.uIntro, introClock);
        gl.uniform1f(fu.uFrame, frameSeed);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        const glowing = SETTINGS.glow > 0.001;
        if (glowing) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, haloA.framebuffer);
            gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
            gl.viewport(0, 0, haloA.width, haloA.height);
            gl.useProgram(haloP.program);
            bindGlyphs(haloP, canvas.width, canvas.height);
            gl.uniform1f(haloP.uniforms.uDownscale, canvas.width / haloA.width);
            gl.drawArrays(gl.TRIANGLES, 0, 3);

            gl.useProgram(blurP.program);
            gl.activeTexture(gl.TEXTURE0);
            gl.uniform1i(blurP.uniforms.uSource, 0);
            gl.bindFramebuffer(gl.FRAMEBUFFER, haloB.framebuffer);
            gl.bindTexture(gl.TEXTURE_2D, haloA.textures[0]);
            gl.uniform2f(blurP.uniforms.uStep, 1 / haloA.width, 0);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.bindFramebuffer(gl.FRAMEBUFFER, haloA.framebuffer);
            gl.bindTexture(gl.TEXTURE_2D, haloB.textures[0]);
            gl.uniform2f(blurP.uniforms.uStep, 0, 1 / haloA.height);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(compositeP.program);
        bindGlyphs(compositeP, canvas.width, canvas.height);
        const cu = compositeP.uniforms;
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, haloA.textures[0]);
        gl.uniform1i(cu.uHalo, 3);
        gl.uniform1f(cu.uGlow, glowing ? SETTINGS.glow : 0);
        gl.uniform1f(cu.uGradient, SETTINGS.gradientOpacity);
        gl.uniform1f(cu.uGrain, SETTINGS.grain);
        gl.uniform1f(cu.uFrame, frameSeed);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const resize = () => {
        view.width = Math.max(1, hero.clientWidth);
        view.height = Math.max(1, hero.clientHeight);
        view.ratio = Math.min(window.devicePixelRatio || 1, isMobile() ? 1.25 : 2);
        canvas.width = Math.max(1, Math.round(view.width * view.ratio));
        canvas.height = Math.max(1, Math.round(view.height * view.ratio));
        sizeTarget(fieldTarget, Math.max(1, Math.round(canvas.width / 2)), Math.max(1, Math.round(canvas.height / 2)));
        const hw = Math.max(1, Math.round(canvas.width / 4));
        const hh = Math.max(1, Math.round(canvas.height / 4));
        sizeTarget(haloA, hw, hh);
        sizeTarget(haloB, hw, hh);
        needsResize = false;
    };
    resize();

    const clearFrame = () => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.disable(gl.BLEND);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
    };

    const updateInput = (dt) => {
        trail.forEach((p) => { p.age += dt; });
        while (trail.length && trail[trail.length - 1].age > TRAIL_LIFE) trail.pop();
        for (let i = 0; i < MAX_TRAIL; i++) {
            const p = trail[i];
            if (!p) { trailData[i * 4 + 2] = 0; continue; }
            const k = 1 - p.age / TRAIL_LIFE;
            trailData.set([p.x, p.y, k * k, 0], i * 4);
        }
        clicks.forEach((c) => { c.age += dt; });
        while (clicks.length && clicks[clicks.length - 1].age > CLICK_LIFE) clicks.pop();
        for (let i = 0; i < MAX_CLICKS; i++) {
            const c = clicks[i];
            if (!c) { clickData[i * 4 + 3] = 0; continue; }
            const k = c.age / CLICK_LIFE;
            const env = Math.min(1, c.age / 0.08) * (1 - k) * (1 - k);
            clickData.set([c.x, c.y, c.age, env], i * 4);
        }
    };

    const tick = (now) => {
        if (disposed || !themeActive || !visible || document.hidden) {
            running = false; Ticker.remove(tick); return;
        }
        if (now - lastDraw < interval) return;
        lastDraw = now;
        const dt = last ? clamp((now - last) / 1000, 0.001, 0.05) : 1 / 60;
        last = now;
        if (!reduce) {
            time += dt * SETTINGS.speed * 0.5;
            glyphTime += dt * Math.max(SETTINGS.speed, 0.15);
        }
        if (introClock < 1) introClock = Math.min(1, introClock + dt / INTRO_SECONDS);
        grainClock += dt;
        if (!reduce && grainClock > 1 / 24) { grainClock = 0; frameSeed = (frameSeed + 1) % 97; }
        updateInput(dt);
        draw();
        const busy = !reduce || introClock < 1 || clicks.length > 0 || trail.length > 0;
        if (!busy) { running = false; last = 0; Ticker.remove(tick); }
    };

    const start = () => {
        if (running || !themeActive || !visible || document.hidden || disposed) return;
        running = true;
        last = 0;
        Ticker.add(tick);
    };
    const stop = () => { running = false; Ticker.remove(tick); };

    const locate = (e) => {
        const rect = hero.getBoundingClientRect();
        const x = (e.clientX - rect.left) / Math.max(1, rect.width);
        const y = 1 - (e.clientY - rect.top) / Math.max(1, rect.height);
        const aspect = rect.width / Math.max(1, rect.height);
        pointer.inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
        pointer.x = (x - 0.5) * aspect;
        pointer.y = y - 0.5;
    };

    on(window, 'pointermove', (e) => {
        if (!themeActive || !visible || !SETTINGS.mouseInteraction || reduce) return;
        locate(e);
        if (!pointer.inside) return;
        const head = trail[0];
        const gap = head ? Math.hypot(pointer.x - head.x, pointer.y - head.y) : Infinity;
        if (gap < TRAIL_STEP) return;
        if (head && head.age < 0.1) {
            const steps = Math.min(6, Math.floor(gap / (TRAIL_STEP * 2)));
            for (let i = 1; i <= steps; i++) {
                const k = i / (steps + 1);
                trail.unshift({ x: head.x + (pointer.x - head.x) * k, y: head.y + (pointer.y - head.y) * k, age: 0 });
            }
        }
        trail.unshift({ x: pointer.x, y: pointer.y, age: 0 });
        trail.length = Math.min(trail.length, MAX_TRAIL);
        start();
    }, { passive: true });

    on(window, 'pointerdown', (e) => {
        if (!themeActive || !visible || !SETTINGS.clickEffect || reduce) return;
        locate(e);
        if (!pointer.inside) return;
        clicks.unshift({ x: pointer.x, y: pointer.y, age: 0 });
        if (clicks.length > MAX_CLICKS) clicks.pop();
        start();
    }, { passive: true });

    const ro = new ResizeObserver(debounce(() => {
        if (themeActive && visible) { resize(); draw(); }
        else needsResize = true;
    }, 160));
    ro.observe(hero);

    return {
        el: canvas,
        setThemeActive(active) {
            if (themeActive === active) return;
            themeActive = active;
            clearTimeout(hideTimer);
            if (active) {
                canvas.classList.remove('is-off');
                if (needsResize) resize();
                draw();
                start();
            } else {
                stop();
                canvas.classList.add('is-off');
                hideTimer = setTimeout(clearFrame, 520);
            }
        },
        setVisible(v) { visible = v; if (v) start(); else stop(); },
        dispose() {
            if (disposed) return;
            disposed = true;
            stop();
            clearTimeout(hideTimer);
            ro.disconnect();
            [fieldTarget, haloA, haloB].forEach((t) => {
                t.textures.forEach((tex) => gl.deleteTexture(tex));
                gl.deleteFramebuffer(t.framebuffer);
            });
            gl.deleteTexture(atlas.texture);
            gl.deleteVertexArray(vao);
            [fieldP, haloP, blurP, compositeP].forEach((p) => gl.deleteProgram(p.program));
            canvas.remove();
        }
    };
}

/* ==========================================================================
   05h. Hero FX controller — در هر لحظه فقط یک بوم رندر می‌شود
   ========================================================================== */
const HeroFX = (function () {
    let hero = null;
    let darkFx = null;
    let lightFx = null;
    let visible = false;
    let booted = false;

    const build = (which) => {
        if (which === 'dark') {
            if (!darkFx) darkFx = createLightfall(hero);
            return darkFx;
        }
        if (!lightFx) lightFx = createGradientASCII(hero);
        return lightFx;
    };

    const sync = () => {
        if (!hero) return;
        const theme = getTheme();
        const active = build(theme);
        const inactive = theme === 'dark' ? lightFx : darkFx;
        if (inactive) inactive.setThemeActive(false);
        if (active) {
            active.setVisible(visible);
            active.setThemeActive(true);
        }
    };

    return {
        init() {
            hero = document.getElementById('home');
            if (!hero) return;
            hero.style.position = 'relative';
            hero.style.overflow = 'hidden';
            const container = hero.querySelector('.container');
            if (container) { container.style.position = 'relative'; container.style.zIndex = '1'; }

            Visibility.watch(hero, (v) => {
                visible = v;
                if (darkFx) darkFx.setVisible(v);
                if (lightFx) lightFx.setVisible(v);
            });

            onTheme(sync);
            on(document, 'visibilitychange', () => { if (!document.hidden) sync(); });

            whenNear(hero, () => {
                if (booted) return;
                booted = true;
                sync();
                // بومِ تمِ مقابل در زمان بیکاری ساخته می‌شود
                // → اولین تعویض تم هزینه‌ی کامپایل شیدر ندارد و لگ نمی‌خورد
                idle(() => {
                    const other = build(getTheme() === 'dark' ? 'light' : 'dark');
                    if (other) { other.setVisible(visible); other.setThemeActive(false); }
                }, 2500);
            }, '200px 0px');
        },
        sync: sync
    };
})();

/* ==========================================================================
   06. Boot
   ========================================================================== */
function boot() {
    initTheme();
    initNoise();
    initScrollUI();
    initMenu();

    populateContent();
    Stars.init();

    new CertificateSlider();
    initLanguageSwitcher();

    Reveal.init();
    initMagnetic();
    initTilt();

    HeroFX.init();
    initCursorGrid();
    initClickSpark();
    initEducationPixelCard();

    const certSection = document.getElementById('certificates');
    whenNear(certSection, () => createGhostFibers(certSection), '360px 0px');

    const heroTitle = document.querySelector('.hero h1');
    if (heroTitle) on(heroTitle, 'click', () => { window.location.href = '#about'; });

    // تب غیرفعال → توقف کامل پردازش / برگشت → ادامه (بدون unload برای حفظ bfcache)
    on(document, 'visibilitychange', () => {
        if (document.hidden) Ticker.suspend();
        else Ticker.resume();
    });
    on(window, 'pagehide', () => Ticker.suspend());
    on(window, 'pageshow', () => Ticker.resume());
}

initLoadingScreen();
ready(boot);