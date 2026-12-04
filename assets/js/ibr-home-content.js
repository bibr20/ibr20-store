/* =========================================================
   IBR20 — HOME CONTENT LAYER
   File: assets/js/ibr-home-content.js
   Version: 1.0.0

   الطبقة المركزية لمحتوى الصفحة الرئيسية (تفصل الإدارة عن العرض):
     1) جلب المحتوى المنشور:  rpc("get_home_content")
        - الدالة تعيد المنشور والساري فقط (لا مسودات، لا إصدارات سابقة)
        - نعيد تطبيق الجدولة في المتصفح لأن الوقت يمضي أثناء الجلسة
     2) الرجوع الاحتياطي (بالترتيب):
        المنشور الحي ← آخر نسخة منشورة مخزنة (≤ 7 أيام) ← الافتراضي
        الافتراضي = شكل الصفحة الحالي تماماً (لا شيء يختفي أو ينكسر)
     3) تطبيق ترتيب الأقسام وإظهارها وإخفائها ونصوصها وروابطها
        (عناصر index.html الموسومة data-home-section / data-home-text)
     4) وضع المعاينة (?ibr_preview=1 داخل إطار من لوحة الإدارة فقط):
        - يستقبل المسودة عبر postMessage من نفس الأصل
        - يعطّل التحليلات (IBRAnalytics وهمي قبل تحميل الحقيقي)
        - لا يكتب أي تخزين للعميل
   لا يقرأ أي جدول مباشرة ولا يحتاج صلاحيات خاصة.
   ========================================================= */
(function () {
    "use strict";
    if (window.IBRHomeContent) return;

    const S = window.IBRHomeSchema;
    const CACHE_KEY = "ibr-home-content-v1";
    const CACHE_MAX_AGE = 7 * 86400000;
    const FETCH_TIMEOUT = 2500;

    /* ---------------- وضع المعاينة ---------------- */
    const isPreview = (() => {
        try {
            if (new URLSearchParams(location.search).get("ibr_preview") !== "1") return false;
            if (window.parent === window) return false;
            // يجب أن يكون الأصل نفسه (لوحة الإدارة على الموقع نفسه)
            return window.parent.location.origin === location.origin;
        } catch (e) { return false; }
    })();

    if (isPreview) {
        // تعطيل التحليلات بالكامل داخل المعاينة: ibr-analytics.js يتوقف إن وجد IBRAnalytics
        const noop = () => false;
        window.IBRAnalytics = new Proxy({ preview: true }, { get: (t, k) => (k in t ? t[k] : noop) });
        window.__IBR_HOME_PREVIEW = true;
        document.documentElement.setAttribute("data-ibr-preview", "1");
    }

    const health = [];
    const note = (level, code, message) => { health.push({ level, code, message, at: Date.now() }); };

    /* ---------------- مصادر المحتوى ---------------- */
    function defaults() {
        return { homepage: S.defaultHomepage(), campaigns: S.defaultCampaigns(), version: { homepage: null, campaigns: null }, server_time: null };
    }

    function readCache() {
        if (isPreview) return null;
        try {
            const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
            if (!raw || !raw.data || Date.now() - raw.savedAt > CACHE_MAX_AGE) return null;
            return raw.data;
        } catch (e) { return null; }
    }
    function writeCache(data) {
        if (isPreview) return;
        // يُخزن فقط محتوى عام منشور (لا بيانات شخصية)
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data })); } catch (e) { /* التخزين ممتلئ: لا مشكلة */ }
    }

    async function waitForClient() {
        for (let i = 0; i < 20; i++) {
            if (window.supabaseClient && typeof window.supabaseClient.rpc === "function") return window.supabaseClient;
            await new Promise((r) => setTimeout(r, 100));
        }
        return null;
    }

    async function fetchLive() {
        const client = await waitForClient();
        if (!client) throw new Error("Supabase client unavailable");
        const call = client.rpc("get_home_content");
        const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), FETCH_TIMEOUT));
        const { data, error } = await Promise.race([call, timeout]);
        if (error) throw error;
        if (!data || data.success !== true) throw new Error("invalid content payload");
        return { homepage: data.homepage || null, campaigns: data.campaigns || null, version: data.version || {}, server_time: data.server_time || null, bestseller_ids: Array.isArray(data.bestseller_ids) ? data.bestseller_ids : [] };
    }

    /** يحوّل أي مصدر إلى النسخة العامة المطبّعة (الجدولة تُعاد هنا) */
    function finalize(raw, source) {
        const base = defaults();
        const homepage = raw && raw.homepage ? raw.homepage : base.homepage;
        const campaigns = raw && raw.campaigns ? raw.campaigns : base.campaigns;
        const view = S.publicView(homepage, campaigns, Date.now());
        return { ...view, version: (raw && raw.version) || base.version, bestseller_ids: (raw && raw.bestseller_ids) || [], source, persona: raw && raw.persona ? raw.persona : null, loadedAt: Date.now() };
    }

    let current = null;
    const listeners = new Set();
    function publish(content) {
        current = content;
        listeners.forEach((fn) => { try { fn(content); } catch (e) { note("error", "listener", e.message); } });
        try { document.dispatchEvent(new CustomEvent("ibr:home-content", { detail: { source: content.source } })); } catch (e) { /* noop */ }
    }

    const ready = new Promise((resolve) => {
        if (isPreview) {
            // ننتظر المسودة من لوحة الإدارة؛ بعد 4 ثوانٍ نعرض الافتراضي حتى لا تبقى الصفحة فارغة
            let resolved = false;
            const done = (c) => { if (!resolved) { resolved = true; resolve(c); } publish(c); };
            window.addEventListener("message", (event) => {
                if (event.origin !== location.origin || event.source !== window.parent) return;
                const d = event.data;
                if (!d || d.type !== "ibr-home-preview") return;
                done(finalize({ homepage: d.homepage, campaigns: d.campaigns, persona: d.persona || null, bestseller_ids: d.bestseller_ids || [] }, "preview"));
            });
            try { window.parent.postMessage({ type: "ibr-home-preview-ready" }, location.origin); } catch (e) { /* noop */ }
            setTimeout(() => { if (!resolved) done(finalize(null, "default")); }, 4000);
            return;
        }
        const cached = readCache();
        fetchLive()
            .then((raw) => { writeCache(raw); const c = finalize(raw, "live"); publish(c); resolve(c); })
            .catch((error) => {
                note("warning", "content_fetch", `تعذر جلب المحتوى المنشور (${error && error.message}). ${cached ? "استُخدمت آخر نسخة مخزنة." : "استُخدم المحتوى الافتراضي."}`);
                const c = finalize(cached, cached ? "cache" : "default");
                publish(c); resolve(c);
            });
    });

    /* ---------------- تطبيق الأقسام على index.html ---------------- */
    const OFF_CLASS = "ibr-home-off";

    function applySections(content) {
        const hero = document.querySelector("main > .hero");
        const main = hero && hero.parentElement;
        if (!main) return;
        const sections = (content.homepage && content.homepage.sections) || [];
        let anchor = hero;
        sections.forEach((s) => {
            let el = null;
            if (S.SECTION_TYPES[s.type] && S.SECTION_TYPES[s.type].builtin) {
                el = main.querySelector(`[data-home-section="${s.type}"]`);
            } else {
                el = main.querySelector(`[data-home-section-id="${CSS.escape(s.id)}"]`);
                if (!el) {
                    el = document.createElement("section");
                    el.className = `ibr-home-block ibr-home-block--${s.type} wrap`;
                    el.setAttribute("data-home-section", s.type);
                    el.setAttribute("data-home-section-id", s.id);
                    el.setAttribute("data-home-managed", "1");
                }
            }
            if (!el) { note("warning", "section_missing", `القسم "${s.type}" غير موجود في الصفحة`); return; }
            el.classList.toggle(OFF_CLASS, s.visible === false);
            // الترتيب: كل قسم بعد السابق مباشرة (البنر يبقى أولاً دائماً)
            if (anchor.nextElementSibling !== el) anchor.after(el);
            anchor = el;
            applyTexts(el, s);
            if (s.type === "about" && s.settings && s.settings.image) applyAboutImage(s.settings.image);
        });
        // أقسام مُدارة أُزيلت من الوثيقة: تُزال من الصفحة
        main.querySelectorAll('[data-home-managed="1"]').forEach((el) => {
            if (!sections.some((s) => s.id === el.getAttribute("data-home-section-id"))) el.remove();
        });
    }

    function applyTexts(el, section) {
        const texts = section.texts || {};
        Object.entries(texts).forEach(([key, value]) => {
            if (key.endsWith("_url")) return;
            el.querySelectorAll(`[data-home-text="${section.type}.${key}"]`).forEach((node) => { node.textContent = value; });
        });
        Object.entries(texts).forEach(([key, value]) => {
            if (!key.endsWith("_url")) return;
            const url = S.safeUrl(value);
            if (url) el.querySelectorAll(`[data-home-link="${section.type}.${key}"]`).forEach((node) => node.setAttribute("href", url));
        });
    }

    // صورة "من نحن": الافتراضي من home_feature_image (store.js). عند تحديد صورة
    // في لوحة الإدارة تُطبَّق وتبقى حتى لو أكمل store.js التحميل بعدها.
    let aboutObserver = null;
    function applyAboutImage(url) {
        const img = document.getElementById("home-feature-image");
        const placeholder = document.getElementById("home-feature-placeholder");
        const safe = S.safeImage(url);
        if (!img || !safe) return;
        const set = () => { if (img.getAttribute("src") !== safe) img.setAttribute("src", safe); img.style.display = "block"; if (placeholder) placeholder.style.display = "none"; };
        set();
        if (aboutObserver) aboutObserver.disconnect();
        aboutObserver = new MutationObserver(set);
        aboutObserver.observe(img, { attributes: true, attributeFilter: ["src"] });
        img.addEventListener("error", () => note("error", "image_broken", "صورة قسم من نحن لا تعمل"), { once: true });
    }

    function onReady(fn) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn, { once: true }); else fn(); }

    // التطبيق الأول: من النسخة المخزنة فوراً (لمنع اهتزاز الترتيب)، ثم من المنشور
    onReady(() => {
        const early = readCache();
        if (early) { try { applySections(finalize(early, "cache")); } catch (e) { note("error", "apply", e.message); } }
        listeners.add((c) => { try { applySections(c); } catch (e) { note("error", "apply", e.message); } });
        if (current) applySections(current);
    });

    window.IBRHomeContent = Object.freeze({
        version: "1.0.0",
        isPreview,
        ready,
        current: () => current,
        subscribe(fn) { listeners.add(fn); if (current) fn(current); return () => listeners.delete(fn); },
        health: () => health.slice(),
        note
    });
})();
