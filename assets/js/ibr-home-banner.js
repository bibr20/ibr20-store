/* =========================================================
   IBR20 — HOME BANNER (integrated)
   File: assets/js/ibr-home-banner.js

   نفس منطق assets/banner/banner.html لكن البنر أصبح جزءاً من index.html
   مباشرة بدل iframe. الفروق المقصودة فقط:
     1) window.parent → window (الاعتماديات نفسها: IBRHomeContent،
        supabaseClient، حدث ibr:track) لأن البنر صار في الصفحة نفسها.
        وضع المعاينة في لوحة الإدارة يبقى كما هو: اللوحة تفتح
        index.html?ibr_preview=1 داخل iframe، وطبقة المحتوى تكتشف ذلك.
     2) الصور عناصر <img> بدل background-image: الشريحة الأولى بأولوية
        عالية (LCP)، والتالية تُحمّل قبل ظهورها فقط، ولا تُحمّل كل الصور مقدماً.
     3) آخر شرائح صالحة تُحفظ (عناوين صور ونصوص عامة فقط) لتظهر فوراً في
        الزيارة التالية، ثم تُطابَق مع البيانات الحية. لا تخزين في المعاينة.
     4) الإيقاف المؤقت أيضاً عند خروج البنر من الشاشة (توفير معالجة).
   ترتيب المصادر كما هو: بنرات Home CMS ← banner_images ← الصور الاحتياطية.
   ========================================================= */
(function () {
    "use strict";

    const root = document.querySelector("[data-ibr-home-banner]");
    if (!root || root.__ibrHomeBanner) return;
    root.__ibrHomeBanner = true;

    const FALLBACK_IMAGES = [
        "https://edttlagqjrcqccxnbcej.supabase.co/storage/v1/object/public/product-images/IBR-001.jpg",
        "https://edttlagqjrcqccxnbcej.supabase.co/storage/v1/object/public/product-images/IBR-002.jpg",
        "https://edttlagqjrcqccxnbcej.supabase.co/storage/v1/object/public/product-images/IBR-003.jpg",
        "https://edttlagqjrcqccxnbcej.supabase.co/storage/v1/object/public/product-images/IBR-004.jpg",
        "https://edttlagqjrcqccxnbcej.supabase.co/storage/v1/object/public/product-images/IBR-007.jpg",
        "https://edttlagqjrcqccxnbcej.supabase.co/storage/v1/object/public/product-images/IBR-008.jpg",
        "https://edttlagqjrcqccxnbcej.supabase.co/storage/v1/object/public/product-images/IBR-009.jpg"
    ];

    const content = [
        ["هنا تبدأ حكاية ركنه الصغير", "تصاميم تمنح طفلك مساحة قريبة من عالمه."],
        ["مساحة صغيرة لأفكار كبيرة", "مكان للرسم والتعلّم واكتشاف أشياء جديدة."],
        ["لأناقة الخشب.. في عالم طفلك", "تفاصيل خشبية تضيف دفئاً إلى يومه."],
        ["لكل فكرة مساحة تستحقها", "مساحة تساعد طفلك على التعلّم والابتكار."],
        ["تفاصيل تنسجم مع عالم طفلك", "اختيارات تجمع بين البساطة وجمال الخشب."],
        ["اختر ما ينسجم مع منزلك", "تصاميم تتناغم مع المساحة والذوق."],
        ["لحظات صغيرة تصنع ذكريات جميلة", "أثاث يرافق لحظات اللعب والتعلّم."]
    ];

    const $ = (selector) => root.querySelector(selector);
    const hero = $(".ibr-hb");
    const slidesContainer = $("[data-hb-slides]");
    const dotsContainer = $("[data-hb-dots]");
    const title = $("[data-hb-title]");
    const subtitle = $("[data-hb-subtitle]");
    const progress = $("[data-hb-progress]");
    const prevButton = $("[data-hb-prev]");
    const nextButton = $("[data-hb-next]");
    const nav = $("[data-hb-nav]");
    const cta = $("[data-hb-cta]");
    if (!hero || !slidesContainer || !dotsContainer || !title || !subtitle || !progress) return;

    const duration = 10000;
    const MOBILE_MEDIA = "(max-width: 640px)";
    const CACHE_KEY = "ibr-home-banner-v1";
    const CACHE_MAX_AGE = 7 * 86400000;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // المعاينة: نفس شرط ibr-home-content.js، محسوب هنا مبكراً لأن هذا الملف
    // قد يعمل قبل تحميل طبقة المحتوى (async)
    const previewByUrl = (() => {
        try {
            return new URLSearchParams(location.search).get("ibr_preview") === "1" && window.parent !== window;
        } catch (error) { return false; }
    })();
    const isPreview = () => previewByUrl || !!window.__IBR_HOME_PREVIEW ||
        !!(window.IBRHomeContent && window.IBRHomeContent.isPreview);

    let slides = [];
    let dots = [];
    let current = 0;
    let timer = null;
    let startedAt = 0;
    let remaining = duration;
    let touchStartX = 0;
    let touchStartY = 0;
    let imagesLoaded = false;
    let slideData = [];
    let signature = "";

    // أسباب الإيقاف المؤقت: الصفحة مخفية، تفاعل مع شريط التنقل، البنر خارج الشاشة، تقليل الحركة
    const pauseReasons = new Set();
    if (document.hidden) pauseReasons.add("hidden");
    if (reduceMotion) pauseReasons.add("motion");
    const isPaused = () => pauseReasons.size > 0;

    const ctaLabel = cta ? cta.querySelector("span") : null;
    const defaultCta = cta ? { href: cta.getAttribute("href"), text: ctaLabel ? ctaLabel.textContent : "" } : null;

    /* ---------------- الشرائح ---------------- */

    function slideSignature(images) {
        return JSON.stringify(images.map((i) => [i.id || "", i.url, i.mobileUrl || "", i.position || "", i.title || "", i.subtitle || "", i.cta || null]));
    }

    function buildSlide(image, index) {
        const slide = document.createElement("div");
        slide.className = "ibr-hb-slide" + (index === 0 ? " is-active" : "");

        const picture = document.createElement("picture");
        if (image.mobileUrl) {
            const source = document.createElement("source");
            source.media = MOBILE_MEDIA;
            source.setAttribute("data-srcset", image.mobileUrl);
            picture.appendChild(source);
        }

        const img = document.createElement("img");
        img.alt = image.alt || `صورة البنر ${index + 1}`;
        img.decoding = "async";
        img.draggable = false;
        img.setAttribute("data-src", image.url);
        if (image.position) img.style.objectPosition = image.position;
        img.addEventListener("error", () => img.classList.add("is-broken"));
        img.addEventListener("load", () => img.classList.remove("is-broken"));

        picture.appendChild(img);
        slide.appendChild(picture);
        return slide;
    }

    // تحميل صورة شريحة واحدة عند الحاجة فقط
    function loadSlide(index, priority) {
        if (!slides.length) return;
        const slide = slides[(index + slides.length) % slides.length];
        if (!slide || slide.hasAttribute("data-loaded")) return;
        slide.setAttribute("data-loaded", "");
        const img = slide.querySelector("img");
        const source = slide.querySelector("source");
        if (!img) return;
        if (priority) {
            img.setAttribute("fetchpriority", "high");
            img.loading = "eager";
        }
        if (source) source.srcset = source.getAttribute("data-srcset");
        img.src = img.getAttribute("data-src");
    }

    function createSlides(images, source) {
        const nextSignature = slideSignature(images);
        if (imagesLoaded && nextSignature === signature) {
            // البيانات الحية مطابقة لما يُعرض (من التخزين): لا إعادة بناء ولا وميض
            slideData = images;
            return;
        }
        signature = nextSignature;

        slidesContainer.innerHTML = "";
        dotsContainer.innerHTML = "";
        slideData = images;

        images.forEach((image, index) => {
            slidesContainer.appendChild(buildSlide(image, index));

            const dot = document.createElement("button");
            dot.className = "ibr-hb-dot" + (index === 0 ? " is-active" : "");
            dot.type = "button";
            dot.setAttribute("aria-label", `الصورة ${index + 1}`);
            if (index === 0) dot.setAttribute("aria-current", "true");
            dot.addEventListener("click", () => {
                show(index);
                schedule(duration);
            });
            dotsContainer.appendChild(dot);
        });

        slides = [...slidesContainer.querySelectorAll(".ibr-hb-slide")];
        dots = [...dotsContainer.querySelectorAll(".ibr-hb-dot")];
        current = 0;
        loadSlide(0, true);
        show(0);
        schedule(duration);
        imagesLoaded = true;
        root.setAttribute("data-banner-source", source || "");
    }

    function getSlideContent(index) {
        // [Home CMS] نص الشريحة من لوحة الإدارة إن وُجد، وإلا النصوص الحالية
        const item = slideData[index];
        if (item && item.title) return [item.title, item.subtitle || ""];
        return content[index % content.length];
    }

    function applySlideCta(index) {
        if (!cta || !defaultCta) return;
        const item = slideData[index];
        const custom = item && item.cms;
        const visible = !custom || !item.cta || item.cta.visible !== false;
        cta.hidden = !visible;
        if (custom && item.cta && item.cta.text && item.cta.url) {
            // الروابط الداخلية نسبية لجذر الموقع (index.html في الجذر)، فلا حاجة لـ ../../
            cta.setAttribute("href", item.cta.url);
            if (ctaLabel) ctaLabel.textContent = item.cta.text;
        } else {
            cta.setAttribute("href", defaultCta.href);
            if (ctaLabel) ctaLabel.textContent = defaultCta.text;
        }
        cta.setAttribute("data-banner-id", custom ? item.id : "");
    }

    /* ---------------- التحليلات ---------------- */

    // [Home CMS] قياس ظهور البنر ونقره عبر جسر أحداث الصفحة الرئيسية (لا نظام جديد)
    const bannerSeen = new Set();
    function dispatchTrack(detail) {
        try { window.dispatchEvent(new CustomEvent("ibr:track", { detail })); } catch (error) { /* التحليلات لا تعطل البنر */ }
    }
    function trackBanner(event, index) {
        const item = slideData[index];
        if (!item || !item.cms) return;
        try {
            if (isPreview()) return;
            if (event === "home_banner_view") {
                if (bannerSeen.has(item.id) || document.hidden) return;
                bannerSeen.add(item.id);
            }
            const detail = { event, zone: "banner:" + item.id };
            // قد يعمل البنر قبل تحميل ملفات التحليلات في آخر الصفحة: ننتظرها
            if (document.readyState === "loading") {
                document.addEventListener("DOMContentLoaded", () => { if (!isPreview()) dispatchTrack(detail); }, { once: true });
            } else {
                dispatchTrack(detail);
            }
        } catch (error) { /* التحليلات لا تعطل البنر */ }
    }
    if (cta) cta.addEventListener("click", () => trackBanner("home_banner_click", current));

    /* ---------------- العرض والتوقيت ---------------- */

    function resetProgress(time = duration) {
        progress.classList.remove("run");
        progress.style.animation = "none";
        void progress.offsetWidth;
        progress.style.animation = "";
        root.style.setProperty("--ibr-hb-slide-time", `${time}ms`);
        progress.classList.add("run");
    }

    function show(index, time = duration) {
        if (!slides.length) return;

        current = (index + slides.length) % slides.length;
        loadSlide(current, false);

        slides.forEach((slide, i) => slide.classList.toggle("is-active", i === current));
        dots.forEach((dot, i) => {
            const active = i === current;
            dot.classList.toggle("is-active", active);
            if (active) dot.setAttribute("aria-current", "true");
            else dot.removeAttribute("aria-current");
        });

        const text = getSlideContent(current);

        title.style.animation = "none";
        subtitle.style.animation = "none";
        void title.offsetWidth;

        title.textContent = text[0];
        subtitle.textContent = text[1];
        applySlideCta(current);
        trackBanner("home_banner_view", current);

        if (!reduceMotion) {
            title.style.animation = "ibrHbTextIn .85s both";
            subtitle.style.animation = "ibrHbTextIn .95s .08s both";
        }

        // الشريحة التالية فقط تُجهَّز مسبقاً
        if (slides.length > 1) loadSlide(current + 1, false);

        remaining = time;
        startedAt = performance.now();
        resetProgress(time);
        if (isPaused() && !reduceMotion) progress.classList.remove("run");
    }

    function stopTimer() {
        if (timer !== null) window.clearTimeout(timer);
        timer = null;
    }

    function schedule(time = duration) {
        stopTimer();
        if (isPaused() || reduceMotion || slides.length < 2) return;
        startedAt = performance.now();
        timer = window.setTimeout(() => {
            show(current + 1);
            schedule(duration);
        }, time);
    }

    function pause(reason) {
        const wasPaused = isPaused();
        pauseReasons.add(reason);
        if (wasPaused) return;
        if (timer !== null) {
            remaining = Math.max(0, remaining - (performance.now() - startedAt));
        }
        stopTimer();
        progress.classList.remove("run");
    }

    function resume(reason) {
        if (!pauseReasons.has(reason)) return;
        pauseReasons.delete(reason);
        if (isPaused()) return;
        if (!document.hidden && !reduceMotion && slides.length) {
            resetProgress(remaining);
            schedule(remaining);
        }
    }

    function moveNext() {
        if (slides.length < 2) return;
        show(current + 1);
        schedule(duration);
    }

    function movePrev() {
        if (slides.length < 2) return;
        show(current - 1);
        schedule(duration);
    }

    if (prevButton) prevButton.addEventListener("click", movePrev);
    if (nextButton) nextButton.addEventListener("click", moveNext);

    // السحب باليد على الجوال
    hero.addEventListener("touchstart", (event) => {
        if (!event.touches || event.touches.length !== 1) return;
        touchStartX = event.touches[0].clientX;
        touchStartY = event.touches[0].clientY;
    }, { passive: true });

    hero.addEventListener("touchend", (event) => {
        if (!event.changedTouches || !event.changedTouches.length) return;
        const diffX = event.changedTouches[0].clientX - touchStartX;
        const diffY = event.changedTouches[0].clientY - touchStartY;
        if (Math.abs(diffX) < 45 || Math.abs(diffX) < Math.abs(diffY)) return;
        // في صفحة RTL: السحب لليسار يعرض الصورة التالية.
        if (diffX < 0) moveNext();
        else movePrev();
    }, { passive: true });

    document.addEventListener("visibilitychange", () => {
        if (document.hidden) pause("hidden");
        else resume("hidden");
    });

    if (nav) {
        nav.addEventListener("focusin", () => pause("nav"));
        nav.addEventListener("focusout", (event) => {
            if (!nav.contains(event.relatedTarget)) resume("nav");
        });
        nav.addEventListener("pointerenter", () => pause("nav"));
        nav.addEventListener("pointerleave", () => resume("nav"));
    }

    // كان البنر في iframe؛ الآن في الصفحة: لا داعي للتبديل وهو خارج الشاشة
    if ("IntersectionObserver" in window) {
        new IntersectionObserver((entries) => {
            const entry = entries[entries.length - 1];
            if (entry.isIntersecting) resume("offscreen");
            else pause("offscreen");
        }, { threshold: 0 }).observe(root);
    }

    if (reduceMotion) progress.classList.remove("run");

    /* ---------------- التخزين (لزيارة أسرع) ---------------- */

    function readCache() {
        if (previewByUrl) return null;
        try {
            const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
            if (!raw || !Array.isArray(raw.slides) || !raw.slides.length || Date.now() - raw.savedAt > CACHE_MAX_AGE) return null;
            const now = Date.now();
            const valid = raw.slides.filter((s) =>
                s && typeof s.url === "string" && /^https?:\/\//i.test(s.url) &&
                (!s.ends_at || Date.parse(s.ends_at) > now));
            return valid.length ? valid : null;
        } catch (error) { return null; }
    }

    function writeCache(images) {
        if (isPreview()) return;
        try {
            localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), slides: images }));
        } catch (error) { /* التخزين ممتلئ أو معطل: لا مشكلة */ }
    }

    function clearCache() {
        if (isPreview()) return;
        try { localStorage.removeItem(CACHE_KEY); } catch (error) { /* noop */ }
    }

    /* ---------------- مصادر البيانات ---------------- */

    // الصور الاحتياطية حتى لو تعذر الاتصال بقاعدة البيانات
    function loadFallbackImages() {
        createSlides(
            FALLBACK_IMAGES.map((url, index) => ({ url, alt: `أثاث IBR20 - صورة ${index + 1}` })),
            "fallback"
        );
    }

    // انتظار عميل Supabase الذي ينشئه store.js في الصفحة نفسها
    async function getSupabaseClient() {
        for (let attempt = 0; attempt < 24; attempt++) {
            if (window.supabaseClient) return window.supabaseClient;
            await new Promise((resolve) => setTimeout(resolve, 250));
        }
        return null;
    }

    function whenParsed() {
        if (document.readyState !== "loading") return Promise.resolve();
        return new Promise((resolve) => document.addEventListener("DOMContentLoaded", resolve, { once: true }));
    }

    // [Home CMS] البنرات المنشورة من "إدارة الصفحة الرئيسية" لها الأولوية؛
    // إن لم يوجد بنر ساري يعمل المسار الحالي (banner_images ثم الصور الاحتياطية)
    async function loadCmsBanners() {
        try {
            // ibr-home-content.js يُحمَّل في آخر الصفحة؛ ننتظر انتهاء قراءتها
            await whenParsed();
            const host = window;
            if (!host.IBRHomeContent) return false;
            const homeContent = await Promise.race([
                host.IBRHomeContent.ready,
                new Promise((resolve) => setTimeout(() => resolve(null), 3500))
            ]);
            const apply = (c) => {
                const banners = c && c.homepage && Array.isArray(c.homepage.banners) ? c.homepage.banners : [];
                if (!banners.length) return false;
                const images = banners.map((b) => ({
                    cms: true,
                    id: b.id,
                    url: b.image.desktop || b.image.mobile,
                    mobileUrl: b.image.mobile && b.image.mobile !== b.image.desktop ? b.image.mobile : "",
                    alt: b.image.alt || "أثاث IBR20 الخشبي",
                    position: b.image.position,
                    title: b.title,
                    subtitle: b.subtitle,
                    cta: b.cta,
                    ends_at: b.ends_at || null
                }));
                createSlides(images, "cms");
                if (c.source === "live") writeCache(images);
                return true;
            };
            // المعاينة: تحديث فوري عند كل تعديل في لوحة الإدارة
            if (host.IBRHomeContent.isPreview) {
                let first = true;
                host.IBRHomeContent.subscribe((c) => {
                    if (first) { first = false; return; }
                    if (!apply(c)) loadBannerImages();
                });
            }
            return apply(homeContent);
        } catch (error) {
            console.warn("تعذر قراءة بنرات لوحة الإدارة؛ يُستخدم البنر الحالي.", error);
            return false;
        }
    }

    async function loadBannerImages() {
        const client = await getSupabaseClient();

        if (!client) {
            console.warn("لم يتم العثور على عميل Supabase. سيتم عرض الصور الاحتياطية.");
            if (!imagesLoaded) loadFallbackImages();
            return;
        }

        try {
            const { data, error } = await client
                .from("banner_images")
                .select("image_url, alt_text, sort_order")
                .eq("is_active", true)
                .order("sort_order", { ascending: true })
                .order("created_at", { ascending: true });

            if (error) throw error;

            const validImages = (data || []).filter((item) =>
                item.image_url &&
                typeof item.image_url === "string" &&
                /^https?:\/\//i.test(item.image_url)
            );

            if (validImages.length > 0) {
                const images = validImages.map((item) => ({ url: item.image_url, alt: item.alt_text || "أثاث IBR20 الخشبي" }));
                createSlides(images, "banner_images");
                writeCache(images);
            } else {
                console.info("لا توجد صور بنر نشطة حالياً. سيتم عرض الصور الاحتياطية.");
                clearCache();
                loadFallbackImages();
            }
        } catch (error) {
            console.error("تعذر تحميل صور البنر من Supabase:", error);
            if (!imagesLoaded) loadFallbackImages();
        }
    }

    // 1) آخر شرائح صالحة من التخزين تظهر فوراً (أفضل LCP في الزيارات المتكررة)
    const cached = readCache();
    if (cached) createSlides(cached, "cache");

    // 2) ثم البيانات الحية بنفس الأولوية السابقة
    loadCmsBanners().then((used) => { if (!used) loadBannerImages(); });
})();
