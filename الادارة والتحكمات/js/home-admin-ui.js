/* =========================================================
   IBR20 ADMIN — HOME CMS UI KIT
   File: الادارة والتحكمات/js/home-admin-ui.js
   Version: 1.0.0

   مكونات مشتركة لصفحتي إدارة الصفحة الرئيسية والحملات:
     form            نموذج مربوط بكائن (مسار مثل "cta.url")، مع شرح قصير لكل حقل
     productPicker   بحث بالاسم + تصفية بالتصنيف + ترتيب يدوي + حالة التوفر
     sourceEditor    مصدر المنتجات (يدوي/تصنيف/جديد/مميز/عروض/الأكثر مبيعاً/تصفية)
     mediaField      صورة: رفع آمن أو اختيار من المكتبة + معاينة وأبعاد
     preview         معاينة الصفحة الرئيسية الحقيقية (iframe) بالمسودة:
                     كمبيوتر/جوال، زائر جديد/مهتم بتصنيف/لديه سلة.
                     المعاينة لا ترسل تحليلات ولا تكتب أي بيانات عميل.
     publishBar      حفظ المسودة / تجاهل / نشر + حالة النسخة + التحقق
   لا HTML حر: كل القيم تُكتب كنص أو تمر عبر IBRHomeSchema.safeUrl/safeImage.
   ========================================================= */
(function () {
    "use strict";
    if (window.IBRHomeAdminUI) return;
    const S = () => window.IBRHomeSchema;
    const CMS = () => window.IBRHomeCMS;
    const UI = () => window.IBRAdminUI;
    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    let uid = 0;
    const nid = (p) => `${p}-${++uid}`;

    const getPath = (o, p) => p.split(".").reduce((a, k) => (a == null ? undefined : a[k]), o);
    const setPath = (o, p, v) => { const ks = p.split("."); let a = o; ks.slice(0, -1).forEach((k) => { if (a[k] == null || typeof a[k] !== "object") a[k] = {}; a = a[k]; }); a[ks[ks.length - 1]] = v; };

    /* تاريخ ↔ حقل datetime-local (بتوقيت المتصفح) */
    const toLocalInput = (iso) => { if (!iso) return ""; const d = new Date(iso); if (Number.isNaN(d.getTime())) return ""; const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
    const fromLocalInput = (v) => { if (!v) return null; const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };
    const fmtDateTime = (iso) => { if (!iso) return "—"; const d = new Date(iso); return Number.isNaN(d.getTime()) ? "—" : new Intl.DateTimeFormat("ar-SA", { dateStyle: "medium", timeStyle: "short" }).format(d); };

    const STATUS_TONE = { draft: "muted", scheduled: "info", live: "ok", paused: "warn", ended: "muted", published: "ok", archived: "muted", local: "info" };
    const pill = (status, label) => `<span class="cc-pill" data-tone="${STATUS_TONE[status] || "muted"}">${esc(label || (S().STATUS_LABELS[status] || status))}</span>`;

    /* ---------------- نموذج مربوط ---------------- */
    /**
     * fields: [{key, label, type, help, options:[[v,l]], min, max, step, max_length, placeholder, show:(obj)=>bool, suffix}]
     * type: text | textarea | url | number | range | checkbox | select | datetime | image | heading
     */
    function form(container, obj, fields, onChange) {
        container.classList.add("hc-form");
        const render = () => {
            container.innerHTML = "";
            fields.forEach((f) => {
                if (f.show && !f.show(obj)) return;
                if (f.type === "heading") { const h = document.createElement("h4"); h.className = "hc-form-heading"; h.textContent = f.label; container.appendChild(h); return; }
                const row = document.createElement("div");
                row.className = `hc-field hc-field--${f.type}`;
                const id = nid("f");
                const value = getPath(obj, f.key);
                let input;
                if (f.type === "textarea") { input = document.createElement("textarea"); input.rows = f.rows || 3; input.value = value || ""; }
                else if (f.type === "checkbox") { input = document.createElement("input"); input.type = "checkbox"; input.checked = !!value; }
                else if (f.type === "select") { input = document.createElement("select"); (typeof f.options === "function" ? f.options(obj) : f.options).forEach(([v, l]) => { const o = document.createElement("option"); o.value = v; o.textContent = l; if (String(v) === String(value ?? "")) o.selected = true; input.appendChild(o); }); }
                else if (f.type === "datetime") { input = document.createElement("input"); input.type = "datetime-local"; input.value = toLocalInput(value); }
                else if (f.type === "image") {
                    const holder = document.createElement("div");
                    row.innerHTML = `<label class="hc-label">${esc(f.label)}</label>`;
                    row.appendChild(holder);
                    mediaField(holder, { value, recommended: f.recommended, onChange: (url) => { setPath(obj, f.key, url); onChange && onChange(f.key, url); } });
                    if (f.help) { const h = document.createElement("p"); h.className = "hc-help"; h.textContent = f.help; row.appendChild(h); }
                    container.appendChild(row); return;
                }
                else { input = document.createElement("input"); input.type = f.type === "number" || f.type === "range" ? f.type : "text"; if (f.type === "url") input.dir = "ltr"; input.value = value ?? ""; if (f.min !== undefined) input.min = f.min; if (f.max !== undefined) input.max = f.max; if (f.step) input.step = f.step; }
                input.id = id;
                if (f.max_length) input.maxLength = f.max_length;
                if (f.placeholder) input.placeholder = f.placeholder;
                const label = document.createElement("label");
                label.className = "hc-label"; label.htmlFor = id; label.textContent = f.label;
                if (f.type === "checkbox") { row.appendChild(input); row.appendChild(label); }
                else { row.appendChild(label); row.appendChild(input); }
                if (f.type === "range") { const out = document.createElement("output"); out.htmlFor = id; out.className = "hc-range-out"; out.textContent = `${value ?? ""}${f.suffix || ""}`; row.appendChild(out); input.addEventListener("input", () => { out.textContent = `${input.value}${f.suffix || ""}`; }); }
                if (f.help) { const h = document.createElement("p"); h.className = "hc-help"; h.id = id + "-help"; h.textContent = f.help; input.setAttribute("aria-describedby", h.id); row.appendChild(h); }
                if (f.type === "url") { const warn = document.createElement("p"); warn.className = "hc-field-error"; warn.setAttribute("role", "alert"); row.appendChild(warn); const check = () => { warn.textContent = input.value && !S().safeUrl(input.value) ? "رابط غير صالح: استخدم صفحة من المتجر مثل products.html أو رابط https" : ""; }; input.addEventListener("input", check); check(); }
                const commit = () => {
                    let v;
                    if (f.type === "checkbox") v = input.checked;
                    else if (f.type === "number" || f.type === "range") v = input.value === "" ? null : Number(input.value);
                    else if (f.type === "datetime") v = fromLocalInput(input.value);
                    else v = input.value;
                    setPath(obj, f.key, v);
                    onChange && onChange(f.key, v);
                    if (fields.some((x) => x.show)) { const active = document.activeElement && document.activeElement.id; render(); if (active) document.getElementById(active)?.focus(); }
                };
                input.addEventListener(f.type === "checkbox" || f.type === "select" || f.type === "datetime" ? "change" : "input", commit);
                container.appendChild(row);
            });
        };
        render();
        return { render };
    }

    /* ---------------- اختيار المنتجات ---------------- */
    function availability(p) {
        if (!p) return ["danger", "غير موجود"];
        if (p.is_active === false) return ["danger", "غير نشط"];
        if (p.is_available === false) return ["warn", "غير متاح"];
        if (p.inventory_quantity !== null && p.inventory_quantity !== undefined && p.inventory_quantity !== "" && Number(p.inventory_quantity) <= 0) return ["warn", "نفد"];
        return ["ok", "متاح"];
    }
    function productPicker(container, { catalog, selected, onChange, label, max = 60, help }) {
        const list = (selected || []).slice();
        const byId = new Map(catalog.products.map((p) => [String(p.id), p]));
        const id = nid("pp");
        container.classList.add("hc-picker");
        container.innerHTML = `
            ${label ? `<div class="hc-label">${esc(label)}</div>` : ""}
            ${help ? `<p class="hc-help">${esc(help)}</p>` : ""}
            <div class="hc-picker-tools">
                <label class="cc-visually-hidden" for="${id}-q">بحث عن منتج</label>
                <input id="${id}-q" type="search" class="cc-input" placeholder="ابحث باسم المنتج أو SKU">
                <label class="cc-visually-hidden" for="${id}-c">التصنيف</label>
                <select id="${id}-c" class="cc-select"><option value="">كل التصنيفات</option>${catalog.categories.map((c) => `<option value="${esc(c.slug)}">${esc(c.name)}</option>`).join("")}</select>
                <select class="cc-select" data-quick aria-label="اختيار سريع"><option value="">اختيار سريع…</option><option value="new">أحدث 8</option><option value="featured">المميزة</option><option value="discount">عروض حقيقية</option></select>
            </div>
            <ul class="hc-picker-results" role="listbox" aria-label="نتائج البحث"></ul>
            <div class="hc-label">المختارة (${list.length}) — الترتيب هنا هو ترتيب العرض</div>
            <ol class="hc-picker-selected"></ol>`;
        const results = container.querySelector(".hc-picker-results");
        const chosen = container.querySelector(".hc-picker-selected");
        const q = container.querySelector(`#${id}-q`), cat = container.querySelector(`#${id}-c`);
        const norm = (s) => String(s || "").toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
        const emit = () => { container.querySelector(".hc-picker-selected").previousElementSibling.textContent = `المختارة (${list.length}) — الترتيب هنا هو ترتيب العرض`; onChange && onChange(list.slice()); };
        const row = (p, inList) => {
            const [tone, txt] = availability(p);
            return `<li class="hc-picker-item" data-id="${esc(p ? p.id : "")}">
                ${p && p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : `<span class="hc-thumb-empty" aria-hidden="true"></span>`}
                <span class="hc-picker-name">${esc(p ? p.name : "منتج محذوف")}<small>${esc(p ? p.category : "")}${p && p.price ? ` · ${esc(p.price)} ر.س` : ""}</small></span>
                <span class="cc-pill" data-tone="${tone}">${txt}</span>
                ${inList ? `<button type="button" class="cc-btn hc-mini" data-up aria-label="تحريك لأعلى">▲</button><button type="button" class="cc-btn hc-mini" data-down aria-label="تحريك لأسفل">▼</button><button type="button" class="cc-btn hc-mini" data-remove aria-label="إزالة ${esc(p ? p.name : "")}">✕</button>` : `<button type="button" class="cc-btn hc-mini" data-add ${list.includes(String(p.id)) ? "disabled" : ""}>${list.includes(String(p.id)) ? "مضاف" : "إضافة"}</button>`}
            </li>`;
        };
        const drawResults = () => {
            const qq = norm(q.value.trim()), cc = cat.value;
            const found = catalog.products.filter((p) => (!cc || p.categorySlug === cc) && (!qq || norm(p.name).includes(qq) || norm(p.sku).includes(qq))).slice(0, 30);
            results.innerHTML = found.length ? found.map((p) => row(p, false)).join("") : `<li class="hc-empty">لا نتائج</li>`;
        };
        const drawChosen = () => { chosen.innerHTML = list.length ? list.map((x) => row(byId.get(x), true)).join("") : `<li class="hc-empty">لم تُختر منتجات</li>`; };
        q.addEventListener("input", drawResults); cat.addEventListener("change", drawResults);
        container.querySelector("[data-quick]").addEventListener("change", (e) => {
            const v = e.target.value; e.target.value = "";
            const pool = catalog.products.filter((p) => availability(p)[0] === "ok");
            const pick = v === "new" ? pool.slice(0, 8) : v === "featured" ? pool.filter((p) => p.is_featured) : v === "discount" ? pool.filter((p) => p.discount_enabled && (!p.discount_ends_at || Date.parse(p.discount_ends_at) > Date.now()) && (!p.discount_starts_at || Date.parse(p.discount_starts_at) <= Date.now())) : [];
            pick.forEach((p) => { if (list.length < max && !list.includes(String(p.id))) list.push(String(p.id)); });
            drawChosen(); drawResults(); emit();
        });
        results.addEventListener("click", (e) => { const b = e.target.closest("[data-add]"); if (!b) return; const id2 = b.closest("li").dataset.id; if (list.length >= max) { UI().toast(`الحد الأقصى ${max} منتجاً`); return; } list.push(id2); drawChosen(); drawResults(); emit(); });
        chosen.addEventListener("click", (e) => {
            const li = e.target.closest("li[data-id]"); if (!li) return;
            const i = list.indexOf(li.dataset.id);
            if (e.target.closest("[data-remove]")) list.splice(i, 1);
            else if (e.target.closest("[data-up]") && i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]];
            else if (e.target.closest("[data-down]") && i < list.length - 1) [list[i + 1], list[i]] = [list[i], list[i + 1]];
            else return;
            drawChosen(); drawResults(); emit();
        });
        drawResults(); drawChosen();
        return { get: () => list.slice() };
    }

    function sourceEditor(container, source, { catalog, onChange, allowBestseller = true }) {
        const types = Object.entries(S().PRODUCT_SOURCES).filter(([k]) => allowBestseller || k !== "bestseller");
        const draw = () => {
            container.innerHTML = "";
            const top = document.createElement("div");
            form(top, source, [
                { key: "type", label: "مصدر المنتجات", type: "select", options: types, help: { manual: "تختار المنتجات وترتيبها بنفسك.", category: "كل المنتجات المتاحة في التصنيف، الأحدث أولاً.", new: "أحدث المنتجات المتاحة.", featured: "المنتجات المعلّمة \"مميز\" في إدارة المتجر.", discount: "فقط منتجات بخصم ساري التاريخ الآن (لا خصومات منتهية).", bestseller: "من الطلبات الفعلية آخر 90 يوماً (يتطلب SQL 008).", clearance: "منتجات بقي منها 3 قطع أو أقل." }[source.type] || "" },
                { key: "category_slug", label: "التصنيف", type: "select", options: [["", "— اختر —"]].concat(catalog.categories.map((c) => [c.slug, c.name])), show: (o) => o.type === "category" }
            ], (k) => { if (k === "type") draw(); onChange && onChange(); });
            container.appendChild(top);
            if (source.type === "manual") {
                const pp = document.createElement("div");
                productPicker(pp, { catalog, selected: source.product_ids, onChange: (ids) => { source.product_ids = ids; onChange && onChange(); } });
                container.appendChild(pp);
            }
        };
        draw();
    }

    /* ---------------- الصور ---------------- */
    function mediaField(container, { value, onChange, recommended }) {
        let current = value || "";
        const id = nid("m");
        const draw = async () => {
            container.className = "hc-media";
            container.innerHTML = `
                <div class="hc-media-preview">${current ? `<img src="${esc(current)}" alt="معاينة الصورة">` : `<span class="hc-thumb-empty">لا صورة</span>`}</div>
                <div class="hc-media-side">
                    <p class="hc-help" data-dims>${current ? "جارٍ قراءة الأبعاد…" : recommended ? `المقاس المقترح: ${esc(recommended)}` : ""}</p>
                    <div class="hc-media-actions">
                        <button type="button" class="cc-btn" data-pick>اختيار من المكتبة</button>
                        <label class="cc-btn" for="${id}-file">رفع صورة</label>
                        <input id="${id}-file" type="file" accept="${CMS().IMAGE_TYPES.join(",")}" hidden>
                        ${current ? `<button type="button" class="cc-btn" data-clear>إزالة</button>` : ""}
                    </div>
                    <p class="hc-field-error" role="alert" data-err></p>
                </div>`;
            if (current) {
                const d = await CMS().imageDimensions(current);
                const el = container.querySelector("[data-dims]");
                if (el) el.textContent = d.ok ? `${d.width} × ${d.height} بكسل${recommended ? ` · المقترح ${recommended}` : ""}` : "⚠ تعذر تحميل الصورة (رابط معطل؟)";
            }
        };
        container.addEventListener("click", (e) => {
            if (e.target.closest("[data-pick]")) mediaDialog({ onPick: (url) => { current = url; onChange(url); draw(); } });
            if (e.target.closest("[data-clear]")) { current = ""; onChange(""); draw(); }
        });
        container.addEventListener("change", async (e) => {
            const input = e.target.closest("input[type=file]"); if (!input || !input.files[0]) return;
            const err = container.querySelector("[data-err]");
            const problem = CMS().validateImageFile(input.files[0]);
            if (problem) { err.textContent = problem; input.value = ""; return; }
            err.textContent = "جارٍ الرفع…";
            try { const up = await CMS().uploadImage(input.files[0]); current = up.url; onChange(up.url); await draw(); UI().toast("تم رفع الصورة"); }
            catch (x) { err.textContent = x.message; }
        });
        draw();
    }

    let libraryDocs = () => ({});
    function setLibraryDocs(fn) { libraryDocs = fn; }
    async function mediaDialog({ onPick }) {
        const body = document.createElement("div");
        body.innerHTML = `<input type="search" class="cc-input" placeholder="بحث في الصور (المصدر أو مكان الاستخدام)" aria-label="بحث في الصور" data-q><div class="hc-media-grid" data-grid>${UI().skeleton(3)}</div>`;
        const close = modal("مكتبة الصور", body);
        const lib = await CMS().mediaLibrary(libraryDocs());
        const draw = () => {
            const q = body.querySelector("[data-q]").value.trim();
            const items = lib.items.filter((x) => !q || x.origins.join(" ").includes(q) || x.usedIn.join(" ").includes(q) || x.url.includes(q));
            body.querySelector("[data-grid]").innerHTML = items.length ? items.map((x, i) => `<button type="button" class="hc-media-tile" data-i="${lib.items.indexOf(x)}"><img src="${esc(x.url)}" alt="" loading="lazy"><small>${esc(x.origins[0] || "")}${x.usedIn.length ? ` · مستخدمة ${x.usedIn.length}` : ""}</small></button>`).join("") : UI().state("empty", "لا توجد صور", lib.listed ? "ارفع صورة جديدة من حقل الصورة" : "تعذر سرد مجلد الصور؛ تظهر الصور المستخدمة فقط");
        };
        body.querySelector("[data-q]").addEventListener("input", draw);
        body.addEventListener("click", (e) => { const t = e.target.closest("[data-i]"); if (!t) return; onPick(lib.items[Number(t.dataset.i)].url); close(); });
        draw();
    }

    /* ---------------- نافذة ---------------- */
    function modal(title, node, { wide } = {}) {
        const last = document.activeElement;
        const wrap = document.createElement("div");
        wrap.className = "hc-modal"; wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-modal", "true");
        const tid = nid("mt");
        wrap.setAttribute("aria-labelledby", tid);
        wrap.innerHTML = `<div class="hc-modal-box${wide ? " hc-modal-box--wide" : ""}"><div class="hc-modal-head"><h3 id="${tid}">${esc(title)}</h3><button type="button" class="cc-btn" data-close aria-label="إغلاق">✕</button></div><div class="hc-modal-body"></div></div>`;
        wrap.querySelector(".hc-modal-body").appendChild(node);
        document.body.appendChild(wrap);
        const close = () => { wrap.remove(); document.removeEventListener("keydown", onKey); last && last.focus && last.focus(); };
        const onKey = (e) => { if (e.key === "Escape") close(); };
        document.addEventListener("keydown", onKey);
        wrap.addEventListener("click", (e) => { if (e.target === wrap || e.target.closest("[data-close]")) close(); });
        wrap.querySelector("[data-close]").focus();
        return close;
    }

    /* ---------------- المعاينة ---------------- */
    /**
     * preview(container, {getDocs:()=>({homepage,campaigns}), categories})
     * يفتح index.html?ibr_preview=1 داخل إطار ويرسل المسودة عبر postMessage.
     */
    function preview(container, { getDocs, categories = [], bestsellerIds = () => [] }) {
        const id = nid("pv");
        container.classList.add("hc-preview");
        container.innerHTML = `
            <div class="hc-preview-tools" role="group" aria-label="خيارات المعاينة">
                <button type="button" class="cc-btn" data-device="desktop" aria-pressed="true">🖥 كمبيوتر</button>
                <button type="button" class="cc-btn" data-device="mobile" aria-pressed="false">📱 جوال</button>
                <label class="cc-visually-hidden" for="${id}-p">العميل</label>
                <select id="${id}-p" class="cc-select" data-persona>
                    <option value="new">زائر جديد (بلا اهتمامات)</option>
                    ${categories.map((c) => `<option value="interest:${esc(c.slug)}">مهتم بـ ${esc(c.name)}</option>`).join("")}
                    ${categories.map((c) => `<option value="cart:${esc(c.slug)}">أضاف للسلة من ${esc(c.name)}</option>`).join("")}
                </select>
                <button type="button" class="cc-btn" data-refresh>تحديث المعاينة</button>
                <span class="cc-hint">معاينة للمسودة — لا تؤثر على المنشور ولا ترسل تحليلات</span>
            </div>
            <div class="hc-preview-stage" data-stage><iframe title="معاينة الصفحة الرئيسية" data-frame loading="lazy"></iframe></div>
            <div class="hc-preview-explain" data-explain aria-live="polite"></div>`;
        const frame = container.querySelector("[data-frame]");
        const stage = container.querySelector("[data-stage]");
        let device = "desktop", ready = false;
        const persona = () => { const v = container.querySelector("[data-persona]").value; if (v === "new") return { kind: "new" }; const [k, slug] = v.split(":"); return { kind: "interest", category: slug, cart: k === "cart" }; };
        const send = () => {
            if (!ready || !frame.contentWindow) return;
            const d = getDocs();
            frame.contentWindow.postMessage({ type: "ibr-home-preview", homepage: d.homepage, campaigns: d.campaigns, persona: persona(), bestseller_ids: bestsellerIds() }, location.origin);
            setTimeout(explain, 900);
        };
        const fit = () => { const w = device === "mobile" ? 390 : 1280; const scale = Math.min(1, (stage.clientWidth - 2) / w); frame.style.width = w + "px"; frame.style.height = (device === "mobile" ? 760 : 900) + "px"; frame.style.transform = `scale(${scale})`; stage.style.height = Math.round((device === "mobile" ? 760 : 900) * scale) + "px"; };
        function explain() {
            let w; try { w = frame.contentWindow; } catch (e) { return; }
            const b = w && w.IBRHomeRails && w.IBRHomeRails.lastBuild();
            const box = container.querySelector("[data-explain]");
            if (!b) { box.innerHTML = ""; return; }
            const SRC = { campaign: "حملة", admin: "إداري", personal: "شخصي", complement: "مكمل", recovery: "استعادة اهتمام", fallback: "بديل" };
            box.innerHTML = `<p class="cc-hint">${b.personalized ? `التخصيص مفعّل لهذا العميل (أبرز الاهتمامات: ${esc(b.profile.topCategories.join("، ") || "—")})` : "لا تخصيص: محتوى إداري فقط"}</p>` +
                b.rails.map((r) => `<details><summary><b>${esc(r.title)}</b> — ${r.items.length} منتج (${r.mix.admin} إداري / ${r.mix.personal} شخصي)${r.campaign ? ` · حملة: ${esc(r.campaign.name)}` : ""}</summary><ol>${r.items.map((x) => `<li>${esc(x.name)} <span class="cc-pill">${SRC[x.source] || x.source}</span></li>`).join("")}</ol></details>`).join("");
        }
        window.addEventListener("message", (e) => { if (e.source === frame.contentWindow && e.origin === location.origin && e.data && e.data.type === "ibr-home-preview-ready") { ready = true; send(); } });
        container.querySelectorAll("[data-device]").forEach((b) => b.addEventListener("click", () => { device = b.dataset.device; container.querySelectorAll("[data-device]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); fit(); }));
        container.querySelector("[data-persona]").addEventListener("change", send);
        container.querySelector("[data-refresh]").addEventListener("click", () => { ready = false; frame.src = frame.src; });
        window.addEventListener("resize", fit);
        frame.src = "../../index.html?ibr_preview=1";
        fit();
        let t = null;
        return {
            refresh() { clearTimeout(t); t = setTimeout(send, 350); },
            inspect() { try { const w = frame.contentWindow; return { build: w.IBRHomeRails && w.IBRHomeRails.lastBuild(), health: [].concat(w.IBRHomeContent ? w.IBRHomeContent.health() : [], w.IBRHomeRails ? w.IBRHomeRails.health() : []) }; } catch (e) { return null; } },
            isReady: () => ready
        };
    }

    /* ---------------- شريط الحفظ والنشر ---------------- */
    /**
     * publishBar(container, {kind, getDoc, onSaved, onPublished, catalog})
     */
    function publishBar(container, opts) {
        let state = null, dirty = false, baseUpdatedAt = null;
        container.className = "hc-publish";
        const draw = () => {
            const local = state && state.mode === "local";
            container.innerHTML = `
                ${local ? `<div class="cc-banner" data-tone="info" role="status"><b>وضع المسودة المحلية:</b> ${esc(state.reason)}. التعديلات تُحفظ في هذا المتصفح ويمكن معاينتها، والنشر للعملاء يتفعّل بعد تطبيق <code class="cc-code">supabase/migrations-proposed/008_home_cms_and_campaigns.sql</code>.</div>` : ""}
                <div class="hc-publish-row">
                    <div class="hc-publish-status">
                        ${dirty ? pill("paused", "تعديلات غير محفوظة") : state && state.draftMeta ? pill("draft", "مسودة محفوظة") : pill("published", state && state.publishedMeta ? "مطابق للمنشور" : "لم يُنشر بعد")}
                        <span class="cc-hint">${state && state.publishedMeta ? `آخر نشر: ${esc(fmtDateTime(state.publishedMeta.published_at))}${state.publishedMeta.by ? ` بواسطة ${esc(state.publishedMeta.by)}` : ""}` : local ? "" : "لا توجد نسخة منشورة"}${state && state.draftMeta && state.draftMeta.updated_at ? ` · حفظ المسودة: ${esc(fmtDateTime(state.draftMeta.updated_at))}` : ""}</span>
                    </div>
                    <div class="hc-publish-actions">
                        <button type="button" class="cc-btn" data-validate>التحقق</button>
                        <button type="button" class="cc-btn" data-discard ${state && (state.draftMeta || dirty) ? "" : "disabled"}>تجاهل التعديلات</button>
                        <button type="button" class="cc-btn" data-save>حفظ المسودة</button>
                        <button type="button" class="cc-btn is-primary" data-publish ${local ? "disabled title=\"يتطلب تطبيق SQL 008\"" : ""}>نشر</button>
                    </div>
                </div>
                <div data-validation></div>`;
        };
        const validation = () => S().validate(opts.kind, opts.getDoc(), (opts.catalog && opts.catalog().products) || []);
        const showValidation = (v) => {
            const box = container.querySelector("[data-validation]");
            box.innerHTML = !v.errors.length && !v.warnings.length ? `<p class="cc-hint">✓ لا مشكلات</p>` :
                `${v.errors.length ? `<div class="cc-banner" data-tone="danger" role="alert"><b>تمنع النشر:</b><ul>${v.errors.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}${v.warnings.length ? `<div class="cc-banner"><b>تنبيهات:</b><ul>${v.warnings.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}`;
            return v;
        };
        container.addEventListener("click", async (e) => {
            const b = e.target.closest("button"); if (!b || b.disabled) return;
            try {
                if (b.hasAttribute("data-validate")) showValidation(validation());
                if (b.hasAttribute("data-save")) {
                    b.disabled = true;
                    const r = await CMS().saveDraft(opts.kind, opts.getDoc(), "", baseUpdatedAt);
                    baseUpdatedAt = r.updated_at || baseUpdatedAt;
                    dirty = false; await reload(); UI().toast(r.local ? "حُفظت المسودة في هذا المتصفح" : "حُفظت المسودة (لم تُنشر بعد)");
                }
                if (b.hasAttribute("data-discard")) {
                    if (!confirm("تجاهل كل التعديلات غير المنشورة والعودة إلى النسخة المنشورة؟")) return;
                    await CMS().discardDraft(opts.kind); dirty = false; await reload(true); UI().toast("أُعيدت المسودة إلى المنشور");
                }
                if (b.hasAttribute("data-publish")) {
                    const v = showValidation(validation());
                    if (v.errors.length) { UI().toast("صحّح الأخطاء أولاً"); return; }
                    if (!confirm(`نشر التعديلات الآن؟ سيراها العملاء فوراً.${v.warnings.length ? `\n\nتنبيهات (${v.warnings.length}) لا تمنع النشر.` : ""}`)) return;
                    b.disabled = true;
                    const r = await CMS().saveDraft(opts.kind, opts.getDoc(), "", baseUpdatedAt);
                    baseUpdatedAt = r.updated_at || baseUpdatedAt;
                    await CMS().publish(opts.kind, "");
                    dirty = false; await reload(); UI().toast("تم النشر");
                    opts.onPublished && opts.onPublished();
                }
            } catch (x) { UI().toast(x.message || String(x)); draw(); }
        });
        window.addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
        async function reload(resetDoc) {
            state = await CMS().load(opts.kind);
            baseUpdatedAt = state.draftMeta && state.draftMeta.updated_at || baseUpdatedAt;
            draw();
            if (resetDoc && opts.onReset) opts.onReset(state.draft);
            opts.onState && opts.onState(state);
            return state;
        }
        return { reload, markDirty() { if (!dirty) { dirty = true; draw(); } }, isDirty: () => dirty, state: () => state, validate: () => showValidation(validation()) };
    }

    window.IBRHomeAdminUI = Object.freeze({ esc, form, productPicker, sourceEditor, mediaField, mediaDialog, setLibraryDocs, modal, preview, publishBar, pill, availability, toLocalInput, fromLocalInput, fmtDateTime, getPath, setPath });
})();
