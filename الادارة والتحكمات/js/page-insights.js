/* =========================================================
   IBR20 ADMIN — Insights page (admin-insights.html)
   Version: 1.0.0 — قراءة فقط، دون بيانات شخصية (pii:false):
   تُقرأ الطلبات والاستفسارات دون الاسم والجوال. مؤشرات العملاء هنا
   تُحسب في صفحة CRM فقط؛ هنا نعرض أرقاماً مجمّعة.
   ========================================================= */
(function () {
    "use strict";
    const $ = (s) => document.querySelector(s);
    const LABELS = { orders: "الطلبات", openOrders: "الطلبات المفتوحة", products: "المنتجات", images: "صور المنتجات", categories: "التصنيفات", messages: "الاستفسارات", openMessages: "الاستفسارات المفتوحة", reviews: "التقييمات", report: "تقرير أحداث الزوار", items: "عناصر الطلبات" };
    let last = null;

    async function load(range) {
        const ui = window.IBRAdminUI, m = window.IBRAdminMetrics;
        document.querySelectorAll("[data-cc-sales-kpis],[data-cc-daily],[data-cc-products-table],[data-cc-vnb],[data-cc-nosales],[data-cc-categories],[data-cc-journey-kpis],[data-cc-funnel],[data-cc-traffic],[data-cc-customer-kpis],[data-cc-segments],[data-cc-answers]").forEach((el) => (el.innerHTML = ui.skeleton(3)));
        let data;
        try { data = await window.IBRAdminData.loadCore(range, { pii: false }); }
        catch (e) { $("[data-cc-banner]").innerHTML = `<div class="cc-banner" data-tone="danger" role="alert">${ui.esc(e.message)}</div>`; return; }
        $("[data-cc-banner]").innerHTML = ui.sourceStatusBanner(data.status, LABELS);
        const ok = (k) => data.status[k] && data.status[k].state === "ok";
        const na = (reason) => ({ value: null, source: "unavailable", reason });

        /* المبيعات */
        const sales = ok("orders") ? m.salesSummary(data.orders, range) : null;
        $("[data-cc-sales-kpis]").innerHTML = [
            ui.kpi({ label: "الطلبات", m: sales ? sales.orders : na("تعذر قراءة الطلبات") }),
            ui.kpi({ label: "الإيراد (غير الملغى)", m: sales ? sales.revenue : na("—"), format: ui.fmtMoney }),
            ui.kpi({ label: "إيراد مؤكد (مسلَّم)", m: sales ? sales.deliveredRevenue : na("—"), format: ui.fmtMoney }),
            ui.kpi({ label: "متوسط قيمة الطلب", m: sales ? sales.aov : na("—"), format: ui.fmtMoney }),
            ui.kpi({ label: "نسبة الإلغاء", m: sales ? { value: sales.cancelled.rate, source: "computed" } : na("—"), format: ui.fmtPct, tone: "quality" }),
            ui.kpi({ label: "نسبة التسليم", m: sales ? { value: sales.delivered.rate, source: "computed" } : na("—"), format: ui.fmtPct, tone: "service" })
        ].join("");
        const series = sales ? m.dailySeries(data.orders, range) : [];
        $("[data-cc-daily]").innerHTML = sales ? ui.lineChart(series, { value: (r) => r.revenue, label: (r) => r.date.slice(5), format: ui.fmtMoney }) : ui.state("unavailable", "غير متاح");

        /* المنتجات والتصنيفات */
        const perf = ok("orders") && ok("products") ? m.productPerformance({ orders: data.orders, items: data.items, products: data.products, categories: data.categories, report: data.report }, range) : null;
        $("[data-cc-views-src]").innerHTML = `المبيعات ${ui.sourceBadge("computed")} · المشاهدات ${ui.sourceBadge(perf ? perf.viewsSource : "unavailable", perf && perf.viewsSource === "unavailable" ? "تقرير الأحداث غير متاح" : "من أحداث product_view")}`;
        if (perf) {
            const all = perf.top.concat(perf.viewedNotBought.value || []).filter((r, i, a) => a.findIndex((x) => x.product_id === r.product_id) === i);
            ui.table($("[data-cc-products-table]"), {
                id: "products", caption: "أداء المنتجات", rows: all, defaultSort: "revenue", exportName: `ibr20-products-${range.start}_${range.end}.csv`, searchPlaceholder: "ابحث باسم المنتج",
                searchKeys: ["name"],
                columns: [
                    { key: "name", label: "المنتج" },
                    { key: "units", label: "الوحدات", num: true, render: (r) => ui.fmtNum(r.units) },
                    { key: "orders", label: "الطلبات", num: true, render: (r) => ui.fmtNum(r.orders) },
                    { key: "revenue", label: "الإيراد", num: true, render: (r) => ui.fmtMoney(r.revenue) },
                    { key: "views", label: "المشاهدات", num: true, render: (r) => (r.views === null ? "—" : ui.fmtNum(r.views)) },
                    { key: "conversion", label: "تحويل تقريبي", num: true, render: (r) => (r.conversion === null ? "—" : ui.fmtPct(r.conversion)) }
                ]
            });
            $("[data-cc-vnb]").innerHTML = perf.viewedNotBought.source === "unavailable" ? ui.state("unavailable", "غير متاح", perf.viewedNotBought.reason) : ui.bars(perf.viewedNotBought.value, { label: (r) => r.name, value: (r) => r.views, cls: "is-petrol", empty: "كل المنتجات المشاهدة بيعت منها قطعة على الأقل" });
            $("[data-cc-nosales]").innerHTML = perf.noSales.length ? `<ul style="margin:0;padding-inline-start:18px;columns:2;font-size:13px">${perf.noSales.slice(0, 30).map((p) => `<li>${ui.esc(p.name)}</li>`).join("")}</ul>${perf.noSales.length > 30 ? `<p class="cc-hint">+${ui.fmtNum(perf.noSales.length - 30)} منتج آخر</p>` : ""}` : ui.state("empty", "كل المنتجات النشطة لها مبيعات في الفترة");
            ui.table($("[data-cc-categories]"), {
                id: "cats", caption: "أداء التصنيفات", rows: perf.categories, defaultSort: "revenue", exportName: `ibr20-categories-${range.start}_${range.end}.csv`, searchKeys: ["name"],
                columns: [{ key: "name", label: "التصنيف" }, { key: "products", label: "منتجات مباعة", num: true }, { key: "units", label: "الوحدات", num: true }, { key: "revenue", label: "الإيراد", num: true, render: (r) => ui.fmtMoney(r.revenue) }, { key: "views", label: "مشاهدات", num: true, render: (r) => (r.views === null ? "—" : ui.fmtNum(r.views)) }]
            });
        } else ["[data-cc-products-table]", "[data-cc-vnb]", "[data-cc-nosales]", "[data-cc-categories]"].forEach((s) => ($(s).innerHTML = ui.state("unavailable", "غير متاح", "تعذر قراءة الطلبات أو المنتجات")));

        /* الرحلة */
        const j = m.journey(data.report);
        $("[data-cc-journey-kpis]").innerHTML = [
            ui.kpi({ label: "زوار مميزون", m: j.available ? j.visitors : na(j.reason), tone: "customers" }),
            ui.kpi({ label: "جلسات", m: j.available ? j.sessions : na(j.reason), tone: "customers" }),
            ui.kpi({ label: "معدل التحويل", m: j.available ? j.conversion : na(j.reason), format: ui.fmtPct, tone: "customers" }),
            ui.kpi({ label: "طلبات بدأت ولم تكتمل", m: j.available ? j.abandoned : na(j.reason), tone: "quality" })
        ].join("");
        $("[data-cc-funnel]").innerHTML = j.available
            ? `<ul class="cc-bars cc-funnel">${j.steps.map((s) => `<li><span>${ui.esc(s.label)}</span><span class="cc-track"><span class="cc-fill" style="width:${j.steps[0].visitors ? Math.round(((s.visitors || 0) / j.steps[0].visitors) * 100) : 0}%"></span></span><b>${s.visitors === null ? "—" : ui.fmtNum(s.visitors)}${s.dropOff !== null ? ` <span class="cc-drop">تسرّب ${ui.fmtNum(s.dropOff, 1)}%</span>` : ""}</b></li>`).join("")}</ul>${j.friction ? `<p class="cc-hint" style="margin-top:8px">أكبر نقطة احتكاك: <b>${ui.esc(j.friction.label)}</b> (${ui.fmtNum(j.friction.dropOff, 1)}% تسرّب).</p>` : ""}`
            : ui.state("unavailable", "رحلة العميل غير متاحة", j.reason);
        $("[data-cc-traffic]").innerHTML = j.available
            ? `${ui.bars((j.sources || []).slice(0, 6), { label: (r) => `${r.source || "direct"} / ${r.medium || "(none)"}`, value: (r) => r.visitors || r.unique_visitors || 0, cls: "is-olive", empty: "لا توجد مصادر" })}<h3 style="font-size:14px;margin:14px 0 6px">الصفحات الأكثر زيارة</h3>${ui.bars((j.pages || []).slice(0, 6), { label: (r) => r.page_path || "—", value: (r) => r.views || 0, cls: "is-petrol" })}`
            : ui.state("unavailable", "غير متاح", j.reason);

        /* العملاء (أرقام مجمّعة فقط — بلا أسماء) */
        $("[data-cc-customer-kpis]").innerHTML = `<div class="cc-card" style="grid-column:1/-1">${ui.state("unavailable", "مؤشرات العملاء في صفحة ملفات العملاء", "هذه الصفحة لا تقرأ الأسماء وأرقام الجوال حمايةً للبيانات؛ التجميع حسب العميل يحتاجها.")}<p style="text-align:center"><a class="cc-btn is-primary" href="admin-crm.html">فتح ملفات العملاء</a></p></div>`;
        $("[data-cc-segments]").innerHTML = ui.state("unavailable", "الشرائح تُحسب في صفحة ملفات العملاء");

        /* إجابات مباشرة */
        const svc = ok("messages") ? m.serviceSummary(data.messages, range) : null;
        const topCat = perf && perf.categories[0];
        const answers = [
            ["كم طلباً وصل في الفترة؟", sales ? `${ui.fmtNum(sales.orders.value)} طلب` : "غير متاح", sales ? "real" : "unavailable"],
            ["كم الإيراد ومتوسط الطلب؟", sales ? `${ui.fmtMoney(sales.revenue.value)} · متوسط ${sales.aov.value === null ? "—" : ui.fmtMoney(sales.aov.value)}` : "غير متاح", sales ? "computed" : "unavailable"],
            ["ما أكثر منتج مبيعاً؟", perf && perf.top[0] ? `${perf.top[0].name} (${ui.fmtNum(perf.top[0].units)} قطعة)` : "لا توجد مبيعات", perf ? "computed" : "unavailable"],
            ["ما أقوى تصنيف؟", topCat ? `${topCat.name} (${ui.fmtMoney(topCat.revenue)})` : "غير متاح", topCat ? "computed" : "unavailable"],
            ["كم زائراً دخل المتجر؟", j.available ? `${ui.fmtNum(j.visitors.value)} زائر مميز (الموافقون فقط)` : "غير متاح", j.available ? "computed" : "unavailable"],
            ["ما معدل التحويل؟", j.available && j.conversion.value !== null ? ui.fmtPct(j.conversion.value) : "غير قابل للحساب", j.available ? j.conversion.source : "unavailable"],
            ["كم سلة/طلب بدأ ولم يكتمل؟", j.available && j.abandoned.value !== null ? `${ui.fmtNum(j.abandoned.value)} (${ui.fmtPct(j.abandoned.rate)})` : "غير متاح", j.available ? j.abandoned.source : "unavailable"],
            ["أين يتوقف العملاء؟", j.available && j.friction ? `${j.friction.label} (${ui.fmtNum(j.friction.dropOff, 1)}% تسرّب)` : "غير متاح", j.available ? "computed" : "unavailable"],
            ["ما الأجهزة المستخدمة؟", "غير متاح — التقرير الحالي لا يعيد نوع الجهاز", "unavailable"],
            ["كم استفساراً بلا رد؟", svc ? `${ui.fmtNum(svc.open.value)} مفتوح، منها ${ui.fmtNum(svc.overdue.value)} تجاوز 24 ساعة` : "غير متاح", svc ? "real" : "unavailable"]
        ];
        $("[data-cc-answers]").innerHTML = `<table class="cc-table"><caption class="cc-visually-hidden">إجابات مباشرة</caption><tbody>${answers.map(([q, a, s]) => `<tr><th scope="row" style="background:none">${ui.esc(q)}</th><td>${ui.esc(a)}</td><td>${ui.sourceBadge(s)}</td></tr>`).join("")}</tbody></table>`;
        last = { range, series };
    }

    window.IBRAdminUI.whenReady(() => {
        const ui = window.IBRAdminUI;
        ui.shell({ active: "insights" });
        const getRange = ui.rangeBar($("[data-cc-range]"), load);
        document.querySelector('[data-export="daily"]').addEventListener("click", () => {
            if (!last) return;
            ui.download(`ibr20-daily-sales-${last.range.start}_${last.range.end}.csv`, window.IBRAdminMetrics.toCSV(last.series, [{ label: "التاريخ", value: (r) => r.date }, { label: "الطلبات", value: (r) => r.orders }, { label: "الإيراد", value: (r) => r.revenue }]));
        });
        load(getRange());
    });
})();
