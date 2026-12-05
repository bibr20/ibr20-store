/* =========================================================
   IBR20 — STORE EVENTS BRIDGE (store → admin analytics)
   File: assets/js/ibr-store-events.js
   Version: 1.0.0 (Admin Foundation)

   جسر خفيف بين المتجر ومحرك التحليلات الحالي (IBRAnalytics):
   - نقاط المتجر ترسل حدثاً واحداً: window "ibr:track" {event, product?, meta?}
   - الأحداث المدعومة اليوم في دالة ibr-analytics (CORE) تُمرَّر فوراً.
   - الأحداث الجديدة (EXTENDED) معطّلة افتراضياً حتى تُضاف إلى قائمة
     ALLOWED_EVENTS في دالة Edge "ibr-analytics" وفي ibr-analytics.js
     (تحتاج موافقتك — انظر IBR20-Admin-Database-Plan.md و 005).
   - لا بيانات شخصية: معرف المنتج والتصنيف والسعر فقط؛ لا أسماء ولا
     جوالات ولا نصوص استفسارات أو تقييمات أو محادثات.
   - الموافقة: IBRAnalytics نفسه لا يرسل شيئاً دون موافقة الزائر.
   - لا يؤثر في الشراء: كل شيء غير متزامن وداخل try/catch، ومنع تكرار
     نفس الحدث لنفس المنتج خلال ثانيتين.
   ========================================================= */
(function () {
    "use strict";
    if (window.IBRStoreEvents) return;

    const CONFIG = Object.freeze({
        version: "1.0.0",
        // تفعيل الأحداث الجديدة بعد تحديث دالة ibr-analytics فقط
        extendedEnabled: false,
        dedupeMs: 2000
    });

    const CORE = {
        favorite: (d) => window.IBRAnalytics?.recordFavorite?.(safeProduct(d.product)),
        inquiry_submitted: () => window.IBRAnalytics?.recordInquirySubmitted?.()
    };
        const EXTENDED = new Set([
        "remove_from_cart", "favorite_removed", "compare_add", "compare_remove", "review_submitted",
        // [Home CMS] ظهور ونقر البنر والأقسام (لا منتج مرتبط بها، فلا تصلح لها أحداث التوصيات)
        "home_banner_view", "home_banner_click", "home_section_view", "home_cta_click"
    ]);

    const recent = new Map();
    const stats = { forwarded: 0, heldExtended: 0, deduped: 0, errors: 0 };

    function safeProduct(p) {
        if (!p || typeof p !== "object") return null;
        // حقول غير شخصية فقط
        return { id: p.id, category_id: p.category_id || null, name: p.name, price: p.price, category: p.category || p.categories?.name, categorySlug: p.categorySlug || p.categories?.slug };
    }

    function handle(event) {
        const d = (event && event.detail) || {};
        const name = String(d.event || "");
        if (!name) return;
                const key = name + ":" + (d.product?.id || d.productId || d.zone || "");
        const now = Date.now();
        if (recent.has(key) && now - recent.get(key) < CONFIG.dedupeMs) { stats.deduped++; return; }
        recent.set(key, now);
        const run = () => {
            try {
                if (CORE[name]) { CORE[name](d); stats.forwarded++; return; }
                if (EXTENDED.has(name)) {
                    if (!CONFIG.extendedEnabled) { stats.heldExtended++; return; }
                                        window.IBRAnalytics?.track?.(name, { product_id: d.product?.id || d.productId || null, placement: typeof d.zone === "string" ? "home|" + d.zone.slice(0, 80) : undefined });
                    stats.forwarded++;
                }
            } catch (error) { stats.errors++; }
        };
        // لا يعطّل النقر أو الشراء
        (window.requestIdleCallback || ((fn) => setTimeout(fn, 0)))(run);
    }

    window.addEventListener("ibr:track", handle);

    window.IBRStoreEvents = Object.freeze({
        version: CONFIG.version,
        config: CONFIG,
        core: Object.keys(CORE),
        extended: Array.from(EXTENDED),
        stats: () => ({ ...stats })
    });
})();
