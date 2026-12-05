/* =========================================================
   IBR20 ADMIN — System page (admin-system.html)
   Version: 1.0.0 — فحوص قراءة فقط. لا يُنشئ جداول ولا يطبّق SQL.
   ========================================================= */
(function () {
    "use strict";
    const $ = (s) => document.querySelector(s);
    const MIGRATIONS = {
        admin_activity_log: "002_admin_activity_log.sql", admin_change_log: "002_admin_activity_log.sql",
        admin_alert_rules: "003_admin_alerts_and_reports.sql", admin_saved_reports: "003_admin_alerts_and_reports.sql",
        admin_tasks: "004_admin_crm.sql", admin_customer_notes: "004_admin_crm.sql",
        admin_settings: "006_admin_roles_and_settings.sql", client_error_log: "007_admin_security_and_rls.sql",
        get_admin_overview: "001_admin_foundation.sql",
        home_content_versions: "008_home_cms_and_campaigns.sql", home_content_audit: "008_home_cms_and_campaigns.sql", get_home_content: "008_home_cms_and_campaigns.sql", get_home_report: "009_home_campaign_reporting.sql"
    };
    const toneOf = (s) => ({ ok: "ok", error: "danger", missing: "muted", denied: "warn", unverified: "info" })[s] || "muted";
    const labelOf = (s) => ({ ok: "يعمل", error: "خطأ", missing: "غير موجود (يحتاج تفعيل)", denied: "موجود لكن القراءة مرفوضة", unverified: "لم يُفحص" })[s] || s;

    async function status() {
        const ui = window.IBRAdminUI;
        $("[data-cc-status]").innerHTML = ui.skeleton(4);
        try {
            const rows = await window.IBRAdminData.serviceStatus();
            $("[data-cc-status]").innerHTML = `<div class="cc-table-wrap"><table class="cc-table"><thead><tr><th>الخدمة</th><th>الحالة</th><th>التفاصيل</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${ui.esc(r.label)}</td><td><span class="cc-pill" data-tone="${toneOf(r.state)}">${ui.esc(labelOf(r.state))}</span></td><td>${ui.esc(r.detail)}</td></tr>`).join("")}</tbody></table></div>`;
        } catch (e) { $("[data-cc-status]").innerHTML = ui.state("error", "تعذر الفحص", e.message); }
    }

    async function proposed() {
        const ui = window.IBRAdminUI;
        $("[data-cc-proposed]").innerHTML = ui.skeleton(4);
        let p;
        try { p = await window.IBRAdminData.probeCapabilities(); } catch (e) { $("[data-cc-proposed]").innerHTML = ui.state("error", "تعذر الفحص", e.message); return null; }
        const rows = Object.entries(p.tables).map(([k, v]) => ({ kind: "جدول", name: k, ...v })).concat(Object.entries(p.rpcs).map(([k, v]) => ({ kind: "دالة RPC", name: k, ...v })));
        $("[data-cc-proposed]").innerHTML = `<div class="cc-table-wrap"><table class="cc-table"><thead><tr><th>النوع</th><th>الاسم</th><th>الحالة</th><th>ملف التفعيل</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${ui.esc(r.kind)}</td><td><code class="cc-code">${ui.esc(r.name)}</code></td><td><span class="cc-pill" data-tone="${toneOf(r.state)}" title="${ui.esc(r.error || "")}">${ui.esc(labelOf(r.state))}</span></td><td><code class="cc-code">supabase/migrations-proposed/${ui.esc(MIGRATIONS[r.name] || "—")}</code></td></tr>`).join("")}</tbody></table></div><p class="cc-hint">الملفات مقترحة ولم تُطبَّق. التطبيق على المشروع الحقيقي يحتاج موافقتك.</p>`;
        return p;
    }

    function modules(probe) {
        const ui = window.IBRAdminUI, reg = window.IBRAdminModules;
        const activated = (mod) => {
            if (!probe || mod.status !== "needs_activation") return mod.status;
            const needTables = { activity_log: ["admin_activity_log"], change_log: ["admin_change_log"], settings: ["admin_settings"], home_cms: ["home_content_versions", "home_content_audit"], home_campaigns: ["home_content_versions", "home_content_audit"] }[mod.key] || [];
            return needTables.length && needTables.every((t) => probe.tables[t] && probe.tables[t].state === "ok") ? "active" : mod.status;
        };
        $("[data-cc-modules]").innerHTML = reg.MODULES.map((mod) => { const st = activated(mod); return `<article class="cc-card cc-module"><h3>${ui.esc(mod.name)}</h3><span class="cc-pill" data-tone="${reg.STATUS[st].tone}">${ui.esc(reg.STATUS[st].label)}</span><p>${ui.esc(mod.does)}</p>${mod.data.length ? `<p><b>البيانات:</b> ${mod.data.map((d) => `<code class="cc-code">${ui.esc(d)}</code>`).join(" ")}</p>` : ""}${mod.needs.length ? `<p><b>يحتاج:</b> ${ui.esc(mod.needs.join("؛ "))}</p>` : ""}${mod.migration ? `<p><code class="cc-code">${ui.esc(mod.migration)}</code></p>` : ""}<a class="cc-btn" href="${ui.esc(mod.page)}">فتح</a></article>`; }).join("");
        return activated;
    }

    async function quality() {
        const ui = window.IBRAdminUI, m = window.IBRAdminMetrics;
        $("[data-cc-quality]").innerHTML = ui.skeleton(5);
        try {
            const d = await window.IBRAdminData.loadCore(m.resolveRange("30d"), { pii: false, report: false });
            if (!["products", "images", "categories"].every((k) => d.status[k] && d.status[k].state === "ok")) { $("[data-cc-quality]").innerHTML = ui.state("unavailable", "تعذر قراءة المنتجات أو الصور أو التصنيفات"); return; }
            const q = m.dataQuality({ products: d.products, images: d.images, categories: d.categories });
            $("[data-cc-quality-score]").innerHTML = `الدرجة <b>${ui.fmtNum(q.score)}/100</b> ${ui.sourceBadge("computed")} · ${ui.fmtNum(q.activeProducts)} منتج نشط`;
            const sev = { high: ["danger", "مرتفعة"], medium: ["warn", "متوسطة"], low: ["muted", "منخفضة"] };
            $("[data-cc-quality]").innerHTML = `<div class="cc-table-wrap"><table class="cc-table"><thead><tr><th>الفحص</th><th>الأهمية</th><th>العدد</th><th>أمثلة</th></tr></thead><tbody>${q.checks.map((c) => `<tr><td>${ui.esc(c.label)}</td><td><span class="cc-pill" data-tone="${sev[c.severity][0]}">${sev[c.severity][1]}</span></td><td class="num">${ui.fmtNum(c.count)}</td><td>${c.items.slice(0, 5).map((p) => ui.esc(p.name)).join("، ") || "—"}</td></tr>`).join("")}<tr><td>تصنيفات نشطة بلا منتجات</td><td><span class="cc-pill" data-tone="muted">منخفضة</span></td><td class="num">${ui.fmtNum(q.emptyCategories.length)}</td><td>${q.emptyCategories.slice(0, 5).map((c) => ui.esc(c.name)).join("، ") || "—"}</td></tr></tbody></table></div><p class="cc-hint">التصحيح من <a href="admin-store.html">إدارة المتجر</a>. لا يُعدَّل أي منتج تلقائياً.</p>`;
        } catch (e) { $("[data-cc-quality]").innerHTML = ui.state("error", "تعذر حساب الجودة", e.message); }
    }

    function staticSections(probe) {
        const ui = window.IBRAdminUI;
        const has = (t) => probe && probe.tables[t] && probe.tables[t].state === "ok";
        $("[data-cc-activity]").innerHTML = has("admin_activity_log")
            ? ui.state("empty", "الجدول مفعّل", "سيظهر هنا آخر نشاط بعد ربط القراءة (مذكور في خطة القاعدة).")
            : ui.state("unavailable", "سجل النشاط غير مفعّل", "طبّق 002_admin_activity_log.sql: جدول + Triggers على orders/products/categories/customer_messages تسجّل من غيّر ماذا ومتى، ودالة admin_revert_change للتراجع عن تعديلات المنتجات والتصنيفات.");
        $("[data-cc-roles]").innerHTML = `<p style="margin:0 0 8px">الآن: دور واحد <code class="cc-code">admin</code> يُتحقق منه بالدالة <code class="cc-code">is_admin()</code> في قاعدة البيانات قبل عرض أي صفحة إدارة.</p><p class="cc-hint">إخفاء الأزرار ليس حماية: كل قراءة وتعديل يجب أن تمنعه سياسات RLS لغير المدير. المقترح (006): أدوار مالك/مدير/خدمة عملاء/محتوى/قراءة فقط مع دالة <code class="cc-code">has_admin_permission()</code> داخل السياسات.</p>`;
        $("[data-cc-settings]").innerHTML = has("admin_settings") ? ui.state("empty", "جدول الإعدادات مفعّل") : ui.state("unavailable", "الإعدادات ثابتة في الكود حالياً", "حدود التنبيهات (12 ساعة للطلب الجديد، 24 ساعة للاستفسار، 7 أيام للطلب المتوقف، انخفاض 25%) — تنتقل إلى admin_settings بعد تطبيق 006.");
        $("[data-cc-errors]").innerHTML = ui.state("unavailable", "أخطاء المتجر تُرسل إلى Sentry", "لا تُعرض هنا حتى تفعيل client_error_log (007) مع Edge لاستقبال أخطاء مجهّلة. لوحة الإدارة نفسها لا تستخدم Sentry.");
        $("[data-cc-ai]").innerHTML = ui.state("unavailable", "يحتاج موافقتك", "مراقبة مجمّعة فقط (عدد المحادثات، الإحالات للمنتجات، الأسئلة دون نتيجة) عبر تعديل ibr-agentic-ai — دون حفظ نص المحادثات.");
    }

    window.IBRAdminUI.whenReady(async () => {
        window.IBRAdminUI.shell({ active: "system" });
        status();
        $("[data-cc-recheck]").addEventListener("click", () => { window.IBRAdminData.clearCache(); status(); proposed().then((p) => { modules(p); staticSections(p); }); });
        modules(null); staticSections(null);
        quality();
        const p = await proposed();
        modules(p); staticSections(p);
        if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
    });
})();
