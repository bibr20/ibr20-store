/* =========================================================
   IBR20 ADMIN — Control Center page (admin-control-center.html)
   Version: 1.0.0 — قراءة فقط. يعتمد على IBRAdminData/Metrics/UI.
   ========================================================= */
(function () {
    "use strict";
    const UI = () => window.IBRAdminUI, M = () => window.IBRAdminMetrics;
    const $ = (s) => document.querySelector(s);
    const LABELS = { orders: "الطلبات", openOrders: "الطلبات المفتوحة", products: "المنتجات", images: "صور المنتجات", categories: "التصنيفات", messages: "الاستفسارات", openMessages: "الاستفسارات المفتوحة", reviews: "التقييمات (product_reviews)", report: "تقرير أحداث الزوار", items: "عناصر الطلبات" };

    async function load(range, force) {
        const ui = UI(), m = M();
        ["[data-cc-kpis]", "[data-cc-priorities]", "[data-cc-assistant]", "[data-cc-sales]", "[data-cc-status]", "[data-cc-service]", "[data-cc-reviews]", "[data-cc-quality]"].forEach((s) => { const el = $(s); if (el) el.innerHTML = ui.skeleton(3); });
        let data;
        try { data = await window.IBRAdminData.loadCore(range, { force }); }
        catch (e) { $("[data-cc-banner]").innerHTML = `<div class="cc-banner" data-tone="danger" role="alert">${ui.esc(e.message)}</div>`; return; }

        $("[data-cc-banner]").innerHTML = ui.sourceStatusBanner(data.status, LABELS);
        const ok = (k) => data.status[k] && data.status[k].state === "ok";

        const sales = ok("orders") ? m.salesSummary(data.orders, range) : null;
        const products = ok("orders") && ok("products") ? m.productPerformance({ orders: data.orders, items: data.items, products: data.products, categories: data.categories, report: data.report }, range) : null;
        const journey = m.journey(data.report);
        const service = ok("messages") ? m.serviceSummary(data.messages, range) : null;
        const reviews = ok("reviews") ? m.reviewsSummary(data.reviews, range) : null;
        const quality = ok("products") && ok("images") && ok("categories") ? m.dataQuality({ products: data.products, images: data.images, categories: data.categories }) : null;
        const unavailableSources = Object.entries(data.status).filter(([, s]) => s.state !== "ok").map(([k]) => LABELS[k] || k);
        const prio = m.priorities({ orders: ok("openOrders") ? data.orders : [], messages: ok("openMessages") ? data.messages : [], reviews, sales, quality, products, journey, unavailableSources });

        const na = (reason) => ({ value: null, source: "unavailable", reason });
        $("[data-cc-kpis]").innerHTML = [
            ui.kpi({ label: "الطلبات", m: sales ? sales.orders : na("تعذر قراءة الطلبات"), tone: "sales" }),
            ui.kpi({ label: "الإيراد (غير الملغى)", m: sales ? sales.revenue : na("تعذر قراءة الطلبات"), format: ui.fmtMoney, tone: "sales" }),
            ui.kpi({ label: "متوسط قيمة الطلب", m: sales ? sales.aov : na("تعذر قراءة الطلبات"), format: ui.fmtMoney, tone: "sales" }),
            ui.kpi({ label: "معدل التحويل", m: journey.available ? journey.conversion : na(journey.reason), format: ui.fmtPct, tone: "customers" }),
            ui.kpi({ label: "استفسارات مفتوحة", m: service ? service.open : na("تعذر قراءة الاستفسارات"), tone: "service" }),
            ui.kpi({ label: "متأخرة > 24 ساعة", m: service ? service.overdue : na("تعذر قراءة الاستفسارات"), tone: "service" }),
            ui.kpi({ label: "تقييمات بانتظار المراجعة", m: reviews ? reviews.pending : na("جدول product_reviews غير مقروء (RLS أو غير موجود)"), tone: "quality" }),
            ui.kpi({ label: "زوار مميزون", m: journey.available ? journey.visitors : na(journey.reason), tone: "customers" })
        ].join("");

        $("[data-cc-priorities]").innerHTML = prio.length
            ? `<ul class="cc-alerts">${prio.map((p) => `<li class="cc-alert" data-level="${p.level}"><span class="cc-alert-dot" aria-hidden="true"></span><div><strong>${ui.esc(p.title)}</strong><span>${ui.esc(p.detail)}</span></div><a href="${ui.esc(p.href)}">فتح ←</a></li>`).join("")}</ul>`
            : ui.state("empty", "لا توجد أولويات عاجلة", "تُحدَّث القواعد عند كل تحميل");

        const summary = m.assistantSummary({ range, sales, products, journey, priorities: prio, quality });
        $("[data-cc-assistant]").innerHTML = `<ul>${summary.lines.map((l) => `<li>${ui.esc(l)}</li>`).join("")}</ul><p class="cc-hint" style="margin-top:8px">${ui.esc(summary.note)}</p>`;

        if (sales) {
            const series = m.dailySeries(data.orders, range);
            $("[data-cc-sales]").innerHTML = ui.lineChart(series, { value: (r) => r.revenue, label: (r) => r.date.slice(5), format: ui.fmtMoney });
            $("[data-cc-sales-src]").innerHTML = ui.sourceBadge("computed", "مجموع total_amount للطلبات غير الملغاة لكل يوم بتوقيت الرياض");
            $("[data-cc-status]").innerHTML = ui.bars(m.statusBreakdown(data.orders, range).filter((r) => r.count), { label: (r) => r.label, value: (r) => r.count, empty: "لا توجد طلبات في الفترة" });
        } else { $("[data-cc-sales]").innerHTML = ui.state("unavailable", "المبيعات غير متاحة", "تعذر قراءة جدول الطلبات"); $("[data-cc-status]").innerHTML = ui.state("unavailable", "غير متاح"); }

        $("[data-cc-service]").innerHTML = service ? `<div class="cc-grid">${[["استفسارات الفترة", service.received], ["نسبة الرد", service.replyRate, ui.fmtPct], ["متوسط زمن الرد (ساعة)", service.avgReplyHours]].map(([l, mm, f]) => `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>${ui.esc(l)}</span><span><b>${ui.esc(mm.value === null ? "—" : (f || ui.fmtNum)(mm.value))}</b> ${ui.sourceBadge(mm.source, mm.reason || mm.note)}</span></div>`).join("")}</div>` : ui.state("unavailable", "غير متاح");

        $("[data-cc-reviews]").innerHTML = reviews ? `<p style="margin:0 0 8px">المتوسط المعتمد: <b>${ui.esc(reviews.average.value === null ? "—" : ui.fmtNum(reviews.average.value, 2))}</b> ${ui.sourceBadge(reviews.average.source, reviews.average.reason)}</p>${ui.bars(reviews.distribution, { label: (r) => `${r.star} نجوم`, value: (r) => r.count, cls: "is-olive", empty: "لا توجد تقييمات معتمدة" })}`
            : ui.state("unavailable", "التقييمات غير متاحة هنا", "تُدار من صفحة العملاء عبر دالة ibr-admin-product-reviews");

        $("[data-cc-quality]").innerHTML = quality ? `<p style="margin:0 0 8px">الدرجة: <b>${ui.fmtNum(quality.score)}/100</b> ${ui.sourceBadge("computed")} · ${ui.fmtNum(quality.activeProducts)} منتج نشط</p>${ui.bars(quality.checks.filter((c) => c.count), { label: (c) => c.label, value: (c) => c.count, cls: "is-petrol", empty: "لا توجد مشكلات مكتشفة" })}` : ui.state("unavailable", "غير متاح");

        const reg = window.IBRAdminModules;
        $("[data-cc-modules]").innerHTML = reg.MODULES.map((mod) => `<a class="cc-card cc-module" href="${ui.esc(mod.page)}" style="text-decoration:none;color:inherit"><h3>${ui.esc(mod.name)}</h3><span class="cc-pill" data-tone="${reg.STATUS[mod.status].tone}">${ui.esc(reg.STATUS[mod.status].label)}</span><p>${ui.esc(mod.does)}</p></a>`).join("");
    }

    UI && window.IBRAdminUI.whenReady(() => {
        const ui = UI();
        ui.shell({ active: "control-center" });
        const getRange = ui.rangeBar(document.querySelector("[data-cc-range]"), (r) => load(r, false));
        load(getRange(), false);
    });
})();
