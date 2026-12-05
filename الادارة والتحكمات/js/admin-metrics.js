/* =========================================================
   IBR20 ADMIN — METRICS ENGINE (pure computation)
   File: الادارة والتحكمات/js/admin-metrics.js
   Version: 1.0.0 (Admin Foundation)

   حسابات لوحة التحكم دون أي اتصال بالشبكة أو قاعدة البيانات.
   كل دالة تستقبل بيانات جاهزة وتعيد نتيجة + مصدرها:

     source: "real"        قيمة مقروءة مباشرة من قاعدة البيانات
             "computed"    محسوبة من سجلات حقيقية (طلبات/أحداث)
             "estimated"   تقدير مبني على بيانات جزئية (يُذكر السبب)
             "unavailable" لا توجد بيانات كافية أو المصدر غير مفعّل

   لا تُعرض أي قيمة مختلقة: إن غاب المصدر تكون القيمة null
   ومعها السبب. تعمل في المتصفح (window.IBRAdminMetrics) وفي
   Node للاختبارات (module.exports).
   ========================================================= */
(function (root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.IBRAdminMetrics = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
    "use strict";

    const TZ = "Asia/Riyadh";
    const DAY = 86400000;

    const ORDER_STATUS = Object.freeze({
        new: "جديد", contacting: "جارٍ التواصل", confirmed: "مؤكد", preparing: "قيد التجهيز",
        shipped: "تم الشحن", delivered: "تم التسليم", cancelled: "ملغي"
    });
    const OPEN_STATUSES = ["new", "contacting", "confirmed", "preparing", "shipped"];
    const MESSAGE_OPEN = ["new", "in_review"];

    const SOURCE_LABELS = Object.freeze({
        real: "بيانات حقيقية",
        computed: "محسوب من السجلات",
        estimated: "تقديري",
        unavailable: "غير متاح"
    });

    /* ---------------- أدوات ---------------- */
    const num = (v) => { const n = Number(typeof v === "string" ? v.replace(/[٬,]/g, "") : v); return Number.isFinite(n) ? n : 0; };
    const ts = (v) => { const t = v ? Date.parse(v) : NaN; return Number.isFinite(t) ? t : null; };
    const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
    const pct = (a, b) => (b > 0 ? round((a / b) * 100, 1) : null);
    const change = (cur, prev) => (prev > 0 ? round(((cur - prev) / prev) * 100, 1) : (cur > 0 && prev === 0 ? null : 0));
    const metric = (value, source, extra = {}) => ({ value, source, ...extra });
    const unavailable = (reason) => ({ value: null, source: "unavailable", reason });

    /** تاريخ YYYY-MM-DD بتوقيت الرياض */
    function riyadhDate(input) {
        const d = input instanceof Date ? input : new Date(input);
        if (Number.isNaN(d.getTime())) return null;
        const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
        const get = (t) => parts.find((p) => p.type === t).value;
        return `${get("year")}-${get("month")}-${get("day")}`;
    }
    const addDays = (dateStr, n) => { const d = new Date(dateStr + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const daysBetween = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / DAY) + 1;

    /**
     * نطاق زمني + الفترة السابقة المساوية لها للمقارنة.
     * preset: today | yesterday | 7d | 30d | this_month | last_month | custom
     */
    function resolveRange(preset, now = new Date(), custom = {}) {
        const today = riyadhDate(now);
        let start, end, label;
        switch (preset) {
            case "today": start = end = today; label = "اليوم"; break;
            case "yesterday": start = end = addDays(today, -1); label = "أمس"; break;
            case "7d": end = today; start = addDays(today, -6); label = "آخر 7 أيام"; break;
            case "this_month": end = today; start = today.slice(0, 8) + "01"; label = "هذا الشهر"; break;
            case "last_month": {
                const firstThis = today.slice(0, 8) + "01";
                end = addDays(firstThis, -1); start = end.slice(0, 8) + "01"; label = "الشهر الماضي"; break;
            }
            case "custom": {
                const s = /^\d{4}-\d{2}-\d{2}$/.test(custom.start || "") ? custom.start : null;
                const e = /^\d{4}-\d{2}-\d{2}$/.test(custom.end || "") ? custom.end : null;
                if (s && e && s <= e) { start = s; end = e; label = `${s} ← ${e}`; break; }
            }
            // falls through to 30d when custom is invalid
            default: end = today; start = addDays(today, -29); label = "آخر 30 يوماً"; preset = "30d";
        }
        const days = daysBetween(start, end);
        const prevEnd = addDays(start, -1);
        const prevStart = addDays(prevEnd, -(days - 1));
        return { preset, label, start, end, days, previous: { start: prevStart, end: prevEnd } };
    }

    const inRange = (value, range) => { const d = value ? riyadhDate(value) : null; return !!d && d >= range.start && d <= range.end; };

    /* ---------------- المبيعات ---------------- */
    function salesSummary(orders, range) {
        const list = (orders || []).filter((o) => inRange(o.created_at, range));
        const prev = (orders || []).filter((o) => inRange(o.created_at, range.previous));
        const calc = (rows) => {
            const valid = rows.filter((o) => o.status !== "cancelled");
            const delivered = rows.filter((o) => o.status === "delivered");
            const revenue = valid.reduce((s, o) => s + num(o.total_amount), 0);
            const deliveredRevenue = delivered.reduce((s, o) => s + num(o.total_amount), 0);
            return {
                orders: rows.length, valid: valid.length, delivered: delivered.length,
                cancelled: rows.filter((o) => o.status === "cancelled").length,
                revenue, deliveredRevenue, aov: valid.length ? revenue / valid.length : null
            };
        };
        const c = calc(list), p = calc(prev);
        return {
            orders: metric(c.orders, "real", { change: change(c.orders, p.orders), previous: p.orders }),
            revenue: metric(round(c.revenue), "computed", { change: change(c.revenue, p.revenue), previous: round(p.revenue), note: "مجموع الطلبات غير الملغاة (الدفع عند الاستلام: الإيراد المؤكد = المسلَّم)" }),
            deliveredRevenue: metric(round(c.deliveredRevenue), "computed", { change: change(c.deliveredRevenue, p.deliveredRevenue) }),
            aov: c.aov === null ? unavailable("لا توجد طلبات في الفترة") : metric(round(c.aov), "computed", { change: p.aov ? change(c.aov, p.aov) : null }),
            cancelled: metric(c.cancelled, "real", { rate: pct(c.cancelled, c.orders) }),
            delivered: metric(c.delivered, "real", { rate: pct(c.delivered, c.orders) })
        };
    }

    function dailySeries(orders, range) {
        const map = new Map();
        for (let i = 0; i < range.days; i++) map.set(addDays(range.start, i), { date: addDays(range.start, i), orders: 0, revenue: 0 });
        (orders || []).forEach((o) => {
            const d = riyadhDate(o.created_at);
            if (!map.has(d) || o.status === "cancelled") return;
            const row = map.get(d); row.orders += 1; row.revenue += num(o.total_amount);
        });
        return Array.from(map.values()).map((r) => ({ ...r, revenue: round(r.revenue) }));
    }

    function statusBreakdown(orders, range) {
        const counts = {};
        Object.keys(ORDER_STATUS).forEach((k) => (counts[k] = 0));
        (orders || []).filter((o) => inRange(o.created_at, range)).forEach((o) => { counts[o.status] = (counts[o.status] || 0) + 1; });
        return Object.entries(counts).map(([status, count]) => ({ status, label: ORDER_STATUS[status] || status, count }));
    }

    /* ---------------- المنتجات والتصنيفات ---------------- */
    function productPerformance({ orders = [], items = [], products = [], categories = [], report = null }, range) {
        const validOrders = new Set(orders.filter((o) => inRange(o.created_at, range) && o.status !== "cancelled").map((o) => o.id));
        const byProduct = new Map();
        const ensure = (id, name) => {
            if (!byProduct.has(id)) byProduct.set(id, { product_id: id, name: name || "منتج غير معروف", units: 0, revenue: 0, orders: new Set(), views: null, viewers: null });
            return byProduct.get(id);
        };
        items.filter((it) => validOrders.has(it.order_id)).forEach((it) => {
            const p = products.find((x) => x.id === it.product_id);
            const row = ensure(it.product_id || it.product_name, p ? p.name : it.product_name);
            row.units += num(it.quantity) || 1;
            row.revenue += num(it.line_total) || num(it.unit_price) * (num(it.quantity) || 1);
            row.orders.add(it.order_id);
        });
        const viewsAvailable = !!(report && Array.isArray(report.top_products));
        if (viewsAvailable) {
            report.top_products.forEach((r) => {
                const p = products.find((x) => x.id === r.product_id);
                const row = ensure(r.product_id, p ? p.name : null);
                row.views = num(r.views); row.viewers = num(r.unique_visitors);
            });
        }
        const rows = Array.from(byProduct.values()).map((r) => ({
            ...r, orders: r.orders.size, revenue: round(r.revenue),
            // معدل التحويل = طلبات تحتوي المنتج / زوار شاهدوه (تقريبي: الزوار والطلبات غير مربوطين بهوية واحدة)
            conversion: r.viewers ? round(Math.min(100, (r.orders.size / r.viewers) * 100), 1) : null
        }));
        const catName = (id) => (categories.find((c) => c.id === id) || {}).name || "بدون تصنيف";
        const byCategory = new Map();
        rows.forEach((r) => {
            const p = products.find((x) => x.id === r.product_id);
            const key = p ? p.category_id : null;
            if (!byCategory.has(key)) byCategory.set(key, { category_id: key, name: catName(key), units: 0, revenue: 0, products: 0, views: viewsAvailable ? 0 : null });
            const c = byCategory.get(key); c.units += r.units; c.revenue += r.revenue; c.products += 1; if (viewsAvailable) c.views += r.views || 0;
        });
        const sold = new Set(rows.filter((r) => r.units > 0).map((r) => r.product_id));
        const noSales = products.filter((p) => p.is_active !== false && !sold.has(p.id)).map((p) => ({ product_id: p.id, name: p.name }));
        // شوهد ولم يُشترَ: منتجات لها مشاهدات في الفترة دون أي وحدة مباعة
        const viewedNotBought = viewsAvailable
            ? rows.filter((r) => (r.views || 0) > 0 && r.units === 0).sort((a, b) => b.views - a.views).slice(0, 10)
            : null;
        return {
            top: rows.filter((r) => r.units > 0).sort((a, b) => b.revenue - a.revenue).slice(0, 10),
            categories: Array.from(byCategory.values()).map((c) => ({ ...c, revenue: round(c.revenue) })).sort((a, b) => b.revenue - a.revenue),
            noSales,
            viewedNotBought: viewedNotBought ? metric(viewedNotBought, "computed") : unavailable("يتطلب تقرير الأحداث (get_ibr_analytics_report)"),
            viewsSource: viewsAvailable ? "computed" : "unavailable"
        };
    }

    /* ---------------- رحلة العميل ---------------- */
    const FUNNEL_STEPS = [
        ["page_view", "زيارة المتجر"], ["product_view", "مشاهدة منتج"], ["add_to_cart", "إضافة للسلة"],
        ["checkout_started", "بدء الطلب"], ["order_completed", "إتمام الطلب"]
    ];
    function journey(report) {
        if (!report || !report.overview) return { available: false, reason: "تقرير الأحداث غير متاح (الموافقة على التحليلات أو دالة التقرير)", steps: [] };
        const o = report.overview;
        const counts = { page_view: num(o.unique_visitors), product_view: null, add_to_cart: null, checkout_started: null, order_completed: null };
        (report.funnel || []).forEach((r) => { if (r.event_name in counts) counts[r.event_name] = num(r.unique_visitors); });
        const steps = FUNNEL_STEPS.map(([key, label], i) => {
            const value = counts[key];
            const prevValue = i ? counts[FUNNEL_STEPS[i - 1][0]] : null;
            return { key, label, visitors: value, rateFromPrevious: i && value !== null && prevValue ? pct(value, prevValue) : null, dropOff: i && value !== null && prevValue ? round(100 - (pct(value, prevValue) || 0), 1) : null };
        });
        // أكبر نقطة احتكاك = أعلى نسبة تسرّب بين خطوتين متتاليتين
        const friction = steps.filter((s) => s.dropOff !== null).sort((a, b) => b.dropOff - a.dropOff)[0] || null;
        const conversion = counts.order_completed !== null && counts.page_view ? metric(pct(counts.order_completed, counts.page_view), "computed", { note: "زوار أتموا طلباً ÷ زوار مميزون (للموافقين على التحليلات فقط)" }) : unavailable("لا توجد أحداث كافية");
        const abandoned = counts.checkout_started !== null && counts.order_completed !== null
            ? metric(Math.max(0, counts.checkout_started - counts.order_completed), "computed", { rate: pct(Math.max(0, counts.checkout_started - counts.order_completed), counts.checkout_started), note: "بدأوا الطلب ولم يُكملوه (من الأحداث، لا من سلال محفوظة)" })
            : unavailable("يتطلب حدثي checkout_started و order_completed");
        return { available: true, steps, friction, conversion, abandoned, visitors: metric(num(o.unique_visitors), "computed"), sessions: metric(num(o.unique_sessions), "computed"), sources: report.traffic_sources || [], pages: report.top_pages || [] };
    }

    /* ---------------- العملاء ---------------- */
    function normalizePhone(v) {
        let d = String(v || "").replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/\D/g, "");
        if (d.startsWith("00966")) d = d.slice(5); else if (d.startsWith("966")) d = d.slice(3);
        if (d.startsWith("0")) d = d.slice(1);
        return d.length >= 8 ? d : "";
    }
    /**
     * يبني ملفات العملاء من الطلبات والرسائل (لا يوجد جدول عملاء مستقل).
     * المفتاح = رقم الجوال بعد التطبيع.
     */
    function buildCustomers(orders = [], messages = [], now = new Date()) {
        const map = new Map();
        const get = (phone, name) => {
            if (!map.has(phone)) map.set(phone, { key: phone, name: name || "عميل", phone, orders: 0, validOrders: 0, delivered: 0, spent: 0, messages: 0, openMessages: 0, firstAt: null, lastAt: null, lastOrderAt: null, cities: new Set(), products: new Map() });
            const c = map.get(phone); if (name && c.name === "عميل") c.name = name; return c;
        };
        const touch = (c, at) => { const t = ts(at); if (t === null) return; if (c.firstAt === null || t < c.firstAt) c.firstAt = t; if (c.lastAt === null || t > c.lastAt) c.lastAt = t; };
        orders.forEach((o) => {
            const phone = normalizePhone(o.customer_phone); if (!phone) return;
            const c = get(phone, o.customer_name);
            c.orders += 1; touch(c, o.created_at);
            if (o.city) c.cities.add(o.city);
            if (o.status !== "cancelled") { c.validOrders += 1; c.spent += num(o.total_amount); const t = ts(o.created_at); if (t && (!c.lastOrderAt || t > c.lastOrderAt)) c.lastOrderAt = t; }
            if (o.status === "delivered") c.delivered += 1;
        });
        messages.forEach((m) => {
            const phone = normalizePhone(m.customer_phone); if (!phone) return;
            const c = get(phone, m.customer_name);
            c.messages += 1; touch(c, m.created_at);
            if (MESSAGE_OPEN.includes(m.status)) c.openMessages += 1;
        });
        const nowT = now.getTime();
        const list = Array.from(map.values()).map((c) => ({ ...c, cities: Array.from(c.cities), spent: round(c.spent), segment: segmentOf(c, nowT) }));
        return list.sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
    }

    const SEGMENTS = Object.freeze({
        vip: "عميل مميز", returning: "عميل متكرر", new: "عميل جديد", at_risk: "معرّض للانقطاع",
        inactive: "غير نشط", lead: "مهتم لم يطلب", needs_reply: "بانتظار رد"
    });
    function segmentOf(c, nowT) {
        const since = c.lastAt ? (nowT - c.lastAt) / DAY : Infinity;
        if (c.openMessages > 0) return "needs_reply";
        if (c.validOrders === 0) return "lead";
        if (c.validOrders >= 3 || c.spent >= 3000) return since > 180 ? "at_risk" : "vip";
        if (c.validOrders >= 2) return since > 120 ? "at_risk" : "returning";
        if (since > 180) return "inactive";
        return "new";
    }
    function customerSummary(customers, range) {
        const active = customers.filter((c) => c.lastAt && inRange(new Date(c.lastAt), range));
        const firstInRange = customers.filter((c) => c.firstAt && inRange(new Date(c.firstAt), range));
        const seg = {}; Object.keys(SEGMENTS).forEach((k) => (seg[k] = 0)); customers.forEach((c) => (seg[c.segment] += 1));
        const buyers = customers.filter((c) => c.validOrders > 0);
        return {
            total: metric(customers.length, "computed", { note: "عملاء مستنتجون من الطلبات والرسائل حسب رقم الجوال" }),
            active: metric(active.length, "computed"), newInRange: metric(firstInRange.length, "computed"),
            repeatRate: metric(pct(buyers.filter((c) => c.validOrders > 1).length, buyers.length), "computed"),
            segments: Object.entries(seg).map(([key, count]) => ({ key, label: SEGMENTS[key], count }))
        };
    }

    /* ---------------- خدمة العملاء ---------------- */
    function serviceSummary(messages = [], range, now = new Date()) {
        const list = messages.filter((m) => inRange(m.created_at, range));
        const open = messages.filter((m) => MESSAGE_OPEN.includes(m.status));
        const overdue = open.filter((m) => { const t = ts(m.created_at); return t !== null && now.getTime() - t > DAY; });
        const replied = list.filter((m) => m.customer_reply_at || m.status === "answered" || m.status === "closed");
        const durations = list.map((m) => { const a = ts(m.created_at), b = ts(m.customer_reply_at); return a !== null && b !== null && b >= a ? (b - a) / 3600000 : null; }).filter((v) => v !== null);
        const types = {}; list.forEach((m) => (types[m.message_type || "general"] = (types[m.message_type || "general"] || 0) + 1));
        return {
            received: metric(list.length, "real"), open: metric(open.length, "real"), overdue: metric(overdue.length, "computed", { note: "مفتوحة منذ أكثر من 24 ساعة" }),
            replyRate: metric(pct(replied.length, list.length), "computed"),
            avgReplyHours: durations.length ? metric(round(durations.reduce((s, v) => s + v, 0) / durations.length, 1), "computed", { note: "من customer_reply_at" }) : unavailable("لا توجد أوقات رد مسجلة في الفترة"),
            types: Object.entries(types).map(([type, count]) => ({ type, count }))
        };
    }

    function reviewsSummary(reviews = [], range) {
        if (!Array.isArray(reviews)) return { available: false };
        const list = reviews.filter((r) => inRange(r.created_at, range));
        const approved = reviews.filter((r) => r.status === "approved");
        const pending = reviews.filter((r) => r.status === "pending");
        const avg = approved.length ? round(approved.reduce((s, r) => s + num(r.rating), 0) / approved.length, 2) : null;
        const dist = [5, 4, 3, 2, 1].map((star) => ({ star, count: approved.filter((r) => num(r.rating) === star).length }));
        return { available: true, received: metric(list.length, "real"), pending: metric(pending.length, "real"), average: avg === null ? unavailable("لا توجد تقييمات معتمدة") : metric(avg, "computed"), distribution: dist, lowRated: approved.filter((r) => num(r.rating) <= 2 && inRange(r.created_at, range)).length };
    }

    /* ---------------- جودة البيانات ---------------- */
    function dataQuality({ products = [], images = [], categories = [] }) {
        const imageSet = new Set(images.map((i) => i.product_id));
        const catSet = new Set(categories.map((c) => c.id));
        const checks = [
            ["no_image", "منتجات بلا صورة", (p) => !imageSet.has(p.id), "high"],
            ["no_category", "منتجات بلا تصنيف أو بتصنيف محذوف", (p) => !p.category_id || !catSet.has(p.category_id), "high"],
            ["no_price", "منتجات بسعر صفر أو مفقود (وضع السعر الثابت)", (p) => (p.price_mode || "fixed") === "fixed" && !(num(p.price) > 0), "high"],
            ["no_description", "منتجات بوصف قصير جداً (< 40 حرفاً)", (p) => String(p.description || "").trim().length < 40, "medium"],
            ["no_specs", "منتجات بلا مواصفات (أبعاد/خامة)", (p) => !p.specifications || typeof p.specifications !== "object" || !Object.keys(p.specifications).length, "medium"],
            ["no_sku", "منتجات بلا رمز SKU", (p) => !String(p.sku || "").trim(), "low"],
            ["stock_conflict", "متاح للبيع والمخزون صفر", (p) => p.is_available !== false && p.inventory_quantity !== null && p.inventory_quantity !== undefined && num(p.inventory_quantity) <= 0, "medium"]
        ];
        const active = products.filter((p) => p.is_active !== false);
        const results = checks.map(([key, label, fn, severity]) => {
            const hits = active.filter(fn);
            return { key, label, severity, count: hits.length, items: hits.slice(0, 20).map((p) => ({ id: p.id, name: p.name })) };
        });
        const total = active.length * checks.length;
        const issues = results.reduce((s, r) => s + r.count, 0);
        const emptyCategories = categories.filter((c) => c.is_active !== false && !products.some((p) => p.category_id === c.id && p.is_active !== false) && !categories.some((x) => x.parent_id === c.id));
        return { score: total ? Math.round(100 - (issues / total) * 100) : null, activeProducts: active.length, checks: results, emptyCategories: emptyCategories.map((c) => ({ id: c.id, name: c.name })) };
    }

    /* ---------------- الأولويات والتنبيهات الذكية ---------------- */
    /**
     * قواعد شفافة (لا ذكاء اصطناعي): كل تنبيه يذكر القاعدة والعدد والرابط.
     * level: critical | warning | info
     */
    function priorities(ctx, now = new Date()) {
        const out = [];
        const add = (level, key, title, detail, href, count) => out.push({ level, key, title, detail, href, count });
        const nowT = now.getTime();
        const orders = ctx.orders || [];
        const newOld = orders.filter((o) => o.status === "new" && ts(o.created_at) !== null && nowT - ts(o.created_at) > 12 * 3600000);
        if (newOld.length) add("critical", "orders_unconfirmed", "طلبات جديدة لم يُتواصل معها", `${newOld.length} طلب بحالة "جديد" منذ أكثر من 12 ساعة`, "admin-customers.html", newOld.length);
        const late = orders.filter((o) => OPEN_STATUSES.includes(o.status) && o.expected_delivery_date && o.expected_delivery_date < riyadhDate(now));
        if (late.length) add("critical", "orders_late", "طلبات تجاوزت موعد التسليم المتوقع", `${late.length} طلب مفتوح بعد تاريخ التسليم المتوقع`, "admin-customers.html", late.length);
        const stuck = orders.filter((o) => ["confirmed", "preparing"].includes(o.status) && ts(o.updated_at || o.created_at) !== null && nowT - ts(o.updated_at || o.created_at) > 7 * DAY);
        if (stuck.length) add("warning", "orders_stuck", "طلبات متوقفة في نفس الحالة", `${stuck.length} طلب لم تتغير حالته منذ أكثر من 7 أيام`, "admin-customers.html", stuck.length);
        const msgs = (ctx.messages || []).filter((m) => MESSAGE_OPEN.includes(m.status) && ts(m.created_at) !== null && nowT - ts(m.created_at) > DAY);
        if (msgs.length) add("critical", "inquiries_overdue", "استفسارات بلا رد منذ أكثر من 24 ساعة", `${msgs.length} استفسار مفتوح`, "admin-customers.html", msgs.length);
        if (ctx.reviews && ctx.reviews.pending && ctx.reviews.pending.value > 0) add("warning", "reviews_pending", "تقييمات بانتظار المراجعة", `${ctx.reviews.pending.value} تقييم لم يُعتمد أو يُرفض بعد`, "admin-customers.html", ctx.reviews.pending.value);
        if (ctx.reviews && ctx.reviews.lowRated > 0) add("warning", "reviews_low", "تقييمات منخفضة (نجمتان أو أقل)", `${ctx.reviews.lowRated} تقييم منخفض في الفترة — يستحق التواصل`, "admin-customers.html", ctx.reviews.lowRated);
        if (ctx.sales) {
            const ch = ctx.sales.revenue.change;
            if (typeof ch === "number" && ch <= -25 && ctx.sales.revenue.previous > 0) add("warning", "sales_drop", "انخفاض المبيعات عن الفترة السابقة", `الإيراد أقل بنسبة ${Math.abs(ch)}% من الفترة المماثلة السابقة`, "admin-insights.html", null);
            const cr = ctx.sales.cancelled.rate;
            if (typeof cr === "number" && cr >= 20 && ctx.sales.orders.value >= 5) add("warning", "cancel_rate", "نسبة إلغاء مرتفعة", `${cr}% من طلبات الفترة ملغاة`, "admin-insights.html", null);
        }
        if (ctx.quality) ctx.quality.checks.filter((c) => c.count > 0 && c.severity === "high").forEach((c) => add("warning", "dq_" + c.key, c.label, `${c.count} منتج نشط`, "admin-system.html#quality", c.count));
        if (ctx.products && ctx.journey && ctx.journey.available && ctx.products.viewedNotBought && Array.isArray(ctx.products.viewedNotBought.value) && ctx.products.viewedNotBought.value.length) {
            const top = ctx.products.viewedNotBought.value[0];
            add("info", "viewed_not_bought", "منتجات تُشاهد ولا تُشترى", `أعلاها "${top.name}" (${top.views} مشاهدة دون بيع) — راجع السعر والصور والأبعاد`, "admin-insights.html#products", ctx.products.viewedNotBought.value.length);
        }
        if (ctx.journey && ctx.journey.available && ctx.journey.friction && ctx.journey.friction.dropOff >= 70) add("info", "funnel_friction", "أكبر نقطة تسرّب في رحلة الشراء", `${ctx.journey.friction.dropOff}% يتوقفون عند "${ctx.journey.friction.label}"`, "admin-insights.html#journey", null);
        if (ctx.unavailableSources && ctx.unavailableSources.length) add("info", "sources_missing", "مصادر بيانات غير مفعّلة", ctx.unavailableSources.join("، "), "admin-system.html#status", ctx.unavailableSources.length);
        const rank = { critical: 0, warning: 1, info: 2 };
        return out.sort((a, b) => rank[a.level] - rank[b.level]);
    }

    /* ---------------- ملخص المساعد الإداري ---------------- */
    /** ملخص نصي حتمي (قواعد، لا نموذج لغوي) — كل جملة مبنية على رقم ظاهر في اللوحة. */
    function assistantSummary(ctx) {
        const lines = [];
        const fmt = (v) => Number(v).toLocaleString("ar-SA", { maximumFractionDigits: 1 });
        if (ctx.sales) {
            const s = ctx.sales;
            lines.push(`خلال ${ctx.range.label}: ${fmt(s.orders.value)} طلب بإيراد ${fmt(s.revenue.value)} ر.س` + (typeof s.revenue.change === "number" ? ` (${s.revenue.change >= 0 ? "+" : ""}${fmt(s.revenue.change)}% عن الفترة السابقة).` : "."));
            if (s.aov.value !== null) lines.push(`متوسط قيمة الطلب ${fmt(s.aov.value)} ر.س.`);
        }
        if (ctx.products && ctx.products.top.length) lines.push(`الأعلى مبيعاً: ${ctx.products.top[0].name} (${fmt(ctx.products.top[0].units)} قطعة).`);
        if (ctx.journey && ctx.journey.available && ctx.journey.friction) lines.push(`أكبر تسرّب في الرحلة عند "${ctx.journey.friction.label}" بنسبة ${fmt(ctx.journey.friction.dropOff)}%.`);
        else lines.push("بيانات رحلة الزوار غير متاحة لهذه الفترة، لذلك لا يمكن حساب التحويل.");
        const crit = (ctx.priorities || []).filter((p) => p.level === "critical");
        lines.push(crit.length ? `يوجد ${crit.length} بند عاجل: ${crit.map((p) => p.title).join("، ")}.` : "لا توجد بنود عاجلة الآن.");
        if (ctx.quality && ctx.quality.score !== null) lines.push(`جودة بيانات المنتجات ${ctx.quality.score}/100.`);
        return { lines, generatedBy: "rules", note: "ملخص آلي مبني على القواعد والأرقام الظاهرة فقط — لا يستخدم ذكاءً اصطناعياً ولا يرسل بيانات لأي خدمة." };
    }

    /* ---------------- تصدير ---------------- */
    function toCSV(rows, columns) {
        const esc = (v) => { let s = v === null || v === undefined ? "" : String(v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
        return "﻿" + [columns.map((c) => esc(c.label)).join(","), ...rows.map((r) => columns.map((c) => esc(typeof c.value === "function" ? c.value(r) : r[c.key])).join(","))].join("\n");
    }

    return Object.freeze({
        version: "1.0.0", SOURCE_LABELS, ORDER_STATUS, SEGMENTS, FUNNEL_STEPS,
        riyadhDate, addDays, resolveRange, inRange, normalizePhone,
        salesSummary, dailySeries, statusBreakdown, productPerformance, journey,
        buildCustomers, customerSummary, serviceSummary, reviewsSummary, dataQuality,
        priorities, assistantSummary, toCSV
    });
});
