"use strict";
const MQ = { mobile: window.matchMedia("(max-width: 768px)"), coarse: window.matchMedia("(hover: none), (pointer: coarse)"), reduce: window.matchMedia("(prefers-reduced-motion: reduce)") }, isMobile = () => MQ.mobile.matches, hasHover = () => !MQ.coarse.matches, reduceMotion = () => MQ.reduce.matches, raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window), clamp = (t, n, a) => t < n ? n : t > a ? a : t, idle = (t, n) => typeof window.requestIdleCallback == "function" ? window.requestIdleCallback(t, { timeout: n || 2e3 }) : setTimeout(t, 260), on = (t, n, a, o) => (t.addEventListener(n, a, o), () => t.removeEventListener(n, a, o)), ready = (t) => {
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", t, { once: true }) : t();
}, storage = { get(t) {
  try {
    return localStorage.getItem(t);
  } catch {
    return null;
  }
}, set(t, n) {
  try {
    localStorage.setItem(t, n);
  } catch {
  }
} }, debounce = (t, n) => {
  let a = 0;
  return function() {
    const o = arguments;
    clearTimeout(a), a = setTimeout((() => t.apply(null, o)), n);
  };
}, injectStyle = (t, n) => {
  if (document.getElementById(t)) return;
  const a = document.createElement("style");
  a.id = t, a.textContent = n, document.head.appendChild(a);
}, hexToRgb255 = (t) => {
  const n = String(t).trim().replace("#", ""), a = n.length === 3 ? n.replace(/./g, ((r) => r + r)) : n, o = parseInt(a.slice(0, 6), 16);
  return isNaN(o) ? [255, 255, 255] : [o >> 16 & 255, o >> 8 & 255, 255 & o];
}, hexToRgb01 = (t) => hexToRgb255(t).map(((n) => n / 255)), Ticker = /* @__PURE__ */ (function() {
  const t = /* @__PURE__ */ new Set(), n = /* @__PURE__ */ new Set();
  let a = 0;
  const o = () => n.size > 0 || document.hidden, r = (l) => {
    a = 0, t.forEach(((m) => {
      if (t.has(m)) try {
        m(l);
      } catch {
        t.delete(m);
      }
    })), t.size && !o() && (a = raf(r));
  }, i = () => {
    a || !t.size || o() || (a = raf(r));
  }, s = () => {
    a && (caf(a), a = 0);
  };
  return { add(l) {
    t.add(l), i();
  }, remove(l) {
    t.delete(l), t.size || s();
  }, hold(l) {
    n.add(l), s();
  }, release(l) {
    n.delete(l), i();
  }, get size() {
    return t.size;
  }, get held() {
    return Array.from(n);
  } };
})(), Visibility = (function() {
  const t = /* @__PURE__ */ new Map(), n = new IntersectionObserver(((a) => {
    a.forEach(((o) => {
      const r = t.get(o.target);
      if (!r) return;
      const i = o.isIntersecting;
      i !== r.visible && (r.visible = i, r.callbacks.forEach(((s) => {
        try {
          s(i);
        } catch {
        }
      })));
    }));
  }), { rootMargin: "140px 0px", threshold: 0 });
  return { watch(a, o) {
    if (!a) return () => {
    };
    let r = t.get(a);
    return r || (r = { visible: false, callbacks: /* @__PURE__ */ new Set() }, t.set(a, r), n.observe(a)), r.callbacks.add(o), o(r.visible), () => {
      r.callbacks.delete(o), r.callbacks.size || (n.unobserve(a), t.delete(a));
    };
  }, isVisible(a) {
    const o = t.get(a);
    return !(!o || !o.visible);
  } };
})(), whenNear = (t, n, a) => {
  t && new IntersectionObserver(((o, r) => {
    o.some(((i) => i.isIntersecting)) && (r.disconnect(), n());
  }), { rootMargin: a || "320px 0px", threshold: 0 }).observe(t);
}, THEME_STORAGE_KEY = "site-theme", THEME_META_COLOR = { dark: "#070b14", light: "#ffffff" }, THEME_TRANSITION_MS = 320, THEME_ACCENT = { dark: "#64ffda", light: "#1d4ed8" };
let themeTransitionTimer = 0, activeVT = null, vtToken = 0;
const themeListeners = /* @__PURE__ */ new Set();
function getTheme() {
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}
const isLightTheme = () => getTheme() === "light";
function themeAccent() {
  return THEME_ACCENT[getTheme()] || THEME_ACCENT.dark;
}
function onTheme(t) {
  return themeListeners.add(t), () => themeListeners.delete(t);
}
function emitTheme(t) {
  themeListeners.forEach(((n) => {
    try {
      n(t);
    } catch {
    }
  })), document.dispatchEvent(new CustomEvent("themechange", { detail: { theme: t } }));
}
function updateThemeColorMeta(t) {
  const n = THEME_META_COLOR[t] || THEME_META_COLOR.dark;
  document.querySelectorAll('meta[name="theme-color"]').forEach(((a) => a.setAttribute("content", n)));
}
function syncThemeToggleLabels() {
  const t = getTheme(), n = t === "light" ? "theme.toDark" : "theme.toLight";
  let a = getTranslation(n);
  a && a !== n || (a = t === "light" ? "Switch to dark theme" : "Switch to light theme"), document.querySelectorAll(".theme-toggle").forEach(((o) => {
    o.setAttribute("aria-pressed", t === "light" ? "true" : "false"), o.setAttribute("aria-label", a), o.setAttribute("title", a);
  }));
}
function stripThemeParamFromUrl() {
  try {
    const t = new URL(window.location.href);
    if (!t.searchParams.has("theme")) return;
    t.searchParams.delete("theme"), history.replaceState(history.state, "", t.href);
  } catch {
  }
}
function applyTheme(t, n) {
  const a = n || {}, o = t === "light" ? "light" : "dark";
  if (o === getTheme() && a.force !== true) return;
  const r = () => {
    if (document.documentElement.setAttribute("data-theme", o), a.persist !== false) {
      storage.set("site-theme", o);
      try {
        sessionStorage.setItem("site-theme-manual", "1");
      } catch {
      }
      stripThemeParamFromUrl();
    }
    updateThemeColorMeta(o), syncThemeToggleLabels(), emitTheme(o);
  };
  if (a.animate !== true || reduceMotion()) r();
  else {
    document.getElementById("home");
    const i = ++vtToken, s = () => {
      i === vtToken && (activeVT = null, getTheme() !== o && r(), Ticker.release("theme"));
    };
    if (Ticker.hold("theme"), typeof document.startViewTransition == "function") {
      if (activeVT) try {
        activeVT.skipTransition();
      } catch {
      }
      try {
        const l = document.startViewTransition(r);
        return activeVT = l, void l.finished.then(s, s);
      } catch {
        activeVT = null;
      }
    }
    document.documentElement.classList.add("theme-switching"), r(), clearTimeout(themeTransitionTimer), themeTransitionTimer = setTimeout((() => {
      document.documentElement.classList.remove("theme-switching"), s();
    }), 320);
  }
}
function toggleTheme() {
  applyTheme(getTheme() === "light" ? "dark" : "light", { persist: true, animate: true });
}
function initTheme() {
  const t = document.getElementById("themeToggle");
  t && on(t, "click", toggleTheme), updateThemeColorMeta(getTheme()), syncThemeToggleLabels();
}
function initLoadingScreen() {
  const t = document.getElementById("loading-screen");
  if (!t) return;
  const n = performance.now();
  let a = false;
  const o = () => {
    if (a) return;
    a = true;
    const r = Math.max(0, 420 - (performance.now() - n));
    setTimeout((() => {
      t.classList.add("done"), setTimeout((() => t.remove()), 700);
    }), r);
  };
  document.readyState === "complete" ? o() : on(window, "load", o, { once: true }), setTimeout(o, 2600);
}
function initNoise() {
  if (injectStyle("noise-styles", `
.noise-overlay{position:fixed;inset:0;pointer-events:none;z-index:9998;opacity:var(--noise-opacity,0.025);contain:strict;background-image:url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");background-repeat:repeat;background-size:256px 256px;}`), document.querySelector(".noise-overlay")) return;
  const t = document.createElement("div");
  t.className = "noise-overlay", t.setAttribute("aria-hidden", "true"), document.body.appendChild(t);
}
function initScrollUI() {
  injectStyle("progress-styles", `
#scroll-progress{position:fixed;top:0;left:0;width:100%;height:2px;background:var(--gradient-accent);z-index:10001;pointer-events:none;transform:scaleX(0);transform-origin:0 50%;will-change:transform;contain:strict;box-shadow:0 0 10px var(--accent-glow);}`);
  let t = document.getElementById("scroll-progress");
  t || (t = document.createElement("div"), t.id = "scroll-progress", t.setAttribute("aria-hidden", "true"), document.body.appendChild(t));
  const n = document.getElementById("navbar");
  let a = 1, o = false, r = -1, i = null;
  const s = () => {
    a = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  }, l = () => {
    o = false;
    const u = window.scrollY || window.pageYOffset || 0, c = clamp(u / a, 0, 1);
    Math.abs(c - r) > 15e-4 && (t.style.transform = "scaleX(" + c.toFixed(4) + ")", r = c);
    const e = u > 50;
    n && e !== i && (n.classList.toggle("scrolled", e), i = e);
  }, m = () => {
    o || (o = true, raf(l));
  };
  on(window, "scroll", m, { passive: true }), on(window, "resize", (() => {
    s(), m();
  }), { passive: true }), new ResizeObserver(debounce((() => {
    s(), m();
  }), 120)).observe(document.body), s(), l();
}
function initMenu() {
  const t = document.querySelector(".hamburger"), n = document.querySelector(".nav-links");
  if (!t || !n) return;
  const a = document.body, o = document.documentElement;
  let r = 0, i = false;
  const s = () => {
    MQ.mobile.matches && !i ? n.setAttribute("inert", "") : n.removeAttribute("inert");
  }, l = (m) => {
    i !== m && (i = m, i && (r = window.pageYOffset, a.style.position = "fixed", a.style.top = "-" + r + "px", a.style.width = "100%", a.style.overflow = "hidden"), n.classList.toggle("active", i), t.classList.toggle("active", i), t.setAttribute("aria-expanded", i ? "true" : "false"), s(), i || (() => {
      a.style.position = "", a.style.top = "", a.style.width = "", a.style.overflow = "";
      const u = o.style.scrollBehavior;
      o.style.scrollBehavior = "auto", window.scrollTo(0, r), raf((() => {
        o.style.scrollBehavior = u;
      }));
    })());
  };
  on(t, "click", (() => l(!i))), on(t, "keydown", ((m) => {
    m.key !== "Enter" && m.key !== " " && m.key !== "Spacebar" || (m.preventDefault(), l(!i));
  })), n.querySelectorAll("a").forEach(((m) => on(m, "click", (() => l(false))))), on(document, "keydown", ((m) => {
    m.key === "Escape" && i && l(false);
  })), MQ.mobile.addEventListener("change", (() => {
    MQ.mobile.matches || l(false), s();
  })), s();
}
const translations = { en: { dir: "ltr", pageTitle: "Masoud Ghasemi", nav: { home: "Home", experience: "Experience", projects: "Projects", certificates: "Certificates", about: "About", contact: "Contact" }, hero: { name: "Masoud Ghasemi", title: "Python Backend & AI Engineer", subtitle: "Building scalable APIs and AI models", cta1: "Work Experience", cta2: "GitHub" }, experience: { title: "Work Experience", item1: { title: "Django Backend Developer", company: "Payvar Elevator Company", date: "2025", desc: "Developed a comprehensive workflow management system using Django, implementing automated processes that increased operational efficiency by 25%.", link: "View Project: SornaFlow" }, item2: { title: "Django Backend Developer", company: "Royal Clinic", date: "2025", desc: "Designed and developed a complete online appointment booking system for a medical clinic with HIPAA-compliant data handling.", link: "View Project: Royal Clinic" }, item3: { title: "AI Instructor", company: "Perjestegan Institute", date: "2025", desc: "Teaching AI and Python programming courses. Developed comprehensive curriculum covering ML fundamentals, neural networks, and practical implementations.", link: "Sample Project: Real Estate Prediction" }, item4: { title: "AI & Software Engineer", company: "Khuzestan Province Industry, Mining and Trade Organization", date: "Present - 2026", desc: "Contributing to the development of an AI-powered intelligent system designed to support the digital transformation of the mining industry, starting in Khuzestan Province with the vision of nationwide implementation.", bullet1: "Developing an AI-powered knowledge system based on mining industry laws, regulations, and domain-specific knowledge to provide intelligent guidance to industry professionals, companies, and stakeholders.", bullet2: "Integrating statistical data and industry information to enable intelligent analysis, monitoring, and data-driven insights.", bullet3: "Developing an intelligent assistant capable of answering domain-specific queries and supporting decision-making through regulatory knowledge and data analysis.", link: "View LinkedIn Post: Bijan Project" } }, projects: { title: "Projects", viewAll: "More Projects →", viewCode: "View Code →", items: [{ name: "utkface-deep-learning-service", desc: "A facial recognition project to predict age, gender, race, etc. The project is under construction.", tags: ["Deep Learning", "TensorFlow", "CNN", "FastAPI"], url: "https://github.com/sorna-fast/utkface-deep-learning-service" }, { name: "TB Chest X-Ray Classifier", desc: "Deep learning model for Tuberculosis detection using CNN architecture with 99.5% accuracy and 0.999 AUC score.", tags: ["Deep Learning", "TensorFlow", "Tuberculosis detection", "Computer vision", "Medical AI", "CNN", "chest-xray", "FastAPI"], url: "https://github.com/sorna-fast/tb-chest-xray-classifier" }, { name: "super-resolution-cnn-cifar10", desc: "Transform 16×16 low-resolution images to 32×32 high-quality versions using deep learning. Achieves PSNR 28.13 dB with lightweight CNN architecture.", tags: ["computer-vision", "deep-learning", "super-resolution", "tensorflow/cnn"], url: "https://github.com/sorna-fast/super-resolution-cnn-cifar10" }, { name: "EuroSAT CNN Classifier", desc: "Satellite Image Classification using CNN — EuroSAT Dataset deep learning model achieving 96.4% accuracy in land use recognition.", tags: ["Python", "TensorFlow", "CNN", "Data Augmentation", "Image Processing"], url: "https://github.com/sorna-fast/eurosat-cnn-classifier" }, { name: "Fraud-detection", desc: "Predicting transaction fraud using classification algorithms such as Gradient Boosting, with a Streamlit user interface. Accuracy: 98% AUC-ROC.", tags: ["numpy", "pandas-dataframe", "gradientboostingclassifier", "randomforestclassifier", "xgbclassifier", "adaboostclassifier", "streamlit-webapp"], url: "https://github.com/sorna-fast/fraud-detection" }, { name: "Django Online Shop", desc: "Website project focusing on backend programming with various features.", tags: ["Django", "ajax", "mysql database", "html css"], url: "https://github.com/sorna-fast/django-online-shop" }, { name: "media-database-cs50sql", desc: "Final project for CS50 SQL — a normalized media database to manage movies, series, contributors, users, comments, and views.", tags: ["SQL", "SQL-SERVER", "SQL-Queries", "SQL-Schema"], url: "https://github.com/sorna-fast/media-database-cs50sql" }, { name: "food-store-database-mongodb", desc: "Food store database with all orders and database records.", tags: ["MongoDB", "NoSQL Database", "NoSQL Queries", "Nosql store"], url: "https://github.com/sorna-fast/food-store-database-mongodb" }] }, certificates: { title: "Certificates", pause: "⏸ Pause", play: "▶ Play", speed: "Speed Up", slow: "Slow Down", viewAll: "View All Certificates on GitHub →", allBtn: "All Certificates", error: "⚠️ Certificate Loading Error", notFound: "No certificates found", tryAll: 'Try selecting "All Certificates"' }, about: { title: "About Me", role: "Backend & AI Developer", bio: "Implementing scalable APIs, database management, and developing robust architectures using Python.<br>Proven track record in building machine learning models with over 98% accuracy in image processing and medical diagnostics, utilizing TensorFlow, Keras, and Scikit-learn.<br>Eager to collaborate in innovative teams to develop intelligent and scalable systems in the fields of data analytics and backend services.", education: { title: "University Education", degree: "Computer Engineering Student", university: "Payam Noor University", level: "Bachelor's Degree (B.Sc.) - In Progress", period: "2023 - Present" }, skillsTitle: "Key Skills", skills: ["Python", "Django", "FastAPI", "Ajax", "TensorFlow/Keras", "Scikit-Learn", "SQL/SQLAlchemy", "MongoDB", "Pandas", "NumPy", "Data Analysis", "Git", "Docker"] }, contact: { title: "Contact", email: "Email", phone: "Phone" }, theme: { toLight: "Switch to light theme", toDark: "Switch to dark theme" }, footer: { text: "© 2025 Masoud Ghasemi (sorna-fast)." } }, fa: { dir: "rtl", pageTitle: "مسعود قاسمی", nav: { home: "خانه", experience: "تجربیات", projects: "پروژه‌ها", certificates: "گواهینامه‌ها", about: "درباره من", contact: "تماس" }, hero: { name: "مسعود قاسمی", title: "مهندس بک‌اند پایتون و هوش مصنوعی", subtitle: "ساخت APIهای مقیاس‌پذیر و مدل‌های هوش مصنوعی", cta1: "تجربیات کاری", cta2: "گیت‌هاب" }, experience: { title: "تجربیات کاری", item1: { title: "توسعه‌دهنده بک‌اند جنگو", company: "شرکت پایورآسانبر", date: "۲۰۲۵", desc: "توسعه یک سیستم جامع مدیریت گردش کار با استفاده از جنگو و پیاده‌سازی فرآیندهای خودکار که کارایی عملیاتی را ۲۵٪ افزایش داد.", link: "مشاهده پروژه: سورنافلو" }, item2: { title: "توسعه‌دهنده بک‌اند جنگو", company: "کلینیک رویال", date: "۲۰۲۵", desc: "طراحی و توسعه یک سیستم کامل نوبت‌دهی آنلاین برای کلینیک پزشکی با رعایت الزامات HIPAA در نگهداری داده‌ها.", link: "مشاهده پروژه: کلینیک رویال" }, item3: { title: "مدرس هوش مصنوعی", company: "مؤسسه برجستگان", date: "۲۰۲۵", desc: "تدریس دوره‌های هوش مصنوعی و برنامه‌نویسی پایتون. توسعه سرفصل‌های جامع شامل مبانی یادگیری ماشین، شبکه‌های عصبی و پیاده‌سازی‌های عملی.", link: "پروژه نمونه: پیش‌بینی قیمت املاک" }, item4: { title: "مهندس هوش مصنوعی و نرم‌افزار", company: "اداره صنعت، معدن و تجارت استان خوزستان", date: "اکنون - ۲۰۲۶", desc: "مشارکت در توسعه یک سیستم هوشمند مبتنی بر هوش مصنوعی برای پشتیبانی از تحول دیجیتال صنعت معدن؛ آغاز شده از استان خوزستان با چشم‌انداز پیاده‌سازی در سطح کشور.", bullet1: "توسعه یک سیستم دانش مبتنی بر هوش مصنوعی بر پایه قوانین، مقررات و دانش تخصصی صنعت معدن برای ارائه راهنمایی هوشمند به متخصصان، شرکت‌ها و ذی‌نفعان صنعت.", bullet2: "یکپارچه‌سازی داده‌های آماری و اطلاعات صنعت برای امکان‌پذیر ساختن تحلیل هوشمند، پایش و بینش‌های مبتنی بر داده.", bullet3: "توسعه یک دستیار هوشمند قادر به پاسخ‌گویی به پرسش‌های تخصصی و پشتیبانی از تصمیم‌گیری از طریق دانش آیین‌نامه‌ای و تحلیل داده‌ها.", link: "دیدن پست لینکدین: پروژه بیژن" } }, projects: { title: "پروژه‌ها", viewAll: "→ پروژه‌های بیشتر", viewCode: "→ مشاهده کد", items: [{ name: "سرویس یادگیری عمیق چهره", desc: "پروژه تشخیص چهره برای پیش‌بینی سن، جنسیت، نژاد و… این پروژه در حال ساخت است.", tags: ["یادگیری عمیق", "تنسورفلو", "CNN", "FastAPI"], url: "https://github.com/sorna-fast/utkface-deep-learning-service" }, { name: "دسته‌بند اشعه ایکس ریه (سل)", desc: "مدل یادگیری عمیق برای تشخیص سل با معماری CNN با دقت ۹۹.۵٪ و امتیاز AUC برابر ۰.۹۹۹.", tags: ["یادگیری عمیق", "تنسورفلو", "تشخیص سل", "بینایی ماشین", "هوش مصنوعی پزشکی", "CNN"], url: "https://github.com/sorna-fast/tb-chest-xray-classifier" }, { name: "افزایش وضوح تصویر با CNN", desc: "تبدیل تصاویر ۱۶×۱۶ با وضوح پایین به نسخه‌های ۳۲×۳۲ با کیفیت بالا با کمک یادگیری عمیق. دستیابی به PSNR برابر ۲۸.۱۳ دسی‌بل با معماری سبک CNN.", tags: ["بینایی ماشین", "یادگیری عمیق", "افزایش وضوح", "تنسورفلو"], url: "https://github.com/sorna-fast/super-resolution-cnn-cifar10" }, { name: "دسته‌بند تصاویر ماهواره‌ای", desc: "دسته‌بندی تصاویر ماهواره‌ای با CNN روی دیتاست EuroSAT با دقت ۹۶.۴٪ در تشخیص کاربری زمین.", tags: ["پایتون", "تنسورفلو", "CNN", "افزایش داده", "پردازش تصویر"], url: "https://github.com/sorna-fast/eurosat-cnn-classifier" }, { name: "تشخیص تقلب", desc: "پیش‌بینی تقلب در تراکنش‌ها با الگوریتم‌های دسته‌بندی مانند گرادیان بوستینگ و رابط کاربری استریم‌لیت. دقت: ۹۸٪ AUC-ROC.", tags: ["نام‌پای", "پانداس", "گرادیان بوستینگ", "جنگل تصادفی", "استریم‌لیت"], url: "https://github.com/sorna-fast/fraud-detection" }, { name: "فروشگاه آنلاین جنگو", desc: "پروژه وب‌سایت با تمرکز بر برنامه‌نویسی بک‌اند با امکانات متنوع.", tags: ["جنگو", "آجاکس", "دیتابیس MySQL", "HTML/CSS"], url: "https://github.com/sorna-fast/django-online-shop" }, { name: "دیتابیس رسانه CS50", desc: "پروژه پایانی CS50 SQL — یک دیتابیس نرمال‌سازی‌شده برای مدیریت فیلم‌ها، سریال‌ها، مشارکت‌کنندگان، کاربران، نظرات و بازدیدها.", tags: ["SQL", "SQL-SERVER", "کوئری‌های SQL", "اسکیما"], url: "https://github.com/sorna-fast/media-database-cs50sql" }, { name: "دیتابیس فروشگاه مواد غذایی", desc: "دیتابیس فروشگاه مواد غذایی به همراه تمام سفارش‌ها و رکوردهای دیتابیس.", tags: ["مانگودی‌بی", "دیتابیس NoSQL", "کوئری‌های NoSQL"], url: "https://github.com/sorna-fast/food-store-database-mongodb" }] }, certificates: { title: "گواهینامه‌ها", pause: "⏸ توقف", play: "▶ پخش", speed: "افزایش سرعت", slow: "کاهش سرعت", viewAll: "→ مشاهده همه گواهینامه‌ها در گیت‌هاب", allBtn: "همه گواهینامه‌ها", error: "⚠️ خطا در بارگذاری", notFound: "گواهینامه‌ای یافت نشد", tryAll: "«همه گواهینامه‌ها» را انتخاب کنید" }, about: { title: "درباره من", role: "توسعه‌دهنده بک‌اند و هوش مصنوعی", bio: "پیاده‌سازی APIهای مقیاس‌پذیر، مدیریت دیتابیس و توسعه معماری‌های قدرتمند با پایتون.<br>سابقه اثبات‌شده در ساخت مدل‌های یادگیری ماشین با دقت بیش از ۹۸٪ در پردازش تصویر و تشخیص پزشکی، با استفاده از تنسورفلو، کراس و سایکیت‌لرن.<br>مشتاق همکاری در تیم‌های نوآور برای توسعه سیستم‌های هوشمند و مقیاس‌پذیر در حوزه‌های تحلیل داده و سرویس‌های بک‌اند.", education: { title: "تحصیلات دانشگاهی", degree: "دانشجوی مهندسی کامپیوتر", university: "دانشگاه پیام نور", level: "کارشناسی - در حال تحصیل", period: "۱۴۰۲ - اکنون" }, skillsTitle: "مهارت‌های کلیدی", skills: ["Python", "Django", "FastAPI", "Ajax", "TensorFlow/Keras", "Scikit-Learn", "SQL/SQLAlchemy", "MongoDB", "Pandas", "NumPy", "Data Analysis", "Git", "Docker"] }, contact: { title: "تماس", email: "ایمیل", phone: "تلفن" }, theme: { toLight: "تغییر به تم روشن", toDark: "تغییر به تم تاریک" }, footer: { text: "© ۲۰۲۵ مسعود قاسمی (sorna-fast)." } }, de: { dir: "ltr", pageTitle: "Masoud Ghasemi", nav: { home: "Startseite", experience: "Erfahrung", projects: "Projekte", certificates: "Zertifikate", about: "Über mich", contact: "Kontakt" }, hero: { name: "Masoud Ghasemi", title: "Python Backend & KI-Ingenieur", subtitle: "Entwicklung skalierbarer APIs und KI-Modelle", cta1: "Berufserfahrung", cta2: "GitHub" }, experience: { title: "Berufserfahrung", item1: { title: "Django Backend-Entwickler", company: "Payvar Aufzug Unternehmen", date: "2025", desc: "Entwicklung eines umfassenden Workflow-Management-Systems mit Django sowie automatisierter Prozesse, die die operative Effizienz um 25% steigerten.", link: "Projekt ansehen: SornaFlow" }, item2: { title: "Django Backend-Entwickler", company: "Royal Clinic", date: "2025", desc: "Entwurf und Entwicklung eines kompletten Online-Terminbuchungssystems für eine medizinische Klinik mit HIPAA-konformer Datenverarbeitung.", link: "Projekt ansehen: Royal Clinic" }, item3: { title: "KI-Dozent", company: "Perjestegan Institut", date: "2025", desc: "Unterrichten von KI- und Python-Programmierkursen. Entwicklung umfassender Lehrpläne zu ML-Grundlagen, neuronalen Netzen und praktischen Implementierungen.", link: "Beispielprojekt: Immobilienpreisvorhersage" }, item4: { title: "KI- & Softwareingenieur", company: "Industrie-, Bergbau- und Handelsorganisation der Provinz Khuzestan", date: "Gegenwart - 2026", desc: "Mitarbeit an der Entwicklung eines KI-gestützten intelligenten Systems zur Unterstützung der digitalen Transformation der Bergbauindustrie, beginnend in der Provinz Khuzestan mit der Vision einer landesweiten Umsetzung.", bullet1: "Entwicklung eines KI-gestützten Wissenssystems auf Basis von Bergbaugesetzen, Vorschriften und domänenspezifischem Wissen zur intelligenten Beratung von Fachleuten, Unternehmen und Interessengruppen der Branche.", bullet2: "Integration statistischer Daten und Brancheninformationen zur Ermöglichung intelligenter Analysen, Überwachung und datengesteuerter Erkenntnisse.", bullet3: "Entwicklung eines intelligenten Assistenten, der domänenspezifische Anfragen beantworten und Entscheidungsprozesse durch regulatorisches Wissen und Datenanalyse unterstützen kann.", link: "LinkedIn-Beitrag ansehen: Bijan-Projekt" } }, projects: { title: "Projekte", viewAll: "Mehr Projekte →", viewCode: "Code ansehen →", items: [{ name: "utkface-deep-learning-service", desc: "Ein Gesichtserkennungsprojekt zur Vorhersage von Alter, Geschlecht, Ethnie usw. Das Projekt ist im Aufbau.", tags: ["Deep Learning", "TensorFlow", "CNN", "FastAPI"], url: "https://github.com/sorna-fast/utkface-deep-learning-service" }, { name: "TB Röntgen-Thorax-Klassifikator", desc: "Deep-Learning-Modell zur Tuberkulose-Erkennung mit CNN-Architektur, 99,5% Genauigkeit und 0,999 AUC-Wert.", tags: ["Deep Learning", "TensorFlow", "Tuberkulose", "Computer Vision", "Medizinische KI", "CNN"], url: "https://github.com/sorna-fast/tb-chest-xray-classifier" }, { name: "super-resolution-cnn-cifar10", desc: "Transformation von 16×16 niedrigauflösenden Bildern in 32×32 hochqualitative Versionen mit Deep Learning.", tags: ["Computer Vision", "Deep Learning", "Super-Resolution", "TensorFlow"], url: "https://github.com/sorna-fast/super-resolution-cnn-cifar10" }, { name: "EuroSAT CNN-Klassifikator", desc: "Satellitenbildklassifikation mit CNN — EuroSAT-Dataset, Deep-Learning-Modell mit 96,4% Genauigkeit bei der Landnutzungserkennung.", tags: ["Python", "TensorFlow", "CNN", "Data Augmentation", "Bildverarbeitung"], url: "https://github.com/sorna-fast/eurosat-cnn-classifier" }, { name: "Betrugserkennung", desc: "Vorhersage von Transaktionsbetrug mit Klassifikationsverfahren wie Gradient Boosting. Genauigkeit: 98% AUC-ROC.", tags: ["NumPy", "Pandas", "Gradient Boosting", "Random Forest", "Streamlit"], url: "https://github.com/sorna-fast/fraud-detection" }, { name: "Django Online-Shop", desc: "Website-Projekt mit Fokus auf Backend-Programmierung mit verschiedenen Funktionen.", tags: ["Django", "Ajax", "MySQL", "HTML/CSS"], url: "https://github.com/sorna-fast/django-online-shop" }, { name: "media-database-cs50sql", desc: "Abschlussprojekt für CS50 SQL — eine normalisierte Mediendatenbank zur Verwaltung von Filmen, Serien, Mitwirkenden, Nutzern und Kommentaren.", tags: ["SQL", "SQL-SERVER", "SQL-Queries", "SQL-Schema"], url: "https://github.com/sorna-fast/media-database-cs50sql" }, { name: "food-store-database-mongodb", desc: "Lebensmittelgeschäft-Datenbank mit allen Bestellungen und Datenbankeinträgen.", tags: ["MongoDB", "NoSQL-Datenbank", "NoSQL-Queries"], url: "https://github.com/sorna-fast/food-store-database-mongodb" }] }, certificates: { title: "Zertifikate", pause: "⏸ Pause", play: "▶ Abspielen", speed: "Schneller", slow: "Langsamer", viewAll: "Alle Zertifikate auf GitHub ansehen →", allBtn: "Alle Zertifikate", error: "⚠️ Fehler beim Laden", notFound: "Keine Zertifikate gefunden", tryAll: "Wählen Sie „Alle Zertifikate“" }, about: { title: "Über mich", role: "Backend & KI-Entwickler", bio: "Implementierung skalierbarer APIs, Datenbankmanagement und Entwicklung robuster Architekturen mit Python.<br>Nachgewiesene Erfahrung beim Aufbau von Machine-Learning-Modellen mit über 98% Genauigkeit in Bildverarbeitung und medizinischer Diagnostik mit TensorFlow, Keras und Scikit-learn.<br>Interessiert an der Zusammenarbeit in innovativen Teams zur Entwicklung intelligenter und skalierbarer Systeme in den Bereichen Datenanalyse und Backend-Dienste.", education: { title: "Hochschulbildung", degree: "Student der Informatik", university: "Payam Noor Universität", level: "Bachelor (B.Sc.) - Laufend", period: "2023 - Gegenwart" }, skillsTitle: "Kernkompetenzen", skills: ["Python", "Django", "FastAPI", "Ajax", "TensorFlow/Keras", "Scikit-Learn", "SQL/SQLAlchemy", "MongoDB", "Pandas", "NumPy", "Datenanalyse", "Git", "Docker"] }, contact: { title: "Kontakt", email: "E-Mail", phone: "Telefon" }, theme: { toLight: "Zum hellen Design wechseln", toDark: "Zum dunklen Design wechseln" }, footer: { text: "© 2025 Masoud Ghasemi (sorna-fast)." } } };
let currentLang = storage.get("site-lang") || "en";
function getTranslation(t) {
  const n = String(t).split("."), a = (i) => {
    let s = i;
    for (let l = 0; l < n.length; l++) {
      if (!s || s[n[l]] === void 0) return;
      s = s[n[l]];
    }
    return s;
  }, o = a(translations[currentLang]);
  if (o !== void 0) return o;
  const r = a(translations.en);
  return r !== void 0 ? r : t;
}
function ensurePersianFont() {
  if (document.getElementById("persian-font")) return;
  const t = document.createElement("link");
  t.id = "persian-font", t.rel = "stylesheet", t.href = "https://fonts.googleapis.com/css2?family=Vazirmatn:wght@300;400;500;600;700;800&display=swap", document.head.appendChild(t);
}
function applyLanguage(t) {
  translations[t] || (t = "en");
  const n = t !== currentLang;
  currentLang = t, storage.set("site-lang", t);
  const a = translations[t];
  document.documentElement.setAttribute("dir", a.dir), document.documentElement.setAttribute("lang", t), document.title = a.pageTitle || "Masoud Ghasemi", a.dir === "rtl" && ensurePersianFont(), document.querySelectorAll("[data-i18n]").forEach(((i) => {
    const s = getTranslation(i.getAttribute("data-i18n"));
    s != null && (i.tagName === "INPUT" || i.tagName === "TEXTAREA" ? i.placeholder = s : i.innerHTML = s);
  })), document.querySelectorAll(".lang-btn").forEach(((i) => {
    i.classList.toggle("active", i.dataset.lang === t);
  })), syncThemeToggleLabels();
  const o = document.querySelector('.hero p[data-i18n="hero.subtitle"]');
  o && o.setAttribute("data-text", getTranslation("hero.subtitle")), populateContent(), n && Reveal.setupBioLines();
  const r = window._certSliderInstance;
  r && r.syncLabels();
}
function initLanguageSwitcher() {
  const t = document.getElementById("langSwitcher");
  t && t.querySelectorAll(".lang-btn").forEach(((n) => {
    on(n, "click", (() => applyLanguage(n.dataset.lang)));
  })), applyLanguage(currentLang);
}
function populateContent() {
  const t = translations[currentLang], n = document.getElementById("skillsList");
  n && !n.childElementCount && (n.innerHTML = translations.en.about.skills.map(((o) => '<span class="skill-item">' + o + "</span>")).join(""));
  const a = document.getElementById("projectsGrid");
  a && (a.innerHTML = t.projects.items.map(((o) => '<div class="project-card"><h3>' + o.name + "</h3><p>" + o.desc + '</p><div class="tags">' + o.tags.map(((r) => '<span class="tag">' + r + "</span>")).join("") + '</div><a href="' + o.url + '" target="_blank" rel="noopener noreferrer" class="project-link">' + t.projects.viewCode + "</a></div>")).join(""), initTilt());
}
translations[currentLang] || (currentLang = "en");
const Stars = /* @__PURE__ */ (function() {
  const t = ["small", "small", "small", "small", "medium", "medium", "large"], n = [], a = (o) => {
    const r = o.closest("section");
    if (!r) return;
    const i = r.offsetWidth || window.innerWidth, s = r.offsetHeight || 600, l = clamp(Math.floor(i * s / 6e3), 12, 260), m = document.createDocumentFragment();
    for (let u = 0; u < l; u++) {
      const c = document.createElement("div");
      c.className = "star " + t[Math.random() * t.length | 0], c.style.left = (100 * Math.random()).toFixed(2) + "%", c.style.top = (100 * Math.random()).toFixed(2) + "%", c.style.animationDelay = (5 * Math.random()).toFixed(2) + "s", c.style.animationDuration = (2 + 3 * Math.random()).toFixed(2) + "s", m.appendChild(c);
    }
    o.textContent = "", o.appendChild(m);
  };
  return { init() {
    injectStyle("stars-styles", ".stars{contain:layout paint style}.stars.is-idle .star{animation-play-state:paused}"), document.querySelectorAll("#about .stars, #contact .stars").forEach(((o) => {
      const r = o.closest("section");
      if (!r) return;
      const i = { container: o, section: r, built: false, w: 0, h: 0 };
      n.push(i), Visibility.watch(r, ((s) => {
        o.classList.toggle("is-idle", !s), s && !i.built && (a(o), i.built = true, i.w = r.offsetWidth, i.h = r.offsetHeight);
      }));
    })), on(window, "resize", debounce((() => {
      n.forEach(((o) => {
        if (!o.built) return;
        const r = o.section.offsetWidth, i = o.section.offsetHeight;
        (Math.abs(r - o.w) > 40 || Math.abs(i - o.h) > 120) && (o.w = r, o.h = i, a(o.container));
      }));
    }), 400), { passive: true });
  } };
})(), Reveal = (function() {
  injectStyle("reveal-styles", `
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
.reveal-visible{opacity:1!important;transform:translate(0) scale(1) rotateX(0)!important;filter:none!important;clip-path:circle(100% at 50% 50%)!important}
.reveal-visible[data-reveal="clip-reveal"]{clip-path:inset(0 0% 0 0)!important}
.section-title.reveal-hidden{opacity:0;transform:translateY(20px);filter:blur(2px);transition:opacity .5s ease,transform .5s ease}
.section-title.reveal-visible{opacity:1!important;transform:translateY(0)!important;filter:none!important;animation:glitchText .4s ease .1s}
@keyframes glitchText{0%,100%{text-shadow:none}20%{text-shadow:2px 0 var(--accent),-2px 0 #ff6b6b}40%{text-shadow:-2px 0 var(--accent),2px 0 #ffc107}60%{text-shadow:1px 0 var(--accent),-1px 0 #ff6b6b}}
.section-title.reveal-hidden::after{transform:scaleX(0);transition:transform .6s cubic-bezier(.22,1,.36,1) .2s}
.section-title.reveal-visible::after{transform:scaleX(1)!important}
.timeline::before{transform-origin:top center;transition:transform 1.2s cubic-bezier(.22,1,.36,1)}
.timeline.reveal-hidden::before{transform:scaleY(0)}
.timeline.reveal-visible::before{transform:scaleY(1)!important}
.bio-line{display:block;opacity:0;transform:translateY(15px);filter:blur(2px);transition:opacity .5s ease,transform .5s ease}
.bio-line.reveal-visible{opacity:1!important;transform:translateY(0)!important;filter:none!important}
.contact-item.reveal-hidden{transform:translateY(40px);opacity:0;filter:blur(3px);transition:opacity .5s ease,transform .5s ease}
.contact-item.reveal-visible{opacity:1!important;transform:translateY(0)!important;filter:none!important}
.filter-btn.reveal-hidden{transform:perspective(400px) rotateY(-90deg);opacity:0;transition:transform .5s cubic-bezier(.22,1,.36,1),opacity .3s ease}
.filter-btn.reveal-visible{transform:perspective(400px) rotateY(0)!important;opacity:1!important}
@media (prefers-reduced-motion: reduce){
.reveal-hidden,.bio-line.reveal-hidden,.filter-btn.reveal-hidden,.timeline-marker.reveal-hidden,.section-title.reveal-hidden,.timeline.reveal-hidden::before,.timeline-item.reveal-hidden::before{opacity:1!important;transform:none!important;filter:none!important;clip-path:none!important;animation:none!important;transition:none!important}
}`);
  const t = new IntersectionObserver(((i) => {
    i.forEach(((s) => {
      s.isIntersecting && (s.target.classList.add("reveal-visible"), s.target.classList.remove("reveal-hidden"), t.unobserve(s.target));
    }));
  }), { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }), n = (i) => {
    reduceMotion() ? i.classList.add("reveal-visible") : (i.classList.add("reveal-hidden"), t.observe(i));
  }, a = [[".section-title", "fade-up", 0], [".timeline", "fade-in", 0], [".timeline-item", "fade-up", 120], [".timeline-marker", "scale-in", 120], [".timeline-content", "fade-up", 120], [".timeline-header", "fade-up", 0], [".timeline-desc", "fade-up", 60], [".timeline-links", "fade-up", 100], [".project-card", "tilt-up", 80], [".contact-item", "fade-up", 80], [".profile-img", "scale-in", 0], [".about-text > h3", "fade-up", 0], [".education-item", "fade-left", 100], [".skill-item", "scale-in", 50], [".about-content", "fade-up", 0], [".filter-btn", "scale-in", 40], [".view-all-link", "fade-up", 0], [".slider-controls", "fade-up", 0]], o = () => {
    a.forEach(((i) => {
      document.querySelectorAll(i[0]).forEach(((s, l) => {
        s.hasAttribute("data-reveal") || (s.setAttribute("data-reveal", i[1]), i[2] > 0 && (s.style.transitionDelay = Math.min(l * i[2], 500) + "ms"), n(s));
      }));
    }));
  }, r = () => {
    const i = document.querySelector(".about-text > p");
    if (!i) return;
    const s = i.innerHTML.split("<br>");
    i.textContent = "", s.forEach(((l, m) => {
      const u = document.createElement("span");
      u.className = "bio-line", u.innerHTML = l, u.style.transitionDelay = 120 * m + "ms", i.appendChild(u), n(u);
    }));
  };
  return { init() {
    document.querySelectorAll("[data-reveal]").forEach(n), o(), r();
  }, refresh: o, setupBioLines: r };
})();
function initMagnetic() {
  if (!hasHover() || reduceMotion()) return;
  injectStyle("magnetic-styles", ".magnetic{transition:transform .3s cubic-bezier(.22,1,.36,1)}");
  const t = /* @__PURE__ */ new WeakSet();
  let n = [], a = true, o = false, r = 0, i = 0;
  const s = () => {
    document.querySelectorAll(".btn, .project-link, .control-btn").forEach(((c) => {
      t.has(c) || (t.add(c), c.classList.add("magnetic"), n.push({ el: c, rect: null, moved: false }));
    })), a = true;
  }, l = () => {
    o = false, a && (n = n.filter(((d) => d.el.isConnected)), n.forEach(((d) => {
      d.rect = d.el.getBoundingClientRect();
    })), a = false);
    const c = window.innerHeight, e = window.innerWidth;
    for (let d = 0; d < n.length; d++) {
      const A = n[d], T = A.rect;
      if (!T || T.bottom < -80 || T.top > c + 80 || T.right < -80 || T.left > e + 80) {
        A.moved && (A.el.style.transform = "", A.moved = false);
        continue;
      }
      const k = T.left + T.width / 2, R = T.top + T.height / 2, h = r - k, b = i - R, E = Math.sqrt(h * h + b * b);
      if (E < 80 && E > 1e-3) {
        const P = 12 * (1 - E / 80);
        A.el.style.transform = "translate(" + (h / E * P).toFixed(2) + "px," + (b / E * P).toFixed(2) + "px)", A.moved = true;
      } else A.moved && (A.el.style.transform = "", A.moved = false);
    }
  };
  on(document, "pointermove", ((c) => {
    c.pointerType !== "touch" && (r = c.clientX, i = c.clientY, o || (o = true, raf(l)));
  }), { passive: true });
  const m = () => {
    a = true;
  };
  on(window, "scroll", m, { passive: true }), on(window, "resize", m, { passive: true });
  let u = false;
  new MutationObserver((() => {
    u || (u = true, idle((() => {
      u = false, s();
    }), 400));
  })).observe(document.body, { childList: true, subtree: true }), s();
}
const Tilt = { items: [], bound: false };
function initTilt() {
  hasHover() && !reduceMotion() && (injectStyle("tilt-styles", `
.project-card{transform-style:preserve-3d;perspective:800px}
.project-card .tilt-inner{transition:transform .15s ease-out;transform-style:preserve-3d}`), Tilt.items = Tilt.items.filter(((t) => t.card.isConnected)), document.querySelectorAll(".project-card").forEach(((t) => {
    if (t.dataset.tiltBound === "1") return;
    t.dataset.tiltBound = "1";
    let n = t.querySelector(".tilt-inner");
    if (!n) {
      for (n = document.createElement("div"), n.className = "tilt-inner"; t.firstChild; ) n.appendChild(t.firstChild);
      t.appendChild(n);
    }
    let a = null, o = false, r = 0, i = 0;
    const s = () => {
      if (o = false, !a) return;
      const l = (r - a.left) / a.width, m = (i - a.top) / a.height;
      n.style.transform = "rotateX(" + (-12 * (m - 0.5)).toFixed(2) + "deg) rotateY(" + (12 * (l - 0.5)).toFixed(2) + "deg) translateZ(20px)";
    };
    Tilt.items.push({ card: t, reset: () => {
      a = null;
    } }), on(t, "pointerenter", ((l) => {
      l.pointerType !== "touch" && (a = t.getBoundingClientRect());
    })), on(t, "pointermove", ((l) => {
      l.pointerType !== "touch" && (a || (a = t.getBoundingClientRect()), r = l.clientX, i = l.clientY, o || (o = true, raf(s)));
    }), { passive: true }), on(t, "pointerleave", (() => {
      a = null, n.style.transform = "";
    }));
  })), Tilt.bound || (Tilt.bound = true, on(window, "scroll", (() => {
    Tilt.items.forEach(((t) => t.reset()));
  }), { passive: true })));
}
function escapeHtml(t) {
  return String(t).replace(/[&<>"']/g, ((n) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[n]));
}
async function fetchJson(t, n) {
  const a = new AbortController(), o = setTimeout((() => a.abort()), n || 9e3);
  try {
    const r = await fetch(t, { signal: a.signal, headers: { Accept: "application/vnd.github+json" } });
    if (r.status === 403) {
      const i = await r.json().catch((() => ({})));
      throw new Error("GitHub API Rate Limit (403): " + (i.message || "Try again in 1 hour"));
    }
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.json();
  } finally {
    clearTimeout(o);
  }
}
async function mapLimit(t, n, a) {
  const o = new Array(t.length);
  let r = 0;
  return await Promise.all(new Array(Math.min(n, t.length)).fill(0).map((async () => {
    for (; r < t.length; ) {
      const i = r++;
      o[i] = await a(t[i]);
    }
  }))), o;
}
const CERT_CACHE_KEY = "cert-cache-v1", CERT_CACHE_TTL = 9e5;
class CertificateSlider {
  constructor() {
    this.slider = document.getElementById("certSlider"), this.section = document.getElementById("certificates"), this.slider && (this.isPaused = false, this.fast = false, this.speed = 90, this.allCertificates = [], this.filteredCertificates = [], this.errorMessage = null, this.inView = false, this.ready = false, window._certSliderInstance = this, injectStyle("cert-slider-styles", `
.certificates-track.is-paused{animation-play-state:paused}
.cert-pdf{display:flex;align-items:center;justify-content:center;height:100%;flex-direction:column}
.cert-pdf span:first-child{font-size:1.5rem;color:var(--accent)}
.cert-pdf span:last-child{font-size:.75rem;color:var(--text-muted)}`), this.setupControls(), this.setupDelegation(), Visibility.watch(this.section, ((n) => {
      this.inView = n, this.updateAnimation();
    })), on(document, "visibilitychange", (() => this.updateAnimation())), MQ.reduce.addEventListener("change", (() => this.updateAnimation())), whenNear(this.section, (() => this.init()), "420px 0px"));
  }
  async init() {
    this.ready || (this.ready = true, await this.loadCertificates(), this.setupFilters(), this.render());
  }
  readCache() {
    try {
      const n = sessionStorage.getItem(CERT_CACHE_KEY);
      if (!n) return null;
      const a = JSON.parse(n);
      return !a || !Array.isArray(a.items) || Date.now() - a.t > 9e5 ? null : a.items;
    } catch {
      return null;
    }
  }
  writeCache(n) {
    try {
      sessionStorage.setItem(CERT_CACHE_KEY, JSON.stringify({ t: Date.now(), items: n }));
    } catch {
    }
  }
  async loadCertificates() {
    const n = this.readCache();
    if (n && n.length) return this.allCertificates = n, void (this.filteredCertificates = n.slice());
    const a = "https://api.github.com/repos/sorna-fast/sorna-fast/contents/";
    try {
      const o = (await fetchJson(a + "Certificate")).filter(((i) => i.type === "dir"));
      if (!o.length) return void (this.errorMessage = "No certificate folders found");
      const r = (await mapLimit(o, 4, (async (i) => {
        try {
          return (await fetchJson(a + i.path)).filter(((s) => /\.(jpg|jpeg|png|gif|webp|pdf)$/i.test(s.name))).map(((s) => ({ name: s.name.replace(/\.[^/.]+$/, ""), url: s.html_url, downloadUrl: /\.pdf$/i.test(s.name) ? null : s.download_url, type: /\.pdf$/i.test(s.name) ? "pdf" : "image", org: this.normalizeOrg(i.name) })));
        } catch {
          return [];
        }
      }))).reduce(((i, s) => i.concat(s)), []);
      if (!r.length) return void (this.errorMessage = "No PDF/Image files found");
      this.allCertificates = r, this.filteredCertificates = r.slice(), this.writeCache(r);
    } catch (o) {
      this.errorMessage = "Failed: " + (o && o.message ? o.message : o);
    }
  }
  normalizeOrg(n) {
    return { "Iran-Technical-and-Vocational-Training-Organization-(TVTO)": "TVTO", "LINKEDIN-LEARNING": "LinkedIn", "MSRT-of-Iran": "MSRT", CS50: "Harvard", "IRAN-DIGITAL": "Iran Digital", "Urbino-Carlo": "Urbino", intellipaat: "Intellipaat", Daneshjooyar: "Daneshjooyar", Faraders: "Faraders", Kaggle: "Kaggle" }[n] || n.replace(/[-_]/g, " ");
  }
  setupFilters() {
    if (!this.allCertificates.length) return;
    const n = document.querySelector(".filter-buttons");
    if (!n) return;
    const a = Array.from(new Set(this.allCertificates.map(((i) => i.org)))), o = document.createDocumentFragment(), r = document.createElement("button");
    r.type = "button", r.className = "filter-btn active", r.dataset.org = "all", r.textContent = getTranslation("certificates.allBtn"), o.appendChild(r), a.forEach(((i) => {
      const s = document.createElement("button");
      s.type = "button", s.className = "filter-btn", s.dataset.org = i.toLowerCase(), s.textContent = i, o.appendChild(s);
    })), n.textContent = "", n.appendChild(o), Reveal.refresh(), on(n, "click", ((i) => {
      const s = i.target.closest(".filter-btn");
      s && n.contains(s) && (n.querySelectorAll(".filter-btn").forEach(((l) => l.classList.remove("active"))), s.classList.add("active"), this.filter(s.dataset.org));
    }));
  }
  setupControls() {
    const n = document.getElementById("pauseBtn"), a = document.getElementById("speedBtn");
    n && on(n, "click", (() => {
      this.isPaused = !this.isPaused, this.syncLabels(), this.updateAnimation();
    })), a && on(a, "click", (() => {
      this.fast = !this.fast, this.syncLabels(), this.updateAnimation();
    }));
  }
  setupDelegation() {
    on(this.slider, "click", ((n) => {
      const a = n.target.closest(".certificate-card");
      a && a.dataset.url && window.open(a.dataset.url, "_blank", "noopener");
    }));
  }
  syncLabels() {
    const n = document.getElementById("pauseBtn"), a = document.getElementById("speedBtn");
    n && (n.textContent = getTranslation(this.isPaused ? "certificates.play" : "certificates.pause")), a && (a.textContent = getTranslation(this.fast ? "certificates.slow" : "certificates.speed"));
  }
  filter(n) {
    this.filteredCertificates = n === "all" ? this.allCertificates.slice() : this.allCertificates.filter(((a) => a.org.toLowerCase() === n)), this.render();
  }
  showMessage(n, a) {
    this.slider.classList.add("slider-message-wrap"), this.slider.innerHTML = '<div class="slider-message ' + (a || "info") + '">' + n + "</div>";
  }
  render() {
    if (this.slider.classList.remove("slider-message-wrap"), this.errorMessage) return void this.showMessage("<h3>" + getTranslation("certificates.error") + "</h3><p>" + escapeHtml(this.errorMessage) + "</p>", "error");
    if (!this.filteredCertificates.length) return void this.showMessage("<h3>" + getTranslation("certificates.notFound") + "</h3><p>" + getTranslation("certificates.tryAll") + "</p>", "info");
    const n = this.filteredCertificates.map(((a) => {
      const o = escapeHtml(a.name), r = escapeHtml(a.org.toUpperCase()), i = a.downloadUrl ? '<img src="' + a.downloadUrl + '" alt="' + o + '" loading="lazy" decoding="async">' : '<div class="cert-pdf"><span>📄</span><span>PDF</span></div>';
      return '<div class="certificate-card" data-url="' + escapeHtml(a.url) + '"><div class="cert-preview">' + i + '</div><span class="org-tag">' + r + "</span><h4>" + o + '</h4><span class="cert-type">' + a.type.toUpperCase() + "</span></div>";
    })).join("");
    this.slider.innerHTML = n + n, this.updateAnimation();
  }
  updateAnimation() {
    if (!this.slider || this.slider.classList.contains("slider-message-wrap")) return;
    const n = Math.max(35, 4 * this.filteredCertificates.length);
    this.speed = this.fast ? 35 : n, this.slider.style.animationDuration = this.speed + "s";
    const a = !this.isPaused && this.inView && !document.hidden && !reduceMotion();
    this.slider.classList.toggle("is-paused", !a);
  }
}
function initCursorGrid() {
  const t = document.querySelector(".experience");
  if (!t || reduceMotion()) return;
  const n = document.createElement("canvas");
  n.className = "cursor-grid-canvas", n.setAttribute("aria-hidden", "true"), n.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;border-radius:inherit", t.insertBefore(n, t.firstChild);
  const a = n.getContext("2d", { alpha: true });
  if (!a) return void n.remove();
  const o = { dark: { color: "#64ffda", maxOpacity: 0.5, gridOpacity: 0.04, fillOpacity: 0.03 }, light: { color: "#1d4ed8", maxOpacity: 0.9, gridOpacity: 0.08, fillOpacity: 0.12 } }, r = { cellSize: isMobile() ? 100 : 70, radius: 180, holdTime: 400, fadeDuration: 800, lineWidth: 1.2, pulseSpeed: 600 };
  let i = [100, 255, 218];
  const s = () => {
    const M = o[getTheme()] || o.dark;
    r.color = M.color, r.maxOpacity = M.maxOpacity, r.gridOpacity = M.gridOpacity, r.fillOpacity = M.fillOpacity, i = hexToRgb255(r.color);
  };
  s();
  let l = 1, m = 0, u = 0, c = 0, e = 0, d = 0, A = 0, T = new Float32Array(0), k = new Float64Array(0);
  const R = [];
  let h = false, b = false, E = 0;
  const P = () => {
    l = Math.min(window.devicePixelRatio || 1, isMobile() ? 1.25 : 1.75), d = t.offsetWidth, A = t.offsetHeight, n.width = Math.max(1, Math.round(d * l)), n.height = Math.max(1, Math.round(A * l)), n.style.width = d + "px", n.style.height = A + "px", a.setTransform(l, 0, 0, l, 0, 0), m = Math.ceil(d / r.cellSize) + 1, u = Math.ceil(A / r.cellSize) + 1, c = (d - m * r.cellSize) / 2, e = (A - u * r.cellSize) / 2, T = new Float32Array(m * u), k = new Float64Array(m * u);
  }, I = (M) => [c + M % m * r.cellSize + r.cellSize / 2, e + Math.floor(M / m) * r.cellSize + r.cellSize / 2], L = (M) => {
    const B = Math.min(M - E, 50);
    E = M, a.clearRect(0, 0, d, A);
    const O = i[0], U = i[1], v = i[2];
    if (r.gridOpacity > 0) {
      a.strokeStyle = "rgba(" + O + "," + U + "," + v + "," + r.gridOpacity + ")", a.lineWidth = 1, a.beginPath();
      for (let g = 0; g <= m; g++) {
        const S = Math.round(c + g * r.cellSize) + 0.5;
        a.moveTo(S, 0), a.lineTo(S, A);
      }
      for (let g = 0; g <= u; g++) {
        const S = Math.round(e + g * r.cellSize) + 0.5;
        a.moveTo(0, S), a.lineTo(d, S);
      }
      a.stroke();
    }
    for (let g = R.length - 1; g >= 0; g--) {
      const S = R[g], w = (M - S.t0) / 1e3 * r.pulseSpeed;
      if (w > Math.hypot(d, A)) {
        R.splice(g, 1);
        continue;
      }
      const F = r.cellSize, X = Math.max(0, Math.floor((S.x - w - F - c) / r.cellSize)), W = Math.min(m - 1, Math.floor((S.x + w + F - c) / r.cellSize)), K = Math.max(0, Math.floor((S.y - w - F - e) / r.cellSize)), Q = Math.min(u - 1, Math.floor((S.y + w + F - e) / r.cellSize));
      for (let ee = K; ee <= Q; ee++) for (let Z = X; Z <= W; Z++) {
        const te = ee * m + Z, Y = I(te), $ = Math.hypot(Y[0] - S.x, Y[1] - S.y);
        Math.abs($ - w) < F / 2 && r.maxOpacity > T[te] && (T[te] = r.maxOpacity, k[te] = M);
      }
    }
    let _ = R.length > 0;
    const N = B / Math.max(r.fadeDuration, 16), G = r.cellSize / 2, q = r.cellSize - 1;
    for (let g = 0; g < T.length; g++) {
      let S = T[g];
      if (S <= 0 || M - k[g] > r.holdTime && (S = Math.max(0, S - N), T[g] = S, S <= 0)) continue;
      _ = true;
      const w = I(g), F = a.createRadialGradient(w[0], w[1], 0.1 * G, w[0], w[1], r.cellSize);
      F.addColorStop(0, "rgba(" + O + "," + U + "," + v + "," + S + ")"), F.addColorStop(1, "rgba(" + O + "," + U + "," + v + ",0)"), a.beginPath(), a.rect(w[0] - G + 0.5, w[1] - G + 0.5, q, q), r.fillOpacity > 0 && (a.fillStyle = "rgba(" + O + "," + U + "," + v + "," + S * r.fillOpacity + ")", a.fill()), a.strokeStyle = F, a.lineWidth = r.lineWidth, a.stroke();
    }
    _ && b && !document.hidden || (h = false, Ticker.remove(L), r.gridOpacity <= 0 && a.clearRect(0, 0, d, A));
  }, D = () => {
    h || !b || document.hidden || (h = true, E = performance.now(), Ticker.add(L));
  }, j = (M) => {
    const B = t.getBoundingClientRect();
    return [M.clientX - B.left, M.clientY - B.top];
  };
  on(t, "pointermove", ((M) => {
    if (!b) return;
    const B = j(M);
    ((O, U) => {
      const v = r.radius, _ = performance.now(), N = Math.max(0, Math.floor((O - v - c) / r.cellSize)), G = Math.min(m - 1, Math.floor((O + v - c) / r.cellSize)), q = Math.max(0, Math.floor((U - v - e) / r.cellSize)), g = Math.min(u - 1, Math.floor((U + v - e) / r.cellSize));
      for (let w = q; w <= g; w++) for (let F = N; F <= G; F++) {
        const X = w * m + F, W = I(X), K = Math.hypot(W[0] - O, W[1] - U);
        if (K > v) continue;
        const Q = (S = 1 - K / v) * S * (3 - 2 * S) * r.maxOpacity;
        Q > T[X] ? (T[X] = Q, k[X] = _) : Q > 0 && (k[X] = _);
      }
      var S;
    })(B[0], B[1]), D();
  }), { passive: true }), on(t, "pointerdown", ((M) => {
    if (!b) return;
    const B = j(M);
    R.push({ x: B[0], y: B[1], t0: performance.now() }), D();
  }), { passive: true }), new ResizeObserver(debounce((() => {
    P(), D();
  }), 180)).observe(t), P(), Visibility.watch(t, ((M) => {
    b = M, M || (h = false, Ticker.remove(L));
  })), on(document, "visibilitychange", (() => {
    document.hidden && (h = false, Ticker.remove(L));
  })), onTheme((() => {
    s(), b && D();
  }));
}
function initClickSpark() {
  if (reduceMotion()) return;
  const t = 12, n = 25, a = 10, o = 500, r = 2, i = document.createElement("canvas");
  i.id = "click-spark-canvas", i.setAttribute("aria-hidden", "true"), i.style.cssText = "position:fixed;top:0;left:0;width:100vw;height:100vh;pointer-events:none;z-index:99998;display:block;user-select:none", document.body.appendChild(i);
  const s = i.getContext("2d");
  if (!s) return void i.remove();
  const l = [];
  let m = false, u = themeAccent();
  const c = () => {
    const d = Math.min(window.devicePixelRatio || 1, isMobile() ? 1.25 : 1.75);
    i.width = Math.round(window.innerWidth * d), i.height = Math.round(window.innerHeight * d), s.setTransform(d, 0, 0, d, 0, 0);
  };
  c(), on(window, "resize", debounce(c, 150), { passive: true });
  const e = (d) => {
    s.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (let T = l.length - 1; T >= 0; T--) {
      const k = l[T], R = d - k.startTime;
      if (R >= o) {
        l.splice(T, 1);
        continue;
      }
      const h = (A = R / o) * (2 - A), b = h * n, E = t * (1 - h), P = Math.cos(k.angle), I = Math.sin(k.angle);
      s.strokeStyle = u, s.globalAlpha = 1 - h, s.lineWidth = r, s.lineCap = "round", s.beginPath(), s.moveTo(k.x + b * P, k.y + b * I), s.lineTo(k.x + (b + E) * P, k.y + (b + E) * I), s.stroke();
    }
    var A;
    s.globalAlpha = 1, l.length || (m = false, Ticker.remove(e));
  };
  on(document, "click", ((d) => {
    if (document.hidden) return;
    u = themeAccent();
    const A = performance.now();
    for (let T = 0; T < a; T++) l.push({ x: d.clientX, y: d.clientY, angle: 2 * Math.PI * T / a, startTime: A });
    m || (m = true, Ticker.add(e));
  }), { passive: true }), on(document, "visibilitychange", (() => {
    document.hidden && (l.length = 0, m = false, Ticker.remove(e));
  }));
}
function initEducationPixelCard() {
  const t = document.querySelector(".education-item");
  if (!t || reduceMotion()) return;
  const n = { dark: ["#e6f1ff", "#e6f1ff", "#e6f1ff", "#e6f1ff", "#e6f1ff", "#e6f1ff", "#94a3b8", "#94a3b8", "#64748b", "#64748b"], light: ["#1d4ed8", "#1d4ed8", "#1d4ed8", "#1d4ed8", "#1d4ed8", "#1d4ed8", "#3b82f6", "#3b82f6", "#0b1220", "#0b1220"] }, a = () => n[getTheme()] || n.dark, o = isMobile() ? 10 : 6;
  class r {
    constructor(b, E, P, I) {
      this.x = b, this.y = E, this.color = P, this.speed = 0.025 * (0.8 * Math.random() + 0.1), this.size = 0, this.sizeStep = 0.4 * Math.random(), this.minSize = 0.5, this.maxSize = 1.5 * Math.random() + 0.5, this.delay = I, this.counter = 0, this.counterStep = 4 * Math.random() + 0.02 * I, this.isIdle = false, this.isReverse = false, this.isShimmer = false;
    }
    draw(b) {
      const E = 1 - 0.5 * this.size;
      b.fillStyle = this.color, b.fillRect(this.x + E, this.y + E, this.size, this.size);
    }
    appear(b) {
      this.isIdle = false, this.counter <= this.delay ? this.counter += this.counterStep : (this.size >= this.maxSize && (this.isShimmer = true), this.isShimmer ? this.shimmer() : this.size += this.sizeStep, this.draw(b));
    }
    disappear(b) {
      this.isShimmer = false, this.counter = 0, this.size <= 0 ? this.isIdle = true : (this.size -= 0.1, this.draw(b));
    }
    shimmer() {
      this.size >= this.maxSize ? this.isReverse = true : this.size <= this.minSize && (this.isReverse = false), this.size += this.isReverse ? -this.speed : this.speed;
    }
  }
  const i = document.createElement("canvas");
  i.className = "pixel-canvas", i.setAttribute("aria-hidden", "true"), i.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block", t.insertBefore(i, t.firstChild), Array.from(t.children).forEach(((h) => {
    h !== i && (h.style.position = "relative", h.style.zIndex = "1");
  }));
  const s = i.getContext("2d");
  if (!s) return void i.remove();
  let l = [], m = 0, u = 0, c = "disappear", e = false, d = false, A = 0;
  const T = () => {
    const h = t.getBoundingClientRect(), b = Math.floor(h.width), E = Math.floor(h.height);
    if (b < 2 || E < 2 || b === m && E === u) return;
    m = b, u = E, i.width = b, i.height = E, i.style.width = b + "px", i.style.height = E + "px";
    const P = a(), I = [];
    for (let L = 0; L < b; L += o) for (let D = 0; D < E; D += o) {
      const j = L - b / 2, M = D - E / 2, B = Math.sqrt(j * j + M * M);
      I.push(new r(L, D, P[Math.random() * P.length | 0], B));
    }
    l = I;
  }, k = (h) => {
    if (!d || document.hidden) return e = false, void Ticker.remove(k);
    if (h - A < 15.5) return;
    A = h, s.clearRect(0, 0, m, u);
    let b = true;
    for (let E = 0; E < l.length; E++) {
      const P = l[E];
      c === "appear" ? P.appear(s) : P.disappear(s), P.isIdle || (b = false);
    }
    b && (e = false, Ticker.remove(k));
  }, R = (h) => {
    c = h, d && !document.hidden && (e || (e = true, A = 0, Ticker.add(k)));
  };
  on(t, "pointerenter", ((h) => {
    h.pointerType !== "touch" && R("appear");
  })), on(t, "pointerleave", ((h) => {
    h.pointerType !== "touch" && R("disappear");
  })), on(t, "focusin", (() => R("appear"))), on(t, "focusout", ((h) => {
    t.contains(h.relatedTarget) || R("disappear");
  })), on(t, "touchstart", (() => R("appear")), { passive: true }), on(t, "touchend", (() => setTimeout((() => R("disappear")), 800)), { passive: true }), new ResizeObserver(debounce(T, 200)).observe(t), idle(T, 800), Visibility.watch(t, ((h) => {
    d = h, h ? l.length || T() : (e = false, Ticker.remove(k));
  })), onTheme((() => {
    const h = a();
    for (let b = 0; b < l.length; b++) l[b].color = h[Math.random() * h.length | 0];
    d && e && R(c);
  }));
}
function createGhostFibers(t) {
  const n = isMobile(), a = { dark: { lineColor: "#0d2b26", glowColor: "#1a6b5f", backgroundColor: "#0c1222", tintColor: "#8ab4f8", brightness: n ? 1.5 : 2, blueBoost: 1.1, glowIntensity: n ? 1.2 : 1.6, lightMode: 0, lightStrength: 0, canvasOpacity: n ? 0.4 : 0.6 }, light: { lineColor: "#dfe9fb", glowColor: "#b9d1f7", backgroundColor: "#f4f7fd", tintColor: "#a8c6f5", brightness: n ? 0.5 : 0.55, blueBoost: 1, glowIntensity: n ? 1 : 1.2, lightMode: 1, lightStrength: n ? 0.5 : 0.6, canvasOpacity: n ? 0.85 : 1 } }, o = { speed: n ? 0.15 : 0.2, scale: n ? 2.5 : 2, rotation: 0, rotationSpeed: n ? 0.15 : 0.25, layers: n ? 3 : 4, waveAmplitude: n ? 0.01 : 0.015, waveFrequency: n ? 2.5 : 3, waveSpeed: n ? 0.1 : 0.15, layerSpeed: n ? 0.06 : 0.08, twist: n ? 0.08 : 0.1, twistFrequency: n ? 4 : 5, twistSpeed: n ? 1 : 1.2, lineFrequency: n ? 4 : 5, lineSpacing: n ? 1.5 : 2, lineSharpness: n ? 12 : 16, glowFalloff: n ? 8 : 10, vignette: n ? 0.9 : 0.8, grain: n ? 0.02 : 0.04, fps: n ? 30 : 45 }, r = document.createElement("canvas");
  r.className = "ghost-fibers-canvas", r.setAttribute("aria-hidden", "true"), r.style.cssText = "position:absolute;top:0;left:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block", t.insertBefore(r, t.firstChild), Array.from(t.children).forEach(((v) => {
    v !== r && (v.style.position = "relative", v.style.zIndex = "1");
  }));
  const i = r.getContext("webgl2", { antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!i) return void r.remove();
  const s = (v, _) => {
    const N = i.createShader(v);
    return i.shaderSource(N, _), i.compileShader(N), i.getShaderParameter(N, i.COMPILE_STATUS) ? N : (i.deleteShader(N), null);
  }, l = s(i.VERTEX_SHADER, `#version 300 es
in vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }
`), m = s(i.FRAGMENT_SHADER, `#version 300 es
precision highp float;
uniform vec2 uResolution; uniform float uTime, uSpeed, uScale, uRotation, uLayers,
uWaveAmplitude, uWaveFrequency, uWaveSpeed, uLayerSpeed, uTwist, uTwistFrequency,
uTwistSpeed, uLineFrequency, uLineSpacing, uLineSharpness, uGlowFalloff, uGlowIntensity,
uBrightness, uBlueBoost, uVignette, uGrain, uRotationSpeed;
uniform vec3 uLineColor, uGlowColor, uBgColor, uTintColor;
uniform float uLightMode, uLightStrength;
out vec4 fragColor;
#define MAX_LAYERS 10
mat2 rotate2d(float angle){ float s=sin(angle), c=cos(angle); return mat2(c,-s,s,c); }
float grainHash(vec2 p){ p=floor(p); return fract(52.9829189*fract(dot(p, vec2(0.065,0.005)))); }
float layeredGrain(vec2 p){
vec2 point=mod(p+vec2(uTime*30.0,-uTime*21.0),1024.0);
vec2 r=mat2(0.8,-0.5,0.5,0.8)*point;
float g=0.40*grainHash(r)+0.25*grainHash(r*2.0+17.0)+0.20*grainHash(r*4.0+47.0)
+0.10*grainHash(r*8.0+113.0)+0.05*grainHash(r*16.0+191.0);
return g;
}
void main(){
vec2 resolution=max(uResolution,vec2(1.0));
vec2 uv=(2.0*gl_FragCoord.xy-resolution)/resolution.y;
float time=uTime*uSpeed;
vec3 backdrop=uBgColor;
vec3 centerTone=max(uLineColor*0.85567-uGlowColor*0.06186,vec3(0.0));
vec3 cloudTone=uLineColor*0.19588+uGlowColor*0.2268;
vec2 p=uv/max(uScale,0.05);
p=rotate2d(radians(uRotation)+time*uRotationSpeed)*p;
vec3 color=vec3(0.0);
for(int index=0; index<MAX_LAYERS; index++){
float fi=float(index)+1.0;
if(fi>uLayers) break;
p+=uWaveAmplitude*sin(p.yx*fi*uWaveFrequency+time*(uWaveSpeed+fi*uLayerSpeed));
float radius=length(p);
float polarAngle=atan(p.y,p.x);
polarAngle+=sin(radius*uTwistFrequency-time*uTwistSpeed+fi)*uTwist;
p=vec2(cos(polarAngle),sin(polarAngle))*radius;
float lines=abs(sin(p.x*(uLineFrequency+fi*uLineSpacing)+sin(p.y*3.0+time)));
lines=pow(max(0.0,1.0-lines),uLineSharpness);
color+=uLineColor*lines/fi;
float glow=exp(-uGlowFalloff*abs(sin(p.x*3.0+time+fi)));
color+=uGlowColor*glow*uGlowIntensity/(fi*2.0);
}
float center=exp(-2.2*dot(uv,uv));
color+=centerTone*center;
float cloud=exp(-1.5*length(uv+vec2(sin(time*0.3)*0.25,cos(time*0.25)*0.18)));
color+=cloudTone*cloud;
float vignette=1.0-smoothstep(0.35,1.45,length(uv));
color*=mix(1.0-uVignette,1.0,vignette);
vec3 tone=1.0-exp(-color*uBrightness);
tone.b*=uBlueBoost;
vec3 darkOutput=backdrop+tone;
float lightAmount=1.0-exp(-length(color)*uLightStrength);
vec3 lightOutput=mix(backdrop,uTintColor,clamp(lightAmount,0.0,1.0));
vec3 outputColor=mix(darkOutput,lightOutput,uLightMode);
float noise=(layeredGrain(gl_FragCoord.xy)-0.5)*uGrain;
outputColor=clamp(outputColor+noise,0.0,1.0);
fragColor=vec4(outputColor,1.0);
}`);
  if (!l || !m) return void r.remove();
  const u = i.createProgram();
  if (i.attachShader(u, l), i.attachShader(u, m), i.linkProgram(u), i.deleteShader(l), i.deleteShader(m), !i.getProgramParameter(u, i.LINK_STATUS)) return void r.remove();
  i.useProgram(u);
  const c = i.createBuffer();
  i.bindBuffer(i.ARRAY_BUFFER, c), i.bufferData(i.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), i.STATIC_DRAW);
  const e = i.getAttribLocation(u, "position");
  i.enableVertexAttribArray(e), i.vertexAttribPointer(e, 2, i.FLOAT, false, 0, 0);
  const d = {}, A = i.getProgramParameter(u, i.ACTIVE_UNIFORMS);
  for (let v = 0; v < A; v++) {
    const _ = i.getActiveUniform(u, v);
    _ && (d[_.name] = i.getUniformLocation(u, _.name));
  }
  const T = () => {
    const v = a[getTheme()] || a.dark;
    i.uniform3fv(d.uLineColor, hexToRgb01(v.lineColor)), i.uniform3fv(d.uGlowColor, hexToRgb01(v.glowColor)), i.uniform3fv(d.uBgColor, hexToRgb01(v.backgroundColor)), i.uniform3fv(d.uTintColor, hexToRgb01(v.tintColor)), i.uniform1f(d.uBrightness, v.brightness), i.uniform1f(d.uBlueBoost, v.blueBoost), i.uniform1f(d.uGlowIntensity, v.glowIntensity), i.uniform1f(d.uLightMode, v.lightMode), i.uniform1f(d.uLightStrength, v.lightStrength), r.style.opacity = String(v.canvasOpacity);
  }, k = () => {
    i.uniform1f(d.uSpeed, o.speed), i.uniform1f(d.uScale, o.scale), i.uniform1f(d.uRotation, o.rotation), i.uniform1f(d.uRotationSpeed, o.rotationSpeed), i.uniform1f(d.uLayers, clamp(Math.round(o.layers), 1, 10)), i.uniform1f(d.uWaveAmplitude, o.waveAmplitude), i.uniform1f(d.uWaveFrequency, o.waveFrequency), i.uniform1f(d.uWaveSpeed, o.waveSpeed), i.uniform1f(d.uLayerSpeed, o.layerSpeed), i.uniform1f(d.uTwist, o.twist), i.uniform1f(d.uTwistFrequency, o.twistFrequency), i.uniform1f(d.uTwistSpeed, o.twistSpeed), i.uniform1f(d.uLineFrequency, o.lineFrequency), i.uniform1f(d.uLineSpacing, o.lineSpacing), i.uniform1f(d.uLineSharpness, o.lineSharpness), i.uniform1f(d.uGlowFalloff, o.glowFalloff), i.uniform1f(d.uVignette, o.vignette), i.uniform1f(d.uGrain, o.grain), T();
  }, R = () => {
    i.drawArrays(i.TRIANGLES, 0, 3);
  }, h = () => {
    const v = Math.min(Math.max(window.devicePixelRatio || 1, 0.5), isMobile() ? 1 : 1.5), _ = t.getBoundingClientRect();
    r.width = Math.max(1, Math.round(Math.max(1, Math.floor(_.width)) * v)), r.height = Math.max(1, Math.round(Math.max(1, Math.floor(_.height)) * v)), i.viewport(0, 0, r.width, r.height), k(), i.uniform2fv(d.uResolution, [r.width, r.height]), R();
  };
  h();
  let b = false, E = false, P = 0, I = 0, L = 0, D = false;
  const j = 1e3 / o.fps - 0.5, M = (v) => {
    if (!b || document.hidden || reduceMotion()) return E = false, void Ticker.remove(M);
    const _ = Math.min((v - I) / 1e3, 0.1);
    I = v, P += _, v - L >= j && (i.uniform1f(d.uTime, P), R(), L = v);
  }, B = () => {
    E || !b || document.hidden || reduceMotion() || (E = true, I = performance.now(), Ticker.add(M));
  }, O = () => {
    E = false, Ticker.remove(M);
  }, U = () => {
    k(), i.uniform2fv(d.uResolution, [r.width, r.height]), R(), D = false;
  };
  new ResizeObserver(debounce(h, 180)).observe(t), Visibility.watch(t, ((v) => {
    b = v, v ? (D && U(), B()) : O();
  })), on(document, "visibilitychange", (() => {
    document.hidden ? O() : B();
  })), MQ.reduce.addEventListener("change", (() => {
    reduceMotion() ? (O(), h()) : B();
  })), onTheme((() => {
    D = true, b && !document.hidden && raf(U);
  }));
}
function createLightfall(t) {
  const u = { dark: { colors: ["#64ffda", "#48c9b0", "#38b2a0", "#64ffda", "#48c9b0", "#38b2a0", "#64ffda", "#e6f1ff"], backgroundColor: "#0a192f", backgroundGlow: 0.5, opacity: 0.55, lightMode: 0, lightStrength: 0.55, tint: "#1e3a8a" }, light: { colors: ["#1d4ed8", "#1e40af", "#2563eb", "#0b1220", "#3b82f6", "#1d4ed8", "#1e3a8a", "#2563eb"], backgroundColor: "#eef3ff", backgroundGlow: 0, opacity: 0.85, lightMode: 1, lightStrength: 0.85, tint: "#1e3a8a" } }, c = document.createElement("canvas");
  c.className = "lightfall-canvas is-off", c.setAttribute("aria-hidden", "true"), c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block", t.insertBefore(c, t.firstChild);
  const e = c.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!e) return c.remove(), null;
  const d = (g, S) => {
    const w = e.createShader(g);
    return e.shaderSource(w, S), e.compileShader(w), e.getShaderParameter(w, e.COMPILE_STATUS) ? w : (e.deleteShader(w), null);
  }, A = d(e.VERTEX_SHADER, `
attribute vec2 position; attribute vec2 uv; varying vec2 vUv;
void main(){ vUv=uv; gl_Position=vec4(position,0.0,1.0); }`), T = d(e.FRAGMENT_SHADER, `
precision highp float;
uniform vec3 iResolution, uColor0, uColor1, uColor2, uColor3, uColor4, uColor5, uColor6, uColor7,
uBgColor, uTintColor;
uniform float iTime, uSpeed, uStreakWidth, uStreakLength, uGlow, uDensity, uTwinkle, uZoom,
uBgGlow, uOpacity, uLightMode, uLightStrength;
uniform int uStreakCount, uColorCount;
varying vec2 vUv;
vec3 palette(float h){
int count=uColorCount; if(count<1) count=1;
int idx=int(floor(clamp(h,0.0,0.999999)*float(count)));
if(idx<=0) return uColor0; if(idx==1) return uColor1; if(idx==2) return uColor2;
if(idx==3) return uColor3; if(idx==4) return uColor4; if(idx==5) return uColor5;
if(idx==6) return uColor6; return uColor7;
}
vec3 tanhv(vec3 x){ vec3 e=exp(-2.0*x); return (1.0-e)/(1.0+e); }
vec2 sceneC(vec2 frag, vec2 r){
vec2 P=(frag+frag-r)/r.x; float z=0.0; float d=1e3; vec4 O=vec4(0.0);
for(int k=0; k<39; k++){
if(d<=1e-4) break;
O=z*normalize(vec4(P,uZoom,0.0))-vec4(0.0,4.0,1.0,0.0)/4.5;
d=1.0-sqrt(length(O*O)); z+=d;
}
return vec2(O.x, atan(O.z,O.y));
}
void mainImage(out vec4 o, vec2 C){
vec2 r=iResolution.xy;
vec2 uv0=(C+C-r)/r.x;
float T=0.1*iTime*uSpeed+9.0;
float angRings=max(1.0,floor(6.28318530718*max(uDensity,0.05)+0.5));
vec2 Y=vec2(5e-3, 6.28318530718/angRings);
vec2 c0=sceneC(C,r);
vec2 cdx=sceneC(C+vec2(1.0,0.0),r);
vec2 cdy=sceneC(C+vec2(0.0,1.0),r);
vec2 dCx=cdx-c0; vec2 dCy=cdy-c0;
dCx.y-=6.28318530718*floor(dCx.y/6.28318530718+0.5);
dCy.y-=6.28318530718*floor(dCy.y/6.28318530718+0.5);
vec2 fw=abs(dCx)+abs(dCy);
C=c0;
vec2 P=vec2(2.0,1.0)*uv0-(r/r.x)*vec2(0.0,1.0);
vec4 O=vec4(uBgColor*90.0*uBgGlow/(1e3*dot(P,P)+6.0),0.0);
float zr=5e-4*uStreakWidth;
vec2 rr=vec2(max(length(fw),1e-5));
float tail=19.0/max(uStreakLength,0.05);
for(int m=0; m<16; m++){
if(m>=uStreakCount) break;
float jf=float(m)+1.0;
float ic=fract(sin(dot(vec2(jf,floor(C.x/Y.x+0.5)),vec2(7.0,11.0))*73.0));
vec2 Pp=C-(T+T*ic)*vec2(0.0,1.0);
Pp-=floor(Pp/Y+0.5)*Y;
float h=fract(8663.0*ic);
vec3 col=palette(h);
float weight=mix(1.5, 1.0+sin(T+7.0*h+4.0), uTwinkle);
vec2 inner=vec2(length(max(Pp,vec2(-1.0,0.0))), length(Pp)-zr)-zr;
vec2 sm=vec2(1.0)-smoothstep(-rr,rr,inner);
O.rgb+=dot(sm, vec2(exp(tail*Pp.y), 3.0))*col*weight;
C.x+=Y.x/8.0;
}
vec3 colr=sqrt(tanhv(max(O.rgb*uGlow-vec3(0.04,0.08,0.02),0.0)));
float lightAmount=clamp(dot(colr,vec3(0.3333))*uLightStrength,0.0,1.0);
vec3 lightOutput=mix(vec3(1.0),uTintColor,lightAmount);
vec3 finalColor=mix(colr,lightOutput,uLightMode);
o=vec4(finalColor,uOpacity);
}
void main(){ vec4 color; mainImage(color, vUv*iResolution.xy); gl_FragColor=color; }
`);
  if (!A || !T) return c.remove(), null;
  const k = e.createProgram();
  if (e.attachShader(k, A), e.attachShader(k, T), e.linkProgram(k), e.deleteShader(A), e.deleteShader(T), !e.getProgramParameter(k, e.LINK_STATUS)) return c.remove(), null;
  e.useProgram(k);
  const R = (g, S) => {
    const w = e.createBuffer();
    e.bindBuffer(e.ARRAY_BUFFER, w), e.bufferData(e.ARRAY_BUFFER, new Float32Array(S), e.STATIC_DRAW);
    const F = e.getAttribLocation(k, g);
    e.enableVertexAttribArray(F), e.vertexAttribPointer(F, 2, e.FLOAT, false, 0, 0);
  };
  R("position", [-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), R("uv", [0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]);
  const h = {}, b = e.getProgramParameter(k, e.ACTIVE_UNIFORMS);
  for (let g = 0; g < b; g++) {
    const S = e.getActiveUniform(k, g);
    S && (h[S.name] = e.getUniformLocation(k, S.name));
  }
  const E = () => {
    const g = u[getTheme()] || u.dark, S = ((w) => {
      const F = (w && w.length ? w : ["#64ffda"]).slice(0, 8), X = [];
      for (let W = 0; W < 8; W++) X.push(hexToRgb01(F[Math.min(W, F.length - 1)]));
      return { arr: X, count: F.length };
    })(g.colors);
    for (let w = 0; w < 8; w++) e.uniform3fv(h["uColor" + w], S.arr[w]);
    e.uniform1i(h.uColorCount, S.count), e.uniform3fv(h.uBgColor, hexToRgb01(g.backgroundColor)), e.uniform1f(h.uSpeed, 0.5), e.uniform1i(h.uStreakCount, clamp(Math.round(3), 1, 16)), e.uniform1f(h.uStreakWidth, 1), e.uniform1f(h.uStreakLength, 1), e.uniform1f(h.uGlow, 1), e.uniform1f(h.uDensity, 0.6), e.uniform1f(h.uTwinkle, 1), e.uniform1f(h.uZoom, 3), e.uniform1f(h.uBgGlow, g.backgroundGlow), e.uniform1f(h.uOpacity, g.opacity), e.uniform1f(h.uLightMode, g.lightMode), e.uniform1f(h.uLightStrength, g.lightStrength), e.uniform3fv(h.uTintColor, hexToRgb01(g.tint));
  }, P = () => {
    const g = Math.min(window.devicePixelRatio || 1, isMobile() ? 1 : 1.5), S = t.getBoundingClientRect();
    c.width = Math.max(1, Math.round(S.width * g)), c.height = Math.max(1, Math.round(S.height * g)), e.viewport(0, 0, c.width, c.height), E(), e.uniform3fv(h.iResolution, [c.width, c.height, 1]);
  };
  P();
  const I = () => {
    e.disable(e.BLEND), e.clearColor(0, 0, 0, 0), e.clear(e.COLOR_BUFFER_BIT);
  };
  let L = false, D = false, j = false, M = 0, B = 0, O = true;
  const U = 1e3 / (isMobile() ? 30 : 42) - 0.5, v = (g) => {
    if (!L || !D || document.hidden) return j = false, void Ticker.remove(v);
    g - B < U || (B = g, e.uniform1f(h.iTime, 1e-3 * g), e.drawArrays(e.TRIANGLES, 0, 6));
  }, _ = () => {
    !j && L && D && !document.hidden && (j = true, B = 0, Ticker.add(v));
  }, N = () => {
    j = false, Ticker.remove(v);
  }, G = () => {
    P(), e.uniform1f(h.iTime, 1e-3 * performance.now()), e.drawArrays(e.TRIANGLES, 0, 6), O = false;
  }, q = new ResizeObserver(debounce((() => {
    L && D ? G() : O = true;
  }), 160));
  return q.observe(t), { el: c, setThemeActive(g) {
    if (L !== g) if (L = g, clearTimeout(M), g) {
      if (c.classList.remove("is-off"), O = true, !D) return;
      G(), _();
    } else N(), c.classList.add("is-off"), M = setTimeout(I, 520);
  }, setVisible(g) {
    D = g, g ? L && (O && G(), _()) : N();
  }, dispose() {
    N(), clearTimeout(M), q.disconnect(), c.remove();
  } };
}
function createGradientASCII(t) {
  const n = document.createElement("canvas").getContext("webgl2");
  if (!n) return null;
  const a = n.getExtension("WEBGL_lose_context");
  a && a.loseContext();
  const o = 100, r = `
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
`, i = `#version 300 es
precision highp float; precision highp int;
uniform float uAspect, uTime, uScale, uSoftness, uFlow, uRadius, uIntro, uFrame;
uniform int uShape, uCount, uClickEffect;
uniform vec3 uRamp[8]; uniform vec2 uSeed;
uniform vec4 uTrail[24], uClicks[4];
in vec2 vUv;
layout(location=0) out vec4 outColor; layout(location=1) out vec4 outAux;
${r}
vec2 hash22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.103,0.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy)*2.0-1.0; }
float noise(vec2 p){
vec2 i=floor(p); vec2 f=fract(p);
vec2 u=f*f*f*(f*(f*6.0-15.0)+10.0);
float a=dot(hash22(i),f);
float b=dot(hash22(i+vec2(1.0,0.0)),f-vec2(1.0,0.0));
float c=dot(hash22(i+vec2(0.0,1.0)),f-vec2(0.0,1.0));
float d=dot(hash22(i+vec2(1.0,1.0)),f-vec2(1.0,1.0));
return 0.5+0.5*mix(mix(a,b,u.x),mix(c,d,u.x),u.y);
}
vec3 labToRgb(vec3 lab){
float l=lab.x+0.3963377774*lab.y+0.2158037573*lab.z;
float m=lab.x-0.1055613458*lab.y-0.0638541728*lab.z;
float s=lab.x-0.0894841775*lab.y-1.2914855480*lab.z;
l=l*l*l; m=m*m*m; s=s*s*s;
return vec3(
4.0767416621*l-3.3077115913*m+0.2309699292*s,
-1.2684380046*l+2.6097574011*m-0.3413193965*s,
-0.0041960863*l-0.7034186147*m+1.7076147010*s
);}
vec3 encode(vec3 c){ c=clamp(c,0.0,1.0); return mix(c*12.92, 1.055*pow(c,vec3(1.0/2.4))-0.055, step(0.0031308,c)); }
vec3 horizon(vec2 p, float time, out float order){
p.y=(p.y-0.01)*1.0-0.25;
float span=0.5*max(uAspect,1.0);
float x=p.x/span;
float arch=-0.17-0.2*x*x+0.02*sin(time*0.6);
float soft=mix(0.05,0.22,uSoftness);
float edge=p.y-arch;
float rim=0.38*smoothstep(-soft,0.42,edge);
vec2 sun=vec2(0.08*sin(time*0.31)*span, 0.58);
float spread=length((p-sun)/vec2(0.95*span,0.75));
float sky=mix(0.55,1.0,smoothstep(0.2,0.95,spread));
order=clamp(edge*1.3,0.0,1.0);
return vec3(rim, sky, smoothstep(0.18,0.62,edge));
}
vec3 pinch(vec2 p, float time, out float order){
float span=0.5*max(uAspect,0.75);
float x=p.x/span;
float sway=0.02*sin(x*1.7+time*0.55);
float breathe=1.0+0.06*sin(time*0.8);
float width=(0.13+0.22*x*x)*breathe*mix(0.85,1.2,uSoftness);
float y=abs(p.y-sway)/width;
float t=exp(-pow(y,2.2))*(0.42+0.58*exp(-x*x*1.8));
order=clamp(abs(p.y-sway)*2.4+abs(x)*0.3,0.0,1.0);
return vec3(t,t,0.0);
}
vec3 rise(vec2 p, float time, out float order){
float wide=max(uAspect,0.9);
vec2 center=vec2(0.05*sin(time*0.45)*wide, -0.7);
vec2 radius=vec2(0.82*wide, 0.64*(1.0+0.04*sin(time*0.8)));
float d=length((p-center)/radius);
float soft=mix(0.6,1.15,uSoftness);
float t=clamp(pow(clamp(1.0-d,0.0,1.0),soft)*1.35,0.0,1.0);
order=clamp((d-0.2)*1.3,0.0,1.0);
return vec3(t,t,0.0);
}
vec3 eclipse(vec2 p, float time, out float order){
float fit=min(1.0,uAspect*1.25);
float r=0.23*fit*(1.0+0.015*sin(time*0.9));
float angle=atan(p.y,p.x);
float rays=noise(vec2(cos(angle),sin(angle))*2.2+time*0.08)*0.8+0.6;
float d=length(p)-r;
float reach=mix(0.07,0.15,uSoftness)*rays*fit;
float t=smoothstep(-0.006,0.006+0.02*uSoftness,d)*exp(-max(d,0.0)/reach);
order=clamp(d*2.0,0.0,1.0);
return vec3(t,t,0.0);
}
vec4 tone(float t){
float x=smoothstep(0.3,1.0,t)*float(uCount-1);
int index=int(floor(x));
return vec4(mix(uRamp[index],uRamp[min(index+1,uCount-1)],fract(x)), smoothstep(0.0,0.38,t));
}
void main(){
vec2 p=(vUv-0.5)*vec2(uAspect,1.0);
float time=uTime;
vec2 q=p/uScale;
vec2 warp=vec2(
noise(q*1.6+uSeed+vec2(0.0,time*0.3)),
noise(q*1.6+uSeed.yx+vec2(4.3,-time*0.24))
)-0.5;
q+=warp*uFlow*(uShape==3?0.04:0.18);
float order=0.0;
vec3 shape;
if(uShape==0) shape=horizon(q,time,order);
else if(uShape==1) shape=pinch(q,time,order);
else if(uShape==2) shape=rise(q,time,order);
else shape=eclipse(q,time,order);
float reveal=clamp((uIntro*1.45-order)/0.45,0.0,1.0);
reveal=reveal*reveal*(3.0-2.0*reveal);
float scramble=0.0;
for(int i=0;i<24;i++){
vec4 point=uTrail[i]; if(point.z<=0.0) continue;
vec2 d=p-point.xy;
scramble=max(scramble, point.z*exp(-dot(d,d)/(uRadius*uRadius)));
}
for(int i=0;i<4;i++){
vec4 c=uClicks[i]; if(c.w<=0.0) continue;
float d=length(p-c.xy);
if(uClickEffect==1) scramble=max(scramble, exp(-pow((d-c.z*0.75)/0.06,2.0))*c.w);
else if(uClickEffect==2){ float size=0.08+0.22*(1.0-exp(-c.z*5.0)); scramble=max(scramble,(1.0-smoothstep(size*0.6,size,d))*c.w); }
}
vec2 t=clamp(shape.xy*mix(0.7,1.0,reveal),0.0,1.0);
vec4 mixed=mix(tone(t.x),tone(t.y),shape.z);
vec3 color=encode(labToRgb(mixed.rgb));
float alpha=mixed.a*reveal;
float dither=(hash12(gl_FragCoord.xy+uFrame*13.7)-0.5)/255.0;
outColor=clamp(vec4(color*alpha+dither,alpha+dither),0.0,1.0);
outAux=vec4(reveal,scramble,0.0,1.0);
}`, s = `
uniform sampler2D uField, uAux, uAtlas;
uniform vec2 uResolution, uCell, uOffset, uAtlasGrid;
uniform float uCount, uDensity, uOpacity, uFlicker, uDepth, uGlyphTime, uSeedValue, uLight;
${r}
float sampleGlyph(float index, vec2 local, vec2 coord, float soft){
float column=mod(index,uAtlasGrid.x);
float row=floor(index/uAtlasGrid.x);
vec2 atlasUv=vec2((column+local.x)/uAtlasGrid.x, (row+1.0-local.y)/uAtlasGrid.y);
vec2 continuous=coord/uAtlasGrid;
float scale=exp2(soft);
return textureGrad(uAtlas, atlasUv, dFdx(continuous)*scale, dFdy(continuous)*scale).a;
}
vec4 glyphAt(vec2 px){
vec2 coord=(px-uOffset)/uCell;
vec2 cell=floor(coord);
vec2 local=coord-cell;
vec2 uv=clamp(((cell+0.5)*uCell+uOffset)/uResolution, vec2(0.0), vec2(1.0));
vec4 field=texture(uField,uv);
vec4 aux=texture(uAux,uv);
vec3 visible=uLight>0.5?field.rgb+(1.0-field.a):field.rgb;
float luma=dot(visible,vec3(0.2126,0.7152,0.0722));
float value=uLight>0.5?clamp((1.0-luma)*1.5,0.0,1.0):luma;
float pick=hash12(cell+uSeedValue*7.31);
float level=hash12(cell*1.73+4.1+uSeedValue);
float tick=floor(uGlyphTime*9.0+level*9.0);
float wobble=(hash12(cell*2.31+tick*17.7)-0.5)*uFlicker*0.4+(level-0.5)*0.1;
float tone=clamp(pow(value,0.75)+wobble,0.0,1.0);
float index=floor(tone*(uCount-1.0)+0.5);
float decode=max(aux.g,1.0-aux.r);
if(decode>0.02){
float frame=floor(uGlyphTime*20.0);
if(hash12(cell*3.7+frame*5.3)<decode*1.25) index=1.0+floor(hash12(cell+frame*1.37)*(uCount-1.0));
}
float present=step(pick, uDensity*mix(1.0,0.3+tone*1.1,0.55));
float cutoff=smoothstep(0.03,0.1,value);
float focus=step(hash12(cell*0.71+9.2+uSeedValue), uDepth);
float coverage=sampleGlyph(index,local,coord,focus*1.2);
float alpha=uOpacity*present*cutoff*coverage*mix(1.0,0.35+0.65*level,0.55)*(1.0-focus*0.5);
if(uLight<0.5){ vec3 light=field.rgb*0.55+vec3(0.03)*field.a; return vec4(light*alpha,0.6*field.a*alpha); }
vec3 ink=visible*0.8;
return vec4(ink*alpha,alpha);
}`, l = `#version 300 es
precision highp float;
uniform float uDownscale;
in vec2 vUv; out vec4 outColor;
${s}
void main(){ outColor=glyphAt(gl_FragCoord.xy*uDownscale); }`, m = `#version 300 es
precision highp float;
uniform sampler2D uHalo;
uniform float uGlow, uGradient, uGrain, uFrame;
in vec2 vUv; out vec4 outColor;
${s}
void main(){
vec4 base=texture(uField,vUv)*uGradient;
vec4 glyph=glyphAt(gl_FragCoord.xy);
vec4 halo=texture(uHalo,vUv)*uGlow;
vec4 color;
if(uLight<0.5) color=base+glyph+halo;
else { color=glyph+base*(1.0-glyph.a); color+=halo*0.6*(1.0-color.a); }
float grain=(hash12(gl_FragCoord.xy+uFrame*vec2(17.0,59.0))+hash12(gl_FragCoord.xy*1.31+uFrame*7.0)-1.0)*uGrain;
float body=clamp(color.a,0.0,1.0);
color.rgb+=grain*(0.25+body)*0.5;
color.a=clamp(color.a,0.0,1.0);
color.rgb=clamp(color.rgb,0.0,color.a);
outColor=color;
}`, u = { colors: ["#1e3fd8", "#f6f8ff", "#a5d8ff", "#38bdf8"], shape: 0, characters: " =+xX0S8#@", cellSize: 18, density: 0.8, glyphOpacity: 0.85, glow: 0.2, depthOfField: 0, flicker: 0.2, softness: 0.5, scale: 1, flow: 0.5, speed: 1, gradientOpacity: 0.9, grain: 0, variation: 0, mouseInteraction: true, scrambleRadius: 0.1, clickEffect: 1, intro: true, lightMode: true, fontFamily: '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' }, c = document.createElement("canvas");
  c.className = "gradient-ascii-canvas is-off", c.setAttribute("aria-hidden", "true"), c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block", t.insertBefore(c, t.firstChild);
  const e = c.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!e) return c.remove(), null;
  const d = (y, p) => {
    const x = e.createShader(y);
    return e.shaderSource(x, p), e.compileShader(x), e.getShaderParameter(x, e.COMPILE_STATUS) ? x : (e.deleteShader(x), null);
  }, A = (y) => {
    const p = d(e.VERTEX_SHADER, `#version 300 es
out vec2 vUv;
void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); vUv=p; gl_Position=vec4(p*2.0-1.0,0.0,1.0); }`), x = d(e.FRAGMENT_SHADER, y);
    if (!p || !x) return null;
    const f = e.createProgram();
    if (e.attachShader(f, p), e.attachShader(f, x), e.linkProgram(f), e.deleteShader(p), e.deleteShader(x), !e.getProgramParameter(f, e.LINK_STATUS)) return e.deleteProgram(f), null;
    const C = {}, z = e.getProgramParameter(f, e.ACTIVE_UNIFORMS);
    for (let H = 0; H < z; H++) {
      const V = e.getActiveUniform(f, H);
      if (!V) continue;
      const J = V.name.replace(/\[0\]$/, "");
      C[J] = e.getUniformLocation(f, J);
    }
    return { program: f, uniforms: C };
  }, T = A(i), k = A(l), R = A(`#version 300 es
precision highp float;
uniform sampler2D uSource; uniform vec2 uStep;
in vec2 vUv; out vec4 outColor;
void main(){
vec4 sum=texture(uSource,vUv)*0.2270270270;
sum+=texture(uSource,vUv+uStep*1.3846153846)*0.3162162162;
sum+=texture(uSource,vUv-uStep*1.3846153846)*0.3162162162;
sum+=texture(uSource,vUv+uStep*3.2307692308)*0.0702702703;
sum+=texture(uSource,vUv-uStep*3.2307692308)*0.0702702703;
outColor=sum;
}`), h = A(m);
  if (!(T && k && R && h)) return c.remove(), null;
  const b = e.createVertexArray(), E = (y) => {
    const p = [];
    for (let x = 0; x < y; x++) {
      const f = e.createTexture();
      e.bindTexture(e.TEXTURE_2D, f), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_MIN_FILTER, e.LINEAR), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_MAG_FILTER, e.LINEAR), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_WRAP_S, e.CLAMP_TO_EDGE), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_WRAP_T, e.CLAMP_TO_EDGE), p.push(f);
    }
    return { textures: p, framebuffer: e.createFramebuffer(), width: 0, height: 0 };
  }, P = (y, p, x) => {
    y.width === p && y.height === x || (y.width = p, y.height = x, e.bindFramebuffer(e.FRAMEBUFFER, y.framebuffer), y.textures.forEach(((f, C) => {
      e.bindTexture(e.TEXTURE_2D, f), e.texImage2D(e.TEXTURE_2D, 0, e.RGBA8, p, x, 0, e.RGBA, e.UNSIGNED_BYTE, null), e.framebufferTexture2D(e.FRAMEBUFFER, e.COLOR_ATTACHMENT0 + C, e.TEXTURE_2D, f, 0);
    })), e.bindFramebuffer(e.FRAMEBUFFER, null));
  }, I = E(2), L = E(1), D = E(1), j = document.createElement("canvas").getContext("2d", { willReadFrequently: true }), M = /* @__PURE__ */ new Map(), B = (y) => y <= 0.04045 ? y / 12.92 : Math.pow((y + 0.055) / 1.055, 2.4), O = (y, p) => {
    const x = Array.from(new Set(Array.from(y).filter(((oe) => oe !== `
` && oe !== "\r"))));
    x.length || x.push(" ");
    const f = "300 " + Math.round(78) + "px " + p, C = Math.min(16, x.length), z = Math.ceil(x.length / C), H = document.createElement("canvas");
    H.width = 60 * C, H.height = o * z;
    const V = H.getContext("2d");
    V && (V.font = f, V.textAlign = "center", V.textBaseline = "middle", V.fillStyle = "#fff", x.forEach(((oe, pe) => {
      const ye = pe % C, be = Math.floor(pe / C);
      V.fillText(oe, 60 * ye + 30, be * o + 50 + 3);
    })));
    const J = e.createTexture();
    return e.bindTexture(e.TEXTURE_2D, J), e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false), e.texImage2D(e.TEXTURE_2D, 0, e.RGBA8, e.RGBA, e.UNSIGNED_BYTE, H), e.generateMipmap(e.TEXTURE_2D), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_MIN_FILTER, e.LINEAR_MIPMAP_LINEAR), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_MAG_FILTER, e.LINEAR), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_WRAP_S, e.CLAMP_TO_EDGE), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_WRAP_T, e.CLAMP_TO_EDGE), { texture: J, count: x.length, grid: [C, z] };
  };
  let U = O(u.characters, u.fontFamily), v = false;
  document.fonts && document.fonts.load && document.fonts.load("300 64px " + u.fontFamily, u.characters).then((() => {
    v || (e.deleteTexture(U.texture), U = O(u.characters, u.fontFamily));
  })).catch((() => {
  }));
  const _ = new Float32Array(24);
  u.colors.forEach(((y, p) => _.set(((x) => {
    const f = B(x[0]), C = B(x[1]), z = B(x[2]), H = Math.cbrt(0.4122214708 * f + 0.5363325363 * C + 0.0514459929 * z), V = Math.cbrt(0.2119034982 * f + 0.6806995451 * C + 0.1073969566 * z), J = Math.cbrt(0.0883024619 * f + 0.2817188376 * C + 0.6299787005 * z);
    return [0.2104542553 * H + 0.793617785 * V - 0.0040720468 * J, 1.9779984951 * H - 2.428592205 * V + 0.4505937099 * J, 0.0259040371 * H + 0.7827717662 * V - 0.808675766 * J];
  })(((x) => {
    const f = String(x);
    if (M.has(f)) return M.get(f);
    let C = [0, 0, 0];
    if (j) {
      j.clearRect(0, 0, 1, 1), j.fillStyle = "#000000", j.fillStyle = f, j.fillRect(0, 0, 1, 1);
      const z = j.getImageData(0, 0, 1, 1).data;
      C = [z[0] / 255, z[1] / 255, z[2] / 255];
    }
    return M.set(f, C), C;
  })(y)), 3 * p)));
  const N = { width: 1, height: 1, ratio: 1 }, G = [], q = [], g = new Float32Array(16), S = new Float32Array(96), w = { x: 0, y: 0, inside: false }, F = reduceMotion();
  let X = 0, W = 0, K = F ? 1 : 0, Q = 0, ee = 0, Z = 0, te = 0, Y = false, $ = false, ne = false, ie = true, se = 0;
  const ge = 1e3 / (isMobile() ? 30 : 48) - 0.5, ue = (y, p, x) => {
    const f = y.uniforms, C = u.cellSize * N.ratio, z = 0.6 * C;
    e.activeTexture(e.TEXTURE0), e.bindTexture(e.TEXTURE_2D, I.textures[0]), e.uniform1i(f.uField, 0), e.activeTexture(e.TEXTURE1), e.bindTexture(e.TEXTURE_2D, I.textures[1]), e.uniform1i(f.uAux, 1), e.activeTexture(e.TEXTURE2), e.bindTexture(e.TEXTURE_2D, U.texture), e.uniform1i(f.uAtlas, 2), e.uniform2f(f.uResolution, p, x), e.uniform2f(f.uCell, z, C), e.uniform2f(f.uOffset, (p - Math.ceil(p / z) * z) / 2, (x - Math.ceil(x / C) * C) / 2), e.uniform2f(f.uAtlasGrid, U.grid[0], U.grid[1]), e.uniform1f(f.uCount, U.count), e.uniform1f(f.uDensity, u.density), e.uniform1f(f.uOpacity, u.glyphOpacity), e.uniform1f(f.uFlicker, F ? 0 : u.flicker), e.uniform1f(f.uDepth, u.depthOfField), e.uniform1f(f.uGlyphTime, W), e.uniform1f(f.uSeedValue, u.variation), e.uniform1f(f.uLight, 1);
  }, de = () => {
    const y = N.width / N.height;
    e.bindVertexArray(b), e.disable(e.BLEND), e.bindFramebuffer(e.FRAMEBUFFER, I.framebuffer), e.drawBuffers([e.COLOR_ATTACHMENT0, e.COLOR_ATTACHMENT1]), e.viewport(0, 0, I.width, I.height), e.useProgram(T.program);
    const p = T.uniforms;
    e.uniform1f(p.uAspect, y), e.uniform1f(p.uTime, X), e.uniform1i(p.uShape, u.shape), e.uniform3fv(p.uRamp, _), e.uniform1i(p.uCount, u.colors.length), e.uniform1f(p.uScale, u.scale), e.uniform1f(p.uSoftness, u.softness), e.uniform1f(p.uFlow, u.flow), e.uniform2f(p.uSeed, 3.17 * u.variation, 1.91 * u.variation), e.uniform4fv(p.uTrail, S), e.uniform1f(p.uRadius, u.scrambleRadius), e.uniform4fv(p.uClicks, g), e.uniform1i(p.uClickEffect, u.clickEffect), e.uniform1f(p.uIntro, K), e.uniform1f(p.uFrame, Q), e.drawArrays(e.TRIANGLES, 0, 3);
    const x = u.glow > 1e-3;
    x && (e.bindFramebuffer(e.FRAMEBUFFER, L.framebuffer), e.drawBuffers([e.COLOR_ATTACHMENT0]), e.viewport(0, 0, L.width, L.height), e.useProgram(k.program), ue(k, c.width, c.height), e.uniform1f(k.uniforms.uDownscale, c.width / L.width), e.drawArrays(e.TRIANGLES, 0, 3), e.useProgram(R.program), e.activeTexture(e.TEXTURE0), e.uniform1i(R.uniforms.uSource, 0), e.bindFramebuffer(e.FRAMEBUFFER, D.framebuffer), e.bindTexture(e.TEXTURE_2D, L.textures[0]), e.uniform2f(R.uniforms.uStep, 1 / L.width, 0), e.drawArrays(e.TRIANGLES, 0, 3), e.bindFramebuffer(e.FRAMEBUFFER, L.framebuffer), e.bindTexture(e.TEXTURE_2D, D.textures[0]), e.uniform2f(R.uniforms.uStep, 0, 1 / L.height), e.drawArrays(e.TRIANGLES, 0, 3)), e.bindFramebuffer(e.FRAMEBUFFER, null), e.viewport(0, 0, c.width, c.height), e.useProgram(h.program), ue(h, c.width, c.height);
    const f = h.uniforms;
    e.activeTexture(e.TEXTURE3), e.bindTexture(e.TEXTURE_2D, L.textures[0]), e.uniform1i(f.uHalo, 3), e.uniform1f(f.uGlow, x ? u.glow : 0), e.uniform1f(f.uGradient, u.gradientOpacity), e.uniform1f(f.uGrain, u.grain), e.uniform1f(f.uFrame, Q), e.drawArrays(e.TRIANGLES, 0, 3);
  }, fe = () => {
    N.width = Math.max(1, t.clientWidth), N.height = Math.max(1, t.clientHeight), N.ratio = Math.min(window.devicePixelRatio || 1, isMobile() ? 1.25 : 2), c.width = Math.max(1, Math.round(N.width * N.ratio)), c.height = Math.max(1, Math.round(N.height * N.ratio)), P(I, Math.max(1, Math.round(c.width / 2)), Math.max(1, Math.round(c.height / 2)));
    const y = Math.max(1, Math.round(c.width / 4)), p = Math.max(1, Math.round(c.height / 4));
    P(L, y, p), P(D, y, p);
  };
  fe();
  const ve = () => {
    e.bindFramebuffer(e.FRAMEBUFFER, null), e.disable(e.BLEND), e.clearColor(0, 0, 0, 0), e.clear(e.COLOR_BUFFER_BIT);
  }, ae = (y) => {
    if (v || !Y || !$ || document.hidden) return ne = false, void Ticker.remove(ae);
    if (y - te < ge) return;
    te = y;
    const p = Z ? clamp((y - Z) / 1e3, 1e-3, 0.05) : 1 / 60;
    Z = y, F || (X += p * u.speed * 0.5, W += p * Math.max(u.speed, 0.15)), K < 1 && (K = Math.min(1, K + p / 2.4)), ee += p, !F && ee > 1 / 24 && (ee = 0, Q = (Q + 1) % 97), ((x) => {
      for (q.forEach(((f) => {
        f.age += x;
      })); q.length && q[q.length - 1].age > 0.7; ) q.pop();
      for (let f = 0; f < 24; f++) {
        const C = q[f];
        if (!C) {
          S[4 * f + 2] = 0;
          continue;
        }
        const z = 1 - C.age / 0.7;
        S.set([C.x, C.y, z * z, 0], 4 * f);
      }
      for (G.forEach(((f) => {
        f.age += x;
      })); G.length && G[G.length - 1].age > 1.2; ) G.pop();
      for (let f = 0; f < 4; f++) {
        const C = G[f];
        if (!C) {
          g[4 * f + 3] = 0;
          continue;
        }
        const z = C.age / 1.2, H = Math.min(1, C.age / 0.08) * (1 - z) * (1 - z);
        g.set([C.x, C.y, C.age, H], 4 * f);
      }
    })(p), de(), !F || K < 1 || G.length > 0 || q.length > 0 || (ne = false, Z = 0, Ticker.remove(ae));
  }, re = () => {
    ne || !Y || !$ || document.hidden || v || (ne = true, Z = 0, Ticker.add(ae));
  }, le = () => {
    ne = false, Ticker.remove(ae);
  }, ce = () => {
    fe(), de(), ie = false;
  }, me = (y) => {
    const p = t.getBoundingClientRect(), x = (y.clientX - p.left) / Math.max(1, p.width), f = 1 - (y.clientY - p.top) / Math.max(1, p.height), C = p.width / Math.max(1, p.height);
    w.inside = x >= 0 && x <= 1 && f >= 0 && f <= 1, w.x = (x - 0.5) * C, w.y = f - 0.5;
  };
  on(window, "pointermove", ((y) => {
    if (!Y || !$ || !u.mouseInteraction || F || (me(y), !w.inside)) return;
    const p = q[0], x = p ? Math.hypot(w.x - p.x, w.y - p.y) : 1 / 0;
    if (!(x < 0.015)) {
      if (p && p.age < 0.1) {
        const f = Math.min(6, Math.floor(x / 0.03));
        for (let C = 1; C <= f; C++) {
          const z = C / (f + 1);
          q.unshift({ x: p.x + (w.x - p.x) * z, y: p.y + (w.y - p.y) * z, age: 0 });
        }
      }
      q.unshift({ x: w.x, y: w.y, age: 0 }), q.length = Math.min(q.length, 24), re();
    }
  }), { passive: true }), on(window, "pointerdown", ((y) => {
    Y && $ && u.clickEffect && !F && (me(y), w.inside && (G.unshift({ x: w.x, y: w.y, age: 0 }), G.length > 4 && G.pop(), re()));
  }), { passive: true });
  const he = new ResizeObserver(debounce((() => {
    Y && $ ? ce() : ie = true;
  }), 160));
  return he.observe(t), { el: c, setThemeActive(y) {
    if (Y !== y) if (Y = y, clearTimeout(se), y) {
      if (c.classList.remove("is-off"), ie = true, !$) return;
      ce(), re();
    } else le(), c.classList.add("is-off"), se = setTimeout(ve, 520);
  }, setVisible(y) {
    $ = y, y ? Y && (ie && ce(), re()) : le();
  }, dispose() {
    v || (v = true, le(), clearTimeout(se), he.disconnect(), [I, L, D].forEach(((y) => {
      y.textures.forEach(((p) => e.deleteTexture(p))), e.deleteFramebuffer(y.framebuffer);
    })), e.deleteTexture(U.texture), e.deleteVertexArray(b), [T, k, R, h].forEach(((y) => e.deleteProgram(y.program))), c.remove());
  } };
}
const HeroFX = /* @__PURE__ */ (function() {
  let t = null, n = null, a = null, o = false, r = false;
  const i = (l) => l === "dark" ? (n || (n = createLightfall(t)), n) : (a || (a = createGradientASCII(t)), a), s = () => {
    if (!t) return;
    const l = getTheme(), m = i(l), u = l === "dark" ? a : n;
    u && u.setThemeActive(false), m && (m.setVisible(o), m.setThemeActive(true));
  };
  return { init() {
    if (t = document.getElementById("home"), !t) return;
    t.style.position = "relative", t.style.overflow = "hidden";
    const l = t.querySelector(".container");
    l && (l.style.position = "relative", l.style.zIndex = "1"), Visibility.watch(t, ((m) => {
      o = m, n && n.setVisible(m), a && a.setVisible(m);
    })), onTheme(s), on(document, "visibilitychange", (() => {
      document.hidden || s();
    })), whenNear(t, (() => {
      r || (r = true, s(), idle((() => {
        const m = i(getTheme() === "dark" ? "light" : "dark");
        m && (m.setVisible(o), m.setThemeActive(false));
      }), 2500));
    }), "200px 0px");
  }, dispose() {
    n && (n.dispose(), n = null), a && (a.dispose(), a = null);
  } };
})();
function boot() {
  initTheme(), initNoise(), initScrollUI(), initMenu(), Stars.init(), new CertificateSlider(), initLanguageSwitcher(), Reveal.init(), initMagnetic(), HeroFX.init(), initCursorGrid(), initClickSpark(), initEducationPixelCard();
  const t = document.getElementById("certificates");
  whenNear(t, (() => createGhostFibers(t)), "360px 0px");
  const n = document.querySelector(".hero h1");
  n && on(n, "click", (() => {
    window.location.href = "#about";
  })), on(document, "visibilitychange", (() => {
    document.hidden ? Ticker.hold("hidden") : Ticker.release("hidden");
  })), on(window, "pagehide", ((a) => {
    Ticker.hold("page"), a.persisted || HeroFX.dispose();
  })), on(window, "pageshow", (() => Ticker.release("page")));
}
initLoadingScreen(), ready(boot);