/* =========================================================
   IBR20 ADMIN — "إدارة الصفحة الرئيسية" (admin-homepage.html)
   Version: 1.0.0

   مدير محتوى الصفحة الرئيسية (وثيقة homepage):
     المعاينة والسلامة | البنرات | الأقسام والترتيب | المنتجات المعروضة |
     مكتبة الصور | النصوص والروابط | المواعيد | السجل والإصدارات
   الأشرطة الذكية الثلاثة: مكانها يُحدد هنا (قسم "rails")، ومحتواها
   وقواعدها من صفحة "إدارة الحملات والواجهة الذكية" — لا تعارض.
   كل تعديل يبقى مسودة حتى "نشر". المعاينة تستخدم المسودة فقط.
   ========================================================= */
(function () {
    "use strict";
    const $ = (s, r = document) => r.querySelector(s);
    const S = () => window.IBRHomeSchema, CMS = () => window.IBRHomeCMS, H = () => window.IBRHomeAdminUI, UI = () => window.IBRAdminUI;
    const esc = (v) => H().esc(v);

    const STORE_PAGES = ["index.html", "products.html", "product.html", "cart.html", "wishlist.html", "compare.html", "contact.html", "track-order.html", "track-inquiry.html", "account.html", "login.html", "IBR20_about.html", "ibr-ai.html", "discover.html", "guides.html", "help-center.html", "review.html", "order.html"];
    const POSITIONS = [["center 52%", "الوسط (افتراضي)"], ["center", "المنتصف تماماً"], ["center 30%", "أعلى قليلاً"], ["top", "الأعلى"], ["center 70%", "أسفل قليلاً"], ["bottom", "الأسفل"], ["right", "اليمين"], ["left", "اليسار"]];

    const st = { doc: null, campaigns: null, catalog: { products: [], categories: [] }, published: null, bar: null, preview: null, tab: "overview" };

    // لا نعيد تطبيع الوثيقة هنا: النماذج المفتوحة تحمل مراجع للكائنات نفسها.
    // التطبيع يحدث عند الحفظ والنشر (الخدمة) وعند العرض (المتجر).
    function changed() { st.bar && st.bar.markDirty(); st.preview && st.preview.refresh(); }
        const newId = (p) => `${p}-${S().uuid().slice(0, 8)}`;
    const sectionLabel = (s) => (s.type === "products" ? (s.settings.title || "قسم منتجات") : s.type === "promo" ? (s.settings.title || "قسم ترويجي") : S().SECTION_TYPES[s.type].label);

    /* ---------------- التبويبات ---------------- */
    const TABS = [["overview", "المعاينة والسلامة"], ["banners", "البنر الرئيسي"], ["sections", "الأقسام والترتيب"], ["products", "المنتجات المعروضة"], ["media", "مكتبة الصور"], ["texts", "النصوص والروابط"], ["schedule", "مواعيد الظهور"], ["history", "السجل والإصدارات"]];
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
        ({ overview: drawOverview, banners: drawBanners, sections: drawSections, products: drawProducts, media: drawMedia, texts: drawTexts, schedule: drawSchedule, history: drawHistory })[tab]();
    }

    /* ---------------- المعاينة والسلامة ---------------- */
    function drawOverview() {
        const p = $("#panel-overview");
        if (!p.dataset.ready) {
            p.dataset.ready = "1";
            p.innerHTML = `<div class="hc-split"><section class="cc-card"><header><h2>سلامة الصفحة الرئيسية</h2><button type="button" class="cc-btn" data-health>فحص الآن</button></header><div data-health-out></div></section><section class="cc-card"><header><h2>معاينة المسودة</h2></header><div data-preview></div></section></div>`;
            st.preview = H().preview($("[data-preview]", p), { getDocs: () => ({ homepage: st.doc, campaigns: st.campaigns }), categories: st.catalog.categories });
            p.querySelector("[data-health]").addEventListener("click", runHealth);
            setTimeout(runHealth, 2500);
        } else st.preview && st.preview.refresh();
    }
    async function runHealth() {
        const out = $("[data-health-out]");
        out.innerHTML = UI().skeleton(4);
        const v = S().validate("homepage", st.doc, st.catalog.products);
        const rows = [];
        v.errors.forEach((x) => rows.push(["critical", x]));
        v.warnings.forEach((x) => rows.push(["warning", x]));
        // روابط داخلية لصفحات غير موجودة
        const links = [];
        st.doc.banners.forEach((b, i) => b.cta.url && links.push([`البنر ${i + 1}`, b.cta.url]));
        st.doc.sections.forEach((s) => { Object.entries(s.texts || {}).forEach(([k, val]) => k.endsWith("_url") && links.push([sectionLabel(s), val])); if (s.settings && s.settings.cta && s.settings.cta.url) links.push([sectionLabel(s), s.settings.cta.url]); });
        links.forEach(([where, url]) => { if (!/^https:/.test(url) && !url.startsWith("#") && !STORE_PAGES.includes(url.split(/[?#]/)[0])) rows.push(["warning", `${where}: الرابط "${url}" لا يطابق صفحة معروفة في المتجر`]); });
        // صور معطلة
        const imgs = CMS().usages(st.doc);
        const checks = await Promise.all(imgs.map((u) => CMS().imageDimensions(u.url).then((d) => ({ ...u, ok: d.ok, d }))));
        checks.filter((c) => !c.ok).forEach((c) => rows.push(["critical", `صورة لا تُحمَّل: ${c.where}`]));
        checks.filter((c) => c.ok && /البنر/.test(c.where) && c.d.width < 1200 && /كمبيوتر/.test(c.where)).forEach((c) => rows.push(["warning", `${c.where}: عرض الصورة ${c.d.width}px — يُفضَّل 1600px أو أكثر`]));
        // أقسام منتجات قد تظهر فارغة
        st.doc.sections.filter((s) => s.type === "products" && s.enabled).forEach((s) => {
            const ids = s.settings.source.type === "manual" ? s.settings.source.product_ids : null;
            if (ids && !ids.some((id) => H().availability(st.catalog.products.find((p) => String(p.id) === id))[0] === "ok")) rows.push(["critical", `قسم "${sectionLabel(s)}": لا يوجد منتج متاح فيه (سيُخفى تلقائياً)`]);
        });
        // من المعاينة الحية
        const live = st.preview && st.preview.inspect();
        if (live && live.health) live.health.filter((h) => h.code !== "content_fetch").forEach((h) => rows.push([h.level === "error" ? "critical" : "warning", `المعاينة: ${h.message}`]));
        if (live && live.build) live.build.rails.filter((r) => !r.items.length).forEach((r) => rows.push(["warning", `الشريط "${r.title}" فارغ في المعاينة`]));
        out.innerHTML = rows.length ? `<ul class="cc-alerts">${rows.map(([lv, m]) => `<li class="cc-alert" data-level="${lv}"><span class="cc-alert-dot" aria-hidden="true"></span><div><strong>${esc(m)}</strong></div><span></span></li>`).join("")}</ul>` : UI().state("empty", "لا مشكلات مكتشفة", "البنرات والأقسام والروابط والصور سليمة");
        out.insertAdjacentHTML("beforeend", `<p class="cc-hint" style="margin-top:8px">عند تعطل خدمة المحتوى يعرض المتجر آخر نسخة منشورة مخزنة ثم الشكل الافتراضي — لا تظهر صفحة فارغة.</p>`);
    }

    /* ---------------- البنرات ---------------- */
    async function drawBanners() {
        const p = $("#panel-banners");
        const legacy = await CMS().legacyBanners();
        p.innerHTML = `
            <div class="cc-banner" data-tone="info">البنرات هنا تظهر في البنر الرئيسي بعنوانها ووصفها وزرها. إن لم يوجد بنر ساري، يعرض المتجر البنر الحالي (صور banner_images من <a href="admin-store.html">إدارة المتجر</a>) دون أي فراغ.</div>
            <div style="display:flex;gap:8px;margin-bottom:12px"><button type="button" class="cc-btn is-primary" data-add-banner>+ إضافة بنر</button></div>
            <div class="cc-grid cc-grid-2" data-list></div>
            <section class="cc-card cc-section"><header><h2>البنر الحالي الاحتياطي (banner_images)</h2><p>${legacy ? `${legacy.filter((b) => b.is_active).length} صورة نشطة` : "تعذر القراءة"}</p></header>
            <div class="hc-media-grid">${(legacy || []).slice(0, 8).map((b) => `<div class="hc-media-card"><img src="${esc(b.image_url)}" alt="${esc(b.alt_text || "")}" loading="lazy"><small>${b.is_active ? "نشطة" : "متوقفة"}</small></div>`).join("")}</div></section>`;
        const list = $("[data-list]", p);
        const now = Date.now();
        list.innerHTML = st.doc.banners.length ? st.doc.banners.map((b, i) => {
            const status = S().statusOf({ ...b, status: b.active ? "active" : "paused" }, now);
            return `<article class="hc-item-card" data-i="${i}">
                ${b.image.desktop || b.image.mobile ? `<img class="hc-banner-thumb" src="${esc(b.image.desktop || b.image.mobile)}" alt="" style="object-position:${esc(b.image.position)}">` : `<div class="hc-banner-thumb"></div>`}
                <div class="hc-item-head"><h3>${esc(b.title || "بنر بلا عنوان")}</h3>${H().pill(status)}</div>
                <p class="cc-hint">${esc(b.subtitle || "")}${b.cta.visible && b.cta.text ? ` · زر: ${esc(b.cta.text)} → ${esc(b.cta.url)}` : ""}</p>
                <p class="cc-hint">${b.starts_at || b.ends_at ? `من ${esc(H().fmtDateTime(b.starts_at))} إلى ${esc(H().fmtDateTime(b.ends_at))}` : "بلا جدولة"}${b.image.mobile ? " · صورة جوال مخصصة" : ""}</p>
                <div class="hc-order-actions">
                    <button type="button" class="cc-btn" data-edit>تعديل</button>
                    <button type="button" class="cc-btn" data-toggle>${b.active ? "إيقاف" : "تفعيل"}</button>
                    <button type="button" class="cc-btn" data-up ${i ? "" : "disabled"} aria-label="تقديم">▲</button>
                    <button type="button" class="cc-btn" data-down ${i < st.doc.banners.length - 1 ? "" : "disabled"} aria-label="تأخير">▼</button>
                    <button type="button" class="cc-btn" data-dup>نسخ</button>
                    <button type="button" class="cc-btn" data-del>حذف</button>
                </div></article>`;
        }).join("") : UI().state("empty", "لا توجد بنرات مُدارة", "يظهر البنر الحالي إلى أن تضيف بنراً وتنشره");
        p.querySelector("[data-add-banner]").onclick = () => { if (st.doc.banners.length >= S().LIMITS.banners) return UI().toast("الحد 8 بنرات"); st.doc.banners.push({ id: newId("bn"), active: true, title: "", subtitle: "", cta: { text: "اكتشف تصاميمنا", url: "products.html", visible: true }, image: { desktop: "", mobile: "", alt: "", position: "center 52%" }, sort: st.doc.banners.length }); changed(); editBanner(st.doc.banners.length - 1); };
        list.onclick = (e) => {
            const card = e.target.closest("[data-i]"); if (!card) return;
            const i = Number(card.dataset.i), arr = st.doc.banners;
            if (e.target.closest("[data-edit]")) return editBanner(i);
            if (e.target.closest("[data-toggle]")) arr[i].active = !arr[i].active;
            else if (e.target.closest("[data-up]")) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
            else if (e.target.closest("[data-down]")) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
            else if (e.target.closest("[data-dup]")) arr.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(arr[i])), id: newId("bn"), title: arr[i].title + " (نسخة)", active: false });
            else if (e.target.closest("[data-del]")) { if (!confirm("حذف هذا البنر من المسودة؟ (لا يتأثر المنشور حتى تنشر)")) return; arr.splice(i, 1); }
            else return;
            arr.forEach((b, k) => (b.sort = k));
            changed(); drawBanners();
        };
    }
    function editBanner(i) {
        const b = st.doc.banners[i];
        const box = document.createElement("div");
        H().form(box, b, [
            { type: "heading", label: "الصور" },
            { key: "image.desktop", label: "صورة الكمبيوتر", type: "image", recommended: "1920 × 720 أو أكبر", help: "تُعرض بعرض الشاشة. اختر موضع الصورة أدناه حتى لا يُقص العنصر المهم." },
            { key: "image.mobile", label: "صورة الجوال (اختياري)", type: "image", recommended: "1080 × 1350", help: "إن تُركت فارغة تُستخدم صورة الكمبيوتر." },
            { key: "image.position", label: "موضع الصورة", type: "select", options: POSITIONS, help: "الجزء الذي يبقى ظاهراً عند تغيّر نسبة الشاشة." },
            { key: "image.alt", label: "وصف الصورة (لقارئ الشاشة)", type: "text", max_length: 140 },
            { type: "heading", label: "النصوص والزر" },
            { key: "title", label: "العنوان الرئيسي", type: "text", max_length: 90, help: "إن تُرك فارغاً تظهر عبارات البنر الحالية." },
            { key: "subtitle", label: "العنوان الفرعي / الوصف", type: "textarea", max_length: 180 },
            { key: "cta.visible", label: "إظهار الزر", type: "checkbox" },
            { key: "cta.text", label: "نص الزر", type: "text", max_length: 32, show: (o) => o.cta.visible },
            { key: "cta.url", label: "رابط الزر", type: "url", placeholder: "products.html?category=desks", show: (o) => o.cta.visible, help: "صفحة من المتجر (مثل products.html) أو رابط https." },
            { type: "heading", label: "الظهور" },
            { key: "active", label: "مفعّل", type: "checkbox" },
            { key: "starts_at", label: "يبدأ الظهور", type: "datetime", help: "فارغ = فوراً عند النشر" },
            { key: "ends_at", label: "ينتهي الظهور", type: "datetime", help: "فارغ = بلا نهاية. عند الانتهاء يعود البنر التالي أو البنر الحالي تلقائياً." }
        ], () => { changed(); });
        H().modal(`تعديل البنر ${i + 1}`, box);
        const obs = new MutationObserver(() => { if (!document.body.contains(box)) { obs.disconnect(); if (st.tab === "banners") drawBanners(); } });
        obs.observe(document.body, { childList: true });
    }

    /* ---------------- الأقسام والترتيب ---------------- */
    function drawSections() {
        const p = $("#panel-sections");
        const now = Date.now();
        p.innerHTML = `
            <p class="cc-hint">اسحب الأقسام أو استخدم الأسهم لترتيبها كما تظهر للعميل. البنر الرئيسي ثابت في الأعلى. الأقسام الأساسية لا تُحذف بل تُخفى، والأقسام المضافة يمكن حذفها.</p>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin:10px 0"><button type="button" class="cc-btn is-primary" data-add="products">+ قسم منتجات</button><button type="button" class="cc-btn is-primary" data-add="promo">+ قسم ترويجي (صورة ونص)</button></div>
            <ol class="hc-order" data-order aria-label="ترتيب أقسام الصفحة الرئيسية">
                <li class="hc-order-item hc-order-hero"><span class="hc-order-handle" aria-hidden="true">★</span><span class="hc-order-title">البنر الرئيسي<span class="hc-order-meta">ثابت في الأعلى · يُدار من تبويب "البنر الرئيسي"</span></span><span></span></li>
                ${st.doc.sections.map((s, i) => {
                    const status = S().statusOf({ ...s, status: s.enabled ? "active" : "paused" }, now);
                    const builtin = S().SECTION_TYPES[s.type].builtin;
                    return `<li class="hc-order-item${s.enabled ? "" : " is-off"}" draggable="true" data-i="${i}">
                        <span class="hc-order-handle" aria-hidden="true">⋮⋮</span>
                        <span class="hc-order-title">${esc(sectionLabel(s))} ${H().pill(status)}<span class="hc-order-meta">${s.type === "rails" ? "المحتوى والقواعد من <a href=\"admin-campaigns.html\">إدارة الحملات</a>" : builtin ? "قسم أساسي" : S().SECTION_TYPES[s.type].label}${s.starts_at || s.ends_at ? ` · ${esc(H().fmtDateTime(s.starts_at))} ← ${esc(H().fmtDateTime(s.ends_at))}` : ""}</span></span>
                        <span class="hc-order-actions">
                            <button type="button" class="cc-btn hc-mini" data-up ${i ? "" : "disabled"} aria-label="تحريك ${esc(sectionLabel(s))} لأعلى">▲</button>
                            <button type="button" class="cc-btn hc-mini" data-down ${i < st.doc.sections.length - 1 ? "" : "disabled"} aria-label="تحريك ${esc(sectionLabel(s))} لأسفل">▼</button>
                            <button type="button" class="cc-btn hc-mini" data-toggle>${s.enabled ? "إخفاء" : "إظهار"}</button>
                            ${s.type !== "benefits" ? `<button type="button" class="cc-btn hc-mini" data-edit>تعديل</button>` : ""}
                            ${builtin ? "" : `<button type="button" class="cc-btn hc-mini" data-del>حذف</button>`}
                        </span></li>`;
                }).join("")}
            </ol>`;
        const list = $("[data-order]", p);
        p.querySelectorAll("[data-add]").forEach((b) => b.onclick = () => {
            if (st.doc.sections.length >= S().LIMITS.sections) return UI().toast("الحد 20 قسماً");
            const type = b.dataset.add;
            const sec = type === "products"
                ? { id: newId(type), type, enabled: false, settings: { title: "مختارات جديدة", description: "", source: { type: "new", product_ids: [], category_slug: "" }, count: 8, layout: "rail", cta: { text: "عرض الكل", url: "products.html" }, style: "default" } }
                : { id: newId(type), type, enabled: false, settings: { title: "عنوان ترويجي", description: "", cta: { text: "اكتشف المزيد", url: "products.html" }, image: { desktop: "", mobile: "", alt: "", position: "center" }, align: "start" } };
            st.doc.sections.splice(1, 0, sec); changed(); drawSections(); editSection(1);
            UI().toast("أُضيف القسم مخفياً — فعّله بعد إكماله");
        });
        list.addEventListener("click", (e) => {
            const li = e.target.closest("[data-i]"); if (!li) return;
            const i = Number(li.dataset.i), arr = st.doc.sections;
            if (e.target.closest("[data-edit]")) return editSection(i);
            if (e.target.closest("[data-up]")) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
            else if (e.target.closest("[data-down]")) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
            else if (e.target.closest("[data-toggle]")) arr[i].enabled = !arr[i].enabled;
            else if (e.target.closest("[data-del]")) { if (!confirm(`حذف "${sectionLabel(arr[i])}" من المسودة؟`)) return; arr.splice(i, 1); }
            else return;
            changed(); drawSections();
        });
        // سحب وإفلات
        let from = null;
        list.addEventListener("dragstart", (e) => { const li = e.target.closest("[data-i]"); if (!li) return; from = Number(li.dataset.i); li.classList.add("is-dragging"); e.dataTransfer.effectAllowed = "move"; });
        list.addEventListener("dragover", (e) => { if (from !== null) e.preventDefault(); });
        list.addEventListener("drop", (e) => { e.preventDefault(); const li = e.target.closest("[data-i]"); if (!li || from === null) return; const to = Number(li.dataset.i); const [m] = st.doc.sections.splice(from, 1); st.doc.sections.splice(to, 0, m); from = null; changed(); drawSections(); });
        list.addEventListener("dragend", () => { from = null; list.querySelectorAll(".is-dragging").forEach((x) => x.classList.remove("is-dragging")); });
    }
    function editSection(i) {
        const s = st.doc.sections[i];
        const def = S().SECTION_TYPES[s.type];
        const box = document.createElement("div");
        const schedule = [{ type: "heading", label: "الظهور" }, { key: "enabled", label: "ظاهر", type: "checkbox" }, { key: "starts_at", label: "يبدأ", type: "datetime" }, { key: "ends_at", label: "ينتهي", type: "datetime", help: "عند الانتهاء يُخفى القسم وتتقدم الأقسام التالية دون فراغ." }];
        if (s.type === "rails") {
            box.innerHTML = `<p>هذا القسم يحدد <b>مكان</b> الأشرطة الذكية الثلاثة فقط. عناوينها ومنتجاتها وحملاتها ونسب التخصيص تُدار من <a href="admin-campaigns.html">إدارة الحملات والواجهة الذكية</a>.</p><div data-f></div>`;
            H().form($("[data-f]", box), s, schedule, changed);
        } else if (s.type === "products") {
            const top = document.createElement("div"), src = document.createElement("div"), ex = document.createElement("div"), rest = document.createElement("div");
            box.append(top, src, ex, rest);
            H().form(top, s.settings, [{ key: "title", label: "العنوان", type: "text", max_length: 90 }, { key: "description", label: "الوصف", type: "textarea", max_length: 240 }], changed);
            H().sourceEditor(src, s.settings.source, { catalog: st.catalog, onChange: changed });
            H().productPicker(ex, { catalog: st.catalog, selected: s.settings.exclude_ids, label: "استبعاد منتجات من هذا القسم", onChange: (ids) => { s.settings.exclude_ids = ids; changed(); } });
            H().form(rest, s, [{ type: "heading", label: "العرض" }, { key: "settings.count", label: "عدد المنتجات", type: "number", min: 1, max: 24 }, { key: "settings.layout", label: "الشكل", type: "select", options: [["rail", "شريط أفقي"], ["grid", "شبكة"]] }, { key: "settings.style", label: "الخلفية", type: "select", options: [["default", "بدون خلفية"], ["tinted", "خلفية كريمية هادئة"]] }, { key: "settings.cta.text", label: "نص زر عرض المزيد", type: "text", max_length: 32 }, { key: "settings.cta.url", label: "وجهة الزر", type: "url" }].concat(schedule), changed);
        } else if (s.type === "promo") {
            H().form(box, s, [
                { key: "settings.eyebrow", label: "عنوان صغير أعلى", type: "text", max_length: 32 }, { key: "settings.title", label: "العنوان", type: "text", max_length: 90 }, { key: "settings.description", label: "النص", type: "textarea", max_length: 240 },
                { key: "settings.image.desktop", label: "صورة الكمبيوتر", type: "image", recommended: "1200 × 800" }, { key: "settings.image.mobile", label: "صورة الجوال (اختياري)", type: "image", recommended: "900 × 900" },
                { key: "settings.image.position", label: "موضع الصورة", type: "select", options: POSITIONS }, { key: "settings.image.alt", label: "وصف الصورة", type: "text", max_length: 140 },
                { key: "settings.align", label: "مكان الصورة", type: "select", options: [["start", "يمين النص"], ["end", "يسار النص"]] },
                { key: "settings.cta.visible", label: "إظهار الزر", type: "checkbox" }, { key: "settings.cta.text", label: "نص الزر", type: "text", max_length: 32 }, { key: "settings.cta.url", label: "رابط الزر", type: "url" }
            ].concat(schedule), changed);
        } else {
            const fields = (def.texts || []).map((k) => ({ key: `texts.${k}`, label: TEXT_LABELS[k] || k, type: k === "description" ? "textarea" : "text", max_length: k === "description" ? 240 : 90, help: "فارغ = النص الحالي في الصفحة" }))
                .concat((def.links || []).map((k) => ({ key: `texts.${k}`, label: TEXT_LABELS[k] || k, type: "url" })));
            if (def.image) fields.push({ key: "settings.image", label: "صورة القسم (اختياري)", type: "image", help: "فارغ = الصورة الحالية من إدارة المتجر (home_feature_image)" });
            H().form(box, s, fields.concat(schedule), changed);
        }
        H().modal(`تعديل: ${sectionLabel(s)}`, box, { wide: s.type === "products" });
        const obs = new MutationObserver(() => { if (!document.body.contains(box)) { obs.disconnect(); if (st.tab === "sections") drawSections(); } });
        obs.observe(document.body, { childList: true });
    }
    const TEXT_LABELS = { eyebrow: "العنوان الصغير", title: "العنوان", description: "الوصف", cta_text: "نص الزر", cta_url: "رابط الزر" };

    /* ---------------- المنتجات المعروضة ---------------- */
    function drawProducts() {
        const p = $("#panel-products");
        const sections = st.doc.sections.filter((s) => s.type === "products");
        p.innerHTML = `
            <div class="cc-banner" data-tone="info">الأسعار والخصومات والتوفر تُقرأ دائماً من بيانات المنتجات الحالية لحظة العرض؛ لا يُخزَّن أي سعر هنا. منتجات الأشرطة الذكية الثلاثة تُدار من <a href="admin-campaigns.html#rails">إدارة الحملات</a>.</div>
            <section class="cc-card"><header><h2>إخفاء منتجات من الصفحة الرئيسية</h2><p>تبقى في المتجر وصفحاتها، لكنها لا تظهر في أي شريط أو قسم بالصفحة الرئيسية</p></header><div data-hidden></div></section>
            <section class="cc-section"><h2>أقسام المنتجات (${sections.length})</h2>${sections.length ? "" : UI().state("empty", "لا توجد أقسام منتجات", "أضف قسماً من تبويب الأقسام والترتيب")}<div class="cc-grid" data-secs></div></section>`;
        H().productPicker($("[data-hidden]", p), { catalog: st.catalog, selected: st.doc.hidden_product_ids, max: 200, onChange: (ids) => { st.doc.hidden_product_ids = ids; changed(); } });
        const box = $("[data-secs]", p);
        sections.forEach((s) => {
            const card = document.createElement("article");
            card.className = "cc-card";
            card.innerHTML = `<header><h2>${esc(sectionLabel(s))}</h2>${H().pill(S().statusOf({ ...s, status: s.enabled ? "active" : "paused" }))}</header><div data-src></div><div data-meta></div>`;
            box.appendChild(card);
            H().sourceEditor($("[data-src]", card), s.settings.source, { catalog: st.catalog, onChange: changed });
            H().form($("[data-meta]", card), s.settings, [{ key: "count", label: "عدد المنتجات", type: "number", min: 1, max: 24 }], changed);
        });
    }

    /* ---------------- مكتبة الصور ---------------- */
    async function drawMedia() {
        const p = $("#panel-media");
        p.innerHTML = `<div class="hc-split"><section class="cc-card"><header><h2>رفع صورة جديدة</h2></header><div data-up></div><p class="hc-help">JPG أو PNG أو WebP أو AVIF، حتى 5 ميجابايت. تُحفظ في مخزن صور الموقع الحالي (ibr20-site-media/home). يُفضَّل ضغط الصور قبل الرفع للحفاظ على سرعة الصفحة.</p></section><section class="cc-card"><header><h2>الصور</h2><input type="search" class="cc-input" style="max-width:260px" placeholder="بحث" aria-label="بحث في الصور" data-q></header><div class="hc-media-grid" data-grid>${UI().skeleton(4)}</div></section></div>`;
        H().mediaField($("[data-up]", p), { value: "", onChange: () => drawMedia() });
        const lib = await CMS().mediaLibrary({ "المسودة": st.doc, "المنشور": st.published });
        const pubUses = new Set(CMS().usages(st.published).map((u) => u.url));
        const draw = () => {
            const q = $("[data-q]", p).value.trim();
            const items = lib.items.filter((x) => !q || x.url.includes(q) || x.origins.join(" ").includes(q) || x.usedIn.join(" ").includes(q));
            $("[data-grid]", p).innerHTML = items.length ? items.map((x) => `<div class="hc-media-card" data-url="${esc(x.url)}"><img src="${esc(x.url)}" alt="" loading="lazy"><small>${esc(x.origins.join("، "))}</small><small>${x.usedIn.length ? `مستخدمة في: ${esc(x.usedIn.join("، "))}` : "غير مستخدمة"}</small>${x.path ? `<button type="button" class="cc-btn hc-mini" data-del ${pubUses.has(x.url) ? "disabled title=\"مستخدمة في المنشور\"" : ""}>حذف</button>` : ""}</div>`).join("") : UI().state("empty", "لا صور", lib.listed ? "" : "تعذر سرد المجلد؛ تظهر الصور المستخدمة فقط");
        };
        $("[data-q]", p).addEventListener("input", draw);
        $("[data-grid]", p).addEventListener("click", async (e) => {
            const b = e.target.closest("[data-del]"); if (!b) return;
            const item = lib.items.find((x) => x.url === b.closest("[data-url]").dataset.url);
            if (item.usedIn.length && !confirm(`الصورة مستخدمة في المسودة (${item.usedIn.join("، ")}). حذفها سيكسر هذه المواضع. متابعة؟`)) return;
            if (!item.usedIn.length && !confirm("حذف الصورة نهائياً من المخزن؟")) return;
            try { await CMS().deleteImage(item, { published: st.published }); UI().toast("حُذفت الصورة"); drawMedia(); } catch (x) { UI().toast(x.message); }
        });
        draw();
    }

    /* ---------------- النصوص والروابط ---------------- */
    function drawTexts() {
        const p = $("#panel-texts");
        p.innerHTML = `<p class="cc-hint">النصوص الفارغة تُبقي النص الحالي في الصفحة. لا يُقبل HTML أو أكواد؛ الروابط داخلية أو https فقط.</p><div class="cc-grid cc-grid-2" data-forms></div>`;
        const box = $("[data-forms]", p);
        st.doc.sections.filter((s) => S().SECTION_TYPES[s.type].builtin && (S().SECTION_TYPES[s.type].texts || []).length).forEach((s) => {
            const def = S().SECTION_TYPES[s.type];
            const card = document.createElement("section");
            card.className = "cc-card";
            card.innerHTML = `<header><h2>${esc(def.label)}</h2></header><div data-f></div>`;
            box.appendChild(card);
            H().form($("[data-f]", card), s, (def.texts || []).map((k) => ({ key: `texts.${k}`, label: TEXT_LABELS[k] || k, type: k === "description" ? "textarea" : "text", max_length: k === "description" ? 240 : 90 })).concat((def.links || []).map((k) => ({ key: `texts.${k}`, label: TEXT_LABELS[k] || k, type: "url" }))), changed);
        });
    }

    /* ---------------- المواعيد ---------------- */
    function drawSchedule() {
        const p = $("#panel-schedule");
        const now = Date.now();
        const rows = st.doc.banners.map((b, i) => ({ kind: "بنر", name: b.title || `البنر ${i + 1}`, s: b.starts_at, e: b.ends_at, status: S().statusOf({ ...b, status: b.active ? "active" : "paused" }, now) }))
            .concat(st.doc.sections.map((s) => ({ kind: "قسم", name: sectionLabel(s), s: s.starts_at, e: s.ends_at, status: S().statusOf({ ...s, status: s.enabled ? "active" : "paused" }, now) })));
        p.innerHTML = `<p class="cc-hint">الحالة تُحسب تلقائياً من المواعيد: مجدولة ← نشطة ← منتهية. عند الانتهاء يختفي العنصر وتعود الصفحة للمحتوى التالي دون فراغ. لحملات الأشرطة انظر <a href="admin-campaigns.html#calendar">تقويم الحملات</a>.</p><div data-t></div>`;
        UI().table($("[data-t]", p), {
            id: "sched", caption: "مواعيد الظهور", rows, defaultSort: "s", searchKeys: ["name", "kind"],
            filters: [{ key: "status", label: "الحالة", options: Object.entries(S().STATUS_LABELS), test: (r, v) => r.status === v }],
            columns: [{ key: "kind", label: "النوع" }, { key: "name", label: "العنصر" }, { key: "status", label: "الحالة", render: (r) => H().pill(r.status), value: (r) => S().STATUS_LABELS[r.status] }, { key: "s", label: "يبدأ", render: (r) => esc(H().fmtDateTime(r.s)), value: (r) => r.s || "" }, { key: "e", label: "ينتهي", render: (r) => esc(H().fmtDateTime(r.e)), value: (r) => r.e || "" }]
        });
    }

    /* ---------------- السجل والإصدارات ---------------- */
    async function drawHistory() {
        const p = $("#panel-history");
        p.innerHTML = `<div class="hc-grid-2"><section class="cc-card"><header><h2>إصدارات الصفحة الرئيسية</h2><p>الاسترجاع ينشئ إصداراً منشوراً جديداً من النسخة المختارة (لا يُحذف شيء)</p></header><div data-v>${UI().skeleton(4)}</div></section><section class="cc-card"><header><h2>سجل التغييرات</h2><p>من حفظ أو نشر أو استرجع ومتى</p></header><div data-a>${UI().skeleton(4)}</div></section></div>`;
        try {
            const v = await CMS().versions("homepage");
            const local = CMS().mode() === "local";
            $("[data-v]", p).innerHTML = v.length ? `<div class="cc-table-wrap"><table class="cc-table"><thead><tr><th>الإصدار</th><th>الحالة</th><th>التاريخ</th><th>بواسطة</th><th></th></tr></thead><tbody>${v.map((x, i) => `<tr><td>${esc(local ? `نسخة ${v.length - i}` : `#${x.id}`)}${x.source ? ` <small>(من #${esc(x.source)})</small>` : ""}</td><td>${H().pill(x.status, { draft: "مسودة", published: "منشور الآن", archived: "سابق", local: "محلية" }[x.status])}</td><td>${esc(H().fmtDateTime(x.at))}</td><td>${esc(x.by)}</td><td>${x.status === "archived" || x.status === "local" ? `<button type="button" class="cc-btn hc-mini" data-rb="${i}">${local ? "استرجاع للمسودة" : "استرجاع ونشر"}</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : UI().state("empty", "لا إصدارات بعد");
            $("[data-v]", p).onclick = async (e) => {
                const b = e.target.closest("[data-rb]"); if (!b) return;
                const x = v[Number(b.dataset.rb)];
                if (!confirm(local ? "استرجاع هذه النسخة إلى المسودة؟" : `استرجاع الإصدار #${x.id} ونشره الآن للعملاء؟`)) return;
                try { await CMS().rollback("homepage", x.id, x.content); await st.bar.reload(true); UI().toast("تم الاسترجاع"); drawHistory(); } catch (er) { UI().toast(er.message); }
            };
            const a = await CMS().audit(40);
            const ACT = { save_draft: "حفظ مسودة", publish: "نشر", rollback: "استرجاع", discard_draft: "تجاهل التعديلات" };
            $("[data-a]", p).innerHTML = a.length ? `<ul class="hc-def">${a.filter((x) => !x.doc_key || x.doc_key === "homepage").map((x) => `<li><b>${esc(ACT[x.action] || x.action)}</b> · ${esc(H().fmtDateTime(x.at))} · ${esc(x.actor_email || "—")}${x.version_id ? ` · #${esc(x.version_id)}` : ""}</li>`).join("")}</ul>` : UI().state("empty", "لا سجل بعد");
        } catch (e) { $("[data-v]", p).innerHTML = UI().state("error", "تعذر قراءة الإصدارات", e.message); }
    }

    /* ---------------- التشغيل ---------------- */
    window.IBRAdminUI.whenReady(async () => {
        UI().shell({ active: "homepage" });
        tabs();
        try { st.catalog = await CMS().catalog(); } catch (e) { UI().toast("تعذر تحميل المنتجات: " + e.message); }
        st.bar = H().publishBar($("[data-hc-bar]"), {
            kind: "homepage", getDoc: () => st.doc, catalog: () => st.catalog,
            onState: (s) => { if (!st.doc) st.doc = s.draft; st.published = s.published; },
            onReset: (d) => { st.doc = d; show(st.tab); st.preview && st.preview.refresh(); },
            onPublished: () => { st.preview && st.preview.refresh(); }
        });
        await st.bar.reload();
        try { st.campaigns = (await CMS().load("campaigns")).draft; } catch (e) { st.campaigns = S().defaultCampaigns(); }
        H().setLibraryDocs(() => ({ "المسودة": st.doc, "المنشور": st.published }));
        const initial = (location.hash || "").slice(1);
        show(TABS.some(([k]) => k === initial) ? initial : "overview");
        window.__IBRHomepageAdmin = { state: st, show };
    });
})();
