# IBR20 — خريطة الأنظمة (System Architecture)

الإصدار 1.2. تاريخه 2026-12-02. الأقسام 1–5 تصف الوضع **بعد Phase 0**، والقسم 7 يضيف ما بُني في المراحل B–G، وتُحدَّث الوثيقة مع كل تغيير فعلي في البنية. الأدلة التفصيلية في `IBR20_PROJECT_AUDIT.md`.

## 1. الصورة العامة

```
                    GitHub Pages (ibr20.store) — HTML/CSS/JS ثابت، بلا خطوة بناء
 ┌─────────────────────────────────────────────────────────────────────────────┐
 │ الصفحات (14)                                                                 │
 │  index · products · product · cart · order · wishlist · account · login     │
 │  contact · track-order · track-inquiry · review · ibr-ai · IBR20_about      │
 │                                                                             │
 │ طبقة مشتركة:  ibr-sentry → supabase-js(CDN) → store.js → auth.js → [وحدات]  │
 └───────────────┬───────────────────────────────┬─────────────────────────────┘
                 │ PostgREST / RPC / Storage      │ Edge Functions
                 ▼                                ▼
     Supabase  edttlagqjrcqccxnbcej       ibr-agentic-ai ── n8n (Intake/Gateway) ── Gemini/Groq/OpenRouter
     جداول + RLS + RPC + Auth              ibr-analytics
                                           ibr-customer-review-link · ibr-review-portal · ibr-submit-product-review
 لوحة الإدارة: مجلد "الادارة والتحكمات" خارج نسخة النشر (لم يُدقَّق)
```

## 2. سجل الأنظمة

| # | النظام | المسؤولية | الملفات | يقرأ | يكتب | أحداث | الاعتماديات | الضعف والتداخل |
|---|---|---|---|---|---|---|---|---|
| S1 | عميل البيانات | إنشاء `window.supabaseClient` | store.js §1 | — | — | — | supabase-js CDN | review.html وbanner.html ينشئان عميلاً ثانياً |
| S2 | الكتالوج | تحميل المنتجات والتصنيفات وتطبيعها، و**حالات الكتالوج** (loading/fresh/cached-stale/empty/error) مع تنبيه وإعادة محاولة | store.js §16 و"CATALOG STATE"، وproducts.html، وproduct.html، وwishlist.js | `products`، `categories` | `ibr-products`، `ibr-products-meta-v1` (جديد) | `ibr:catalog-state` (جديد) | S1 | 4 مسارات تحميل (الدمج في المرحلة C). ~~منتجات وهمية~~ أُزيلت في Phase 0 |
| S3 | التسعير | `getProductPricing` (fixed/from/quote، والخصم الزمني) | store.js §15 + نسخ في products/product/ibr-order | المنتج | — | — | — | 4 نسخ من المنطق نفسه |
| S4 | الكتالوج التفاعلي | تصنيفات، وبحث، وفرز، وفلتر خصم، وبطاقات | products.html (مضمّن) + wishlist.js | S2، S10 | عبر `IBRWishlist` | — | S5، S9، S10 | بحث حرفي. المفضلة موحدة منذ Phase 0 |
| S5 | الاكتشاف المخصص | ترتيب حسب سلوك التصفح | ibr-smart-discovery.js | — | `ibr-smart-discovery-v1` | — | — | يُطبَّق على نتائج البحث |
| S6 | التوصيات المحلية | مشاهدات، واهتمامات، وتوصيات الرئيسية، وتفضيلات "المزيد/أقل" | store.js §4–§13، وindex.html | — | 6 مفاتيح `ibr-*-v1` | `ibr:recommendations-updated` | `store_recommendation_settings` | يتداخل مع S5 وS7 وS10 |
| S7 | التوصيات الذكية | تشابه وتكامل | ibr-smart-recommendations.js | — | `ibr-smart-recommendations-v1` | `ibr:recommendations-ready` | S5 | **غير مستدعى** |
| S8 | المنتج | العرض، والمعرض، والتوفر، والمشاركة، وSEO، والمنتجات ذات الصلة، والتقييمات | product.html (مضمّن) | S2، والتقييمات | `ibr20_ai_product_context_v1` | — | S10، reviews-service (**مفقود**، قسم التقييمات مخفي) | النسخة المحفوظة تُعرض موسومة، والشراء معطل |
| S9 | السلة | إضافة، وكمية، وحذف، وتراجع، وعداد | store.js §17–§27، وcart.html | S2 | `ibr-cart` | — | S11 (تحليلات) | `alert()` |
| S10 | المفضلة v2 | قوائم، ومقارنة ≤4، ومشاركة، وتنبيهات، ومشاهدات حديثة. **المصدر الوحيد للمفضلة** | wishlist.js (يُحمَّل أيضاً في products.html) | `products` | `ibr20_wishlist_v2`، `ibr20_recent_views`. المفاتيح القديمة تُرحَّل مرة ثم تُحذف | `ibr:wishlist-updated`، `storage` | — | أُصلح السباق والعناصر العائدة في Phase 0 |
| S11 | الطلب | ملخص، وتحقق، و`submit_ibr_order`، وidempotency. **يتطلب كتالوجاً بحالة `fresh`** | store.js §29، وibr-order.js، وorder.html | `ibr-cart`، S2 | `ibr-order-idempotency-key`، `ibr-last-order-number` | — | RPC | المفتاح يبقى بعد تعديل السلة. رسالة الفشل تعرض نص الخطأ الخام |
| S12 | الهوية | Auth، والحماية، والتحويل، ورابط الحساب في `.header-actions`، والترحيب | auth.js، login.html، account.html | Auth، `get_my_*` | sb token، `ibr-welcome-shown-v2` | `ibr:auth-change`، `ibr:auth-event` | S1 | سليم |
| S13 | الاستفسارات | إرسال مع مرفقات، وتتبع | contact.html، track-inquiry.html | — | Storage | — | RPC | — |
| S14 | ما بعد الشراء | تتبع الطلب، ورابط التقييم، وبوابة التقييم | track-order.html، review.html | RPC/Edge | Storage | — | Edge Functions | `?order=` غير مقروء |
| S15 | التحليلات | أحداث مشروطة بالموافقة، وزر "إعدادات الخصوصية" في الصفحات التي لا تحتوي رابط الخصوصية | ibr-analytics.js، ibr-analytics-consent.js | — | `ibr-analytics-*` | — | `ibr-analytics` Edge | أُصلح خطأ الشريط في Phase 0. البحث يُرسل طوله فقط |
| S16 | مراقبة الأخطاء | Sentry مُنقّى | ibr-sentry.js | — | — | — | Sentry CDN | لا تصنيف شدة ولا مؤشرات صحة وظيفية |
| S17 | IBR AI | محادثة، وسياق، وتحويل لموظف | ibr-ai.js 2.2.0، ibr-ai.html (بالهيدر الموحد) | sessionStorage contexts | `ibr20_ai_visitor_v1` | — | `ibr-agentic-ai` → n8n | لا وصول للكتالوج في الخلفية. ملف المستودع C1 فقط (Phase 0 §P0-6) |
| S18 | التنقل | **نظام واحد**: هيدر موحد، وقوائم فرعية بالنقر، ودرج جوال من اليمين، وإدارة التركيز، وعداد المفضلة | `assets/js/ibr-navigation.js` + `assets/css/ibr-header.css` + نفس markup في 14 صفحة (مختصر في review.html) | `ibr20_wishlist_v2` (قراءة) | — | يستمع: `ibr:wishlist-updated`، `storage` | — | الصفحة الوحيدة المختصرة: review.html |
| S19 | محتوى الرئيسية | بنر iframe، وصورة مميزة، وأقسام | index.html، banner.html، store.js §34 | `banner_images`، `home_feature_image` | — | — | — | H1 داخل iframe |

## 3. ترتيب التحميل الحالي (المعتمد ضمنياً)

```
<head>: style.css → ibr-header.css → ibr-navigation.js (defer, مستقل)
ibr-sentry.js  →  supabase-js@2 (متزامن)  →  store.js  →  [ibr-*-context.js]  →  auth.js
  →  [ibr-smart-discovery.js → ibr-smart-recommendations.js]  →  [wishlist.js]
  →  ibr-analytics.js → ibr-analytics-consent.js  →  [ibr-order.js | ibr-products-ai-promo.js]
```

**افتراضات يعتمد عليها الكود** (يجب أن تبقى صحيحة):
- `window.supabase` موجود قبل store.js.
- `window.supabaseClient` موجود قبل auth.js وwishlist.js.
- `window.IBR` موجود قبل ibr-order.js والسكربتات المضمّنة.
- store.js لا يحمّل المنتجات في products.html. يكتشف ذلك بوجود `#products-grid` و`#category-tiles` و`#subcategory-panel`.

## 4. نقاط التداخل التي تحتاج دمجاً

| التداخل | الأنظمة | الحل المقترح |
|---|---|---|
| تحميل المنتجات | S2 ×4 | طبقة بيانات واحدة تعيد Promise مشتركاً |
| التسعير | S3 ×4 | `IBR.getProductPricing` المصدر الوحيد |
| ذاكرة الاهتمام والمشاهدة | S5، S6، S7، S10 (recent) | ذاكرة سياق واحدة + محوّل يقرأ المفاتيح القديمة |
| ~~المفضلة~~ | S4 مقابل S10 | **تم في Phase 0**: S4 يستدعي `IBRWishlist`، والترحيل يمسح المفتاح القديم |
| الهيدر والتذييل | S18 × 14 صفحة | **الهيدر تم في Phase 0** (markup موحد + ملفان مشتركان). التذييل في المرحلة B |

## 5. الاعتماديات الخارجية الحرجة
- **Supabase** هو نقطة الفشل الوحيدة للكتالوج والطلب. منذ Phase 0 يُعرض الفشل بوضوح (نسخة محفوظة موسومة أو خطأ)، ويتوقف الطلب.
- **supabase-js من CDN غير مثبّت الإصدار.**
- **n8n ومزودو الذكاء** للمساعد فقط. فشلها لا يمنع التصفح (✔ ibr-ai معزول).

## 6. سجل التحديثات
| التاريخ | التغيير |
|---|---|
| 2026-12-02 | الإصدار الأول. يصف الوضع الحالي فقط، ولم يتغير أي ملف |
| 2026-12-02 | 1.1 (Phase 0): S18 نظام تنقل واحد في ملفين مستقلين، وS2 حالات الكتالوج بلا بيانات وهمية، وS10 المصدر الوحيد للمفضلة، وS11 الطلب يتطلب `fresh`، وS15 إصلاح الموافقة |
| 2026-12-02 | 1.2 (B–G): طبقة التصميم، ومحرك البحث، وذكاء المنتج، والمقارنة، والمستشار، وسياق العميل، وجسر IBR AI، وSEO. التفاصيل في القسم 7 |

## 7. الوحدات الجديدة (المراحل B–G)

كل وحدة **اختيارية**: إن لم تُحمَّل أو فشلت، يبقى المتجر الأساسي يعمل.

| الوحدة | الملف | تعتمد على | الصفحات | تكتب في التخزين؟ |
|---|---|---|---|---|
| رموز التصميم | `assets/css/ibr-theme.css` | — | كل الصفحات (تُحمَّل آخراً) | — |
| المكونات | `assets/css/ibr-components.css`، `assets/js/ibr-ui.js` (`IBRUI`) | — | كل الصفحات | لا |
| تخطيط الصفحات الجديدة | `assets/css/ibr-pages.css` | الرموز | compare، discover، help-center، guides، 404، الرئيسية | — |
| البحث | `assets/js/ibr-search.js` (`IBRSearch`) | — (وحدة نقية) | products، compare، discover، product، ibr-ai | لا |
| واجهة الاقتراحات | `assets/js/ibr-search-ui.js` (`IBRSearchUI`) | IBRSearch، IBR | products | لا |
| ذكاء المنتج | `assets/js/ibr-product-intel.js` (`IBRProductIntel`) | IBRSearch | product، compare، discover | لا |
| إضافات صفحة المنتج | `assets/js/ibr-product-extras.js` | الحدث `ibr:product-rendered`، Intel، Wishlist، Context | product | عبر IBRWishlist فقط |
| المقارنة | `assets/js/ibr-compare.js` | IBR، IBRWishlist، IBRSearch، Intel | compare | عبر IBRWishlist فقط |
| سياق العميل | `assets/js/ibr-context.js` (`IBRContext`) | IBR، IBRSmartDiscovery، IBRWishlist (قراءة) | product، discover | `ibr-customer-context-v1` فقط، وبموافقة العميل |
| محرك المستشار | `assets/js/ibr-advisor-engine.js` (`IBRAdvisor`) | IBRSearch، Intel | discover | لا |
| واجهة المستشار | `assets/js/ibr-advisor.js` | IBRAdvisor، IBR، IBRContext | discover | عبر IBRContext |
| جسر IBR AI | `assets/js/ibr-ai-catalog.js` (`IBRAICatalog`) | IBRSearch، IBR | ibr-ai | لا |

**مصدر البيانات الوحيد للمنتجات:** `IBR.loadProducts()` في `store.js`، مع النسخة المحفوظة `ibr-products` وحالة `ibr:catalog-state`. لا توجد وحدة جديدة تقرأ من Supabase مباشرة.

**قواعد البناء:**
- الصفحات الجديدة تُولَّد من قالب واحد يأخذ الهيدر الحي من `cart.html`، لتبقى القائمة متطابقة في كل الصفحات.
- مولّد الصفحات خارج المستودع، والصفحات الناتجة HTML عادي يمكن تحريره مباشرة.

**الاختبارات:**
- `tests/e2e/harness.js`: أداة مشتركة.
- `tests/e2e/phase0-acceptance.js`: قبول المرحلة 0.
- `tests/e2e/phaseG-functional.js`: الوظائف والجودة.
- `tests/unit/*.test.js`: اختبارات الوحدة.

