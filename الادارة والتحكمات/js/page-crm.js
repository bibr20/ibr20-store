/* =========================================================
   IBR20 ADMIN — CRM page (admin-crm.html)
   Version: 1.0.0
   - العملاء مستنتجون من orders + customer_messages حسب الجوال المطبَّع.
   - البيانات الشخصية في الذاكرة فقط (لا localStorage/sessionStorage).
   - إجراءات التواصل تفتح واتساب/الاتصال من جهاز المدير فقط؛ لا يُرسل شيء تلقائياً.
   - الملاحظات الدائمة تحتاج admin_customer_notes (004_admin_crm.sql).
   ========================================================= */
(function () {
    "use strict";
    const $ = (s) => document.querySelector(s);
    const STATUS = () => window.IBRAdminMetrics.ORDER_STATUS;
    let state = { customers: [], data: null, segment: "", table: null, lastFocus: null };

    function profileHTML(c) {
        const ui = window.IBRAdminUI;
        const orders = state.data.orders.filter((o) => window.IBRAdminMetrics.normalizePhone(o.customer_phone) === c.key).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
        const msgs = state.data.messages.filter((m) => window.IBRAdminMetrics.normalizePhone(m.customer_phone) === c.key).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
        const ids = new Set(orders.map((o) => o.id));
        const products = new Map();
        state.data.items.filter((i) => ids.has(i.order_id)).forEach((i) => { const k = i.product_name || i.product_id; products.set(k, (products.get(k) || 0) + (Number(i.quantity) || 1)); });
        const seg = window.IBRAdminMetrics.SEGMENTS[c.segment];
        const wa = `https://wa.me/966${encodeURIComponent(c.key)}`;
        return `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h2 id="drawerTitle" style="margin:0">${ui.esc(c.name)}</h2><button type="button" class="cc-btn" data-cc-close aria-label="إغلاق الملف">✕</button></div>
            <p class="cc-hint" style="margin:4px 0 10px"><span class="cc-pill" data-tone="info">${ui.esc(seg)}</span> · جوال <bdi dir="ltr">0${ui.esc(c.key)}</bdi>${c.cities.length ? ` · ${ui.esc(c.cities.join("، "))}` : ""}</p>
            <div class="cc-grid cc-grid-2">
                ${ui.kpi({ label: "طلبات صالحة", m: { value: c.validOrders, source: "computed" }, tone: "sales" })}
                ${ui.kpi({ label: "إجمالي المشتريات", m: { value: c.spent, source: "computed" }, format: ui.fmtMoney, tone: "sales" })}
                ${ui.kpi({ label: "استفسارات", m: { value: c.messages, source: "real" }, tone: "service" })}
                ${ui.kpi({ label: "آخر نشاط", m: { value: c.lastAt, source: "real" }, format: (v) => ui.fmtDate(v), tone: "customers" })}
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0">
                <a class="cc-btn is-primary" href="${wa}" target="_blank" rel="noopener noreferrer">واتساب</a>
                <a class="cc-btn" href="tel:+966${ui.esc(c.key)}">اتصال</a>
                <a class="cc-btn" href="admin-customers.html">فتح في إدارة العملاء</a>
            </div>
            <h3 style="font-size:15px">الطلبات</h3>
            ${orders.length ? `<div class="cc-table-wrap"><table class="cc-table"><thead><tr><th>الرقم</th><th>التاريخ</th><th>الحالة</th><th>الإجمالي</th></tr></thead><tbody>${orders.map((o) => `<tr><td><bdi>${ui.esc(o.order_number || o.id.slice(0, 8))}</bdi></td><td>${ui.fmtDate(o.created_at)}</td><td><span class="cc-pill">${ui.esc(STATUS()[o.status] || o.status)}</span></td><td class="num">${ui.fmtMoney(Number(o.total_amount) || 0)}</td></tr>`).join("")}</tbody></table></div>` : ui.state("empty", "لا توجد طلبات")}
            <h3 style="font-size:15px">المنتجات المشتراة</h3>
            ${products.size ? ui.bars(Array.from(products, ([name, qty]) => ({ name, qty })).sort((a, b) => b.qty - a.qty).slice(0, 8), { label: (r) => r.name, value: (r) => r.qty, cls: "is-olive" }) : ui.state("empty", "لا توجد مشتريات")}
            <h3 style="font-size:15px">الاستفسارات</h3>
            ${msgs.length ? `<ul style="margin:0;padding-inline-start:18px;font-size:13px">${msgs.slice(0, 10).map((m) => `<li>${ui.fmtDate(m.created_at)} — <bdi>${ui.esc(m.inquiry_number || "")}</bdi> <span class="cc-pill">${ui.esc(m.status)}</span></li>`).join("")}</ul>` : ui.state("empty", "لا توجد استفسارات")}
            <h3 style="font-size:15px">ملاحظات الإدارة</h3>
            ${ui.state("unavailable", "الملاحظات الدائمة تحتاج تفعيل", "طبّق 004_admin_crm.sql (جدول admin_customer_notes بسياسات RLS للمدير فقط). ملاحظات الطلب الحالية موجودة في صفحة إدارة العملاء.")}`;
    }

    function openProfile(c) {
        const d = $("[data-cc-drawer]"), ov = $("[data-cc-drawer-overlay]");
        state.lastFocus = document.activeElement;
        $("[data-cc-profile]").innerHTML = profileHTML(c);
        d.classList.add("is-open"); d.setAttribute("aria-hidden", "false"); ov.hidden = false;
        d.querySelector("[data-cc-close]").focus();
    }
    function closeProfile() {
        const d = $("[data-cc-drawer]");
        if (!d.classList.contains("is-open")) return;
        d.classList.remove("is-open"); d.setAttribute("aria-hidden", "true"); $("[data-cc-drawer-overlay]").hidden = true;
        $("[data-cc-profile]").innerHTML = "";
        state.lastFocus?.focus?.();
    }

    async function load(force) {
        const ui = window.IBRAdminUI, m = window.IBRAdminMetrics;
        $("[data-cc-customers]").innerHTML = ui.skeleton(6);
        let data;
        try { data = await window.IBRAdminData.loadCustomers({ force }); }
        catch (e) { $("[data-cc-banner]").innerHTML = `<div class="cc-banner" data-tone="danger" role="alert">${ui.esc(e.message)}</div>`; return; }
        state.data = data;
        $("[data-cc-banner]").innerHTML = ui.sourceStatusBanner(data.status, { orders: "الطلبات", messages: "الاستفسارات", items: "عناصر الطلبات" });
        state.customers = m.buildCustomers(data.orders, data.messages);
        const range = m.resolveRange("30d");
        const sum = m.customerSummary(state.customers, range);
        $("[data-cc-crm-kpis]").innerHTML = [
            ui.kpi({ label: "إجمالي العملاء", m: sum.total, tone: "customers" }),
            ui.kpi({ label: "نشطون آخر 30 يوماً", m: sum.active, tone: "customers" }),
            ui.kpi({ label: "جدد آخر 30 يوماً", m: sum.newInRange, tone: "customers" }),
            ui.kpi({ label: "نسبة العملاء المتكررين", m: sum.repeatRate, format: ui.fmtPct, tone: "sales" })
        ].join("");
        $("[data-cc-segments]").innerHTML = `<button type="button" class="cc-btn" data-seg="" aria-pressed="true">الكل (${ui.fmtNum(state.customers.length)})</button>` + sum.segments.map((s) => `<button type="button" class="cc-btn" data-seg="${s.key}" aria-pressed="false">${ui.esc(s.label)} (${ui.fmtNum(s.count)})</button>`).join("");
        drawTable();
    }

    function drawTable() {
        const ui = window.IBRAdminUI, m = window.IBRAdminMetrics;
        const rows = state.segment ? state.customers.filter((c) => c.segment === state.segment) : state.customers;
        state.table = ui.table($("[data-cc-customers]"), {
            id: "crm", caption: "قائمة العملاء", rows, defaultSort: "lastAt", exportName: "ibr20-customers.csv", searchPlaceholder: "ابحث بالاسم أو الجوال أو المدينة",
            searchKeys: ["name", "key", (r) => r.cities.join(" ")],
            filters: [{ key: "city", label: "المدينة", options: Array.from(new Set(state.customers.flatMap((c) => c.cities))).sort().map((c) => [c, c]), test: (r, v) => r.cities.includes(v) }],
            onRow: openProfile,
            columns: [
                { key: "name", label: "العميل" },
                { key: "key", label: "الجوال", render: (r) => `<bdi dir="ltr">0${ui.esc(r.key)}</bdi>`, value: (r) => "0" + r.key },
                { key: "segment", label: "الشريحة", render: (r) => `<span class="cc-pill">${ui.esc(m.SEGMENTS[r.segment])}</span>`, value: (r) => m.SEGMENTS[r.segment] },
                { key: "validOrders", label: "طلبات", num: true },
                { key: "spent", label: "المشتريات", num: true, render: (r) => ui.fmtMoney(r.spent) },
                { key: "messages", label: "استفسارات", num: true },
                { key: "lastAt", label: "آخر نشاط", render: (r) => (r.lastAt ? ui.fmtDate(r.lastAt) : "—"), value: (r) => r.lastAt || 0 }
            ]
        });
    }

    window.IBRAdminUI.whenReady(() => {
        window.IBRAdminUI.shell({ active: "crm" });
        $("[data-cc-segments]").addEventListener("click", (e) => {
            const b = e.target.closest("[data-seg]"); if (!b) return;
            state.segment = b.dataset.seg;
            document.querySelectorAll("[data-seg]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
            drawTable();
        });
        $("[data-cc-drawer-overlay]").addEventListener("click", closeProfile);
        $("[data-cc-drawer]").addEventListener("click", (e) => { if (e.target.closest("[data-cc-close]")) closeProfile(); });
        document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeProfile(); });
        load(false);
    });
})();
