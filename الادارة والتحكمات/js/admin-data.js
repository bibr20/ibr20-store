/* =========================================================
   IBR20 ADMIN — DATA LAYER
   File: الادارة والتحكمات/js/admin-data.js
   Version: 1.0.0 (Admin Foundation)

   طبقة قراءة موحدة لصفحات مركز التحكم الجديدة.
   - تستخدم اتصال window.supabaseClient الحالي (المفتاح العام فقط).
   - تقرأ فقط: لا تحديث ولا حذف ولا إدراج في أي جدول.
   - أعمدة محددة بدل select("*") وتصفية التاريخ في قاعدة البيانات.
   - كل مصدر يعيد حالته: ok | error | unavailable مع رسالة الخطأ،
     فلا تختلط "لا توجد بيانات" مع "تعذر القراءة".
   - الحماية الفعلية في قاعدة البيانات (RLS + is_admin)؛ هذه الطبقة
     لا تعتمد على إخفاء الأزرار.

   الجداول/الدوال المقروءة (مستخرجة من كود اللوحة الحالي):
     orders, order_items, products, product_images, categories,
     customer_messages, product_reviews, rpc get_ibr_analytics_report
   الكائنات المقترحة (supabase/migrations-proposed) تُفحص وجوداً فقط.
   ========================================================= */
(function () {
    "use strict";
    if (window.IBRAdminData) return;

    const PAGE = 1000;
    const COLUMNS = Object.freeze({
        orders: "id,order_number,customer_name,customer_phone,city,subtotal,shipping_fee,total_amount,payment_method,status,created_at,updated_at,expected_delivery_date,delivered_at",
        ordersNoPII: "id,order_number,city,subtotal,shipping_fee,total_amount,payment_method,status,created_at,updated_at,expected_delivery_date,delivered_at",
        items: "id,order_id,product_id,product_name,unit_price,quantity,line_total,created_at",
        products: "id,name,slug,sku,description,price,compare_at_price,price_mode,inventory_quantity,is_active,is_available,is_featured,specifications,category_id,created_at",
        images: "id,product_id,is_primary",
        categories: "id,name,slug,parent_id,is_active,sort_order",
        messages: "id,customer_name,customer_phone,message_type,status,created_at,updated_at,customer_reply_at,product_id,inquiry_number",
        messagesNoPII: "id,message_type,status,created_at,updated_at,customer_reply_at,product_id",
        reviews: "id,product_id,rating,status,created_at"
    });

    /** كائنات مقترحة في migrations-proposed — تُفحص بقراءة head فقط */
    const PROPOSED = Object.freeze({
        tables: ["admin_activity_log", "admin_settings", "admin_alert_rules", "admin_saved_reports", "admin_tasks", "admin_customer_notes", "admin_change_log", "client_error_log", "home_content_versions", "home_content_audit"],
        rpcs: [{ name: "get_admin_overview", args: { p_start_date: "2026-01-01", p_end_date: "2026-01-01" } }, { name: "get_home_content", args: {} }, { name: "get_home_report", args: { p_start: "2026-01-01", p_end: "2026-01-01", p_window_days: 7 } }]
    });

    const cache = new Map();

    function client() {
        const c = window.supabaseClient;
        if (!c || typeof c.from !== "function") throw new Error("اتصال Supabase غير متاح (supabase-client.js).");
        return c;
    }
    const isoStart = (d) => `${d}T00:00:00+03:00`;
    const isoEnd = (d) => `${d}T23:59:59.999+03:00`;
    const errText = (e) => (e && (e.message || e.details || e.hint)) || String(e || "خطأ غير معروف");

    async function fetchPaged(build, max = 20000) {
        const out = [];
        for (let from = 0; from < max; from += PAGE) {
            const { data, error } = await build().range(from, from + PAGE - 1);
            if (error) throw error;
            const batch = Array.isArray(data) ? data : [];
            out.push(...batch);
            if (batch.length < PAGE) break;
        }
        return out;
    }

    async function source(status, key, fn) {
        try {
            const value = await fn();
            status[key] = { state: "ok", count: Array.isArray(value) ? value.length : null };
            return value;
        } catch (error) {
            status[key] = { state: "error", error: errText(error) };
            return null;
        }
    }

    /**
     * تحميل بيانات الفترة الحالية + السابقة (للمقارنة) + الطلبات المفتوحة.
     * options.pii=false يستبعد الاسم والجوال (صفحة التحليلات).
     */
    async function loadCore(range, options = {}) {
        const pii = options.pii !== false;
        const key = JSON.stringify([range.start, range.end, pii, !!options.report]);
        if (!options.force && cache.has(key)) return cache.get(key);
        const c = client();
        const status = {};
        const from = isoStart(range.previous.start), to = isoEnd(range.end);

        const [ordersInRange, openOrders, products, images, categories, messagesInRange, openMessages, reviews, report] = await Promise.all([
            source(status, "orders", () => fetchPaged(() => c.from("orders").select(pii ? COLUMNS.orders : COLUMNS.ordersNoPII).gte("created_at", from).lte("created_at", to).order("created_at", { ascending: true }))),
            source(status, "openOrders", () => fetchPaged(() => c.from("orders").select(pii ? COLUMNS.orders : COLUMNS.ordersNoPII).in("status", ["new", "contacting", "confirmed", "preparing", "shipped"]).order("created_at", { ascending: true }), 5000)),
            source(status, "products", () => fetchPaged(() => c.from("products").select(COLUMNS.products).order("created_at", { ascending: true }))),
            source(status, "images", () => fetchPaged(() => c.from("product_images").select(COLUMNS.images))),
            source(status, "categories", () => fetchPaged(() => c.from("categories").select(COLUMNS.categories).order("sort_order", { ascending: true }))),
            source(status, "messages", () => fetchPaged(() => c.from("customer_messages").select(pii ? COLUMNS.messages : COLUMNS.messagesNoPII).gte("created_at", from).lte("created_at", to).order("created_at", { ascending: true }))),
            source(status, "openMessages", () => fetchPaged(() => c.from("customer_messages").select(pii ? COLUMNS.messages : COLUMNS.messagesNoPII).in("status", ["new", "in_review"]), 5000)),
            source(status, "reviews", () => fetchPaged(() => c.from("product_reviews").select(COLUMNS.reviews).gte("created_at", from).lte("created_at", to))),
            options.report === false ? Promise.resolve(null) : source(status, "report", async () => {
                if (typeof c.rpc !== "function") throw new Error("RPC غير متاح");
                const { data, error } = await c.rpc("get_ibr_analytics_report", { p_start_date: range.start, p_end_date: range.end });
                if (error) throw error;
                if (!data || data.success !== true) throw new Error("دالة التقرير لم تُرجع نتيجة صالحة");
                return data;
            })
        ]);

        const mergeById = (a, b) => { const m = new Map(); (a || []).concat(b || []).forEach((r) => r && m.set(r.id, r)); return Array.from(m.values()); };
        const orders = mergeById(ordersInRange, openOrders);
        const messages = mergeById(messagesInRange, openMessages);

        let items = [];
        if (orders.length) {
            items = await source(status, "items", async () => {
                const ids = orders.map((o) => o.id); const out = [];
                for (let i = 0; i < ids.length; i += 150) {
                    const { data, error } = await c.from("order_items").select(COLUMNS.items).in("order_id", ids.slice(i, i + 150));
                    if (error) throw error;
                    out.push(...(data || []));
                }
                return out;
            }) || [];
        } else status.items = { state: "ok", count: 0 };

        const result = {
            range, loadedAt: new Date(), status,
            orders, items, products: products || [], images: images || [], categories: categories || [],
            messages, reviews: reviews, report: report || null
        };
        cache.set(key, result);
        return result;
    }

    /** قائمة العملاء (CRM) — تحتاج الاسم والجوال؛ لكل الفترات (حتى 400 يوم). */
    async function loadCustomers(options = {}) {
        const key = "customers";
        if (!options.force && cache.has(key)) return cache.get(key);
        const c = client(); const status = {};
        const since = new Date(Date.now() - 400 * 86400000).toISOString();
        const [orders, messages] = await Promise.all([
            source(status, "orders", () => fetchPaged(() => c.from("orders").select(COLUMNS.orders).gte("created_at", since).order("created_at", { ascending: true }))),
            source(status, "messages", () => fetchPaged(() => c.from("customer_messages").select(COLUMNS.messages).gte("created_at", since).order("created_at", { ascending: true })))
        ]);
        let items = [];
        if (orders && orders.length) {
            items = await source(status, "items", async () => {
                const ids = orders.map((o) => o.id); const out = [];
                for (let i = 0; i < ids.length; i += 150) {
                    const { data, error } = await c.from("order_items").select(COLUMNS.items).in("order_id", ids.slice(i, i + 150));
                    if (error) throw error; out.push(...(data || []));
                }
                return out;
            }) || [];
        }
        const result = { status, orders: orders || [], messages: messages || [], items, since };
        cache.set(key, result);
        return result;
    }

    /** فحص وجود الكائنات المقترحة دون كتابة (head + limit 0). */
    async function probeCapabilities() {
        if (cache.has("probe")) return cache.get("probe");
        const c = client(); const out = { tables: {}, rpcs: {} };
        await Promise.all(PROPOSED.tables.map(async (t) => {
            try {
                const { error } = await c.from(t).select("id", { head: true, count: "exact" }).limit(1);
                out.tables[t] = error ? { state: /does not exist|not find|schema cache|42P01|PGRST205/i.test(errText(error) + (error.code || "")) ? "missing" : "denied", error: errText(error) } : { state: "ok" };
            } catch (e) { out.tables[t] = { state: "missing", error: errText(e) }; }
        }));
        await Promise.all(PROPOSED.rpcs.map(async (r) => {
            try {
                const { error } = await c.rpc(r.name, r.args);
                out.rpcs[r.name] = error ? { state: /not find|does not exist|PGRST202|42883/i.test(errText(error) + (error.code || "")) ? "missing" : "denied", error: errText(error) } : { state: "ok" };
            } catch (e) { out.rpcs[r.name] = { state: "missing", error: errText(e) }; }
        }));
        cache.set("probe", out);
        return out;
    }

    /** حالة الخدمات: اتصال القاعدة، الجلسة، صلاحية المدير، الدوال. */
    async function serviceStatus() {
        const c = client(); const rows = [];
        const t0 = performance.now();
        try { const { error } = await c.from("categories").select("id", { head: true, count: "exact" }).limit(1); rows.push({ key: "db", label: "قاعدة البيانات (قراءة)", state: error ? "error" : "ok", detail: error ? errText(error) : `${Math.round(performance.now() - t0)} ms` }); }
        catch (e) { rows.push({ key: "db", label: "قاعدة البيانات (قراءة)", state: "error", detail: errText(e) }); }
        try { const { data } = await c.auth.getSession(); rows.push({ key: "session", label: "جلسة المدير", state: data && data.session ? "ok" : "error", detail: data && data.session ? "نشطة" : "لا توجد جلسة" }); }
        catch (e) { rows.push({ key: "session", label: "جلسة المدير", state: "error", detail: errText(e) }); }
        try { const { data, error } = await c.rpc("is_admin"); rows.push({ key: "is_admin", label: "صلاحية المدير (is_admin)", state: !error && data === true ? "ok" : "error", detail: error ? errText(error) : String(data) }); }
        catch (e) { rows.push({ key: "is_admin", label: "صلاحية المدير (is_admin)", state: "error", detail: errText(e) }); }
        rows.push({ key: "edge", label: "دوال Edge (تقييمات الإدارة، الدعوات، التحليلات، المساعد)", state: "unverified", detail: "لا تُستدعى للفحص لتجنب أي أثر جانبي — تُختبر من صفحاتها" });
        return rows;
    }

    function clearCache() { cache.clear(); }

    window.IBRAdminData = Object.freeze({ version: "1.0.0", COLUMNS, PROPOSED, client, loadCore, loadCustomers, probeCapabilities, serviceStatus, clearCache });
})();
