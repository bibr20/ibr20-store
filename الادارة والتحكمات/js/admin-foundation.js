/* =========================================================
   IBR20 ADMIN — FOUNDATION UI
   File: الادارة والتحكمات/js/admin-foundation.js
   Version: 1.0.0 (Admin Foundation)

   مكونات مشتركة لصفحات مركز التحكم:
   - shell: القائمة الجانبية الموحدة (كل صفحات الإدارة القديمة والجديدة)
   - rangeBar: فلتر الفترة (اليوم، أمس، 7 أيام، 30 يوماً، هذا الشهر،
     الشهر الماضي، مخصص) محفوظ في الرابط ?range=
   - kpi / sourceBadge: كل رقم يحمل مصدره (حقيقي/محسوب/تقديري/غير متاح)
   - table: بحث + تصفية + ترتيب + تقسيم صفحات + تصدير CSV
   - states: تحميل / فارغ / خطأ / غير متاح
   - whenReady: ينتظر admin-page-guard (لا يعرض أي بيانات قبل التحقق)

   كل النصوص تُهرَّب قبل الإدراج (escape). لا يحفظ بيانات العملاء
   في التخزين المحلي.
   ========================================================= */
(function () {
    "use strict";
    if (window.IBRAdminUI) return;

    const M = () => window.IBRAdminMetrics;

    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const fmtNum = (v, d = 0) => (v === null || v === undefined || Number.isNaN(v) ? "—" : Number(v).toLocaleString("ar-SA", { maximumFractionDigits: d }));
    const fmtMoney = (v) => (v === null || v === undefined ? "—" : `${fmtNum(v, 2)} ر.س`);
    const fmtPct = (v) => (v === null || v === undefined ? "—" : `${fmtNum(v, 1)}%`);
    const fmtDate = (v, opts = { dateStyle: "medium" }) => { const d = v instanceof Date ? v : new Date(v); return Number.isNaN(d.getTime()) ? "—" : new Intl.DateTimeFormat("ar-SA", { timeZone: "Asia/Riyadh", ...opts }).format(d); };

    /* ---------------- القائمة الموحدة ---------------- */
    const NAV = [
        { title: "نظرة عامة", links: [
            { key: "control-center", href: "admin-control-center.html", label: "مركز التحكم", tag: "جديد" },
            { key: "dashboard", href: "admin.html", label: "لوحة البداية" }
        ] },
        { title: "التحليلات", links: [
            { key: "insights", href: "admin-insights.html", label: "مركز التحليلات", tag: "جديد" },
            { key: "analytics", href: "admin-analytics.html", label: "التحليلات التفصيلية" }
        ] },
        { title: "إدارة المتجر", links: [
                        { key: "store", href: "admin-store.html", label: "المنتجات والتصنيفات والمحتوى" },
            { key: "homepage", href: "admin-homepage.html", label: "إدارة الصفحة الرئيسية", tag: "جديد" },
            { key: "campaigns", href: "admin-campaigns.html", label: "الحملات والواجهة الذكية", tag: "جديد" }
        ] },
        { title: "العملاء والخدمة", links: [
            { key: "customers", href: "admin-customers.html", label: "الطلبات والرسائل والتقييمات" },
            { key: "crm", href: "admin-crm.html", label: "ملفات العملاء والشرائح", tag: "جديد" }
        ] },
        { title: "النظام", links: [
            { key: "system", href: "admin-system.html", label: "الوحدات والحالة والجودة", tag: "جديد" }
        ] }
    ];

    function navHTML(active) {
        return NAV.map((g) => `
            <div class="cc-nav-group">
                <div class="cc-nav-title">${esc(g.title)}</div>
                ${g.links.map((l) => `<a href="${l.href}" ${l.key === active ? 'aria-current="page"' : ""}><span>${esc(l.label)}</span>${l.tag ? `<span class="cc-tag">${esc(l.tag)}</span>` : ""}</a>`).join("")}
            </div>`).join("");
    }

    /** يبني الهيكل داخل [data-cc-shell] ويعيد عنصر المحتوى الرئيسي. */
    function shell(options) {
        const host = document.querySelector("[data-cc-shell]");
        if (!host) return null;
        const main = host.querySelector("[data-cc-main]");
        const aside = document.createElement("aside");
        aside.className = "cc-sidebar"; aside.id = "ccSidebar"; aside.setAttribute("aria-label", "قائمة الإدارة");
        aside.innerHTML = `
            <a class="cc-brand" href="admin-control-center.html"><span class="cc-brand-mark">IBR20</span><span>مركز التحكم<small>Bold by Character. Calm by Design.</small></span></a>
            <nav class="cc-nav">${navHTML(options.active)}</nav>
            <div class="cc-sidebar-foot">
                <span data-admin-email></span>
                <a class="cc-btn" href="../../index.html" style="justify-content:center">فتح المتجر ↗</a>
                <button type="button" data-admin-logout>تسجيل الخروج</button>
            </div>`;
        host.insertBefore(aside, main);
        const overlay = document.createElement("div"); overlay.className = "cc-overlay"; overlay.hidden = true; host.appendChild(overlay);
        const toggle = host.querySelector("[data-cc-menu]");
        const setOpen = (open) => { aside.classList.toggle("is-open", open); overlay.hidden = !open; if (toggle) toggle.setAttribute("aria-expanded", String(open)); };
        toggle?.addEventListener("click", () => setOpen(!aside.classList.contains("is-open")));
        overlay.addEventListener("click", () => setOpen(false));
        document.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });
        // الخروج: نعيد استخدام دالة IBRAdmin الحالية
        aside.querySelector("[data-admin-logout]").addEventListener("click", async () => {
            try { await window.IBRAdmin?.signOut?.(); } finally { window.location.href = "admin.html"; }
        });
        const admin = window.IBRAdmin?.getAdmin?.();
        if (admin?.email) aside.querySelector("[data-admin-email]").textContent = admin.email;
        return main;
    }

    /* ---------------- فلتر الفترة ---------------- */
    const PRESETS = [["today", "اليوم"], ["yesterday", "أمس"], ["7d", "7 أيام"], ["30d", "30 يوماً"], ["this_month", "هذا الشهر"], ["last_month", "الشهر الماضي"], ["custom", "مخصص"]];
    function readRange() {
        const q = new URLSearchParams(location.search);
        return M().resolveRange(q.get("range") || "30d", new Date(), { start: q.get("from"), end: q.get("to") });
    }
    function writeRange(r) {
        const url = new URL(location.href);
        url.searchParams.set("range", r.preset);
        if (r.preset === "custom") { url.searchParams.set("from", r.start); url.searchParams.set("to", r.end); }
        else { url.searchParams.delete("from"); url.searchParams.delete("to"); }
        history.replaceState(null, "", url);
    }
    function rangeBar(host, onChange) {
        let current = readRange();
        host.classList.add("cc-range");
        host.setAttribute("role", "group"); host.setAttribute("aria-label", "الفترة الزمنية");
        host.innerHTML = PRESETS.map(([k, l]) => `<button type="button" data-preset="${k}" aria-pressed="${current.preset === k}">${l}</button>`).join("") +
            `<span class="cc-custom"><label class="cc-visually-hidden" for="ccFrom">من</label><input id="ccFrom" type="date" value="${current.start}"><span>←</span><label class="cc-visually-hidden" for="ccTo">إلى</label><input id="ccTo" type="date" value="${current.end}"><button type="button" data-apply>تطبيق</button></span>`;
        host.classList.toggle("is-custom", current.preset === "custom");
        const sync = () => host.querySelectorAll("[data-preset]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.preset === current.preset)));
        host.addEventListener("click", (e) => {
            const b = e.target.closest("button"); if (!b) return;
            if (b.dataset.preset === "custom") { current = { ...current, preset: "custom" }; host.classList.add("is-custom"); sync(); return; }
            if (b.dataset.preset) { current = M().resolveRange(b.dataset.preset); host.classList.remove("is-custom"); }
            else if (b.hasAttribute("data-apply")) {
                const r = M().resolveRange("custom", new Date(), { start: host.querySelector("#ccFrom").value, end: host.querySelector("#ccTo").value });
                if (r.preset !== "custom") { toast("الفترة المخصصة غير صالحة (البداية بعد النهاية؟)"); return; }
                current = r;
            } else return;
            sync(); writeRange(current); onChange(current);
        });
        return () => current;
    }

    /* ---------------- مؤشرات ومصادر ---------------- */
    function sourceBadge(src, title) {
        const label = M().SOURCE_LABELS[src] || src;
        return `<span class="cc-src" data-src="${esc(src)}" title="${esc(title || label)}">${esc(label)}</span>`;
    }
    function delta(v) {
        if (v === null || v === undefined) return "";
        const cls = v > 0 ? "up" : v < 0 ? "down" : "";
        return `<span class="cc-delta ${cls}">${v > 0 ? "▲" : v < 0 ? "▼" : "■"} ${fmtNum(Math.abs(v), 1)}%</span>`;
    }
    /** m = {value, source, change, note, reason} */
    function kpi({ label, m, format = fmtNum, tone = "sales", sub = "" }) {
        const val = m && m.value !== null && m.value !== undefined ? format(m.value) : "—";
        const note = m && (m.reason || m.note);
        return `<article class="cc-card cc-kpi is-${tone}">
            <span class="cc-kpi-label">${esc(label)}</span>
            <span class="cc-kpi-value">${esc(val)}${sub ? ` <small>${esc(sub)}</small>` : ""}</span>
            <span class="cc-kpi-foot">${sourceBadge(m ? m.source : "unavailable", note)}${m && "change" in m ? delta(m.change) + '<span>عن الفترة السابقة</span>' : ""}</span>
            ${note ? `<span class="cc-hint">${esc(note)}</span>` : ""}
        </article>`;
    }

    function bars(rows, { label, value, format = fmtNum, cls = "", empty = "لا توجد بيانات في الفترة" }) {
        if (!rows || !rows.length) return state("empty", empty);
        const max = Math.max(1, ...rows.map((r) => Number(value(r)) || 0));
        return `<ul class="cc-bars ${cls}">${rows.map((r) => { const v = Number(value(r)) || 0; return `<li><span>${esc(label(r))}</span><span class="cc-track"><span class="cc-fill" style="width:${Math.round((v / max) * 100)}%"></span></span><b>${esc(format(v))}</b></li>`; }).join("")}</ul>`;
    }

    /** مخطط خطي بسيط SVG (بدون مكتبات خارجية) */
    function lineChart(series, { value, label, height = 220, format = fmtNum } = {}) {
        if (!series.length || series.every((r) => !value(r))) return state("empty", "لا توجد مبيعات في الفترة");
        const W = 640, H = height, P = 28;
        const max = Math.max(1, ...series.map(value));
        const x = (i) => P + (i * (W - 2 * P)) / Math.max(1, series.length - 1);
        const y = (v) => H - P - (v / max) * (H - 2 * P);
        // RTL: الأحدث على اليسار → نعكس الترتيب ليُقرأ من اليمين
        const pts = series.map((r, i) => [W - x(i), y(value(r))]);
        const path = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
        const area = `${path} L${pts[pts.length - 1][0].toFixed(1)},${H - P} L${pts[0][0].toFixed(1)},${H - P} Z`;
        const ticks = [0, Math.floor((series.length - 1) / 2), series.length - 1].filter((v, i, a) => a.indexOf(v) === i);
        return `<svg class="cc-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`المبيعات اليومية، الأعلى ${format(max)}`)}">
            <line x1="${P}" y1="${H - P}" x2="${W - P}" y2="${H - P}" stroke="#e8ded2"/>
            <line x1="${P}" y1="${P}" x2="${W - P}" y2="${P}" stroke="#f1ebe4" stroke-dasharray="4 4"/>
            <text x="${W - P}" y="${P - 8}" text-anchor="end">${esc(format(max))}</text>
            <path d="${area}" fill="rgba(104,69,46,.08)"/><path d="${path}" fill="none" stroke="#68452e" stroke-width="2.2" stroke-linejoin="round"/>
            ${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6" fill="#b58a52"><title>${esc(label(series[i]))}: ${esc(format(value(series[i])))}</title></circle>`).join("")}
            ${ticks.map((i) => `<text x="${pts[i][0].toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(label(series[i]))}</text>`).join("")}
        </svg>`;
    }

    /* ---------------- الحالات ---------------- */
    function state(kind, message, detail) {
        const icon = { loading: '<span class="cc-spinner" aria-hidden="true"></span>', empty: "○", error: "!", unavailable: "⊘" }[kind] || "";
        return `<div class="cc-state" data-state="${kind}" role="${kind === "error" ? "alert" : "status"}">${icon}<strong>${esc(message)}</strong>${detail ? `<span>${esc(detail)}</span>` : ""}</div>`;
    }
    function skeleton(lines = 3) { return `<div style="display:grid;gap:8px">${Array.from({ length: lines }, () => '<div class="cc-skeleton"></div>').join("")}</div>`; }

    let toastTimer = null;
    function toast(message) {
        let el = document.querySelector(".cc-toast");
        if (!el) { el = document.createElement("div"); el.className = "cc-toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
        el.textContent = message; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.hidden = true), 3200);
    }

    /* ---------------- جدول ---------------- */
    /**
     * table(host, {columns:[{key,label,value?,render?,num?,sortable?}], rows, searchKeys, filters:[{key,label,options:[[v,l]],test}], pageSize, exportName, onRow})
     */
    function table(host, cfg) {
        const st = { q: "", sort: cfg.defaultSort || null, dir: cfg.defaultDir || "desc", page: 1, filters: {} };
        const size = cfg.pageSize || 15;
        const val = (c, r) => (typeof c.value === "function" ? c.value(r) : r[c.key]);
        const norm = (s) => String(s ?? "").toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
        host.innerHTML = `
            <div class="cc-table-tools">
                <label class="cc-visually-hidden" for="${cfg.id}-q">بحث</label>
                <input class="cc-input" id="${cfg.id}-q" type="search" placeholder="${esc(cfg.searchPlaceholder || "بحث…")}">
                ${(cfg.filters || []).map((f) => `<label class="cc-visually-hidden" for="${cfg.id}-${f.key}">${esc(f.label)}</label><select class="cc-select" id="${cfg.id}-${f.key}" data-filter="${f.key}"><option value="">${esc(f.label)}: الكل</option>${f.options.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("")}</select>`).join("")}
                ${cfg.exportName ? `<button type="button" class="cc-btn" data-export>تصدير CSV</button>` : ""}
            </div>
            <div class="cc-table-wrap"><table class="cc-table"><caption class="cc-visually-hidden">${esc(cfg.caption || "")}</caption><thead><tr>${cfg.columns.map((c) => `<th scope="col">${c.sortable === false ? esc(c.label) : `<button type="button" data-sort="${c.key}">${esc(c.label)} <span aria-hidden="true" data-arrow></span></button>`}</th>`).join("")}</tr></thead><tbody></tbody></table></div>
            <div class="cc-pager"><span data-count></span><span><button type="button" class="cc-btn" data-prev>السابق</button> <button type="button" class="cc-btn" data-next>التالي</button></span></div>`;
        const tbody = host.querySelector("tbody");
        function filtered() {
            let rows = cfg.rows.slice();
            if (st.q) { const q = norm(st.q); rows = rows.filter((r) => (cfg.searchKeys || cfg.columns.map((c) => c.key)).some((k) => norm(typeof k === "function" ? k(r) : r[k]).includes(q))); }
            (cfg.filters || []).forEach((f) => { const v = st.filters[f.key]; if (v) rows = rows.filter((r) => f.test(r, v)); });
            if (st.sort) {
                const c = cfg.columns.find((x) => x.key === st.sort);
                rows.sort((a, b) => { const A = val(c, a), B = val(c, b); const r = typeof A === "number" || typeof B === "number" ? (Number(A) || 0) - (Number(B) || 0) : String(A ?? "").localeCompare(String(B ?? ""), "ar"); return st.dir === "asc" ? r : -r; });
            }
            return rows;
        }
        function draw() {
            const rows = filtered(); const pages = Math.max(1, Math.ceil(rows.length / size)); st.page = Math.min(st.page, pages);
            const slice = rows.slice((st.page - 1) * size, st.page * size);
            tbody.innerHTML = slice.length ? slice.map((r, i) => `<tr ${cfg.onRow ? `data-clickable data-i="${(st.page - 1) * size + i}" tabindex="0"` : ""}>${cfg.columns.map((c) => `<td class="${c.num ? "num" : ""}">${c.render ? c.render(r) : esc(val(c, r) ?? "—")}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${cfg.columns.length}">${state("empty", cfg.empty || "لا توجد نتائج مطابقة")}</td></tr>`;
            host.querySelector("[data-count]").textContent = `${fmtNum(rows.length)} سجل · صفحة ${fmtNum(st.page)} من ${fmtNum(pages)}`;
            host.querySelector("[data-prev]").disabled = st.page <= 1; host.querySelector("[data-next]").disabled = st.page >= pages;
            host.querySelectorAll("[data-sort]").forEach((b) => { const on = b.dataset.sort === st.sort; b.querySelector("[data-arrow]").textContent = on ? (st.dir === "asc" ? "▲" : "▼") : ""; b.closest("th").setAttribute("aria-sort", on ? (st.dir === "asc" ? "ascending" : "descending") : "none"); });
            host._rows = rows;
        }
        host.querySelector(".cc-input").addEventListener("input", (e) => { st.q = e.target.value.trim(); st.page = 1; draw(); });
        host.querySelectorAll("[data-filter]").forEach((s) => s.addEventListener("change", () => { st.filters[s.dataset.filter] = s.value; st.page = 1; draw(); }));
        host.querySelector("thead").addEventListener("click", (e) => { const b = e.target.closest("[data-sort]"); if (!b) return; if (st.sort === b.dataset.sort) st.dir = st.dir === "asc" ? "desc" : "asc"; else { st.sort = b.dataset.sort; st.dir = "desc"; } draw(); });
        host.querySelector("[data-prev]").addEventListener("click", () => { st.page--; draw(); });
        host.querySelector("[data-next]").addEventListener("click", () => { st.page++; draw(); });
        if (cfg.onRow) {
            const fire = (e) => { const tr = e.target.closest("tr[data-i]"); if (tr) cfg.onRow(host._rows[Number(tr.dataset.i)]); };
            tbody.addEventListener("click", fire);
            tbody.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fire(e); } });
        }
        host.querySelector("[data-export]")?.addEventListener("click", () => download(cfg.exportName, M().toCSV(filtered(), cfg.columns.filter((c) => c.export !== false).map((c) => ({ label: c.label, value: (r) => val(c, r) })))));
        draw();
        return { redraw: draw, setRows(rows) { cfg.rows = rows; st.page = 1; draw(); } };
    }

    function download(name, text, type = "text/csv;charset=utf-8") {
        const blob = new Blob([text], { type }); const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }

    /* ---------------- انتظار التحقق ---------------- */
    function whenReady(fn) {
        const content = document.querySelector("[data-admin-content]");
        let done = false;
        const run = () => { if (done) return; done = true; try { fn(); } catch (e) { console.error("[IBRAdminUI]", e); } };
        if (!content || !content.hidden) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run, { once: true }); else run(); return; }
        const obs = new MutationObserver(() => { if (!content.hidden) { obs.disconnect(); run(); } });
        obs.observe(content, { attributes: true, attributeFilter: ["hidden"] });
    }

    function sourceStatusBanner(status, labels) {
        const failed = Object.entries(status || {}).filter(([, s]) => s.state !== "ok");
        if (!failed.length) return "";
        return `<div class="cc-banner" data-tone="danger" role="alert"><strong>مصادر لم تُقرأ:</strong> ${failed.map(([k, s]) => `${esc(labels[k] || k)} (${esc(s.error || s.state)})`).join(" · ")}. الأرقام المرتبطة بها تظهر "غير متاح" ولا تُحسب صفراً.</div>`;
    }

    window.IBRAdminUI = Object.freeze({ version: "1.0.0", NAV, esc, fmtNum, fmtMoney, fmtPct, fmtDate, shell, rangeBar, readRange, sourceBadge, delta, kpi, bars, lineChart, state, skeleton, toast, table, download, whenReady, sourceStatusBanner });
})();
