# منصة المركز العلمي — د. شهد الكرتي

منصة أكاديمية عربية متكاملة من 3 صفحات مترابطة مبنية على **Google Apps Script (HTML Service)** مع تخزين آمن في **Google Sheets**.

## هيكل المشروع
```text
ScientificCenter/
├── Code.gs       # نقطة الدخول doGet وتوجيه الصفحات وإعدادات المركز العامة
├── Database.gs   # إعداد قاعدة البيانات والاتصال بـ Google Sheets (Users + Sessions)
├── Auth.gs       # المصادقة، التجزئة الآمنة PBKDF2-HMAC-SHA256، الجلسات، والحماية
├── Styles.html   # نظام التصميم الداكن، Glassmorphism، RTL، والتجاوب
├── Scripts.html  # أنيميشن Neural Network، 3D Tilt، Scroll Reveal، والاتصال بالخادم
├── Login.html    # صفحة تسجيل الدخول
├── Signup.html   # صفحة إنشاء حساب جديد
├── Center.html   # صفحة المركز العلمي (محتوى علمي فقط بدون نماذج دخول)
├── .gitignore    # تجاهل الملفات المؤقتة عند الرفع على GitHub
└── README.md     # دليل التركيب والنشر والتخصيص والاختبارات والقيود الأمنية
```

## 1. خطوات إضافة الملفات إلى Google Apps Script
1. افتح ملف Google Sheets التالي:
   `https://docs.google.com/spreadsheets/d/1t7OXUBhkbSkfAfAoa3CGdXKe4PRs5qx0cOINBKAyzzw/edit`
2. من القائمة العلوية اختر **Extensions → Apps Script**.
3. أنشئ ملفات السكربت (`.gs`): `Code.gs` و`Database.gs` و`Auth.gs`.
4. أنشئ ملفات HTML (بدون كتابة `.html` في مربع التسمية): `Styles` و`Scripts` و`Login` و`Signup` و`Center`.
5. انسخ محتوى كل ملف كما هو واضغط حفظ (**Ctrl + S**).

## 2. تهيئة قاعدة البيانات ومنح الأذونات
1. من القائمة العلوية في محرر Apps Script اختر الدالة `initializeDatabase`.
2. اضغط **Run** وامنح الأذونات المطلوبة (**Review permissions → Allow**).
3. سيتم إنشاء الورقتين تلقائيًا دون حذف أو استبدال أي بيانات حالية:
   - `Users`: `UserID | FullName | Email | PasswordHash | Salt | CreatedAt | UpdatedAt`
   - `Sessions`: `SessionId | TokenHash | UserID | CreatedAt | ExpiresAt | Revoked`

## 3. نشر المشروع كـ Web App
1. اضغط **Deploy → New deployment** → اختر **Web app**.
2. اضبط الإعدادات:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone` أو `Anyone with Google account`
3. انسخ رابط النشر:
   - تسجيل الدخول: `<WebAppURL>?page=login`
   - إنشاء حساب: `<WebAppURL>?page=signup`
   - المركز العلمي: `<WebAppURL>?page=center`

## 4. تخصيص الصورة والمحتوى والإحصائيات
عدّل القيم داخل الكائن `CENTER_PUBLIC_CONFIG` في ملف `Code.gs`:
- `supervisorPhotoUrl`: رابط مباشر (`https://...`) للصورة الرسمية للدكتورة شهد الكرتي.
- `aiVisualUrl` / `dataVisualUrl` / `researchVisualUrl`: روابط صور مرخصة اختيارية.
- `aboutBio` / `missionText` / `visionText`: النبذة والرسالة والرؤية.
- `stats`: الأرقام التجريبية القابلة للتعديل.
- `contactEmail` و`contactWhatsapp`: بيانات التواصل الرسمية.

## 5. الرفع على GitHub
1. أنشئ مستودعًا جديدًا (Repository) على GitHub.
2. فك ضغط ملف `ScientificCenter.zip` محليًا.
3. ارفع محتويات مجلد `ScientificCenter/` مباشرة (أو عبر **Add file → Upload files**).

## 6. قيود أمنية وتشغيلية مهمة
- يستخدم المشروع **PBKDF2-HMAC-SHA256** بـ `3000` تكرار (قابل للزيادة بعد قياس زمن الاستجابة)؛ بيئة Apps Script لا توفر Argon2id أو bcrypt أصليًا.
- لا تجعل ملف Google Sheets متاحًا للعامة أبدًا.
- مع نمو عدد المستخدمين بشكل كبير، يُنصح بالانتقال إلى قاعدة بيانات متخصصة مثل Firebase Auth أو PostgreSQL.
