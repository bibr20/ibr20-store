/* =========================================================
   IBR20 ADMIN — "إدارة الحملات والواجهة الذكية" (admin-campaigns.html)
   Version: 1.0.0

   وثيقة campaigns: الحملات + الأشرطة الثلاثة + إعدادات التخصيص.
   مكان الأشرطة في الصفحة يُحدد من "إدارة الصفحة الرئيسية" (قسم rails)؛
   هذه الصفحة تملك محتواها وقواعدها فقط — لا تعارض بين الصفحتين.
   المساعد يقترح فقط ولا يغيّر شيئاً تلقائياً.
   ========================================================= */
(function () {
    "use strict";
    const $ = (s, r = document) => r.querySelector(s);
    const S = () => window.IBRHomeSchema, CMS = () => window.IBRHomeCMS, H = () => window.IBRHomeAdminUI, UI = () => window.IBRAdminUI;
    const esc = (v) => H().esc(v);
    const DAY = 86400000;
    const RAIL_NAMES = { r1: "الشريط الأول", r2: "الشريط الثاني", r3: "الشريط الثالث" };
    const SRC_LABELS = { campaign: "حملة", admin: "إداري", personal: "شخصي", complement: "مكمل للسلة", recovery: "استعادة اهتمام", fallback: "بديل تلقائي" };

    const st = { doc: null, homepage: null, catalog: { products: [], categories: [] }, bar: null, preview: null, tab: "summary", report: null };
    // بدون إعادة تطبيع (النماذج المفتوحة تشير لنفس الكائنات)؛ التطبيع عند الحفظ والعرض
    function changed() { st.bar && st.bar.markDirty(); st.preview && st.preview.refresh(); }
    const campStatus = (c, now = Date.now()) => S().statusOf(c, now);
    const railName = (id) => { const r = st.doc.rails.find((x) => x.id === id); return r && r.title ? `${RAIL_NAMES[id]}: ${r.title}` : RAIL_NAMES[id]; };

    const TABS = [["summary", "الملخص"], ["campaigns", "الحملات"], ["rails", "الأشرطة الثلاثة"], ["personal", "التخصيص الذكي"], ["preview", "المعاينة"], ["calendar", "التقويم"], ["performance", "الأداء"], ["assistant", "المساعد"], ["history", "السجل"]];
    function tabs() {
        const nav = $("[data-hc-tabs]");
        nav.innerHTML = TABS.map(([k, l]) => `<button type="button" role="tab" id="tab-${k}" aria-controls="panel-${k}" aria-selected="${k === st.tab}" data-tab="${k}">${l}</button>`).join("");
        nav.addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) show(b.dataset.tab); });
        nav.addEventListener("keydown", (e) => { if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return; const i = TABS.findIndex(([k]) => k === st.tab); const n = (i + (e.key === "ArrowLeft" ? 1 : -1) + TABS.length) % TABS.length; show(TABS[n][0]); $(`#tab-${TABS[n][0]}`).focus(); });
    }
    function show(tab) {
        st.tab = tab;
        document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
        document.querySelectorAll(".hc-panel").forEach((p) => { p.hidden = p.id !== `panel-${tab}`; });
        history.replaceState(null, "", `#${tab}`);
        ({ summary: drawSummary, campaigns: drawCampaigns, rails: drawRails, personal: drawPersonal, preview: drawPreview, calendar: drawCalendar, performance: drawPerformance, assistant: drawAssistant, history: drawHistory })[tab]();
    }

    /* ---------------- الملخص ---------------- */
    function drawSummary() {
        const p = $("#panel-summary");
        const now = Date.now();
        const cs = st.doc.campaigns.map((c) => ({ c, s: campStatus(c, now) }));
        const count = (k) => cs.filter((x) => x.s === k).length;
        const ending = cs.filter((x) => x.s === "live" && x.c.ends_at && Date.parse(x.c.ends_at) - now < 3 * DAY);
        const railsSection = st.homepage && st.homepage.sections.find((s) => s.type === "rails");
        const kpi = (label, v, note) => `<article class="cc-card cc-kpi"><span class="cc-kpi-label">${esc(label)}</span><strong class="cc-kpi-value">${esc(v)}</strong>${note ? `<span class="cc-kpi-foot"><span class="cc-hint">${esc(note)}</span></span>` : ""}</article>`;
        p.innerHTML = `
            <div class="cc-grid cc-grid-4">${kpi("حملات نشطة الآن", count("live"))}${kpi("مجدولة", count("scheduled"))}${kpi("متوقفة / مسودة", count("paused") + count("draft"))}${kpi("التخصيص", st.doc.settings.personalization_enabled ? "مفعّل" : "متوقف", `يبدأ بعد ${st.doc.settings.min_signals} إشارات`)}</div>
            ${railsSection && !railsSection.enabled ? `<div class="cc-banner cc-section" data-tone="danger">قسم الأشرطة مخفي حالياً من <a href="admin-homepage.html#sections">إدارة الصفحة الرئيسية</a> — لن تظهر الأشرطة للعملاء.</div>` : ""}
            <div class="hc-grid-2 cc-section">
                <section class="cc-card"><header><h2>الأشرطة الثلاثة الآن</h2><a class="cc-btn" href="#rails" data-go="rails">إدارة</a></header>
                    <ul class="hc-def">${st.doc.rails.map((r) => { const live = cs.filter((x) => x.s === "live" && x.c.rails.includes(r.id)).sort((a, b) => b.c.priority - a.c.priority)[0]; return `<li><b>${esc(railName(r.id))}</b> ${r.enabled ? "" : H().pill("paused")} — ${live ? `حملة: ${esc(live.c.name)}` : `بدون حملة (${esc(S().PRODUCT_SOURCES[r.source.type])})`} · ${r.admin_ratio}% إداري / ${100 - r.admin_ratio}% شخصي · ${r.count} منتج</li>`; }).join("")}</ul></section>
                <section class="cc-card"><header><h2>تحتاج انتباهك</h2><a class="cc-btn" href="#assistant" data-go="assistant">المساعد</a></header>
                    ${ending.length ? `<ul class="hc-def">${ending.map((x) => `<li>تنتهي قريباً: <b>${esc(x.c.name)}</b> (${esc(H().fmtDateTime(x.c.ends_at))})</li>`).join("")}</ul>` : ""}
                    <div data-sum-tips></div></section>
            </div>`;
        p.querySelectorAll("[data-go]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); show(a.dataset.go); }));
        const tips = suggestions().slice(0, 4);
        $("[data-sum-tips]", p).innerHTML = tips.length ? `<ul class="cc-alerts">${tips.map(tipHTML).join("")}</ul>` : `<p class="cc-hint">لا اقتراحات حالياً.</p>`;
    }

    /* ---------------- الحملات ---------------- */
    const TEMPLATES = {
        seasonal: { name: "حملة موسمية", type: "seasonal", title: "مختارات الموسم", source: { type: "manual", product_ids: [], category_slug: "" }, rails: ["r1"], priority: 70 },
        back_to_school: { name: "العودة للمدارس", type: "seasonal", title: "جاهزون للعودة للمدارس", description: "مكاتب ومقاعد ووحدات تخزين لغرف الأطفال", source: { type: "category", product_ids: [], category_slug: "" }, rails: ["r1"], priority: 70 },
        discount: { name: "عروض حقيقية", type: "discount", title: "عروض لفترة محدودة", source: { type: "discount", product_ids: [], category_slug: "" }, rails: ["r3"], priority: 60 },
        new: { name: "وصل حديثاً", type: "new", title: "جديدنا من الورشة", source: { type: "new", product_ids: [], category_slug: "" }, rails: ["r2"], priority: 50 },
        picks: { name: "اختيارات IBR20", type: "picks", title: "اختيارات IBR20", source: { type: "manual", product_ids: [], category_slug: "" }, rails: ["r1"], priority: 55, locked: true },
        clearance: { name: "تصفية المخزون", type: "clearance", title: "قطع أخيرة", source: { type: "clearance", product_ids: [], category_slug: "" }, rails: ["r3"], priority: 40 }
    };
    function drawCampaigns() {
        const p = $("#panel-campaigns");
        const now = Date.now();
        p.innerHTML = `
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;align-items:center">
                <button type="button" class="cc-btn is-primary" data-new>+ حملة جديدة</button>
                <label class="cc-visually-hidden" for="tpl">من قالب</label>
                <select id="tpl" class="cc-select" data-tpl><option value="">من قالب جاهز…</option>${Object.entries(TEMPLATES).map(([k, t]) => `<option value="${k}">${esc(t.name)}</option>`).join("")}</select>
                <span class="cc-hint">الحملة الجديدة تبدأ "مسودة"؛ لا تظهر للعملاء حتى تفعّلها وتنشر.</span>
            </div><div data-t></div>`;
        const rows = st.doc.campaigns.map((c, i) => ({ i, c, name: c.name, type: S().CAMPAIGN_TYPES[c.type], status: campStatus(c, now), rails: c.rails.map((r) => RAIL_NAMES[r]).join("، ") || "—", priority: c.priority, s: c.starts_at, e: c.ends_at }));
        UI().table($("[data-t]", p), {
            id: "camps", caption: "الحملات", rows, defaultSort: "priority", searchKeys: ["name", "type"],
            filters: [{ key: "status", label: "الحالة", options: Object.entries(S().STATUS_LABELS), test: (r, v) => r.status === v }, { key: "rail", label: "الشريط", options: Object.entries(RAIL_NAMES), test: (r, v) => r.c.rails.includes(v) }],
            columns: [
                { key: "name", label: "الحملة", render: (r) => `<b>${esc(r.name)}</b>${r.c.locked ? ' <span class="cc-pill" data-tone="info">مقفلة</span>' : ""}${r.c.target_interest ? ' <span class="cc-pill">مستهدفة</span>' : ""}` },
                { key: "type", label: "النوع" }, { key: "status", label: "الحالة", render: (r) => H().pill(r.status), value: (r) => S().STATUS_LABELS[r.status] },
                { key: "rails", label: "الأشرطة" }, { key: "priority", label: "الأولوية", num: true },
                { key: "s", label: "الفترة", render: (r) => `${esc(H().fmtDateTime(r.s))} ← ${esc(H().fmtDateTime(r.e))}`, value: (r) => r.s || "" },
                { key: "act", label: "إجراءات", sortable: false, export: false, render: (r) => `<span class="hc-order-actions" data-ci="${r.i}"><button type="button" class="cc-btn hc-mini" data-edit>تعديل</button><button type="button" class="cc-btn hc-mini" data-state>${r.c.status === "active" ? "إيقاف" : "تفعيل"}</button><button type="button" class="cc-btn hc-mini" data-dup>نسخ</button><button type="button" class="cc-btn hc-mini" data-del>حذف</button></span>` }
            ]
        });
        const add = (tpl) => {
            if (st.doc.campaigns.length >= S().LIMITS.campaigns) return UI().toast("وصلت للحد الأقصى للحملات");
            const c = S().cleanCampaign({ ...JSON.parse(JSON.stringify(tpl || {})), status: "draft", id: S().uuid() });
            st.doc.campaigns.unshift(c); changed(); drawCampaigns(); editCampaign(0);
        };
        $("[data-new]", p).onclick = () => add({ rails: ["r1"] });
        $("[data-tpl]", p).onchange = (e) => { const t = TEMPLATES[e.target.value]; e.target.value = ""; if (t) add(t); };
        $("[data-t]", p).onclick = (e) => {
            const box = e.target.closest("[data-ci]"); if (!box) return;
            const i = Number(box.dataset.ci), c = st.doc.campaigns[i];
            if (e.target.closest("[data-edit]")) return editCampaign(i);
            if (e.target.closest("[data-state]")) { c.status = c.status === "active" ? "paused" : "active"; }
            else if (e.target.closest("[data-dup]")) st.doc.campaigns.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(c)), id: S().uuid(), name: c.name + " (نسخة)", status: "draft", created_at: null });
            else if (e.target.closest("[data-del]")) {
                const live = campStatus(c) === "live";
                if (!confirm(live ? `"${c.name}" نشطة الآن. حذفها من المسودة سيُخرجها من المتجر عند النشر التالي. الأفضل إيقافها. حذف على أي حال؟` : `حذف "${c.name}" من المسودة؟ يمكن استرجاعها من السجل.`)) return;
                st.doc.campaigns.splice(i, 1);
            } else return;
            c.updated_at = new Date().toISOString();
            changed(); drawCampaigns();
        };
    }
    function editCampaign(i) {
        const c = st.doc.campaigns[i];
        const box = document.createElement("div");
        const a = document.createElement("div"), railsBox = document.createElement("div"), src = document.createElement("div"), pin = document.createElement("div"), ex = document.createElement("div"), b = document.createElement("div");
        box.append(a, railsBox, src, pin, ex, b);
        const touch = () => { c.updated_at = new Date().toISOString(); changed(); };
        H().form(a, c, [
            { key: "name", label: "اسم الحملة (داخلي)", type: "text", max_length: 80 },
            { key: "type", label: "النوع", type: "select", options: Object.entries(S().CAMPAIGN_TYPES) },
            { key: "status", label: "الحالة", type: "select", options: [["draft", "مسودة (لا تظهر)"], ["active", "مفعّلة (تظهر حسب المواعيد)"], ["paused", "متوقفة"]] },
            { key: "title", label: "عنوان الشريط أثناء الحملة", type: "text", max_length: 90, help: "فارغ = عنوان الشريط العادي" },
            { key: "description", label: "الوصف", type: "textarea", max_length: 240 },
            { key: "starts_at", label: "تبدأ", type: "datetime", help: "بتوقيت جهازك. فارغ = فوراً." },
            { key: "ends_at", label: "تنتهي", type: "datetime", help: "عند الانتهاء يعود الشريط تلقائياً لمحتواه العادي." },
            { key: "priority", label: "الأولوية", type: "range", min: 0, max: 100, help: "إن تزامنت حملتان على نفس الشريط تظهر الأعلى أولوية. عند التساوي: الأحدث بدءاً." },
            { key: "max_products", label: "أقصى عدد منتجات", type: "number", min: 1, max: 16 }
        ], touch);
        railsBox.className = "hc-field";
        railsBox.innerHTML = `<span class="hc-label">تظهر في</span>${S().RAIL_IDS.map((r) => `<label><input type="checkbox" value="${r}" ${c.rails.includes(r) ? "checked" : ""}> ${esc(railName(r))}</label>`).join("")}`;
        railsBox.addEventListener("change", () => { c.rails = [...railsBox.querySelectorAll("input:checked")].map((x) => x.value); touch(); });
        H().sourceEditor(src, c.source, { catalog: st.catalog, onChange: touch });
        H().productPicker(pin, { catalog: st.catalog, selected: c.pinned_ids, label: "منتجات مثبتة في البداية", help: "تظهر أولاً وبالترتيب، ثم يُكمل المصدر.", onChange: (ids) => { c.pinned_ids = ids; touch(); } });
        H().productPicker(ex, { catalog: st.catalog, selected: c.exclude_ids, label: "استبعاد منتجات", onChange: (ids) => { c.exclude_ids = ids; touch(); } });
        const fc = c.frequency_cap || { max: 0, days: 1 };
        const extra = { locked: c.locked, target_interest: c.target_interest, fc_max: fc.max || 0, fc_days: fc.days || 1, cta: c.cta, image: c.image };
        H().form(b, extra, [
            { type: "heading", label: "قواعد متقدمة" },
            { key: "locked", label: "مقفلة (بدون تخصيص)", type: "checkbox", help: "تعرض منتجات الحملة فقط لكل العملاء، دون خلط منتجات شخصية." },
            { key: "target_interest", label: "تظهر فقط للمهتمين بتصنيف", type: "select", options: [["", "الجميع"]].concat(st.catalog.categories.map((x) => [x.slug, x.name])), help: "تعتمد على اهتمامات محفوظة في جهاز العميل فقط، ولا تُرسل بيانات شخصية." },
            { key: "fc_max", label: "حد مرات الظهور للعميل (0 = بلا حد)", type: "number", min: 0, max: 50 },
            { key: "fc_days", label: "خلال (أيام)", type: "number", min: 1, max: 30, show: (o) => Number(o.fc_max) > 0 },
            { key: "cta.visible", label: "زر عرض المزيد", type: "checkbox" },
            { key: "cta.text", label: "نص الزر", type: "text", max_length: 32, show: (o) => o.cta.visible },
            { key: "cta.url", label: "وجهة الزر", type: "url", show: (o) => o.cta.visible }
        ], () => {
            c.locked = !!extra.locked; c.target_interest = extra.target_interest || "";
            c.frequency_cap = Number(extra.fc_max) > 0 ? { max: Number(extra.fc_max), days: Number(extra.fc_days) || 1 } : null;
            c.cta = extra.cta; touch();
        });
        H().modal(`الحملة: ${c.name}`, box, { wide: true });
        const obs = new MutationObserver(() => { if (!document.body.contains(box)) { obs.disconnect(); if (st.tab === "campaigns") drawCampaigns(); } });
        obs.observe(document.body, { childList: true });
    }

    /* ---------------- الأشرطة ---------------- */
    function drawRails() {
        const p = $("#panel-rails");
        p.innerHTML = `<p class="cc-hint">ترتيب الأشرطة هنا هو ترتيب ظهورها، ولا تتكرر المنتجات بينها ولا مع "مقترحات لك". مكان مجموعة الأشرطة في الصفحة يُحدد من <a href="admin-homepage.html#sections">إدارة الصفحة الرئيسية</a>.</p><div class="cc-grid" data-rails></div>`;
        const host = $("[data-rails]", p);
        st.doc.rails.forEach((r, i) => {
            const card = document.createElement("section");
            card.className = "cc-card";
            card.innerHTML = `<header><h2>${esc(railName(r.id))}</h2><span class="hc-order-actions"><button type="button" class="cc-btn hc-mini" data-up ${i ? "" : "disabled"} aria-label="تقديم الشريط">▲</button><button type="button" class="cc-btn hc-mini" data-down ${i < 2 ? "" : "disabled"} aria-label="تأخير الشريط">▼</button></span></header><div class="hc-split"><div data-a></div><div data-b></div></div>`;
            host.appendChild(card);
            H().form($("[data-a]", card), r, [
                { key: "enabled", label: "ظاهر", type: "checkbox" },
                { key: "title", label: "العنوان", type: "text", max_length: 90 },
                { key: "description", label: "الوصف", type: "text", max_length: 240 },
                { key: "new_visitor_title", label: "عنوان للزائر الجديد (اختياري)", type: "text", max_length: 90, help: "يظهر حين لا تتوفر اهتمامات كافية للتخصيص." },
                { key: "admin_ratio", label: "نسبة المحتوى الإداري", type: "range", min: 0, max: 100, step: 10, suffix: "%", help: "الباقي يُملأ بمنتجات حسب اهتمام العميل (إن كان التخصيص مفعّلاً وإشاراته كافية)، وإلا يُكمل إدارياً." },
                { key: "count", label: "عدد المنتجات", type: "number", min: 2, max: 16 },
                { key: "style", label: "الخلفية", type: "select", options: [["default", "بدون"], ["tinted", "كريمية هادئة"]] },
                { key: "cta.visible", label: "زر عرض المزيد", type: "checkbox" },
                { key: "cta.text", label: "نص الزر", type: "text", max_length: 32, show: (o) => o.cta.visible },
                { key: "cta.url", label: "وجهة الزر", type: "url", show: (o) => o.cta.visible },
                { key: "starts_at", label: "يظهر من", type: "datetime" }, { key: "ends_at", label: "حتى", type: "datetime" }
            ], changed);
            const b = $("[data-b]", card);
            b.innerHTML = `<p class="hc-label">المحتوى الإداري حين لا توجد حملة نشطة</p><div data-src></div><div data-ex></div>`;
            H().sourceEditor($("[data-src]", b), r.source, { catalog: st.catalog, onChange: changed });
            H().productPicker($("[data-ex]", b), { catalog: st.catalog, selected: r.exclude_ids, label: "استبعاد من هذا الشريط", onChange: (ids) => { r.exclude_ids = ids; changed(); } });
            card.querySelector("[data-up]").onclick = () => { [st.doc.rails[i - 1], st.doc.rails[i]] = [st.doc.rails[i], st.doc.rails[i - 1]]; changed(); drawRails(); };
            card.querySelector("[data-down]").onclick = () => { [st.doc.rails[i + 1], st.doc.rails[i]] = [st.doc.rails[i], st.doc.rails[i + 1]]; changed(); drawRails(); };
        });
    }

    /* ---------------- التخصيص ---------------- */
    function drawPersonal() {
        const p = $("#panel-personal");
        p.innerHTML = `<div class="hc-split"><section class="cc-card"><header><h2>إعدادات التخصيص</h2></header><div data-f></div></section>
            <section class="cc-card"><header><h2>كيف يعمل</h2></header><ul class="hc-def">
                <li><b>الإشارات:</b> مشاهدة منتج = 1، إضافة للسلة أو المفضلة = إشارة قوية، الشراء = أقوى. تُقرأ من جهاز العميل فقط (نفس مخزن الاهتمامات الحالي) ولا تُرسل بيانات شخصية.</li>
                <li><b>متى يبدأ:</b> بعد بلوغ الحد الأدنى من الإشارات؛ قبل ذلك يرى العميل المحتوى الإداري فقط.</li>
                <li><b>التلاشي:</b> وزن الإشارة ينخفض للنصف كل "نصف عمر" يوماً، وتُهمل بعد العمر الأقصى.</li>
                <li><b>احترام العميل:</b> التصنيفات التي اختار العميل "أقل منها" لا تُقترح، وإعادة ضبط الاهتمامات من المتجر تمسح التخصيص.</li>
                <li><b>التنوع:</b> لا يزيد تصنيف واحد عن النسبة المحددة من المنتجات الشخصية.</li>
                <li><b>الثبات:</b> نفس العميل يرى نفس الترتيب خلال الجلسة حتى لا تتغير البطاقات أثناء التصفح.</li></ul></section></div>`;
        H().form($("[data-f]", p), st.doc.settings, [
            { key: "personalization_enabled", label: "تفعيل التخصيص", type: "checkbox", help: "إيقافه يجعل كل الأشرطة إدارية لكل العملاء." },
            { key: "min_signals", label: "الحد الأدنى من الإشارات", type: "number", min: 1, max: 20 },
            { key: "strong_signal_counts_as", label: "وزن الإشارة القوية", type: "number", min: 1, max: 10 },
            { key: "recency_half_life_days", label: "نصف عمر الإشارة (أيام)", type: "number", min: 1, max: 90 },
            { key: "max_signal_age_days", label: "العمر الأقصى للإشارة (أيام)", type: "number", min: 7, max: 180 },
            { key: "max_personal_per_rail", label: "أقصى منتجات شخصية في الشريط", type: "number", min: 0, max: 16 },
            { key: "max_category_share", label: "أقصى حصة لتصنيف واحد", type: "range", min: 20, max: 100, step: 10, suffix: "%" },
            { key: "no_data_behavior", label: "عند عدم توفر بيانات", type: "select", options: [["admin", "المحتوى الإداري للشريط"], ["featured", "المنتجات المميزة"]] },
            { key: "dedupe_across_rails", label: "منع التكرار بين الأشرطة", type: "checkbox" },
            { key: "exclude_from_recommendations", label: "استبعادها من \"مقترحات لك\"", type: "checkbox" },
            { key: "stable_session", label: "ثبات الترتيب خلال الجلسة", type: "checkbox" },
            { key: "recovery_enabled", label: "تذكير بمنتج من المفضلة (مرة كل 7 أيام)", type: "checkbox" },
            { key: "attribution_window_days", label: "نافذة نسب الشراء (أيام)", type: "number", min: 1, max: 30, help: "يُنسب الطلب لآخر نقرة على الشريط خلال هذه المدة." }
        ], changed);
    }

    /* ---------------- المعاينة ---------------- */
    function drawPreview() {
        const p = $("#panel-preview");
        if (p.dataset.ready) { st.preview.refresh(); return; }
        p.dataset.ready = "1";
        p.innerHTML = `<p class="cc-hint">اختر نوع العميل لترى ما يظهر له ولماذا. أسفل المعاينة: مصدر كل منتج (حملة / إداري / شخصي / مكمل).</p><div data-pv></div>`;
        st.preview = H().preview($("[data-pv]", p), { getDocs: () => ({ homepage: st.homepage, campaigns: st.doc }), categories: st.catalog.categories });
    }

    /* ---------------- التقويم ---------------- */
    let calMonth = null;
    function drawCalendar() {
        const p = $("#panel-calendar");
        const now = new Date();
        calMonth = calMonth || new Date(now.getFullYear(), now.getMonth(), 1);
        const first = new Date(calMonth), y = first.getFullYear(), m = first.getMonth();
        const start = new Date(y, m, 1 - ((first.getDay() + 1) % 7)); // الأسبوع يبدأ السبت
        const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
        const items = st.doc.campaigns.filter((c) => c.status !== "draft");
        const label = new Intl.DateTimeFormat("ar-SA", { month: "long", year: "numeric" }).format(first);
        p.innerHTML = `<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><button type="button" class="cc-btn" data-prev aria-label="الشهر السابق">→</button><h2 style="margin:0;font-size:16px">${esc(label)}</h2><button type="button" class="cc-btn" data-next aria-label="الشهر التالي">←</button><span class="cc-hint">الحملات المفعّلة والمتوقفة (المسودات لا تظهر)</span></div>
            <div class="hc-calendar" role="grid" aria-label="تقويم الحملات">${["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"].map((d) => `<div class="hc-dow" role="columnheader">${d}</div>`).join("")}
            ${days.map((d) => { const ds = d.getTime(), de = ds + DAY; const on = items.filter((c) => (!c.starts_at || Date.parse(c.starts_at) < de) && (!c.ends_at || Date.parse(c.ends_at) > ds)); return `<div class="hc-day${d.getMonth() !== m ? " is-other" : ""}${d.toDateString() === now.toDateString() ? " is-today" : ""}" role="gridcell"><b>${d.getDate()}</b>${on.slice(0, 3).map((c) => `<span class="hc-cal-bar" data-tone="${c.status === "paused" ? "paused" : "live"}" title="${esc(c.name)}">${esc(c.name)}</span>`).join("")}${on.length > 3 ? `<small>+${on.length - 3}</small>` : ""}</div>`; }).join("")}</div>`;
        $("[data-prev]", p).onclick = () => { calMonth = new Date(y, m - 1, 1); drawCalendar(); };
        $("[data-next]", p).onclick = () => { calMonth = new Date(y, m + 1, 1); drawCalendar(); };
    }

    /* ---------------- الأداء ---------------- */
    async function drawPerformance() {
        const p = $("#panel-performance");
        p.innerHTML = `<div data-range></div><div data-out>${UI().skeleton(5)}</div>`;
        const load = async (r) => {
            const out = $("[data-out]", p);
            out.innerHTML = UI().skeleton(5);
            const rep = await CMS().report(r.start, r.end, st.doc.settings.attribution_window_days);
            st.report = rep.available ? rep.data : null;
            if (!rep.available) { out.innerHTML = UI().state("unavailable", "تقارير الحملات غير متاحة بعد", rep.reason + ". تُجمع المشاهدات والنقرات الآن عبر نظام التحليلات الحالي، وتظهر الأرقام هنا بعد تطبيق supabase/migrations-proposed/009_home_campaign_reporting.sql."); return; }
            const d = rep.data;
            const nameOf = (k) => (k.zone || "").startsWith("sec:") ? `قسم ${k.zone.slice(4, 12)}` : RAIL_NAMES[k.zone] || k.zone;
            const camp = (id) => (st.doc.campaigns.find((c) => c.id === id) || {}).name || (id ? "حملة محذوفة" : "—");
            const rows = (d.by_key || []).map((k) => ({ ...k, where: nameOf(k), camp: camp(k.campaign_id), src: SRC_LABELS[k.source] || k.source, ctr: k.impressions ? (k.clicks / k.impressions) * 100 : null, conv: k.clicks ? (k.purchases / k.clicks) * 100 : null }));
            const sum = (f, filter) => rows.filter(filter || (() => true)).reduce((a, r) => a + Number(r[f] || 0), 0);
            const isPersonal = (r) => ["personal", "complement", "recovery"].includes(r.source);
            out.innerHTML = `
                <div class="cc-grid cc-grid-4">
                    
                    <article class="cc-card cc-kpi"><span class="cc-kpi-label">مشاهدات فعلية للبطاقات</span><strong class="cc-kpi-value">${UI().fmtNum(sum("impressions"))}</strong><span class="cc-kpi-foot">${UI().sourceBadge("real", "50% من البطاقة ظاهر لثانية متصلة")}</span></article>
                    <article class="cc-card cc-kpi"><span class="cc-kpi-label">نقرات</span><strong class="cc-kpi-value">${UI().fmtNum(sum("clicks"))}</strong><span class="cc-kpi-foot">${UI().sourceBadge("real")}</span></article>
                    <article class="cc-card cc-kpi"><span class="cc-kpi-label">طلبات منسوبة (آخر نقرة)</span><strong class="cc-kpi-value">${UI().fmtNum(d.orders_attributed)} / ${UI().fmtNum(d.orders_total)}</strong><span class="cc-kpi-foot">${UI().sourceBadge("computed", `نافذة ${st.doc.settings.attribution_window_days} أيام`)}</span></article>
                    <article class="cc-card cc-kpi"><span class="cc-kpi-label">إيراد منسوب</span><strong class="cc-kpi-value">${UI().fmtMoney(d.revenue_attributed)}</strong><span class="cc-kpi-foot">${UI().sourceBadge("computed")}</span></article>
                </div>
                <div class="hc-grid-2 cc-section">
                    <section class="cc-card"><header><h2>شخصي مقابل إداري</h2></header><ul class="hc-def">
                        <li><b>الشخصي:</b> ${UI().fmtNum(sum("impressions", isPersonal))} مشاهدة · ${UI().fmtNum(sum("clicks", isPersonal))} نقرة · ${UI().fmtNum(sum("purchases", isPersonal))} طلب</li>
                        <li><b>الإداري والحملات:</b> ${UI().fmtNum(sum("impressions", (r) => !isPersonal(r)))} مشاهدة · ${UI().fmtNum(sum("clicks", (r) => !isPersonal(r)))} نقرة · ${UI().fmtNum(sum("purchases", (r) => !isPersonal(r)))} طلب</li></ul></section>
                    <section class="cc-card"><header><h2>التعريفات</h2></header><ul class="hc-def">
                        <li><b>مشاهدة:</b> ظهور 50% من البطاقة لثانية متصلة، مرة واحدة لكل بطاقة في الصفحة.</li>
                        <li><b>شراء منسوب:</b> طلب مكتمل لنفس المنتج من نفس الزائر بعد نقرة خلال نافذة النسب؛ يُنسب لآخر نقرة. "أول نقرة" و"ساهمت" للمقارنة.</li>
                        <li><b>البنر والأقسام وأزرار عرض المزيد:</b> ${d.held_events && d.held_events.length ? `${d.held_events.map((h) => `${esc(h.event_name)}: ${UI().fmtNum(h.n)}`).join(" · ")}` : "تُرسل بعد اعتماد تعديل دالة التحليلات (انظر قائمة الموافقات)."}</li></ul></section>
                </div>
                <section class="cc-card cc-section"><header><h2>حسب الموضع والحملة والمصدر</h2></header><div data-t1></div></section>
                <section class="cc-card cc-section"><header><h2>أداء المنتجات في الصفحة الرئيسية</h2></header><div data-t2></div></section>`;
            UI().table($("[data-t1]", out), { id: "rep1", caption: "الأداء", rows, defaultSort: "impressions", exportName: `ibr20-home-performance-${r.start}-${r.end}.csv`, searchKeys: ["where", "camp", "src"],
                columns: [{ key: "where", label: "الموضع" }, { key: "camp", label: "الحملة" }, { key: "src", label: "المصدر" }, { key: "impressions", label: "مشاهدات", num: true }, { key: "clicks", label: "نقرات", num: true }, { key: "ctr", label: "نسبة النقر", num: true, render: (x) => UI().fmtPct(x.ctr) }, { key: "add_to_cart", label: "للسلة", num: true }, { key: "wishlist_adds", label: "للمفضلة", num: true }, { key: "purchases", label: "طلبات", num: true }, { key: "conv", label: "تحويل", num: true, render: (x) => UI().fmtPct(x.conv) }, { key: "revenue", label: "إيراد", num: true, render: (x) => UI().fmtMoney(x.revenue) }, { key: "purchases_first_click", label: "أول نقرة", num: true }, { key: "orders_contributed", label: "ساهمت", num: true }] });
            const byId = new Map(st.catalog.products.map((x) => [String(x.id), x]));
            UI().table($("[data-t2]", out), { id: "rep2", caption: "المنتجات", rows: (d.by_product || []).map((x) => ({ ...x, name: (byId.get(String(x.product_id)) || {}).name || x.product_id, ctr: x.impressions ? (x.clicks / x.impressions) * 100 : null })), defaultSort: "impressions", exportName: `ibr20-home-products-${r.start}-${r.end}.csv`, searchKeys: ["name"],
                columns: [{ key: "name", label: "المنتج" }, { key: "impressions", label: "مشاهدات", num: true }, { key: "clicks", label: "نقرات", num: true }, { key: "ctr", label: "نسبة النقر", num: true, render: (x) => UI().fmtPct(x.ctr) }, { key: "add_to_cart", label: "للسلة", num: true }] });
        };
        UI().rangeBar($("[data-range]", p), load);
        load(UI().readRange());
    }

    /* ---------------- المساعد (اقتراحات فقط) ---------------- */
    function suggestions() {
        const now = Date.now(), out = [];
        const prods = st.catalog.products;
        const avail = (id) => { const x = prods.find((p) => String(p.id) === String(id)); return x && H().availability(x)[0] === "ok"; };
        const live = st.doc.campaigns.filter((c) => campStatus(c, now) === "live");
        live.forEach((c) => { if (c.source.type === "manual" && c.source.product_ids.length && !c.source.product_ids.some(avail) && !c.pinned_ids.some(avail)) out.push(["critical", `حملة "${c.name}" نشطة لكن كل منتجاتها غير متاحة — سيُعرض بديل تلقائي.`, "campaigns"]); });
        live.forEach((c) => { if (!c.rails.length) out.push(["warning", `حملة "${c.name}" نشطة دون اختيار شريط.`, "campaigns"]); });
        live.filter((c) => c.ends_at && Date.parse(c.ends_at) - now < 3 * DAY).forEach((c) => out.push(["warning", `حملة "${c.name}" تنتهي خلال أقل من 3 أيام — جهّز البديل.`, "calendar"]));
        if (live.some((c) => c.type === "discount" || c.source.type === "discount") && !prods.some((p) => p.discount_enabled && (!p.discount_ends_at || Date.parse(p.discount_ends_at) > now) && (!p.discount_starts_at || Date.parse(p.discount_starts_at) <= now))) out.push(["critical", "حملة عروض نشطة ولا توجد خصومات سارية في المنتجات الآن.", "campaigns"]);
        S().validate("campaigns", st.doc, prods, now).warnings.forEach((w) => out.push(["warning", w, "campaigns"]));
        st.doc.rails.forEach((r) => { if (r.source.type === "manual" && r.source.product_ids.filter(avail).length < Math.min(r.count, 4)) out.push(["warning", `${railName(r.id)}: منتجاته اليدوية المتاحة قليلة (${r.source.product_ids.filter(avail).length}) — سيُكمل تلقائياً.`, "rails"]); });
        if (!live.length) out.push(["info", "لا توجد حملة نشطة. يمكن تجربة قالب \"وصل حديثاً\" أو \"اختيارات IBR20\".", "campaigns"]);
        const scheduled = st.doc.campaigns.filter((c) => campStatus(c, now) === "scheduled");
        if (!scheduled.length && st.doc.campaigns.length) out.push(["info", "لا توجد حملات مجدولة قادمة؛ التخطيط المسبق يمنع فراغ الأشرطة.", "calendar"]);
        if (st.doc.settings.personalization_enabled && st.doc.settings.min_signals < 2) out.push(["info", "الحد الأدنى للإشارات = 1 قد يخصص الصفحة بعد مشاهدة واحدة عابرة.", "personal"]);
        if (st.report) (st.report.by_key || []).forEach((k) => { if (k.impressions >= 300 && k.clicks / k.impressions < 0.005) out.push(["info", `${RAIL_NAMES[k.zone] || k.zone} (${SRC_LABELS[k.source] || k.source}): نسبة نقر منخفضة (${((k.clicks / k.impressions) * 100).toFixed(2)}%) — جرّب عنواناً أو منتجات مختلفة.`, "rails"]); });
        return out;
    }
    const tipHTML = ([lv, m, tab]) => `<li class="cc-alert" data-level="${lv}"><span class="cc-alert-dot" aria-hidden="true"></span><div><strong>${esc(m)}</strong></div><a href="#${tab}" data-go="${tab}">فتح</a></li>`;
    function drawAssistant() {
        const p = $("#panel-assistant");
        const list = suggestions();
        p.innerHTML = `<div class="cc-banner" data-tone="info">المساعد يعتمد على قواعد شفافة، ويقترح فقط؛ لا يغيّر أي حملة أو شريط تلقائياً. ${st.report ? "" : "افتح تبويب الأداء لإضافة اقتراحات مبنية على الأرقام."}</div>${list.length ? `<ul class="cc-alerts">${list.map(tipHTML).join("")}</ul>` : UI().state("empty", "لا اقتراحات حالياً")}`;
        p.querySelectorAll("[data-go]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); show(a.dataset.go); }));
    }

    /* ---------------- السجل ---------------- */
    async function drawHistory() {
        const p = $("#panel-history");
        p.innerHTML = `<section class="cc-card"><header><h2>إصدارات الحملات والأشرطة</h2><p>الاسترجاع ينشئ إصداراً منشوراً جديداً — لا يُحذف شيء</p></header><div data-v>${UI().skeleton(4)}</div></section><section class="cc-card cc-section"><header><h2>سجل التغييرات</h2></header><div data-a>${UI().skeleton(3)}</div></section>`;
        try {
            const v = await CMS().versions("campaigns");
            const local = CMS().mode() === "local";
            $("[data-v]", p).innerHTML = v.length ? `<div class="cc-table-wrap"><table class="cc-table"><thead><tr><th>الإصدار</th><th>الحالة</th><th>التاريخ</th><th>بواسطة</th><th></th></tr></thead><tbody>${v.map((x, i) => `<tr><td>${esc(local ? `نسخة ${v.length - i}` : `#${x.id}`)}</td><td>${H().pill(x.status, { draft: "مسودة", published: "منشور الآن", archived: "سابق", local: "محلية" }[x.status])}</td><td>${esc(H().fmtDateTime(x.at))}</td><td>${esc(x.by)}</td><td>${x.status === "archived" || x.status === "local" ? `<button type="button" class="cc-btn hc-mini" data-rb="${i}">${local ? "استرجاع للمسودة" : "استرجاع ونشر"}</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : UI().state("empty", "لا إصدارات بعد");
            $("[data-v]", p).onclick = async (e) => {
                const b = e.target.closest("[data-rb]"); if (!b) return;
                const x = v[Number(b.dataset.rb)];
                if (!confirm(local ? "استرجاع هذه النسخة إلى المسودة؟" : `استرجاع الإصدار #${x.id} ونشره الآن؟`)) return;
                try { await CMS().rollback("campaigns", x.id, x.content); await st.bar.reload(true); UI().toast("تم الاسترجاع"); drawHistory(); } catch (er) { UI().toast(er.message); }
            };
            const a = await CMS().audit(40);
            const ACT = { save_draft: "حفظ مسودة", publish: "نشر", rollback: "استرجاع", discard_draft: "تجاهل التعديلات" };
            const mine = a.filter((x) => !x.doc_key || x.doc_key === "campaigns");
            $("[data-a]", p).innerHTML = mine.length ? `<ul class="hc-def">${mine.map((x) => `<li><b>${esc(ACT[x.action] || x.action)}</b> · ${esc(H().fmtDateTime(x.at))} · ${esc(x.actor_email || "—")}</li>`).join("")}</ul>` : UI().state("empty", "لا سجل بعد");
        } catch (e) { $("[data-v]", p).innerHTML = UI().state("error", "تعذر قراءة الإصدارات", e.message); }
    }

    window.IBRAdminUI.whenReady(async () => {
        UI().shell({ active: "campaigns" });
        tabs();
        try { st.catalog = await CMS().catalog(); } catch (e) { UI().toast("تعذر تحميل المنتجات: " + e.message); }
        st.bar = H().publishBar($("[data-hc-bar]"), {
            kind: "campaigns", getDoc: () => st.doc, catalog: () => st.catalog,
            onState: (s) => { if (!st.doc) st.doc = s.draft; },
            onReset: (d) => { st.doc = d; show(st.tab); st.preview && st.preview.refresh(); },
            onPublished: () => { st.preview && st.preview.refresh(); }
        });
        await st.bar.reload();
        try { st.homepage = (await CMS().load("homepage")).draft; } catch (e) { st.homepage = S().defaultHomepage(); }
        H().setLibraryDocs(() => ({ "الحملات": st.doc }));
        const initial = (location.hash || "").slice(1);
        show(TABS.some(([k]) => k === initial) ? initial : "summary");
        window.__IBRCampaignsAdmin = { state: st, show, suggestions };
    });
})();
