# Masoud Ghasemi (sorna-fast) - Portfolio

## 📄 Project Overview
This is a professional, interactive portfolio website designed to showcase the skills of Masoud Ghasemi, a Python Backend & AI Engineer. The site utilizes modern web technologies to deliver a dynamic, accessible, and multi-lingual experience.

## ✨ Features
*   **Language Switching and Persistence:** Supports English (EN), German (DE), and Farsi (FA). Language preferences are persisted using `localStorage`.
*   **Theming:** Supports Dark and Light modes, persisted using `localStorage` and managed by `boot.js`.
*   **Interactive Visuals:** Features multiple Canvas-based animations (Lightfall, Gradient ASCII, Ghost Fibers, Click Spark) for dynamic visual appeal.
*   **Animated Reveals:** Uses the `IntersectionObserver` API to trigger staggered, smooth section reveals upon scrolling.
*   **Dynamic Certificate Display:** Fetches and renders certificates directly from the GitHub repository API (`https://api.github.com/repos/sorna-fast/sorna-fast/contents/Certificate`).
*   **UX Enhancements:** Fixed scroll progress bar and interactive magnetic/tilt effects on key elements.

## 🛠️ Tech Stack
*   **Core Languages:** HTML5, CSS3, Vanilla JavaScript.
*   **Browser APIs:** Canvas, `IntersectionObserver`, `localStorage`.
*   **Data Source:** Project and Experience data is hardcoded in `main.js`.

## 📂 Portfolio Sections
The portfolio is structured into six distinct, scroll-driven sections:
1.  **Hero:** Primary introduction and call-to-action.
2.  **Work Experience:** Detailed professional history (e.g., Django Backend Developer, AI & Software Engineer).
3.  **Projects:** Showcase of 8 distinct projects, each linking to its dedicated GitHub repository.
4.  **Certificates:** A dynamically loading, interactive slider of professional certificates.
5.  **About Me:** Educational background (Computer Engineering Student at Payam Noor University, 2023 - Present), skills list, and detailed profile information.
6.  **Contact:** Easily accessible contact points.

## 🖼️ Animations and Interactive Features
The site employs various Canvas-based animations (Lightfall, Gradient ASCII, Ghost Fibers, Click Spark) and uses the `html.theme-switching` CSS class for smooth thematic transitions, ensuring high visual polish across both light and dark modes.

## 🏗️ Project Structure
```
.
├── boot.js             # Initialization script for theme and language settings.
├── index.html          # Main structure and content template.
├── main.js             # Contains project data, experience data, and dynamic logic (language translation, certificate fetching).
├── style.css           # Centralized styling using CSS variables for theming.
├── favicon.png
├── icon.png
├── icon-dark.png
├── icon-bright.png
├── profile.png
├── README.md           # Project documentation
└── LICENSE
```

## ⚙️ Installation and Setup
**No external dependency installation (e.g., `npm install`) or formal build process is required.** The project runs entirely from static files.

## 💻 Local Development
To run the site locally:
1.  Clone the repository.
2.  Navigate to the root directory.
3.  Execute the simple Python HTTP server command:
    `python -m http.server 8000`
4.  Access the website at `http://localhost:8000`.

## 🚀 Build Instructions
No formal build instructions exist; the project runs directly from static files.

## 🌐 Deployment
This static portfolio is deployed to **GitHub Pages**.
*   **Live Website:** https://sorna-fast.github.io/
*   **Repository:** https://github.com/sorna-fast/sorna-fast.github.io

## 📞 Contact
*   **Email:** masudpythongit@gmail.com
*   **GitHub:** https://github.com/sorna-fast/sorna-fast.github.io
*   **LinkedIn:** https://linkedin.com/in/masoud-ghasemi-748412381
*   **Telegram:** https://t.me/Masoud_Ghasemi_sorna_fast

***
# پرتره ماسود قاسمی (sorna-fast)

## 📄 نمای کلی پروژه
این یک وب‌سایت پرتره حرفه‌ای و تعاملی است که برای نمایش مهارت‌های ماسود قاسمی، مهندس بک‌اند پایتون و هوش مصنوعی طراحی شده است. این سایت از فناوری‌های مدرن وب برای ارائه تجربه‌ای پویا، قابل دسترس و چندزبانه استفاده می‌کند.

## ✨ ویژگی‌ها
*   **سوئیچ و حفظ زبان:** از انگلیسی (EN)، آلمانی (DE) و فارسی (FA) پشتیبانی می‌کند. ترجیح زبان با استفاده از `localStorage` حفظ می‌شود.
*   **تم‌بندی:** از حالت تاریک و روشن پشتیبانی می‌کند که با `localStorage` ذخیره شده و توسط `boot.js` مدیریت می‌شود.
*   **تصاویر تعاملی:** شامل چندین انیمیشن مبتنی بر Canvas (Lightfall، Gradient ASCII، Ghost Fibers، Click Spark) برای جذابیت بصری پویا است.
*   **نمایش‌های متحرک:** از API `IntersectionObserver` برای فعال کردن بخش‌های متحرک و نرم هنگام اسکرول استفاده می‌کند.
*   **نمایش پویا گواهینامه‌ها:** گواهینامه‌ها را مستقیماً از API مخزن گیت‌هاب (`https://api.github.com/repos/sorna-fast/sorna-fast/contents/Certificate`) دریافت و رندر می‌کند.
*   **بهبودهای UX:** نوار پیشرفت اسکرول ثابت و جلوه‌های تعاملی مغناطیسی/کج‌شدگی روی عناصر کلیدی.

## 🛠️ مجموعه ابزار
*   **زبان‌های اصلی:** HTML5، CSS3، جاوا اسکریپت خالص (Vanilla JavaScript).
*   **APIهای مرورگر:** Canvas، `IntersectionObserver`، `localStorage`.
*   **منبع داده:** داده‌های پروژه و تجربه در `main.js` کدگذاری شده‌اند.

## 📂 بخش‌های پرتره
پرتره در شش بخش مجزا و وابسته به اسکرول سازماندهی شده است:
1.  **Hero:** معرفی اصلی و فراخوان عمل.
2.  **تجربه کاری:** سابقه حرفه‌ای مفصل (مانند توسعه‌دهنده بک‌اند جنگو، مهندس هوش مصنوعی).
3.  **پروژه‌ها:** نمایش ۸ پروژه متمایز که هر کدام به مخزن گیت‌هاب اختصاصی خود لینک دارند.
4.  **گواهینامه‌ها:** اسلایدر تعاملی و بارگذاری پویا گواهینامه‌های حرفه‌ای.
5.  **درباره من:** سوابق تحصیلی (دانشجوی مهندسی کامپیوتر در دانشگاه پیام نور، ۲۰۲۳ - تاکنون)، لیست مهارت‌ها و اطلاعات پروفایل مفصل.
6.  **تماس:** نقاط تماس به راحتی قابل دسترسی.

## 🖼️ انیمیشن‌ها و ویژگی‌های تعاملی
سایت از انیمیشن‌های مختلف Canvas (Lightfall، Gradient ASCII، Ghost Fibers، Click Spark) استفاده می‌کند و از کلاس CSS `html.theme-switching` برای انتقال تم نرم استفاده می‌کند و از کیفیت بصری بالا در حالت‌های روشن و تاریک اطمینان حاصل می‌کند.

## 🏗️ ساختار پروژه
```
.
├── boot.js             # اسکریپت مقداردهی اولیه برای تم و تنظیمات زبان.
├── index.html          # ساختار اصلی و قالب محتوا.
├── main.js             # شامل داده‌های پروژه، داده‌های تجربه و منطق پویا (ترجمه زبان، دریافت گواهینامه).
├── style.css           # استایل‌دهی متمرکز با استفاده از متغیرهای CSS برای تم‌بندی.
├── favicon.png
├── icon.png
├── icon-dark.png
├── icon-bright.png
├── profile.png
├── README.md           # مستندات پروژه
└── LICENSE
```

## ⚙️ نصب و راه‌اندازی
**هیچ نصب وابستگی خارجی (مانند `npm install`) یا فرآیند ساخت رسمی وجود ندارد.** پروژه کاملاً از فایل‌های استاتیک اجرا می‌شود.

## 💻 توسعه محلی
برای اجرای سایت به صورت محلی:
1.  مخزن را کلون کنید.
2.  به دایرکتوری ریشه بروید.
3.  دستور ساده سرور HTTP پایتون را اجرا کنید:
    `python -m http.server 8000`
4.  سایت را در `http://localhost:8000` باز کنید.

## 🚀 دستورالعمل‌های ساخت
هیچ دستورالعمل ساخت رسمی وجود ندارد؛ پروژه مستقیماً از فایل‌های استاتیک اجرا می‌شود.

## 🌐 استقرار
این پرتره استاتیک در **GitHub Pages** مستقر شده است.
*   **وب‌سایت زنده:** https://sorna-fast.github.io/
*   **مخزن:** https://github.com/sorna-fast/sorna-fast.github.io

## 📞 تماس
*   **ایمیل:** masudpythongit@gmail.com
*   **گیت‌هاب:** https://github.com/sorna-fast/sorna-fast.github.io
*   **لینکدین:** https://linkedin.com/in/masoud-ghasemi-748412381
*   **تلگرام:** https://t.me/Masoud_Ghasemi_sorna_fast