# IBR20 — تقرير تدقيق المشروع (المرحلة الأولى)

| البند | القيمة |
|---|---|
| تاريخ التدقيق | 2026-12-02 |
| المصدر | `IBR20-Store-Publish.zip`. المستودع `bibr20/ibr20k`، الفرع `main`، الإيداع `1eaeff2` ("Initial IBR20 storefront upload") |
| نطاق التدقيق | كل ملفات النسخة: 14 صفحة HTML (منها `assets/banner/banner.html`)، و5 ملفات CSS، و13 ملف JavaScript، و`supabase/` |
| ما لم يُعدَّل | **لم يُعدَّل أي ملف في المشروع.** العمل كله تم على نسخة مستخرجة منفصلة |
| ما لم يُفحص | قاعدة البيانات وسياسات RLS ودوال RPC (لا وصول)، ومجلد الإدارة `الادارة والتحكمات` (غير موجود في النسخة)، والدوال الخلفية عدا `ibr-agentic-ai`، وGitHub Pages الحي |

**طريقة الاختبار.** شغّلت كل صفحة في Chromium (Playwright) على مقاسين: كمبيوتر 1366px وجوال 390px. اعترضت كل طلبات الشبكة الخارجية. في سيناريو أول وضعت بدل Supabase **بديلاً اختبارياً ببيانات وهمية واضحة** (6 منتجات مكتوب في أسمائها "(اختبار)"). في سيناريو ثانٍ فصلت Supabase تماماً.
- لم يُنفَّذ أي طلب أو تعديل حقيقي.
- كل نتيجة موسومة "✔ مُختبر" نُفّذت فعلاً.
- نتائج "📖 قراءة كود" مستنتجة من الكود دون تشغيل.

---

## 0. ملخص تنفيذي

المتجر قائم وفيه منظومة أكبر مما يوحي به ملف README:
- كتالوج من Supabase.
- سلة وطلب عبر `submit_ibr_order` مع مفتاح منع تكرار (idempotency).
- حساب Supabase Auth.
- تتبع طلبات واستفسارات.
- مفضلة متقدمة فيها قوائم ومقارنة حتى 4 منتجات ومشاركة.
- تحليلات مشروطة بالموافقة.
- Sentry مُنقّى.
- مساعد IBR AI 2.2.0.

لكن التدقيق كشف مشكلات حرجة. معظمها **مُختبر فعلياً**:

1. **تعديلات غير محفوظة في Git تكسر قائمة الجوال في 6 صفحات** (✔). توجد تعديلات قائمة لم أنشئها على `index.html` و`style.css` و`store.js`. `store.js` الجديد يعتمد على هيدر جديد موجود في `index.html` فقط. النتيجة: زر القائمة على الجوال لا يفعل شيئاً في السلة والمنتجات والمنتج والتواصل والطلب و"من نحن". في نسخة Git المحفوظة (HEAD) تعمل القائمة.
2. **يعرض المتجر منتجات وهمية عند تعذر الاتصال بـ Supabase** (✔). يعود `store.js` إلى مصفوفة `sample` فيها "كرسي أطفال خشبي" و"طاولة مع كرسيين" بأسعار مخترعة، وتظهر في الرئيسية كتوصيات.
3. **التقييمات في صفحة المنتج معطلة دائماً** (✔). الصفحة تحمّل `./الادارة والتحكمات/js/reviews-service.js`، وهو غير موجود في النسخة (404). النتيجة: "خدمة التقييمات غير متاحة حالياً" لكل منتج.
4. **قائمة الجوال في `ibr-ai.html` لا تفتح** (✔). JavaScript يضيف الصنف `active`، وCSS يفتحها بـ `is-open`.
   - ملاحظة صريحة: هذا الخطأ كان موجوداً أيضاً في `ibr-ai.js` الذي سلّمته في حزمتي v3 وv4، ولم أكتشفه حينها.
5. **خطأ JavaScript في شريط موافقة التحليلات لكل زائر جديد** (✔). `settingsButton is not defined` في `ibr-analytics-consent.js`، ويظهر على كل الصفحات الـ9 التي تحمّل الشريط.
6. **نسخة Edge Function في المستودع قديمة** (📖). الملف هو C1 1.0.0 بلا ردود المساعد، بينما الإنتاج يعمل بـ C2 (دليل السجلات السابقة). النشر من هذا المستودع سيحذف ميزة الرد الذكي.
7. **المفضلة مقسومة على نظامين، والمحذوف يعود من جديد** (✔).
   - صفحة المنتجات تحفظ في `ibr-favorites`، أما صفحة المنتج وصفحة المفضلة فتستخدمان `ibr20_wishlist_v2`.
   - ما يُحذف من صفحة المفضلة يعود بعد إعادة التحميل.
   - في صفحة المنتج يظهر المنتج المحفوظ كأنه غير محفوظ، والنقر عليه يحذفه.
8. **البحث حرفي** (✔). يبحث في الاسم وSKU فقط:
   - "طاوله" و"مكتـب" و"مكاتب" و"desk" و"سفرة" و"اطفال" تعطي **صفر نتائج**.
   - النتائج يُعاد ترتيبها حسب سلوك التصفح وليس حسب الصلة.

---

## 1. شجرة المشروع

```
IBR20-Store-Publish/
├── index.html              الرئيسية (بنر iframe + توصيات + أقسام)       [معدّل غير محفوظ]
├── products.html           الكتالوج: بحث، تصنيفات، فرز، مفضلة (منطق مضمّن 62KB)
├── product.html            تفاصيل المنتج: معرض، سعر، توفر، مشاركة، تقييمات، SEO (منطق مضمّن 61KB)
├── cart.html               السلة
├── order.html              إتمام الطلب (COD) ← submit_ibr_order
├── wishlist.html           المفضلة: قوائم، مقارنة، مشاركة، تنبيهات
├── login.html              دخول/تسجيل/استعادة كلمة المرور
├── account.html            الحساب: الملف، الطلبات، الاستفسارات (محمية)
├── contact.html            استفسار + مرفقات ← submit_customer_inquiry
├── track-order.html        تتبع الطلب (رقم + جوال) ← track_ibr_order + رابط تقييم
├── track-inquiry.html      تتبع الاستفسار ← track_customer_inquiry
├── review.html             بوابة التقييم عبر رمز (Edge Functions)
├── ibr-ai.html             مساعد IBR AI
├── IBR20_about.html        من نحن
├── README.md / README.txt  توثيق قديم لا يطابق الواقع
├── .gitignore
├── assets/
│   ├── banner/banner.html  بنر تفاعلي مستقل (iframe) يقرأ banner_images
│   ├── css/  style.css (78KB) [معدّل] · ibr-ai.css · ibr-ai-handoff.css · order.css · wishlist.css
│   └── js/   store.js (103KB) [معدّل] · auth.js · wishlist.js · ibr-ai.js · ibr-analytics.js ·
│             ibr-analytics-consent.js · ibr-sentry.js · ibr-smart-discovery.js ·
│             ibr-smart-recommendations.js · ibr-order.js · ibr-products-ai-promo.js ·
│             ibr-cart-ai-context.js · ibr-wishlist-ai-context.js
└── supabase/
    ├── config.toml
    └── functions/ibr-agentic-ai/index.ts   (C1 1.0.0 — أقدم من المنشور)
```

**لا توجد في النسخة أي صور:** لا شعار، ولا favicon، ولا صورة OG. صور المنتجات والبنر تأتي من Supabase Storage. كذلك لا توجد الملفات التالية: `robots.txt`، `sitemap.xml`، `404.html`، `CNAME`.

### حالة Git عند الاستلام

`git status` يُظهر **3 ملفات معدّلة غير محفوظة**:

| الملف | حجم التغيير الفعلي (بعد تجاهل نهايات الأسطر) |
|---|---|
| `assets/css/style.css` | +724 سطراً |
| `assets/js/store.js` | 1940 سطراً |
| `index.html` | 706 سطراً |

كل الملفات الثلاثة حُوّلت أيضاً إلى نهايات أسطر CRLF، فيبدو حجم الفرق أكبر من حقيقته (~8000 سطر). المحتوى إعادة تصميم للهيدر ("PREMIUM NAVIGATION") بدأت في `index.html` وحده. **لم ألمس هذه التعديلات.** انظر §11-P0-1.

---

## 2. الصفحات

| الصفحة | الغرض | CSS | سكربتات (بالترتيب) | Sentry | تحليلات | H1 | ملاحظات |
|---|---|---|---|---|---|---|---|
| index.html | الرئيسية | style.css | sentry, supabase-js, store, auth, smart-discovery, smart-recommendations, analytics, consent | ✔ | ✔ | **0** | H1 داخل iframe البنر فقط |
| products.html | الكتالوج | style.css + 24KB مضمّن | … + discovery, recommendations, analytics, consent, ai-promo | ✔ | ✔ | 1 | يحمّل المنتجات بنفسه (لا عبر store.js) |
| product.html | المنتج `?id=` أو `?slug=` | style.css + 20KB | … + **reviews-service.js (مفقود)**, auth, wishlist, analytics | ✔ | ✔ | 1 (0 عند منتج غير موجود) | JSON-LD + canonical عبر JS |
| cart.html | السلة | style.css + 22KB | store, cart-ai-context, auth, analytics | ✔ | ✔ | 1 | |
| order.html | إتمام الطلب | style.css + order.css | store, auth, analytics, ibr-order | ✔ | ✔ | 1 | COD |
| wishlist.html | المفضلة | wishlist.css + IBM Plex | store, wishlist-ai-context, auth, wishlist(defer), analytics | ✔ | ✔ | 1 | رابط مكسور `about.html` |
| login.html | المصادقة | style.css + Almarai | store, auth | ✔ | ✘ | 1 | **بلا قائمة تنقل** |
| account.html | الحساب | style.css + Almarai | store, auth | ✔ | ✘ | 1 | **بلا زر قائمة جوال** |
| contact.html | التواصل | style.css | **sentry ×2**, store, auth | ✔ | ✘ | 1 | |
| track-order.html | تتبع الطلب | مضمّن + Tajawal | store, auth, analytics | ✔ | ✔ | 1 | **بلا قائمة تنقل** |
| track-inquiry.html | تتبع الاستفسار | مضمّن فقط | store, auth, analytics | ✔ | ✔ | 1 | **بلا قائمة تنقل** |
| review.html | بوابة التقييم | مضمّن فقط | sentry, analytics + supabase (ESM) | ✔ | ✔ | 1 | عميل Supabase ثانٍ مستقل |
| ibr-ai.html | المساعد | ibr-ai.css + handoff + FontAwesome | supabase, store, auth, ibr-ai 2.2.0 (defer) | ✘ (مقصود) | ✘ | 1 | قائمة الجوال لا تفتح |
| IBR20_about.html | من نحن | style.css + 22KB + Cairo/Tajawal | store, auth | ✔ | ✘ | **2** | |
| assets/banner/banner.html | بنر الرئيسية | مضمّن | supabase مباشر | — | — | 1 | روابط صور ثابتة IBR-001…009 |

**صفحات مذكورة في الوثائق وغير موجودة:** `about.html` (الاسم الفعلي `IBR20_about.html`)، و`admin.html`، و`compare.html`، و`faq.html`، و`help-center.html`، و`guides.html`، و`furniture-care.html`، و`order-confirmation.html`، وصفحات السياسات. **صفحات موجودة وغير مذكورة في الوثيقة الأولى:** `order.html`، و`review.html`.

---

## 3. ملفات CSS

| الملف | الحجم | يُحمَّل في | ملاحظات |
|---|---|---|---|
| style.css | 78KB | 9 صفحات | نظام "UNIFIED STORE DESIGN SYSTEM 3.0". الألوان: `--ibr-wood:#76543a`، و`--ibr-wood-dark:#563b29`، و`--ibr-page:#f5f1eb`، و`--ibr-green:#47745d`. يستورد Almarai عبر `@import` (يحجب العرض) |
| ibr-ai.css | 24KB | ibr-ai.html | نظام ألوان مستقل (`--ai-*`) |
| ibr-ai-handoff.css | 0.5KB | ibr-ai.html | من حزمة v4 |
| order.css | 13KB | order.html | |
| wishlist.css | 24KB | wishlist.html | هوية مستقلة: IBM Plex Sans Arabic + Georgia، ولا يستخدم style.css |
| CSS مضمّن | 7–24KB لكل صفحة | 10 صفحات | تكرار كبير، كل صفحة تعيد تعريف هيدرها وأزرارها |

**التعارضات والانحرافات عن الهوية المطلوبة:**

| الجانب | الوضع الحالي | المطلوب في الوثائق |
|---|---|---|
| عائلات الخطوط | 5 عائلات: Almarai (المتجر)، Tajawal (تتبع الطلب)، Cairo + Tajawal (من نحن)، IBM Plex + Georgia (المفضلة)، Tahoma (التقييم وتتبع الاستفسار) | Tajawal للمتجر |
| ألوان الهوية | البني `#76543a`، والزيتوني `#47745d` | البني `#68452e`، والبني الداكن `#49301f`، والعاجي `#f7f3ed`، والكريمي `#fbf8f3`، والزيتوني `#66745d`، والنحاسي `#b58a52` |

- 4 صفحات بلا style.css إطلاقاً: track-order، وtrack-inquiry، وreview، وwishlist. لذلك يختلف هيدرها وتذييلها كلياً.
- **قياس آلي (✔):** لا يوجد تمرير أفقي في أي صفحة على 390px أو 1366px. أهداف اللمس الأصغر من 32px: 4 إلى 31 عنصراً حسب الصفحة، وأكثرها في wishlist (31).

---

## 4. ملفات JavaScript

| الملف | الحجم | المسؤولية | يُحمَّل في | واجهة عامة |
|---|---|---|---|---|
| store.js | 103KB | عميل Supabase (`window.supabaseClient`)، وتحميل وتخزين المنتجات، والتسعير والخصم، والسلة، والطلب، والتوصيات المحلية، وقائمة التنقل، وصورة الرئيسية | كل الصفحات عدا review/banner | `window.IBR` |
| auth.js | 34KB | Supabase Auth، وحماية account، والتحويل الآمن (same-origin)، وعنصر الحساب في الهيدر، ونافذة الترحيب، و`get_my_ibr_orders` و`get_my_customer_inquiries` | 11 صفحة | `window.IBRAuth` |
| wishlist.js | 60KB | المفضلة v2: قوائم (≤30)، ومقارنة (≤4)، ومشاركة عبر `?shared=`، وتنبيهات، ومشاهدات حديثة، وترحيل مفاتيح قديمة | product, wishlist | `window.IBRWishlist` |
| ibr-ai.js | 57KB | مساعد IBR 2.2.0 (من حزمة v4) | ibr-ai.html | `window.IBRAI` |
| ibr-analytics.js | 42KB | تحليلات أحداث ← `functions/v1/ibr-analytics`. **لا ترسل نص البحث، بل طوله وعدد النتائج فقط** | 9 صفحات | `window.IBRAnalytics` |
| ibr-analytics-consent.js | 21KB | شريط الموافقة | 9 صفحات | **فيه خطأ ReferenceError** |
| ibr-sentry.js | 11KB | Sentry: بلا PII، بلا breadcrumbs، بلا replay، مع تنقية الأحداث. محمي من التحميل المزدوج | 12 صفحة (ليس ibr-ai) | |
| ibr-smart-discovery.js | 26KB | ترتيب مخصص حسب سلوك التصفح (65% تخصيص / 35% اكتشاف) + تطبيع عربي بسيط | index, products | `window.IBRSmartDiscovery` |
| ibr-smart-recommendations.js | 32KB | محرك توصيات بالتشابه والتكامل | index, products | `window.IBRSmartRecommendations`، **لا تستدعيه أي صفحة** |
| ibr-order.js | 9KB | ملخص الطلب في order.html | order | |
| ibr-products-ai-promo.js | 11KB | بطاقة/زر ترويج للمساعد داخل شريط الكتالوج | products | |
| ibr-cart-ai-context.js / ibr-wishlist-ai-context.js | 4KB / 2KB | تمرير سياق السلة/المفضلة إلى المساعد عبر sessionStorage | cart / wishlist | |

**السكربتات المضمّنة الكبيرة:** في products.html (62KB، 27 دالة)، وproduct.html (61KB، 49 دالة)، وaccount.html (31KB)، وcontact.html (23KB)، وreview.html (23KB).

**تكرار المنطق:** دوال `escapeHTML` و`formatPrice` و`getProductPricing` منسوخة في products.html وproduct.html وstore.js وibr-order.js. وتحميل المنتجات يتم من 4 أماكن:
- store.js
- products.html
- product.html
- wishlist.js

---

## 5. التكاملات الخارجية

| الخدمة | الاستخدام | ملاحظات |
|---|---|---|
| Supabase `edttlagqjrcqccxnbcej` | جداول: `products`، و`categories`، و`home_feature_image`، و`store_recommendation_settings`، و`banner_images` | المفتاح المنشور في الواجهة هو `sb_publishable_…`، وهو مفتاح عام بطبيعته وليس سراً |
| Supabase RPC | `submit_ibr_order`، و`track_ibr_order`، و`track_customer_inquiry`، و`submit_customer_inquiry`، و`get_my_ibr_orders`، و`get_my_customer_inquiries` | لم أطّلع على تعريفاتها |
| Supabase Edge Functions | `ibr-agentic-ai`، و`ibr-analytics`، و`ibr-customer-review-link`، و`ibr-review-portal`، و`ibr-submit-product-review` | المستودع يحوي الأولى فقط، وبنسخة قديمة |
| Supabase Storage | `product-images`، و`ibr20-review-images`، ومرفقات الاستفسارات | |
| Supabase Auth | دخول بكلمة مرور، وتسجيل، واستعادة كلمة المرور، و`exchangeCodeForSession` | |
| CDN | `cdn.jsdelivr.net/npm/@supabase/supabase-js@2` | **غير مثبّت الإصدار وبلا SRI**، ويحجب العرض. أي إصدار 2.x جديد يُحمَّل تلقائياً |
| خطوط وأيقونات | Google Fonts (5 عائلات)، وFontAwesome 6.5.2 من cdnjs (ibr-ai فقط) | |
| Sentry | `js-de.sentry-cdn.com` (loader) | مُنقّى جيداً |
| روابط خارجية | wa.me، وInstagram `IBR_STORE213`، وTikTok `ibr_kll8` | |

---

## 6. وظائف المتجر الحالية (يجب الحفاظ عليها)

1. **الكتالوج:**
   - تصنيفات أب/فرع من جدول `categories`.
   - مربعات ثابتة: الكل، والكراسي، والطاولات، وحوامل النباتات، والمكاتب.
   - فرز السعر والخصم.
   - فلتر "المخفّض فقط".
   - بطاقة منتج فيها سعر وخصم.
2. **التسعير:** الأوضاع `fixed` و`from` و`quote`، وخصم نسبي أو ثابت بنافذة زمنية، وشارة خصم. عبارة "يبدأ من" تظهر فقط عند `price_mode === "from"` (📖)، وهذا متوافق مع المطلوب.
3. **المنتج:**
   - يقبل `?id=` و`?slug=`.
   - معرض صور مع lightbox.
   - حالة التوفر والمخزون: زر "اشترِ الآن" معطّل لمنتج نفد مخزونه (✔).
   - مواصفات من `specifications`.
   - شريط شراء ثابت، ومشاركة، واستفسار عن المنتج، وتمرير سياقه للمساعد، ومنتجات ذات صلة.
   - JSON-LD (Product/Offer، وAggregateRating فقط عند وجود إحصاءات)، وcanonical.
4. **السلة:** إضافة مع احترام المخزون، وتعديل الكمية، وحذف مع تراجع، وحفظ في `ibr-cart`، وتوصيات داخل السلة (✔ الإضافة والعرض).
5. **الطلب:**
   - النموذج يتحقق من الحقول.
   - يُرسل للخادم **معرّف المنتج والكمية فقط، بلا أسعار**، أي أن السعر يُحسب في الخادم (📖، يحتاج تأكيداً من تعريف الدالة).
   - مفتاح idempotency محفوظ حتى النجاح، وتعطيل الزر أثناء الإرسال.
   - عند الفشل تبقى السلة كما هي (✔ مع RPC وهمي يرجع خطأ).
   - COD.
6. **الحساب:** طلبات العميل واستفساراته عبر RPC، وحماية الصفحة، وتحويل آمن بعد الدخول (يرفض أي نطاق آخر، 📖).
7. **التتبع:** الطلب برقم الطلب + الجوال، وطلب رابط تقييم عبر Edge Function مع التحقق من أن النطاق `ibr20.store`. الاستفسار برقم الاستفسار.
8. **التقييمات:** بوابة برمز تقييم مرتبط بالطلب (review.html)، ورفع صور. عرضها في صفحة المنتج معطّل (§11).
9. **المفضلة v2:** قوائم متعددة، ومقارنة حتى 4، ومشاركة رابط، وتنبيهات، وحدث `ibr:wishlist-updated`، وترحيل `ibr-favorites` و`ibr20_wishlist_v1`.
10. **التخصيص:** مشاهدات واهتمامات وتفضيلات تصنيف ("أرني المزيد/قلّل هذا النوع")، وإعادة ضبط من الإدارة عبر `store_recommendation_settings`.
11. **التحليلات:** مشروطة بالموافقة، وترسل UTM، وطول البحث فقط.
12. **Sentry** مع استثناء ibr-ai.
13. **IBR AI:** هوية الزائر برمز عشوائي، وسياق المنتج والسلة والمفضلة، واقتراح التحويل لموظف.

---

## 7. مفاتيح التخزين المحلي

| المفتاح | النوع | المالك | الغرض |
|---|---|---|---|
| `ibr-products` | local | store.js | نسخة مخزنة من الكتالوج، **تُعرض عند الفشل بلا تنبيه** |
| `ibr-cart` | local | store.js، ibr-order.js، wishlist.js، cart-ai-context | السلة `[{id, qty}]` |
| `ibr20_wishlist_v2` | local | wishlist.js، wishlist-ai-context | المفضلة الرسمية |
| `ibr-favorites` | local | **products.html ما زال يكتب فيه** | مفتاح قديم يُرحَّل في كل تحميل ولا يُحذف |
| `ibr20_wishlist_v1` | local | wishlist.js (قراءة) | قديم |
| `ibr20_recent_views` | local | wishlist.js | مشاهدات حديثة (نظام 1) |
| `ibr-product-views-v1`، `ibr-product-interests-v1`، `ibr-recommendation-history-v1`، `ibr-category-preferences-v1`، `ibr-views-reset-version`، `ibr-recommendations-reset-version` | local | store.js | مشاهدات واهتمامات (نظام 2) |
| `ibr-smart-discovery-v1` | local | smart-discovery | أحداث اهتمام (نظام 3) |
| `ibr-smart-recommendations-v1` | local | smart-recommendations | (نظام 4، غير مستخدم) |
| `ibr-order-idempotency-key`، `ibr-last-order-number` | local | store.js | الطلب |
| `ibr-analytics-visitor-v1`، `-session-v1`، `-queue-v1`، `-consent-v1`، `-consent-meta-v1` | local | analytics | |
| `ibr20_ai_visitor_v1` | local | ibr-ai.js | رمز الزائر (لم يُسجَّل في أي تقرير) |
| `ibr20_ai_product_context_v1`، `ibr20_ai_cart_context_v1`، `ibr20_ai_wishlist_context_v1` | session | product، cart-ai-context، wishlist-ai-context | جسر سياق للمساعد، **موجود فعلاً** |
| `ibr20_products_ai_promo_seen_v1` | local | ai-promo | |
| `ibr-welcome-shown-v2` | session | auth.js | نافذة الترحيب |
| `sb-…-auth-token` | local | supabase-js | جلسة الدخول (افتراضي المكتبة) |

## 8. الأحداث البرمجية

| الحدث | يُطلقه | يستمع له | ملاحظة |
|---|---|---|---|
| `ibr:wishlist-updated` | wishlist.js (window) | لا أحد خارج wishlist.js | يجب الحفاظ عليه |
| `ibr:auth-change`، `ibr:auth-event` | auth.js | لا أحد عبر الحدث (الاستماع يتم عبر `IBRAuth.subscribe`) | |
| `ibr:recommendations-updated` | store.js | لا أحد | |
| `ibr:recommendations-ready` | smart-recommendations | لا أحد | |
| `ibr:products-updated` | **لا أحد** | wishlist.js | مستمع ميت |
| `storage` | المتصفح | wishlist.js | مزامنة بين التبويبات |

## 9. الروابط ومعاملات URL

| المعامل | يقرؤه | يكتبه |
|---|---|---|
| `product.html?id=` / `?slug=` | product.html | store.js، products.html، index (`id`)، wishlist (`slug` ثم `id`)، canonical (`slug`) |
| `ibr-ai.html?source=…&product_id=&product_slug=` | ibr-ai.js | product، cart، wishlist |
| `contact.html?product_id=` | contact.html | product.html |
| `track-inquiry.html?number=` | track-inquiry | contact.html |
| `track-order.html?order=` | **لا أحد** (التعبئة المسبقة لا تعمل) | store.js (بعد الطلب) |
| `login.html?mode=&redirect=` | login/auth | auth.js |
| `review.html?token=` | review.html | رابط من Edge Function. الرمز في URL تصميم قائم ويحتاج مراجعة Referrer-Policy |
| `wishlist.html?shared=` | wishlist.js | wishlist.js. يحمل بيانات (اسم/سعر/صورة) من الرابط نفسه: خطر انتحال سعر بصرياً |
| `?utm_*` | analytics | |
| الكتالوج | **لا يدعم** `?q=` أو `?category=`، لذلك لا يمكن مشاركة نتيجة بحث أو تصنيف | |

## 10. الصور والأصول
- لا أصول محلية: لا شعار ولا favicon ولا صورة OG (عدد الصور في المستودع = 0).
- صور المنتجات من Supabase Storage. `safeImage()` يقبل `https/http` فقط، وهذا جيد.
- البنر يحتوي روابط ثابتة لصور منتجات (`IBR-001…009.jpg`) إضافة إلى جدول `banner_images`.
- كل `<img>` الثابتة لها `alt` (✔). صور البطاقات المولّدة لم تُفحص كلها.
- لم أتحقق من أحجام صور Storage الفعلية لعدم الوصول. **يلزم قياس LCP على الموقع الحي.**

---

## 11. الأخطاء والتعارضات

### P0 — حرج قبل أي إطلاق

| # | المشكلة | الدليل | الأثر |
|---|---|---|---|
| P0-1 | تعديلات غير محفوظة في store.js تكسر قائمة الجوال في 6 صفحات (about، cart، contact، order، product، products) | ✔ في HEAD القائمة تفتح (`aria-expanded=true`، nav ظاهر)، وفي نسخة العمل لا تفتح | أي نشر لنسخة العمل يكسر التنقل على الجوال |
| P0-2 | منتجات وهمية (`sample`) تُعرض عند فشل Supabase، وأسعار قديمة من `ibr-products` تُعرض كأنها حالية بلا تنبيه | ✔ الرئيسية تعرض "كرسي أطفال خشبي" و"طاولة مع كرسيين". الإضافة تعطي "معرّف المنتج غير صالح" | بيانات مضللة وتجربة مكسورة |
| P0-3 | `reviews-service.js` مفقود، فالتقييمات معطلة في كل صفحات المنتجات، و`AggregateRating` لا يُولَّد أبداً | ✔ طلب 404 على كل صفحة منتج | فقدان الدليل الاجتماعي الحقيقي |
| P0-4 | قائمة الجوال في ibr-ai.html لا تفتح (`active` مقابل `is-open`) | ✔ | لا تنقل من صفحة المساعد على الجوال |
| P0-5 | `settingsButton is not defined` في شريط الموافقة | ✔ على 9 صفحات (كل صفحة تحمّل الشريط) | الشريط يظهر لكن التركيز وفتح الإعدادات يفشلان، وضجيج في Sentry، وواجهة الخصوصية غير موثوقة |
| P0-6 | Edge Function في المستودع (C1 1.0.0) أقدم من المنشور (C2) | 📖 | النشر من المستودع يُسقط ردود المساعد |
| P0-7 | 4 صفحات بلا تنقل رئيسي (login، track-order، track-inquiry، review)، وaccount وwishlist بلا قائمة جوال | ✔ | العميل يعلق في الصفحة |

### P1 — يؤثر في الشراء والثقة

| # | المشكلة | الدليل |
|---|---|---|
| P1-1 | المفضلة على نظامين، والمحذوف يعود (`ibr-favorites` يُرحَّل في كل تحميل ولا يُمسح) | ✔ |
| P1-2 | صفحة المنتج تعرض المحفوظ كأنه "أضف للمحفوظات"، والنقر يحذفه. السبب سباق في التهيئة (`state.data` null) | ✔ 3 إعادات تحميل |
| P1-3 | البحث حرفي (الاسم + SKU)، بلا تطبيع أو مرادفات أو إنجليزية أو وصف أو تصنيف | ✔ جدول §11-أ |
| P1-4 | نتائج البحث تُرتَّب بالتخصيص (`IBRSmartDiscovery.rank`) وليس بالصلة | 📖 |
| P1-5 | `alert()` لكل إضافة للسلة، ولرسائل الأخطاء | ✔ |
| P1-6 | الكتالوج لا يجلب `inventory_quantity`، فكل المنتجات تُعامل كمخزون غير محدود في البطاقات | 📖 |
| P1-7 | مفتاح idempotency يبقى بعد الفشل، فلو عدّل العميل السلة ثم أعاد المحاولة يُرسل المفتاح نفسه مع محتوى مختلف | 📖 السلوك يعتمد على تعريف `submit_ibr_order` |
| P1-8 | الحقول المطلوبة في HTML (الحي، العنوان) أوسع من تحقق JS (الاسم، الجوال، المدينة)، ولا توجد رسائل خطأ بجانب الحقول | ✔ |
| P1-9 | رابط مكسور `wishlist.html → about.html` | ✔ |
| P1-10 | `track-order.html?order=` لا يُقرأ | 📖 |
| P1-11 | سياق المساعد موجود (sessionStorage) لكن الكتالوج والبحث لا يمرران الاحتياج | 📖 |

### P2 — جودة، وأداء، وصيانة

| # | المشكلة |
|---|---|
| P2-1 | 4 أنظمة تخصيص/مشاهدات متوازية (§7)، وأحدها (smart-recommendations، 32KB) يُحمَّل ولا يُستخدم |
| P2-2 | `console.table` و`console.log` تشخيصية في الإنتاج (فحص UUID التصنيفات، "تم تحميل المنتجات") |
| P2-3 | supabase-js غير مثبّت وبلا SRI، وحاجب للعرض، مع 6–9 سكربتات متزامنة لكل صفحة. حمولة JS محلية 144–273KB قبل الضغط |
| P2-4 | 5 عائلات خطوط، و`@import` لـ Almarai داخل CSS |
| P2-5 | SEO: لا robots ولا sitemap ولا 404 ولا favicon ولا OG (عدا ibr-ai)، والرئيسية بلا H1، و"من نحن" فيها H1 مكرر، والمنتج يُعرض بالكامل عبر JS |
| P2-6 | تحميل Sentry مرتين في contact.html (محمي ولا ضرر وظيفي) |
| P2-7 | عدم اتساق CRLF/LF في Git (الملفات المعدلة صارت CRLF) |
| P2-8 | README.md يصف نسخة قديمة (طلب عبر واتساب، وadmin.html تجريبي) |
| P2-9 | قائمة المفضلة المشتركة تعرض اسماً وسعراً وصورة من الرابط نفسه |

### 11-أ. خط الأساس للبحث (✔ ببيانات اختبار)

| الاستعلام | النتيجة الحالية | المتوقع |
|---|---|---|
| طاولة | 3 نتائج | ✔ |
| **طاوله** | **0** | 3 |
| مكتب | مكتب + كرسي مكتب | ✔ (لكن الترتيب يجب أن يقدّم المكتب) |
| **مكتـب** (تطويل) | **0** | 2 |
| **مكاتب** (جمع) | **0** | 2 |
| **desk / office desk** | **0** | المكتب |
| **سفرة / ترابيزة** | **0** | طاولة الطعام |
| **اطفال** (بلا همزة) | **0** | طاولة الأطفال |
| أطفال | 1 | ✔ |
| TST-3 (SKU) | 1 | ✔ |
| زززز | رسالة "لا توجد منتجات مطابقة" | رسالة مساعدة + بدائل |
| فارغ | كل المنتجات | الكتالوج الكامل مقبول هنا، فهي صفحة تصفح |

---

## 12. ملفات مكررة أو محتمل عدم استخدامها (لم يُحذف شيء)

| الملف/الجزء | الحالة | التوصية |
|---|---|---|
| `ibr-smart-recommendations.js` | يُحمَّل في صفحتين، ولا يُستدعى، ولا يرسم شيئاً | يُدمج منطقه المفيد في وحدة التوصيات الموحدة، ثم يُزال من التحميل بعد موافقة |
| `sample` في store.js | خطر | يُزال ويُستبدل بحالة خطأ واضحة |
| `ibr-favorites` في products.html | نظام مفضلة قديم | يُستبدل باستدعاء `IBRWishlist` |
| README.txt | توثيق قديم للمساعد 1.0.0 | يُحدَّث |
| `supabase/functions/ibr-agentic-ai/index.ts` | قديم | يُستبدل بالنسخة المنشورة فعلاً (قرار يخصك) |

## 13. مخاطر يجب تجنبها أثناء التطوير
1. **عدم نشر نسخة العمل الحالية** قبل حل P0-1.
2. عدم تغيير `ibr-cart` و`ibr20_wishlist_v2` و`ibr-products` وأسماء الأحداث. أي توحيد يتم بطبقة توافق تقرأ القديم.
3. الإبقاء على `product.html?id=` و`?slug=` معاً.
4. عدم إرسال أي سعر من المتصفح إلى `submit_ibr_order`، والإبقاء على العقد الحالي.
5. عدم إضافة Sentry إلى ibr-ai.html.
6. عدم نشر Edge Function من هذا المستودع.
7. حماية `ibr20_ai_visitor_v1` من أي سجل.
8. عدم إخفاء التصنيفات (`table-chair-sets`، `kids-*`) من النظام. القرار يخص البلاطات المعروضة فقط.
9. عدم الاعتماد على GitHub Pages لأي "خلفية". لا توجد خوادم، وأي توليد مسبق يتم بخطوة بناء.

## 14. توصيات معمارية (مختصرة، والتفصيل في BLUEPRINT)
1. **طبقة بيانات واحدة** (`ibr-data-layer.js`): تحميل المنتجات والتصنيفات مرة واحدة، وتخزين مؤقت بعمر محدد، وحالات صريحة (`fresh` / `cached-stale` / `error`)، ويستهلكها الكتالوج والمنتج والمفضلة والسلة.
2. **محرك بحث مستقل قابل للاختبار** (`ibr-search.js`): تطبيع، ومرادفات، وأوزان صلة، وتحمّل للأخطاء الإملائية. التخصيص يُستخدم كعامل ترجيح عند التعادل فقط.
3. **ذاكرة سياق واحدة** تحل محل الأنظمة الأربعة، مع قراءة المفاتيح القديمة للتوافق.
4. **مكونات مشتركة** (هيدر/تذييل/زر/حالة) تُحقن من ملف واحد. البديل هو تثبيت markup موحد في كل صفحة مع CSS واحد.
5. **اختبارات آلية** (Node + Playwright) تفشل عند وجود 404 محلي، أو خطأ JS، أو انكسار قائمة الجوال، أو فشل سيناريو السلة.
