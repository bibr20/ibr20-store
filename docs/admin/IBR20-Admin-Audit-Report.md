# IBR20 — تقرير تدقيق لوحة الإدارة (IBR20-Admin-Audit-Report)

**التاريخ:** 2026-12-03 · **الفرع:** `feature/admin-foundation` · **المصدر:** ملف الإدارة المرفق كما هو (`الادارة والتحكمات/`، 30 ملفاً، الوسم `admin-baseline`).

## منهجية التدقيق وحدوده

- قرأتُ كل ملفات JS وHTML وCSS في لوحة الإدارة، واستخرجتُ أسماء الجداول والأعمدة والدوال من الكود فقط (لا تخمين).
- **لم أتصل بقاعدة Supabase الحقيقية** ولم أنفذ أي SQL عليها. لذلك كل ما يتعلق بوجود جدول أو سياسة RLS أو دالة Edge منشورة هو **"مطلوب من الكود — غير مُتحقق منه"**.
- شغّلتُ كل صفحات الإدارة offline على بيانات اختبار (`tests/fixtures/admin-supabase-stub.js`) للتأكد من أن الواجهة تُحمَّل وتتصرف صحيحاً مع: مدير، غير مسجل، ليس مديراً، قاعدة متوقفة، تقرير أحداث غير متاح.
- قاعدة المستخدم: **وجود زر أو بطاقة إحصائية ليس دليلاً على أن الوظيفة تعمل.** لذلك صُنّفت كل وظيفة حسب مسارها الفعلي في الكود.

**التصنيفات:** ✅ تعمل · 🟡 تحتاج تحسيناً · 🎭 تجميلية فقط · ❌ ناقصة · ♻️ غير ضرورية/مكررة (لم يُحذف شيء).

---

## 1) الصورة العامة

| الصفحة | الملفات | ما تفعله فعلياً | الحالة |
|---|---|---|---|
| `admin.html` | admin-common.js، admin-dashboard.js، سكربت داخلي | تسجيل دخول المدير (signInWithPassword) → `is_admin()` → لوحة بداية: 4 بطاقات + أحدث الطلبات والرسائل | ✅ / 🟡 |
| `admin-store.html` | admin-store.js (+ guard) | منتجات (إضافة/تعديل/تفعيل/صور/صورة رئيسية)، تصنيفات، بنرات، صورة الصفحة الرئيسية | ✅ بشرط RLS |
| `admin-customers.html` | 13 ملفاً | طلبات (حالة/ملاحظة/واتساب/دعوة تقييم)، استفسارات (حالة/رد/ملاحظة/مرفقات)، تقييمات (اعتماد/رفض/ملاحظة/حذف)، ملف عميل، تقارير CSV، مهام، سجل تواصل | ✅ / 🎭 جزئياً |
| `admin-analytics.html` | admin-analytics.js | مبيعات، حالات، منتجات، تصنيفات، مدن، عملاء متكررون، استفسارات، تقييمات، أوقات، "قراءة ذكية"، تحليلات سلوكية من RPC، تصدير CSV | ✅ / 🟡 |

### الحماية

- كل الصفحات الداخلية تمر بـ `admin-page-guard.js` → `IBRAdmin.requireAdmin()` → `rpc("is_admin")`. **الحماية الحقيقية** يجب أن تكون في RLS. الحارس يمنع العرض فقط ولا يحمي البيانات.
- `admin-common.js` يذكر `roleTable: "user_roles"` في الإعدادات لكنه **لا يستخدمه أبداً**. التحقق يعتمد كلياً على `is_admin()`.
- `admin.html` يكرر منطق `verifyAdmin` داخلياً بدل استخدام `IBRAdmin.verifyAdmin` (♻️ تكرار غير ضار).
- **لا مفاتيح سرية:** `supabase-client.js` يحمل المفتاح العام (publishable) فقط ✅.
- لا Sentry في الإدارة ✅.
- مكتبة Supabase تُحمّل بإصدار عائم (`@supabase/supabase-js@2`) دون تثبيت رقم الإصدار أو SRI 🟡. هذا مذكور سابقاً في `docs/IBR20_BACKEND_APPROVALS.md`.

---

## 2) الكائنات المطلوبة من قاعدة البيانات (مستخرجة من الكود)

| النوع | الاسم | يُستخدم في | العمليات | تحقق |
|---|---|---|---|---|
| RPC | `is_admin()` | admin-common, admin.html | تنفيذ | مطلوب — غير مُتحقق |
| جدول | `orders` | orders-service, analytics, dashboard, customers | select / update(status, admin_note, expected_delivery_date, delivered_at) | غير مُتحقق |
| جدول | `order_items` | orders-service, analytics | select | غير مُتحقق |
| جدول | `customer_messages` | messages-service, customers-service, analytics, dashboard | select / update(status, admin_note, customer_reply, customer_reply_at) | غير مُتحقق |
| جدول | `product_reviews` | admin-analytics (select *) | select | غير مُتحقق (قد تمنعه RLS) |
| View | `public_product_reviews`, `public_review_images` | reviews-service (الإدارة والمتجر) | select | غير مُتحقق |
| جدول | `products`, `categories`, `product_images`, `banner_images`, `home_feature_image` | admin-store | select / insert / update / upsert / delete (البنرات) | غير مُتحقق |
| RPC | `refresh_ibr_analytics_daily_stats(p_start_date,p_end_date)` | admin-analytics | تنفيذ (يكتب تجميعاً) | غير مُتحقق |
| RPC | `get_ibr_analytics_report(p_start_date,p_end_date)` | admin-analytics، والصفحات الجديدة | تنفيذ (قراءة) | غير مُتحقق |
| Edge | `ibr-admin-product-reviews` | reviews-service (list/details/update_status/update_note/delete) | invoke | **غير موجودة في المستودع** — تحتاج تأكيداً |
| Edge | `ibr-create-review-invitation` | admin-customers | invoke | **غير موجودة في المستودع** — تحتاج تأكيداً |
| Storage | `product-images`, `ibr20-site-media` | admin-store | upload | غير مُتحقق |
| Storage | `ibr20-contact-attachments` | messages-service, admin-customers | createSignedUrl(s) | غير مُتحقق |
| Storage | `ibr20-review-images` | reviews-service | createSignedUrl | غير مُتحقق |

**أعمدة `orders` المستخدمة:** id, order_number, idempotency_key, customer_name, customer_phone, city, neighborhood, address, customer_note, subtotal, shipping_fee, total_amount, payment_method, status, created_at, updated_at, expected_delivery_date, delivered_at, admin_note, idempotency_hash.

**الحالات:** new, contacting, confirmed, preparing, shipped, delivered, cancelled.

**أعمدة `customer_messages`:** id, customer_name, customer_phone, customer_email, message_type, subject, message, attachment_path, status, admin_note, created_at, updated_at, product_id, product_name, product_sku, product_image_url, inquiry_number, customer_reply, customer_reply_at.

- **الحالات:** new, in_review, answered, closed.
- **الأنواع:** general, product_question, order_question, complaint, …

**ما يلزمني منك لإغلاق التحقق:** نتيجة استعلامات القسم A من `supabase/migrations-proposed/007_admin_security_and_rls.sql`. هي قراءة فقط: قائمة الجداول، وحالة RLS، والسياسات، ودوال SECURITY DEFINER دون search_path.

---

## 3) التدقيق حسب القسم

### 3.1 التحليلات (admin-analytics.js — 2,244 سطراً)

| الوظيفة | المصدر | الحالة | الملاحظة |
|---|---|---|---|
| تحميل المصادر `fetchAll` | 6 جداول، `select("*")`، صفحات 1000 | 🟡 | يجلب **كل** الصفوف وكل الأعمدة، بما فيها اسم العميل وجواله وعنوانه، لكل فترة. التصفية الزمنية تتم في المتصفح. يتباطأ مع نمو البيانات ويكشف بيانات شخصية لا حاجة لها في التحليلات |
| تحديث التجميع `refresh_ibr_analytics_daily_stats` | RPC | 🟡 | دالة **كتابة** تُستدعى عند كل فتح للصفحة. الأفضل جدولتها (cron) أو زر يدوي |
| تقرير السلوك `get_ibr_analytics_report` | RPC | ✅ بشرط الدالة | يعرض "التحليلات السلوكية غير متاحة" عند الفشل ✅ |
| KPIs، المبيعات اليومية، الحالات، المنتجات، التصنيفات، المدن، المتكررون، الاستفسارات، التقييمات، الأوقات | حساب محلي | ✅ | أرقام محسوبة من سجلات حقيقية |
| "قراءة ذكية للبيانات" `renderInsights` | قواعد محلية | ✅ | نصوص مبنية على الأرقام |
| `exportCSV` | محلي | ✅ | |
| `getAgentContext` | محلي | ♻️ | سياق لمساعد ذكي غير مستدعى من أي صفحة. يذكر صراحةً عدم إرسال بيانات شخصية ✅ |
| فلتر الفترة | اليوم، 7، 30، 90، 365 يوماً، الكل | ✅ | لا يوجد "أمس/هذا الشهر/الشهر الماضي/مخصص" ولا مقارنة بالفترة السابقة لكل المؤشرات؛ أُضيفت في مركز التحليلات الجديد |
| مصدر كل رقم | — | ❌ | لا يميّز بين حقيقي/محسوب/غير متاح. أُضيف في الصفحات الجديدة |

### 3.2 إدارة المتجر (admin-store.js — 2,828 سطراً)

| الوظيفة | الحالة | الملاحظة |
|---|---|---|
| تحميل المنتجات/التصنيفات/الصور/البنرات/صورة الرئيسية | ✅ | `select("*")`. حد 500 منتج و200 تصنيف في الإعدادات |
| حفظ منتج (إضافة/تعديل) + التسعير والخصم | ✅ | يكتب مباشرة في `products`. يعتمد كلياً على RLS للمدير |
| تفعيل/إيقاف منتج أو تصنيف | ✅ | "حذف ناعم" بالإيقاف، وهذا جيد |
| رفع صور المنتج + الصورة الرئيسية | ✅ | Storage `product-images`، وحد 5MB |
| البنرات: إضافة/حذف | ✅ | **حذف نهائي** بعد `confirm()`. لا تراجع، والمقترح سجل تغييرات (002) |
| صورة الصفحة الرئيسية (upsert) | ✅ | |
| سجل التعديلات / التراجع | ❌ | غير موجود. المقترح 002 (`admin_change_log` + `admin_revert_change`) |

### 3.3 العملاء والطلبات (admin-customers.js — 6,022 سطراً + 12 ملف خدمة)

| الوظيفة | المصدر | الحالة | الملاحظة |
|---|---|---|---|
| قائمة الطلبات + بحث/تصفية | orders-service | ✅ | |
| تحديث حالة الطلب | `orders.update` مباشرة | ✅ / 🟡 | يكتب `delivered_at` عند التسليم. لا يتحقق من صحة الانتقال في القاعدة. `IBROrderTimeline.canTransition` موجود محلياً فقط |
| ملاحظة الطلب | `orders.update(admin_note)` | ✅ | |
| موعد التسليم المتوقع | `updateExpectedDeliveryDate` | 🟡 | يُعرض في ملف العميل، لكن دالة تعديله في الخدمة لا تُستدعى من أي زر (عرض فقط) |
| واتساب/نسخ | customer-communications | ✅ | يفتح من جهاز المدير فقط |
| دعوة تقييم بعد التسليم | Edge `ibr-create-review-invitation` | ✅ بشرط الدالة | الدالة ليست في المستودع |
| الاستفسارات: تفاصيل/حالة/رد/ملاحظة/مرفقات | messages-service | ✅ | روابط موقعة مؤقتة للمرفقات ✅ |
| مراجعة التقييمات | admin-reviews → Edge `ibr-admin-product-reviews` | ✅ بشرط الدالة | لا يكتب في الجداول من المتصفح ✅ |
| ملف العميل | customer-profile / customers-service | ✅ | العميل = رقم الجوال، ولا يوجد جدول عملاء |
| تقارير وتصدير CSV | customer-reports | ✅ | |
| **مهام المتابعة** | customer-tasks | 🎭 | تُحفظ **في الذاكرة فقط** وتضيع عند إعادة التحميل. المقترح `admin_tasks` (004) |
| **سجل التواصل** | customer-communications | 🎭 | ذاكرة فقط. الملف نفسه يقول: "سجل التواصل مؤقت" |
| تفاصيل الرسالة | `showMessageDetails`/`renderMessageDetails`/`closeMessageDetails` | ♻️ | **معرّفة مرتين** (الأسطر 2586–2932 و3667–3762). التعريف الثاني يلغي الأول، فالأول كود ميت. لم يُحذف |

### 3.4 لوحة البداية (admin.html + admin-dashboard.js)

| الوظيفة | الحالة | الملاحظة |
|---|---|---|
| تسجيل الدخول | ✅ | البريد وكلمة المرور + `is_admin()` |
| 4 بطاقات (طلبات/منتجات/رسائل/قيد المتابعة) | 🟡 | محسوبة من **آخر 100 سجل** فقط. الصفحة تكتب ذلك بصدق، لكن الرقم ليس الإجمالي |
| أحدث الطلبات والرسائل | ✅ | |
| مقارنة بفترة سابقة / تنبيهات / أولويات | ❌ | أُضيفت في مركز التحكم الجديد |

### 3.5 المطلوب ولم يكن موجوداً (❌ قبل هذا العمل)

مقارنة الفترات في كل مكان، والتنبيهات والأولويات، ورحلة العميل والسلات المتروكة بوضوح، ومصدر كل رقم، وشرائح العملاء، وجودة البيانات، وحالة الخدمات، وسجل النشاط، والأدوار المتعددة، والإعدادات في القاعدة، ومراقبة الأخطاء ومراقبة IBR AI. القسم 5 يبيّن ما نُفّذ منها وما يحتاج تفعيلاً.

---

## 4) الأمان والخصوصية — ملاحظات مرتبة حسب الأهمية

1. **كل الكتابات الإدارية تتم مباشرة من المتصفح** (`orders.update`، `products.insert/update`، `banner_images.delete`…). هذا آمن **فقط** إن كانت RLS تمنع غير المدير، وهذا غير مُتحقق. المطلوب أولاً نتيجة استعلام التدقيق (007-A).
2. التحليلات تجلب البيانات الشخصية لكل الطلبات دون حاجة. صفحة مركز التحليلات الجديدة تقرأ **دون** الاسم والجوال (`pii:false`)، وهذا مُختبر (AD11).
3. دالة التجميع الكاتبة تُستدعى عند كل تحميل للتحليلات. اقتراح: جدولتها.
4. الحذف النهائي للبنرات دون تراجع.
5. الإصدار العائم لمكتبة Supabase دون SRI.
6. لا يوجد سجل نشاط: لا يمكن معرفة من غيّر حالة طلب أو سعر منتج.

**لم أغيّر أي سياسة أو دالة منشورة.** كل الاقتراحات في `supabase/migrations-proposed/`.

---

## 5) ما تغيّر في الإدارة (دون حذف أي وظيفة)

| الإضافة | الحالة |
|---|---|
| 4 صفحات جديدة: مركز التحكم، مركز التحليلات، ملفات العملاء والشرائح، النظام | ✅ قراءة فقط، مُختبرة |
| روابط للصفحات الجديدة في الصفحات الأربع القديمة | ✅ (إضافة روابط فقط) |
| محرك حساب نقي + طبقة بيانات + مكونات مشتركة + هوية IBR20 | ✅ |
| 7 ملفات SQL مقترحة | 📄 غير مطبقة. اختُبرت محلياً على PostgreSQL مؤقت بمخطط محاكٍ |

**التفاصيل:** `IBR20-ADMIN-COMPLETE-DELIVERY.md` و `IBR20-Admin-Functions-Inventory.md`.
