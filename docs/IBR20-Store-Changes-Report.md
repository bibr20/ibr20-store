# IBR20 — تقرير تعديلات المتجر (IBR20-Store-Changes-Report)

**الأساس:** نسختك المرفقة `IBR20-PhaseB-G-Delivery بعد التعديل` كما هي. محفوظة في الوسم `user-baseline`، مع نسخة احتياطية tar قبل أي تعديل.

**القاعدة:** لا تغيير في الهوية أو الألوان أو الخطوط أو المقاسات أو التخطيط أو الرأس أو التذييل أو البطاقات أو الأزرار. فرع إعادة التصميم السابق **لم يُطبَّق ولم يُدمج**.

## الملفات المعدّلة

| الملف | التعديل | أثر بصري؟ |
|---|---|---|
| `products.html` | إصلاح التقاط المؤشر في شريط التصنيفات (A1). حذف رسائل `[IBR TEST]` من الـconsole | لا |
| `assets/js/ibr-navigation.js` → 1.1.0 | قوائم فرعية تُفتح وتُغلق، و`aria-controls`، والإغلاق بالنقر خارج القائمة، وقفل تمرير يعمل على iOS، وفتح قسم الصفحة الحالية (A2) | القوائم الفرعية تبدأ مغلقة على الجوال (هذا هو الإصلاح المطلوب) |
| `assets/css/ibr-header.css` | القائمة الفرعية على الجوال تُعرض عند `is-open` فقط. مساحة لمس شفافة لزر القائمة | لا (الشكل عند الفتح كما هو) |
| `product.html` | تحميل `reviews-service.js`، وتوزيع النجوم، وملاحظة النشر، وحالة خطأ صادقة (A3) | قسم التقييمات أصبح ظاهراً |
| `404.html` | روابط الرأس بمسار مطلق (تعمل من المسارات الفرعية) | لا |
| `assets/js/wishlist.js` | سطر حدث تتبع عند الإضافة/الإزالة/المقارنة | لا |
| `assets/js/store.js` | سطر حدث تتبع عند الحذف من السلة | لا |
| `contact.html` | سطر حدث عند نجاح الاستفسار. تحميل التحليلات والجسر (دون شريط موافقة). حذف تحميل Sentry المكرر | لا |
| `review.html` | سطر حدث عند نجاح إرسال التقييم (دون نصه) | لا |
| 13 صفحة تحمّل `ibr-analytics.js` | إضافة `<script src="assets/js/ibr-store-events.js">` بعده | لا |
| `tests/fixtures/supabase-stub.js` | واجهتا التقييمات العامة ببيانات اختبار | — (اختبارات فقط) |

## الملفات الجديدة

| الملف | الوظائف | المكان |
|---|---|---|
| `assets/js/reviews-service.js` | نسخة **مطابقة** لملف الإدارة: `fetchProductReviewsPage`، `getProductReviewStats`، `fetchReviewImages`، `formatDate`… | يُحمَّل في `product.html` فقط |
| `assets/js/ibr-store-events.js` | `IBRStoreEvents` يستمع لـ`ibr:track`. يمرّر `favorite` و`inquiry_submitted`، ويعلّق 5 أحداث جديدة حتى موافقتك. `stats()` | بعد `ibr-analytics.js` |
| `tests/e2e/phaseA-fixes.js` | 29 فحصاً | — |
| `tests/e2e/store-events.js` | 5 فحوص | — |

## الوظائف المُصلحة

| المشكلة | السبب الجذري | الإصلاح | الموضع |
|---|---|---|---|
| أزرار "تصفح حسب الفئة" لا تعمل | `setPointerCapture` لحظة الضغط بالفأرة يجعل `click` يُوجَّه إلى الحاوية `#category-tiles`، فيفشل `closest("button.category-tile")` | الالتقاط بعد سحب فعلي > 5px فقط | `products.html`، سكربت السحب (`pointerdown`/`pointermove`) |
| "الأثاث" و"خدمات العملاء" على الجوال لا تُغلق | قاعدة `display:block !important` في "MOBILE MENU FULL HEIGHT FIX" تُظهر القوائم الفرعية دائماً. وكذلك نقرة زر القائمة كانت تغلق القسم المفتوح تلقائياً | `display:none` افتراضياً و`block` مع `.is-open`. إغلاق المجموعات بالنقر الخارجي على الحاسوب فقط | `ibr-header.css`، `ibr-navigation.js` (`setGroup`، و`document click`) |
| قسم التقييمات مخفي | `reviews-service.js` مفقود منذ المرحلة 0 | إضافة الملف المعتمد من الإدارة | `product.html` |
| رسالة "لا توجد تقييمات" عند الخطأ | `renderReviews()` تكتب فوق رسالة الخطأ | `reviewLoadFailed` | `product.html` |
| روابط صفحة 404 من مسار فرعي | الروابط النسبية بعد تعديل الرأس | `/index.html`… | `404.html` |

## ما يبقى كما هو (مضمون)

- **مفاتيح localStorage:** `ibr-cart`، `ibr20_wishlist_v2`، `ibr-products`، `ibr-analytics-consent-v1`.
- **الأحداث:** `ibr:wishlist-updated`.
- **الروابط:** `product.html?id=`/`?slug=`، و`products.html?category=`.
- **الأنظمة:** الدخول، والطلبات والدفع، والسلة، والمفضلة، والمقارنة، والبحث العربي والإنجليزي، وIBR AI. كلها لم تتغير، والتحقق باختبار المرحلة G 107/107.
- **ملاحظة HTML من نسختك:** في `index.html` يوجد `</a>` زائد بعد رابط السلة. المتصفح يتجاهله، ولم ألمسه لأنه من تعديلك.

## اللقطات

- قبل: `docs/screenshots/store-before/`
- بعد: `docs/screenshots/store-after/`
- القائمة مفتوحة، والتقييمات، والحالة الفارغة: `docs/screenshots/store-after/390-*.png`
- المقارنة: `docs/screenshots/pixel-diff.md`
