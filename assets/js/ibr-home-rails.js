/* =========================================================
   IBR20 — HOME RAILS & MANAGED SECTIONS (rendering + wiring)
   File: assets/js/ibr-home-rails.js
   Version: 1.0.0

   يعرض الأشرطة الذكية الثلاثة وأقسام المنتجات والأقسام الترويجية
   المُدارة من لوحة الإدارة، ويربطها بالأنظمة القائمة فقط:
     السلة        → IBR.add(id)                 (نفس العداد والتنبيه والتحليلات)
     اشترِ الآن   → IBR.add(id) ثم cart.html      (نفس مسار صفحة المنتج)
     المفضلة      → IBRWishlist.toggle(product)  (يُحمَّل wishlist.js عند أول استخدام)
     الأسعار      → IBR.getProductPricing         (لا أسعار مخزنة في المحتوى)
     الاهتمامات   → IBRSmartDiscovery + store.js  (قراءة فقط)

   التحليلات (لا نظام جديد):
     ظهور البطاقة  → IBRAnalytics.recordRecommendationShown(product, placement, pos)
                     فقط بعد ظهور 50% من البطاقة لثانية متصلة (معيار IAB/MRC)
                     ومرة واحدة لكل بطاقة في الصفحة.
     النقر         → IBRAnalytics.recordRecommendationClick(...)  (مرة لكل ثانيتين)
     الإضافة للسلة → يسجلها IBR.add تلقائياً (add_to_cast القائم)؛ الإسناد في القاعدة
     ظهور القسم/البنر ونقر "عرض الكل" → window "ibr:track" (أحداث معلقة حتى
                     توسيع دالة ibr-analytics بموافقتك)
     placement = home|<r1|r2|r3|sec:id>|c=<campaign>|s=<source>
   لا شيء من ذلك يعمل في وضع المعاينة.

   التخزين المحلي الجديد (معرفات فقط، لا بيانات شخصية):
     sessionStorage "ibr-home-rails-session-v1"  ثبات الأشرطة خلال الجلسة
     localStorage   "ibr-home-freq-v1"           عداد ظهور الحملات (تحديد التكرار)
     localStorage   "ibr-home-recovery-v1"       آخر عرض لمنتج "استعادة الاهتمام"
   ========================================================= */
(function () {
    "use strict";
    if (window.IBRHomeRails) return;

    const S = window.IBRHomeSchema, M = window.IBRHomeMerch;
    const preview = () => !!(window.IBRHomeContent && window.IBRHomeContent.isPreview);
    const SESSION_KEY = "ibr-home-rails-session-v1", FREQ_KEY = "ibr-home-freq-v1", RECOVERY_KEY = "ibr-home-recovery-v1";
    const health = [];
    const note = (level, code, message) => health.push({ level, code, message, at: Date.now() });

    let lastBuild = null, lastContent = null;

    /* ---------------- أدوات ---------------- */
    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const readJSON = (store, key, def) => { try { const v = JSON.parse(store.getItem(key) || "null"); return v ?? def; } catch (e) { return def; } };
    const writeJSON = (store, key, v) => { if (preview()) return; try { store.setItem(key, JSON.stringify(v)); } catch (e) { /* noop */ } };
    const money = (n) => (window.IBR && typeof window.IBR.money === "function" ? window.IBR.money(n) : `${n} ر.س`);
    const pricing = (p) => (window.IBR && typeof window.IBR.getProductPricing === "function" ? window.IBR.getProductPricing(p) : { mode: "fixed", basePrice: Number(p.price) || 0, finalPrice: Number(p.price) || 0, isDiscounted: false });
    const safeImg = (u) => (typeof u === "string" && /^https?:\/\//i.test(u.trim()) ? u.trim() : "");

    /* ---------------- إشارات الاهتمام (قراءة فقط من الأنظمة القائمة) ---------------- */
    function collectSignals(persona) {
        if (persona) return personaSignals(persona);
        const sig = { discovery: null, interests: [], views: [], less: [], cartIds: [], wishlistIds: [] };
        try { sig.discovery = window.IBRSmartDiscovery && window.IBRSmartDiscovery.getPreferences(); } catch (e) { /* اختياري */ }
        sig.interests = readJSON(localStorage, "ibr-product-interests-v1", []);
        try { sig.views = window.IBR && window.IBR.getRecentViews ? window.IBR.getRecentViews(8) : []; } catch (e) { sig.views = []; }
        try { const prefs = window.IBR && window.IBR.getCategoryPreferences ? window.IBR.getCategoryPreferences() : {}; sig.less = Object.keys(prefs).filter((k) => prefs[k] === "less"); } catch (e) { /* noop */ }
        sig.cartIds = (readJSON(localStorage, "ibr-cart", []) || []).map((x) => String(x && x.id)).filter(Boolean);
        const wl = readJSON(localStorage, "ibr20_wishlist_v2", null);
        if (wl && Array.isArray(wl.lists)) sig.wishlistIds = wl.lists.flatMap((l) => (Array.isArray(l.items) ? l.items : []).map((i) => String(i && (i.id || i.productId)))).filter(Boolean);
        return sig;
    }
    /** شخصيات المعاينة الإدارية — لا تمس بيانات أي عميل */
    function personaSignals(persona) {
        const now = new Date().toISOString();
        if (!persona || persona.kind === "new") return { discovery: null, interests: [], views: [], less: [], cartIds: [], wishlistIds: [] };
        const slug = persona.category || "";
        const products = (window.IBR && window.IBR.products ? window.IBR.products() : []).filter((p) => p.categorySlug === slug);
        return {
            discovery: { categories: slug ? { [slug]: 30 } : {}, eventsCount: 8 },
            interests: products.slice(0, 2).map((p) => ({ id: p.id, categorySlug: slug, type: persona.cart ? "cart" : "saved", createdAt: now })),
            views: products.slice(0, 4).map((p) => ({ id: p.id, categorySlug: slug, viewedAt: now })),
            less: [], cartIds: persona.cart && products[0] ? [String(products[0].id)] : [], wishlistIds: []
        };
    }

    function complementsOf(p) {
        try {
            const all = window.IBR.products();
            const r = window.IBRProductIntel && window.IBRProductIntel.related ? window.IBRProductIntel.related(p, all, { limit: 4 }) : null;
            return r ? r.complementary.map((x) => x.product) : [];
        } catch (e) { return []; }
    }

    /* ---------------- البناء مع ثبات الجلسة ---------------- */
    function build(content) {
        const products = window.IBR && window.IBR.products ? window.IBR.products() : [];
        const signals = collectSignals(content.persona);
        const input = {
            products, content: content.campaigns, signals, pricing, complementsOf,
            bestsellerIds: content.bestseller_ids || [],
            freq: preview() ? {} : readJSON(localStorage, FREQ_KEY, {}),
            recovery: preview() ? {} : readJSON(localStorage, RECOVERY_KEY, {}),
                        sections: (content.homepage && content.homepage.sections) || [],
            hiddenIds: (content.homepage && content.homepage.hidden_product_ids) || [],
            seed: sessionSeed(), now: Date.now()
        };
        let result = M.build(input);
        // ثبات الجلسة: نعيد آخر اختيار إن بقي صالحاً بالكامل (متاح، غير مكرر، المحتوى نفسه)
        if (!preview() && content.campaigns.settings.stable_session !== false) {
            const key = JSON.stringify([content.version, result.profile.topCategories[0] || "", result.personalizationActive]);
            const saved = readJSON(sessionStorage, SESSION_KEY, null);
            const byId = new Map(products.filter(M.isAvailable).map((p) => [String(p.id), p]));
            if (saved && saved.key === key && Array.isArray(saved.rails)) {
                const seen = new Set();
                const ok = saved.rails.every((r) => r.items.every((x) => byId.has(x.id) && !seen.has(x.id) && seen.add(x.id)));
                const sameShape = ok && saved.rails.length === result.rails.length && saved.rails.every((r, i) => r.id === result.rails[i].id && r.campaign === (result.rails[i].campaign && result.rails[i].campaign.id || null));
                if (ok && sameShape) {
                    result.rails.forEach((r, i) => { r.items = saved.rails[i].items.map((x) => ({ product: byId.get(x.id), source: x.source, campaign_id: x.campaign_id })); });
                    result.used = new Set(saved.rails.flatMap((r) => r.items.map((x) => x.id)).concat([...result.used]));
                    result.stable = true;
                }
            }
            if (!result.stable) writeJSON(sessionStorage, SESSION_KEY, { key, rails: result.rails.map((r) => ({ id: r.id, campaign: r.campaign ? r.campaign.id : null, items: r.items.map((x) => ({ id: String(x.product.id), source: x.source, campaign_id: x.campaign_id })) })) });
        }
        return result;
    }
    function sessionSeed() {
        if (preview()) return "preview";
        let s = null; try { s = sessionStorage.getItem("ibr-home-seed"); if (!s) { s = Math.random().toString(36).slice(2, 10); sessionStorage.setItem("ibr-home-seed", s); } } catch (e) { s = "x"; }
        return s;
    }

    /* ---------------- البطاقة ---------------- */
    function cardHTML(item, zone, index) {
        const p = item.product;
        const pr = pricing(p);
        const img = safeImg(p.image);
        const url = "product.html?id=" + encodeURIComponent(p.id);
        const name = esc(p.name || "منتج خشبي");
        const quote = pr.mode === "quote" || !(pr.basePrice > 0);
        const priceHTML = quote
            ? `<span class="ibr-rail-price">السعر عند الطلب</span>`
            : pr.isDiscounted
                ? `<span class="ibr-rail-price">${esc(money(pr.finalPrice))}</span><s class="ibr-rail-old" aria-label="السعر قبل الخصم">${esc(money(pr.basePrice))}</s>${pr.discountPercent ? `<span class="ibr-rail-off">خصم ${esc(Math.round(pr.discountPercent))}%</span>` : ""}`
                : `<span class="ibr-rail-price">${esc(money(pr.finalPrice))}</span>`;
        const saved = isSaved(p.id);
        return `<li class="ibr-rail-card" data-product-id="${esc(p.id)}" data-source="${esc(item.source)}" data-position="${index}" data-zone="${esc(zone)}" data-campaign="${esc(item.campaign_id || "")}">
            <a class="ibr-rail-media" href="${url}" data-rail-open aria-label="${name}">
                ${img ? `<img src="${esc(img)}" alt="${name}" loading="${index < 4 ? "eager" : "lazy"}" decoding="async" width="400" height="320">` : `<span class="ibr-rail-placeholder" aria-hidden="true">IBR · WOOD</span>`}
            </a>
            <div class="ibr-rail-body">
                ${p.category ? `<span class="ibr-rail-cat">${esc(p.category)}</span>` : ""}
                <a class="ibr-rail-name" href="${url}" data-rail-open>${name}</a>
                <div class="ibr-rail-prices">${priceHTML}</div>
                <div class="ibr-rail-actions">
                    <button type="button" class="ibr-rail-btn ibr-rail-btn--primary" data-rail-action="cart">أضف للسلة</button>
                    <button type="button" class="ibr-rail-btn" data-rail-action="buy">اشترِ الآن</button>
                    <button type="button" class="ibr-rail-fav" data-rail-action="fav" aria-pressed="${saved}" aria-label="${saved ? "إزالة من المفضلة" : "إضافة إلى المفضلة"}: ${name}"><span aria-hidden="true">${saved ? "♥" : "♡"}</span></button>
                </div>
            </div>
        </li>`;
    }

    function listHTML(zone, items, layout) {
        return `<ul class="ibr-rail-track${layout === "grid" ? " ibr-rail-track--grid" : ""}" role="list">${items.map((x, i) => cardHTML(x, zone, i)).join("")}</ul>`;
    }

    function headHTML(title, description, cta, zone, headingId) {
        const url = cta && cta.url ? S.safeUrl(cta.url) : "";
        return `<div class="ibr-rail-head">
            <div><h2 id="${headingId}">${esc(title)}</h2>${description ? `<p>${esc(description)}</p>` : ""}</div>
            <div class="ibr-rail-tools">
                ${url && cta.text ? `<a class="ibr-rail-more" href="${esc(url)}" data-rail-more="${esc(zone)}">${esc(cta.text)} <span aria-hidden="true">←</span></a>` : ""}
                <button type="button" class="ibr-rail-nav" data-rail-scroll="-1" aria-label="السابق في ${esc(title)}">›</button>
                <button type="button" class="ibr-rail-nav" data-rail-scroll="1" aria-label="التالي في ${esc(title)}">‹</button>
            </div>
        </div>`;
    }

    /* ---------------- العرض ---------------- */
    function render(content) {
        lastContent = content;
        const container = document.getElementById("ibr-home-rails");
        let result;
        try { result = build(content); } catch (e) { note("error", "build", e.message); console.warn("[IBR Home] تعذر بناء الأشرطة:", e); return; }
        lastBuild = result;
        if (container) {
            const railsSection = (content.homepage.sections || []).find((s) => s.type === "rails");
            const visible = result.rails.filter((r) => r.items.length);
            if (!visible.length) note("warning", "rails_empty", "لا توجد منتجات متاحة للأشرطة");
            container.innerHTML = visible.map((r) => `<section class="ibr-rail ibr-rail--${esc(r.style)}" data-rail="${esc(r.id)}" aria-labelledby="ibr-rail-${esc(r.id)}-title">
                    ${headHTML(r.title, r.description, r.cta, r.id, `ibr-rail-${r.id}-title`)}
                    <div class="ibr-rail-viewport">${listHTML(r.id, r.items, "rail")}</div>
                </section>`).join("");
            container.hidden = !visible.length || (railsSection && railsSection.visible === false);
        }
        // أقسام المنتجات والترويج المضافة من "إدارة الصفحة الرئيسية"
        (content.homepage.sections || []).forEach((s) => {
            const el = document.querySelector(`[data-home-section-id="${CSS.escape(s.id)}"]`);
            if (!el) return;
            if (s.type === "products") {
                const items = result.sections[s.id] || [];
                const st = s.settings;
                el.classList.toggle("ibr-rail--tinted", st.style === "tinted");
                el.innerHTML = items.length ? `<div class="ibr-rail" data-rail="sec:${esc(s.id)}">${headHTML(st.title || "منتجات مختارة", st.description, st.cta, `sec:${s.id}`, `ibr-sec-${esc(s.id)}`)}<div class="ibr-rail-viewport">${listHTML(`sec:${s.id}`, items, st.layout)}</div></div>` : "";
                if (!items.length) { el.classList.add("ibr-home-off"); note("warning", "section_empty", `قسم "${st.title}" بلا منتجات متاحة فأُخفي`); }
            } else if (s.type === "promo") {
                el.innerHTML = promoHTML(s);
            }
        });
        bindTracking();
        pruneRecommendations();
        markRecovery(result);
        document.dispatchEvent(new CustomEvent("ibr:home-rails-rendered", { detail: { rails: result.rails.map((r) => ({ id: r.id, count: r.items.length, mix: r.mix, campaign: r.campaign })), personalized: result.personalizationActive } }));
    }

    function promoHTML(s) {
        const st = s.settings;
        const d = S.safeImage(st.image.desktop), m = S.safeImage(st.image.mobile) || d;
        const url = S.safeUrl(st.cta.url);
        return `<div class="ibr-promo ibr-promo--${st.align}" data-promo="${esc(s.id)}">
            ${d || m ? `<picture class="ibr-promo-media">${m && m !== d ? `<source media="(max-width: 640px)" srcset="${esc(m)}">` : ""}<img src="${esc(d || m)}" alt="${esc(st.image.alt)}" loading="lazy" decoding="async" style="object-position:${esc(st.image.position)}"></picture>` : ""}
            <div class="ibr-promo-body">
                ${st.eyebrow ? `<p class="eyebrow">${esc(st.eyebrow)}</p>` : ""}
                <h2>${esc(st.title)}</h2>
                ${st.description ? `<p>${esc(st.description)}</p>` : ""}
                ${url && st.cta.text && st.cta.visible !== false ? `<a class="btn btn-primary" href="${esc(url)}" data-rail-more="sec:${esc(s.id)}">${esc(st.cta.text)}</a>` : ""}
            </div>
        </div>`;
    }

    /* ---------------- "مقترحات لك": منع التكرار دون تغيير وظيفته ---------------- */
    function reservedIds() {
        if (!lastBuild) {
            try {
                const c = (window.IBRHomeContent && window.IBRHomeContent.current()) || null;
                if (c) lastBuild = build(c);
            } catch (e) { /* نرجع مجموعة فارغة */ }
        }
        return lastBuild ? new Set([...lastBuild.used].map(String)) : new Set();
    }
    function dedupeEnabled() { const c = lastContent || (window.IBRHomeContent && window.IBRHomeContent.current()); return !c || c.campaigns.settings.exclude_from_recommendations !== false; }
    function excludeFromRecommendations(list, limit) {
        const out = Array.isArray(list) ? list : [];
        if (!dedupeEnabled()) return out.slice(0, limit || 8);
        const used = reservedIds();
        return out.filter((p) => p && !used.has(String(p.id))).slice(0, limit || 8);
    }
    function pruneRecommendations() {
        if (!dedupeEnabled()) return;
        const list = document.getElementById("home-recommendations-list");
        if (!list) return;
        const used = reservedIds();
        list.querySelectorAll('a[href*="product.html?id="]').forEach((a) => {
            const id = new URLSearchParams(a.getAttribute("href").split("?")[1] || "").get("id");
            if (id && used.has(id)) { const card = a.closest(".home-product-card, article, li"); if (card && list.contains(card)) card.remove(); }
        });
    }
    document.addEventListener("ibr:recommendations-updated", () => setTimeout(pruneRecommendations, 0));

    /* ---------------- المفضلة ---------------- */
    function isSaved(id) {
        try { if (window.IBRWishlist && window.IBRWishlist.has) return !!window.IBRWishlist.has(id); } catch (e) { /* noop */ }
        const wl = readJSON(localStorage, "ibr20_wishlist_v2", null);
        return !!(wl && Array.isArray(wl.lists) && wl.lists.some((l) => (l.items || []).some((i) => String(i && (i.id || i.productId)) === String(id))));
    }
    let wishlistLoading = null;
    function ensureWishlist() {
        if (window.IBRWishlist) return Promise.resolve(window.IBRWishlist);
        if (!wishlistLoading) wishlistLoading = new Promise((resolve, reject) => {
            const s = document.createElement("script");
            s.src = "assets/js/wishlist.js"; s.async = true;
            s.onload = () => (window.IBRWishlist ? resolve(window.IBRWishlist) : reject(new Error("wishlist unavailable")));
            s.onerror = () => reject(new Error("wishlist failed to load"));
            document.head.appendChild(s);
        });
        return wishlistLoading;
    }

    /* ---------------- التفاعل ---------------- */
    const productOf = (card) => { const id = card && card.getAttribute("data-product-id"); return id && window.IBR ? window.IBR.products().find((p) => String(p.id) === id) : null; };
    const clickGuard = new Map();
    function trackClick(card) {
        if (preview()) return;
        const key = card.getAttribute("data-product-id") + card.getAttribute("data-zone");
        if (clickGuard.has(key) && Date.now() - clickGuard.get(key) < 2000) return;
        clickGuard.set(key, Date.now());
        const p = productOf(card);
        if (!p) return;
        try { window.IBRAnalytics && window.IBRAnalytics.recordRecommendationClick && window.IBRAnalytics.recordRecommendationClick(p, placementOf(card), Number(card.getAttribute("data-position")) || 0); } catch (e) { /* لا يعطّل التسوق */ }
    }
    const placementOf = (card) => S.placement(card.getAttribute("data-zone"), card.getAttribute("data-campaign"), card.getAttribute("data-source"));
    const held = (event, detail) => { if (preview()) return; try { window.dispatchEvent(new CustomEvent("ibr:track", { detail: { event, ...detail } })); } catch (e) { /* noop */ } };

    document.addEventListener("click", async (e) => {
        const root = e.target.closest("#ibr-home-rails, [data-home-managed]");
        if (!root) return;
        const scroll = e.target.closest("[data-rail-scroll]");
        if (scroll) {
            const track = scroll.closest(".ibr-rail").querySelector(".ibr-rail-track");
            // RTL: "التالي" يتحرك يساراً
            track.scrollBy({ left: -Number(scroll.getAttribute("data-rail-scroll")) * track.clientWidth * 0.85, behavior: "smooth" });
            return;
        }
        const more = e.target.closest("[data-rail-more]");
        if (more) { if (preview()) { e.preventDefault(); return; } held("home_cta_click", { zone: more.getAttribute("data-rail-more") }); return; }
        const card = e.target.closest(".ibr-rail-card");
        if (!card) return;
        if (e.target.closest("[data-rail-open]")) { if (preview()) { e.preventDefault(); return; } trackClick(card); return; }
        const btn = e.target.closest("[data-rail-action]");
        if (!btn) return;
        e.preventDefault();
        if (preview()) { btn.blur(); return; }
        if (btn.disabled) return;
        const p = productOf(card);
        if (!p) return;
        const action = btn.getAttribute("data-rail-action");
        trackClick(card);
        if (action === "cart" || action === "buy") {
            // قفل الزر لمنع الإضافة المكررة بالضغط المتتالي (IBR.add يزيد الكمية مع كل استدعاء)
            btn.disabled = true; btn.setAttribute("aria-busy", "true");
            try {
                window.IBR.add(p.id);
                if (action === "buy") { window.location.href = "cart.html"; return; }
            } catch (err) { note("error", "cart", err.message); }
            setTimeout(() => { btn.disabled = false; btn.removeAttribute("aria-busy"); }, 1200);
        } else if (action === "fav") {
            btn.disabled = true;
            try {
                const wl = await ensureWishlist();
                const nowSaved = wl.toggle({ id: p.id, name: p.name, price: p.price, image: p.image, category: p.category, categorySlug: p.categorySlug, category_id: p.category_id });
                btn.setAttribute("aria-pressed", String(!!nowSaved));
                btn.setAttribute("aria-label", `${nowSaved ? "إزالة من المفضلة" : "إضافة إلى المفضلة"}: ${p.name}`);
                btn.querySelector("span").textContent = nowSaved ? "♥" : "♡";
            } catch (err) { note("error", "wishlist", err.message); }
            btn.disabled = false;
        }
    });

    /* ---------------- قياس الظهور الحقيقي ---------------- */
    const shown = new Set(), zonesShown = new Set();
    const timers = new Map();
    let observer = null;
    function bindTracking() {
        if (preview() || typeof IntersectionObserver === "undefined") return;
        if (!observer) observer = new IntersectionObserver((entries) => {
            entries.forEach((en) => {
                const el = en.target;
                if (en.isIntersecting && en.intersectionRatio >= 0.5 && document.visibilityState === "visible") {
                    if (!timers.has(el)) timers.set(el, setTimeout(() => { timers.delete(el); impression(el); }, 1000));
                } else if (timers.has(el)) { clearTimeout(timers.get(el)); timers.delete(el); }
            });
        }, { threshold: [0, 0.5, 1] });
        document.querySelectorAll("#ibr-home-rails .ibr-rail-card, [data-home-managed] .ibr-rail-card, [data-home-managed] .ibr-promo").forEach((el) => {
            if (!el.__ibrObserved) { el.__ibrObserved = true; observer.observe(el); }
        });
        document.querySelectorAll("#ibr-home-rails img, [data-home-managed] img").forEach((img) => {
            if (img.__ibrErr) return; img.__ibrErr = true;
            img.addEventListener("error", () => { note("error", "image_broken", `صورة لا تعمل: ${img.getAttribute("alt") || ""}`); const ph = document.createElement("span"); ph.className = "ibr-rail-placeholder"; ph.textContent = "IBR · WOOD"; ph.setAttribute("aria-hidden", "true"); img.replaceWith(ph); }, { once: true });
        });
    }
    function impression(el) {
        observer && observer.unobserve(el);
        if (el.classList.contains("ibr-promo")) { const z = "sec:" + el.getAttribute("data-promo"); if (!zonesShown.has(z)) { zonesShown.add(z); held("home_section_view", { zone: z }); } return; }
        const key = el.getAttribute("data-zone") + "|" + el.getAttribute("data-product-id");
        if (shown.has(key)) return;
        shown.add(key);
        const p = productOf(el);
        if (p) { try { window.IBRAnalytics && window.IBRAnalytics.recordRecommendationShown && window.IBRAnalytics.recordRecommendationShown(p, placementOf(el), Number(el.getAttribute("data-position")) || 0); } catch (e) { /* noop */ } }
        const zone = el.getAttribute("data-zone");
        if (!zonesShown.has(zone)) {
            zonesShown.add(zone);
            held("home_section_view", { zone });
            const cid = el.closest(".ibr-rail") && lastBuild && (lastBuild.rails.find((r) => r.id === zone) || {}).campaign;
            if (cid && cid.id) { const f = readJSON(localStorage, FREQ_KEY, {}); f[cid.id] = (f[cid.id] || []).filter((t) => Date.now() - t < 30 * 86400000).concat(Date.now()).slice(-50); writeJSON(localStorage, FREQ_KEY, f); }
        }
    }
    function markRecovery(result) {
        if (preview()) return;
        const r = readJSON(localStorage, RECOVERY_KEY, {});
        let changed = false;
        result.rails.forEach((rail) => rail.items.forEach((x) => { if (x.source === "recovery") { r[x.product.id] = Date.now(); changed = true; } }));
        if (changed) writeJSON(localStorage, RECOVERY_KEY, r);
    }

    /* ---------------- التشغيل ---------------- */
    async function start() {
        if (!window.IBR || !window.IBRHomeContent || !S || !M) { note("error", "deps", "مكونات الصفحة الرئيسية غير محملة"); return; }
        try { await window.IBR.loadProducts(); } catch (e) { note("warning", "products", "تعذر تحديث المنتجات؛ استُخدمت النسخة المخزنة"); }
        // نعرض فوراً بالمحتوى الحالي (مخزن أو افتراضي) ثم عند وصول المنشور
        window.IBRHomeContent.subscribe((content) => { try { render(content); } catch (e) { note("error", "render", e.message); } });
        const current = window.IBRHomeContent.current();
        if (!current) {
            // لم يصل المحتوى بعد: نعرض الافتراضي حتى لا يتأخر المحتوى الأساسي
            try { render(Object.assign(S.publicView(S.defaultHomepage(), S.defaultCampaigns()), { version: {}, bestseller_ids: [], source: "default", persona: null })); } catch (e) { /* noop */ }
        }
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true }); else start();

    window.IBRHomeRails = Object.freeze({
        version: "1.0.0",
        excludeFromRecommendations, reservedIds,
        lastBuild: () => lastBuild && { rails: lastBuild.rails.map((r) => ({ id: r.id, title: r.title, campaign: r.campaign, mix: r.mix, items: r.items.map((x) => ({ id: x.product.id, name: x.product.name, source: x.source, campaign_id: x.campaign_id })) })), sections: Object.fromEntries(Object.entries(lastBuild.sections).map(([k, v]) => [k, v.map((x) => x.product.id)])), profile: lastBuild.profile, personalized: lastBuild.personalizationActive, stable: !!lastBuild.stable },
        health: () => health.slice()
    });
})();
