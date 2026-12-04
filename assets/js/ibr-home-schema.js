/* =========================================================
   IBR20 — HOMEPAGE CONTENT SCHEMA (shared)
   File: assets/js/ibr-home-schema.js
   Version: 1.0.0

   مصدر واحد لتعريف محتوى الصفحة الرئيسية والحملات، تستخدمه:
     - الصفحة الرئيسية (ibr-home-content.js / ibr-home-rails.js)
     - صفحتا الإدارة (إدارة الصفحة الرئيسية، إدارة الحملات)
     - الاختبارات (Node) وبيانات الاختبار

   وثيقتان منفصلتان، لكل منهما مسؤولية واضحة حتى لا تتعارضا:
     homepage  ← صفحة "إدارة الصفحة الرئيسية": البنرات، ترتيب الأقسام،
                 نصوصها وصورها ومواعيدها، أقسام المنتجات والترويج.
     campaigns ← صفحة "إدارة الحملات والواجهة الذكية": الحملات،
                 الأشرطة الثلاثة، إعدادات التخصيص والإسناد.
   قسم "rails" في وثيقة homepage يحدد **مكان** الأشرطة في الصفحة فقط؛
   محتواها وقواعدها تأتي من وثيقة campaigns. هذه هي قاعدة عدم التعارض.

   الأمان: لا HTML حر. كل النصوص تُعرض كنص (textContent/escape)،
   والروابط داخلية أو https فقط، والصور https فقط.
   لا تُخزَّن أسعار أو خصومات في أي وثيقة.
   ========================================================= */
(function (root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.IBRHomeSchema = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
    "use strict";

    const SCHEMA_VERSION = 1;

    /* ---------------- حدود ---------------- */
    const LIMITS = Object.freeze({
        title: 90, subtitle: 180, description: 240, cta: 32, url: 300, alt: 140, name: 80,
        banners: 8, sections: 20, campaigns: 60, productsPerList: 24, manualIds: 60
    });

    /* ---------------- أنواع الأقسام ---------------- */
    // builtin = موجود في index.html ويمكن إظهاره/إخفاؤه/ترتيبه وتعديل نصوصه
    // addable = يمكن إضافته أكثر من مرة من لوحة الإدارة
    const SECTION_TYPES = Object.freeze({
        rails: { label: "الأشرطة الذكية الثلاثة", builtin: true, single: true, texts: [], managedBy: "campaigns" },
        ai: { label: "مساعد IBR", builtin: true, single: true, texts: ["eyebrow", "title", "description", "cta_text"], links: ["cta_url"] },
        benefits: { label: "مميزات المتجر", builtin: true, single: true, texts: [] },
                about: { label: "من نحن", builtin: true, single: true, texts: ["eyebrow", "title", "description", "cta_text"], links: ["cta_url"], image: true },
        guide: { label: "نساعدك تصل للقطعة المناسبة", builtin: true, single: true, texts: ["eyebrow", "title"] },
        recent: { label: "المشاهدات السابقة", builtin: true, single: true, texts: ["eyebrow", "title", "description", "cta_text"], links: ["cta_url"] },
        recommendations: { label: "منتجات قد تعجبك (مقترحات لك)", builtin: true, single: true, texts: ["eyebrow", "title", "description", "cta_text"], links: ["cta_url"] },
        products: { label: "قسم منتجات", builtin: false, single: false },
        promo: { label: "قسم ترويجي (صورة ونص)", builtin: false, single: false }
    });

    const DEFAULT_SECTION_ORDER = ["rails", "ai", "benefits", "about", "guide", "recent", "recommendations"];

    /* ---------------- مصادر المنتجات ---------------- */
    const PRODUCT_SOURCES = Object.freeze({
        manual: "اختيار يدوي",
        category: "حسب التصنيف",
        new: "المنتجات الجديدة",
        featured: "المنتجات المميزة",
        discount: "عروض حقيقية (خصم ساري)",
        bestseller: "الأكثر مبيعاً",
        clearance: "تصفية (مخزون منخفض)"
    });

    const CAMPAIGN_TYPES = Object.freeze({
        seasonal: "موسمية", category: "تصنيف", discount: "عروض وخصومات", new: "منتجات جديدة",
        bestseller: "الأكثر مبيعاً", featured: "مميزة", picks: "اختيارات IBR20", clearance: "تصفية مخزون", custom: "مخصصة"
    });

    const RAIL_IDS = ["r1", "r2", "r3"];

    /* ---------------- القيم الافتراضية ---------------- */
    function defaultHomepage() {
        return {
            schema: SCHEMA_VERSION,
                        banners: [],
            hidden_product_ids: [],   // منتجات مخفية من الصفحة الرئيسية فقط (تبقى في المتجر)
            sections: DEFAULT_SECTION_ORDER.map((type) => ({ id: type, type, enabled: true, starts_at: null, ends_at: null, texts: {}, settings: {} }))
        };
    }

    function defaultCampaigns() {
        return {
            schema: SCHEMA_VERSION,
            settings: {
                personalization_enabled: true,
                min_signals: 3,                 // أقل عدد إشارات قبل بدء التخصيص
                strong_signal_counts_as: 3,     // إضافة سلة/مفضلة تعادل كم مشاهدة
                recency_half_life_days: 14,     // نصف عمر الاهتمام (أحدث = أثقل)
                max_signal_age_days: 90,        // تجاهل الإشارات الأقدم (≤ 180 حسب محرك الاكتشاف)
                no_data_behavior: "admin",      // admin | featured
                max_personal_per_rail: 6,
                max_category_share: 50,         // أقصى نسبة لتصنيف واحد في الجزء الشخصي
                dedupe_across_rails: true,
                exclude_from_recommendations: true, // منع تكرار منتجات الأشرطة في "مقترحات لك"
                stable_session: true,
                recovery_enabled: true,         // إعادة عرض منتج من المفضلة/السلة مرة عند العودة
                attribution_window_days: 7
            },
            rails: [
                { id: "r1", enabled: true, title: "اختيارات IBR20", description: "قطع مختارة بعناية من ورشتنا", admin_ratio: 100, count: 8, source: { type: "featured", product_ids: [], category_slug: "" }, exclude_ids: [], cta: { text: "عرض الكل", url: "products.html" }, starts_at: null, ends_at: null, style: "default" },
                { id: "r2", enabled: true, title: "قد يناسب مساحتك", description: "مزيج من اختياراتنا وما يهمك", admin_ratio: 70, count: 8, source: { type: "new", product_ids: [], category_slug: "" }, exclude_ids: [], cta: { text: "تصفح المنتجات", url: "products.html" }, starts_at: null, ends_at: null, style: "default" },
                { id: "r3", enabled: true, title: "مختارة لك", description: "بناءً على ما تصفحته في المتجر", new_visitor_title: "اكتشف من ورشتنا", new_visitor_description: "عروض حقيقية وقطع مختارة لتبدأ بها", admin_ratio: 20, count: 8, source: { type: "discount", product_ids: [], category_slug: "" }, exclude_ids: [], cta: { text: "اكتشف المزيد", url: "products.html" }, starts_at: null, ends_at: null, style: "tinted" }
            ],
            campaigns: []
        };
    }

    /* ---------------- أدوات التحقق ---------------- */
    const str = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F<>]/g, "").trim().slice(0, max) : "");
    const int = (v, min, max, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
    const bool = (v, def) => (typeof v === "boolean" ? v : def);
    const isoOrNull = (v) => { if (!v) return null; const t = Date.parse(v); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const ids = (arr, max = LIMITS.manualIds) => (Array.isArray(arr) ? Array.from(new Set(arr.map(String).filter((x) => UUID.test(x)))).slice(0, max) : []);
    const slug = (v) => (typeof v === "string" && /^[a-z0-9-]{1,60}$/.test(v) ? v : "");
    const localId = (v, prefix) => (typeof v === "string" && /^[a-z0-9_-]{2,40}$/i.test(v) ? v : `${prefix}-${Math.random().toString(36).slice(2, 10)}`);

    /** روابط آمنة: صفحات المتجر الداخلية أو https فقط */
    function safeUrl(v) {
        const s = str(v, LIMITS.url);
        if (!s) return "";
        if (/^https:\/\/[^\s]+$/i.test(s)) return s;
        if (/^(\/)?[a-z0-9_-]+\.html([?#][^\s<>"']*)?$/i.test(s)) return s.replace(/^\//, "");
        if (/^#[a-z0-9_-]+$/i.test(s)) return s;
        return "";
    }
    const safeImage = (v) => { const s = str(v, 500); return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : ""; };
    const POSITIONS = ["center", "top", "bottom", "left", "right", "center 30%", "center 52%", "center 70%"];
    const position = (v) => (POSITIONS.includes(v) ? v : "center 52%");

    function cleanSource(s) {
        const src = s && typeof s === "object" ? s : {};
        return { type: Object.prototype.hasOwnProperty.call(PRODUCT_SOURCES, src.type) ? src.type : "featured", product_ids: ids(src.product_ids), category_slug: slug(src.category_slug) };
    }
    const cleanCta = (c) => ({ text: str(c && c.text, LIMITS.cta), url: safeUrl(c && c.url), visible: bool(c && c.visible, true) });

    function cleanBanner(b, i) {
        return {
            id: localId(b && b.id, "bn"), active: bool(b && b.active, true), sort: int(b && b.sort, 0, 999, i),
            title: str(b && b.title, LIMITS.title), subtitle: str(b && b.subtitle, LIMITS.subtitle),
            cta: cleanCta(b && b.cta),
            image: { desktop: safeImage(b && b.image && b.image.desktop), mobile: safeImage(b && b.image && b.image.mobile), alt: str(b && b.image && b.image.alt, LIMITS.alt), position: position(b && b.image && b.image.position) },
            starts_at: isoOrNull(b && b.starts_at), ends_at: isoOrNull(b && b.ends_at)
        };
    }

    function cleanSection(s) {
        const type = Object.prototype.hasOwnProperty.call(SECTION_TYPES, s && s.type) ? s.type : null;
        if (!type) return null;
        const def = SECTION_TYPES[type];
        const texts = {};
        (def.texts || []).forEach((k) => { const v = str(s.texts && s.texts[k], k === "description" ? LIMITS.description : LIMITS.title); if (v) texts[k] = v; });
        (def.links || []).forEach((k) => { const v = safeUrl(s.texts && s.texts[k]); if (v) texts[k] = v; });
        const out = { id: def.single ? type : localId(s.id, type), type, enabled: bool(s.enabled, true), starts_at: isoOrNull(s.starts_at), ends_at: isoOrNull(s.ends_at), texts, settings: {} };
        const st = s.settings || {};
        if (def.image) out.settings.image = safeImage(st.image);
        if (type === "products") {
            Object.assign(out.settings, { title: str(st.title, LIMITS.title), description: str(st.description, LIMITS.description), source: cleanSource(st.source), exclude_ids: ids(st.exclude_ids), count: int(st.count, 1, LIMITS.productsPerList, 8), layout: st.layout === "grid" ? "grid" : "rail", cta: cleanCta(st.cta), style: st.style === "tinted" ? "tinted" : "default" });
        }
        if (type === "promo") {
            Object.assign(out.settings, { eyebrow: str(st.eyebrow, LIMITS.cta), title: str(st.title, LIMITS.title), description: str(st.description, LIMITS.description), cta: cleanCta(st.cta), image: { desktop: safeImage(st.image && st.image.desktop), mobile: safeImage(st.image && st.image.mobile), alt: str(st.image && st.image.alt, LIMITS.alt), position: position(st.image && st.image.position) }, align: st.align === "end" ? "end" : "start" });
        }
        return out;
    }

    function normalizeHomepage(doc) {
        const d = doc && typeof doc === "object" ? doc : {};
        const banners = (Array.isArray(d.banners) ? d.banners : []).slice(0, LIMITS.banners).map(cleanBanner);
        const seen = new Set();
        let sections = (Array.isArray(d.sections) ? d.sections : []).slice(0, LIMITS.sections).map(cleanSection).filter((s) => s && !seen.has(s.id) && seen.add(s.id));
        // كل قسم مدمج يجب أن يكون موجوداً مرة واحدة (لا يُحذف، يُخفى فقط)
        DEFAULT_SECTION_ORDER.forEach((type) => { if (!sections.some((s) => s.type === type)) sections.push(cleanSection({ type, enabled: true })); });
                return { schema: SCHEMA_VERSION, banners, hidden_product_ids: ids(d.hidden_product_ids, 200), sections };
    }

    function cleanRail(r, def) {
        const x = r && typeof r === "object" ? r : {};
        return {
                        id: def.id, enabled: bool(x.enabled, def.enabled), title: str(x.title, LIMITS.title) || def.title, description: str(x.description, LIMITS.description),
            // عنوان بديل يظهر للزائر الذي لا يملك اهتمامات كافية (حتى لا يقرأ "مختارة لك" دون تخصيص)
            new_visitor_title: str(x.new_visitor_title !== undefined ? x.new_visitor_title : def.new_visitor_title, LIMITS.title),
            new_visitor_description: str(x.new_visitor_description !== undefined ? x.new_visitor_description : def.new_visitor_description, LIMITS.description),
            admin_ratio: int(x.admin_ratio, 0, 100, def.admin_ratio), count: int(x.count, 2, 16, def.count),
            source: cleanSource(x.source || def.source), exclude_ids: ids(x.exclude_ids), cta: cleanCta(x.cta || def.cta),
            starts_at: isoOrNull(x.starts_at), ends_at: isoOrNull(x.ends_at), style: x.style === "tinted" ? "tinted" : "default"
        };
    }

    function cleanCampaign(c) {
        const x = c && typeof c === "object" ? c : {};
        const fc = x.frequency_cap && typeof x.frequency_cap === "object" ? x.frequency_cap : null;
        return {
            id: UUID.test(String(x.id)) ? String(x.id) : uuid(),
            name: str(x.name, LIMITS.name) || "حملة بدون اسم",
            type: Object.prototype.hasOwnProperty.call(CAMPAIGN_TYPES, x.type) ? x.type : "custom",
            status: ["draft", "active", "paused"].includes(x.status) ? x.status : "draft",
            title: str(x.title, LIMITS.title), description: str(x.description, LIMITS.description),
            rails: (Array.isArray(x.rails) ? x.rails : []).filter((r) => RAIL_IDS.includes(r)),
            priority: int(x.priority, 0, 100, 50),
            starts_at: isoOrNull(x.starts_at), ends_at: isoOrNull(x.ends_at),
            source: cleanSource(x.source), pinned_ids: ids(x.pinned_ids), exclude_ids: ids(x.exclude_ids),
            max_products: int(x.max_products, 1, LIMITS.productsPerList, 8),
            locked: bool(x.locked, false),
            target_interest: slug(x.target_interest),
            frequency_cap: fc && Number(fc.max) > 0 ? { max: int(fc.max, 1, 50, 3), days: int(fc.days, 1, 30, 1) } : null,
            cta: cleanCta(x.cta),
            image: safeImage(x.image),
            created_at: isoOrNull(x.created_at) || new Date().toISOString(),
            updated_at: isoOrNull(x.updated_at) || new Date().toISOString()
        };
    }

    function normalizeCampaigns(doc) {
        const d = doc && typeof doc === "object" ? doc : {};
        const base = defaultCampaigns();
        const s = d.settings || {};
        const settings = {
            personalization_enabled: bool(s.personalization_enabled, true),
            min_signals: int(s.min_signals, 1, 20, 3),
            strong_signal_counts_as: int(s.strong_signal_counts_as, 1, 10, 3),
            recency_half_life_days: int(s.recency_half_life_days, 1, 90, 14),
            max_signal_age_days: int(s.max_signal_age_days, 7, 180, 90),
            no_data_behavior: s.no_data_behavior === "featured" ? "featured" : "admin",
            max_personal_per_rail: int(s.max_personal_per_rail, 0, 16, 6),
            max_category_share: int(s.max_category_share, 20, 100, 50),
            dedupe_across_rails: bool(s.dedupe_across_rails, true),
            exclude_from_recommendations: bool(s.exclude_from_recommendations, true),
            stable_session: bool(s.stable_session, true),
            recovery_enabled: bool(s.recovery_enabled, true),
            attribution_window_days: int(s.attribution_window_days, 1, 30, 7)
        };
        // يحافظ على ترتيب الأشرطة كما رتّبها المدير؛ الأشرطة الثلاثة موجودة دائماً مرة واحدة
        const given = (Array.isArray(d.rails) ? d.rails : []).map((r) => r && r.id).filter((id, i, a) => RAIL_IDS.includes(id) && a.indexOf(id) === i);
        const order = given.concat(RAIL_IDS.filter((id) => !given.includes(id)));
        const rails = order.map((id) => { const def = base.rails.find((r) => r.id === id); return cleanRail((d.rails || []).find((r) => r && r.id === id), def); });
        const campaigns = (Array.isArray(d.campaigns) ? d.campaigns : []).slice(0, LIMITS.campaigns).map(cleanCampaign);
        return { schema: SCHEMA_VERSION, settings, rails, campaigns };
    }

    /* ---------------- الجدولة والحالة ---------------- */
    function inWindow(item, now = Date.now()) {
        const s = item && item.starts_at ? Date.parse(item.starts_at) : null;
        const e = item && item.ends_at ? Date.parse(item.ends_at) : null;
        if (s !== null && now < s) return false;
        if (e !== null && now >= e) return false;
        return true;
    }
    /** حالة عرض موحدة: draft | scheduled | live | paused | ended */
    function statusOf(item, now = Date.now()) {
        if (!item) return "draft";
        if (item.status === "draft") return "draft";
        if (item.status === "paused" || item.enabled === false || item.active === false) return "paused";
        const s = item.starts_at ? Date.parse(item.starts_at) : null;
        const e = item.ends_at ? Date.parse(item.ends_at) : null;
        if (e !== null && now >= e) return "ended";
        if (s !== null && now < s) return "scheduled";
        return "live";
    }
    const STATUS_LABELS = Object.freeze({ draft: "مسودة", scheduled: "مجدولة", live: "نشطة", paused: "متوقفة", ended: "منتهية" });

    /**
     * النسخة العامة: ما يراه الزائر فقط (المنشور والساري الآن).
     * تُطبَّق في القاعدة (get_home_content) وتُعاد في المتصفح لأن الوقت يمضي.
     */
    function publicView(homepage, campaigns, now = Date.now()) {
        const h = normalizeHomepage(homepage);
        const c = normalizeCampaigns(campaigns);
        return {
            homepage: {
                schema: h.schema,
                                banners: h.banners.filter((b) => b.active && inWindow(b, now) && (b.image.desktop || b.image.mobile)).sort((a, b) => a.sort - b.sort),
                hidden_product_ids: h.hidden_product_ids,
                sections: h.sections.map((s) => ({ ...s, visible: s.enabled && inWindow(s, now) }))
            },
            campaigns: {
                schema: c.schema, settings: c.settings,
                rails: c.rails.map((r) => ({ ...r, visible: r.enabled && inWindow(r, now) })),
                campaigns: c.campaigns.filter((x) => statusOf(x, now) === "live").map((x) => { const { created_at, updated_at, ...rest } = x; return rest; })
            }
        };
    }

    /* ---------------- تحقق قبل النشر ---------------- */
    /**
     * يعيد {errors:[], warnings:[]}. الأخطاء تمنع النشر.
     * products: قائمة منتجات المتجر الحالية (لتنبيه غير المتاح)
     */
    function validate(kind, doc, products = [], now = Date.now()) {
        const errors = [], warnings = [];
        const byId = new Map(products.map((p) => [String(p.id), p]));
        const unavailable = (id) => { const p = byId.get(String(id)); return !p || p.is_active === false || p.is_available === false || (p.inventory_quantity !== null && p.inventory_quantity !== undefined && p.inventory_quantity !== "" && Number(p.inventory_quantity) <= 0); };
        const checkIds = (list, where) => { const bad = (list || []).filter(unavailable); if (bad.length) warnings.push(`${where}: ${bad.length} منتج غير متاح أو غير موجود (سيُستبعد تلقائياً)`); };
        const checkWindow = (x, where) => { if (x.starts_at && x.ends_at && Date.parse(x.ends_at) <= Date.parse(x.starts_at)) errors.push(`${where}: تاريخ النهاية قبل البداية`); };
        if (kind === "homepage") {
            const d = normalizeHomepage(doc);
            d.banners.forEach((b, i) => {
                const w = `البنر ${i + 1}`;
                if (!b.image.desktop && !b.image.mobile) errors.push(`${w}: لا توجد صورة`);
                if (!b.image.alt) warnings.push(`${w}: نص بديل للصورة مفقود (مهم لإمكانية الوصول)`);
                if (b.cta.visible && b.cta.text && !b.cta.url) errors.push(`${w}: زر بلا رابط صالح`);
                checkWindow(b, w);
                if (statusOf(b, now) === "ended") warnings.push(`${w}: منتهٍ ولن يظهر`);
            });
            if (d.banners.length && !d.banners.some((b) => b.active && inWindow(b, now))) warnings.push("لا يوجد بنر ساري الآن؛ سيظهر البنر الافتراضي الحالي (banner_images)");
            d.sections.forEach((s) => {
                const w = `قسم "${(s.settings && s.settings.title) || SECTION_TYPES[s.type].label}"`;
                checkWindow(s, w);
                if (s.type === "products") {
                    if (s.settings.source.type === "manual" && !s.settings.source.product_ids.length) errors.push(`${w}: اختيار يدوي بلا منتجات`);
                    if (s.settings.source.type === "category" && !s.settings.source.category_slug) errors.push(`${w}: لم يُحدد التصنيف`);
                    checkIds(s.settings.source.product_ids, w);
                    if (s.settings.cta.text && !s.settings.cta.url) errors.push(`${w}: زر بلا رابط صالح`);
                }
                if (s.type === "promo" && s.enabled) {
                    if (!s.settings.title) errors.push(`${w}: عنوان مفقود`);
                    if (!s.settings.image.desktop && !s.settings.image.mobile) warnings.push(`${w}: بلا صورة (سيظهر بخلفية الهوية)`);
                    if (s.settings.cta.text && !s.settings.cta.url) errors.push(`${w}: زر بلا رابط صالح`);
                }
            });
            if (!d.sections.some((s) => s.enabled)) warnings.push("كل الأقسام مخفية؛ ستظهر الصفحة بالبنر فقط");
        } else {
            const d = normalizeCampaigns(doc);
            d.rails.forEach((r) => {
                const w = `الشريط ${r.id.slice(1)}`;
                checkWindow(r, w);
                if (r.source.type === "manual" && !r.source.product_ids.length) warnings.push(`${w}: اختيار يدوي بلا منتجات (سيُملأ بالبدائل)`);
                if (r.source.type === "category" && !r.source.category_slug) errors.push(`${w}: لم يُحدد التصنيف`);
                checkIds(r.source.product_ids, w);
            });
            const live = d.campaigns.filter((c) => c.status !== "draft");
            live.forEach((c) => {
                const w = `حملة "${c.name}"`;
                checkWindow(c, w);
                if (!c.rails.length) warnings.push(`${w}: غير مربوطة بأي شريط`);
                if (c.source.type === "manual" && !c.source.product_ids.length && !c.pinned_ids.length) errors.push(`${w}: اختيار يدوي بلا منتجات`);
                if (c.source.type === "category" && !c.source.category_slug) errors.push(`${w}: لم يُحدد التصنيف`);
                checkIds(c.source.product_ids.concat(c.pinned_ids), w);
                if (c.cta.text && !c.cta.url) errors.push(`${w}: زر بلا رابط صالح`);
            });
            // تعارض: حملتان على نفس الشريط بنفس الأولوية وتتداخل فترتاهما
            for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
                const a = live[i], b = live[j];
                const shared = a.rails.filter((r) => b.rails.includes(r));
                if (!shared.length || a.status === "paused" || b.status === "paused") continue;
                const aS = a.starts_at ? Date.parse(a.starts_at) : -Infinity, aE = a.ends_at ? Date.parse(a.ends_at) : Infinity;
                const bS = b.starts_at ? Date.parse(b.starts_at) : -Infinity, bE = b.ends_at ? Date.parse(b.ends_at) : Infinity;
                if (aS < bE && bS < aE) {
                    if (a.priority === b.priority) warnings.push(`تعارض: "${a.name}" و"${b.name}" على الشريط ${shared.join("،").replace(/r/g, "")} بنفس الأولوية (${a.priority}) — تُعرض الأحدث بدءاً`);
                    else warnings.push(`تداخل: "${a.name}" و"${b.name}" على الشريط ${shared.join("،").replace(/r/g, "")} — تظهر ذات الأولوية الأعلى`);
                }
            }
        }
        return { errors, warnings };
    }

    function uuid() {
        if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
        return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === "x" ? r : (r & 0x3) | 0x8).toString(16); });
    }

    /* ---------------- ترميز مصدر التفاعل للتحليلات ---------------- */
    /**
     * placement (≤100 حرف، الحقل القائم في ibr-analytics):
     *   home|<zone>|c=<campaign uuid|->|s=<source>
     *   zone:   r1 r2 r3 (الأشرطة) | sec:<sectionId> | banner:<id>
     *   source: campaign admin personal complement recovery fallback
     */
    const SOURCES = ["campaign", "admin", "personal", "complement", "recovery", "fallback"];
    function placement(zone, campaignId, source) {
        const z = String(zone || "").replace(/[^a-z0-9:_-]/gi, "").slice(0, 40);
        const c = UUID.test(String(campaignId)) ? String(campaignId) : "-";
        const s = SOURCES.includes(source) ? source : "admin";
        return `home|${z}|c=${c}|s=${s}`;
    }
    function parsePlacement(p) {
        const m = /^home\|([a-z0-9:_-]+)\|c=([0-9a-f-]{36}|-)\|s=([a-z]+)$/i.exec(String(p || ""));
        return m ? { zone: m[1], campaign_id: m[2] === "-" ? null : m[2], source: m[3] } : null;
    }

    return Object.freeze({
        SCHEMA_VERSION, LIMITS, SECTION_TYPES, DEFAULT_SECTION_ORDER, PRODUCT_SOURCES, CAMPAIGN_TYPES, RAIL_IDS, STATUS_LABELS, SOURCES,
        defaultHomepage, defaultCampaigns, normalizeHomepage, normalizeCampaigns, cleanCampaign,
        safeUrl, safeImage, inWindow, statusOf, publicView, validate, uuid, placement, parsePlacement
    });
});
