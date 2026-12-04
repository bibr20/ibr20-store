/* =========================================================
   IBR20 — HOME MERCHANDISING ENGINE (pure)
   File: assets/js/ibr-home-merchandising.js
   Version: 1.0.0

   يحسب محتوى الأشرطة الثلاثة وأقسام المنتجات دون أي اتصال بالشبكة
   ودون أي تخزين. كل المدخلات تُمرَّر له:
     - products: نفس IBR.products() (لا طلب منتجات إضافي)
     - content: النسخة العامة من وثيقة الحملات (IBRHomeSchema.publicView)
     - signals: إشارات الاهتمام من المحركات القائمة
         IBRSmartDiscovery.getPreferences() + اهتمامات store.js
       (المحرك لا يكتب أي اهتمام؛ لا نظام اهتمامات موازٍ)
     - pricing: IBR.getProductPricing (الخصم الحقيقي بتواريخه)

   آلية التخصيص:
     1) درجة كل تصنيف = درجة IBRSmartDiscovery (متلاشية زمنياً)
        + إشارات store.js موزونة بنصف عمر قابل للضبط
        (سلة/مفضلة = إشارة قوية، مشاهدة = إشارة عادية).
     2) لا تخصيص قبل الحد الأدنى من الإشارات (min_signals).
     3) لا يتجاوز تصنيف واحد max_category_share من الجزء الشخصي.
     4) "قلّل هذا النوع" يستبعد التصنيف من الجزء الشخصي.
     5) المنتجات المكملة لما في السلة/المفضلة تأخذ دفعة (IBRProductIntel).

   آلية الحملات والبدائل (fallback) لكل شريط:
     حملة نشطة بأعلى أولوية للشريط ← مصدر الشريط نفسه ←
     مميز ← خصم حقيقي ← جديد ← بقية المتاح. لا يبقى شريط فارغ
     ما دام في المتجر منتج متاح.

   منع التكرار: الشريط الأول يحجز أولاً ثم الثاني ثم الثالث ثم أقسام
   المنتجات. غير المتاح وغير النشط لا يدخل أبداً.
   ========================================================= */
(function (root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.IBRHomeMerch = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
    "use strict";

    const DAY = 86400000;

    /* نفس قاعدة store.js:isProductAvailable + is_active */
    function isAvailable(p) {
        if (!p || !p.id) return false;
        if (p.is_active === false || p.is_available === false) return false;
        const q = p.inventory_quantity;
        if (q !== null && q !== undefined && q !== "") { const n = Number(q); if (Number.isFinite(n) && n <= 0) return false; }
        return true;
    }
    const stockOf = (p) => { const q = p.inventory_quantity; if (q === null || q === undefined || q === "") return null; const n = Number(q); return Number.isFinite(n) ? n : null; };
    const ts = (v) => { const t = v ? Date.parse(v) : NaN; return Number.isFinite(t) ? t : 0; };

    /** تجزئة ثابتة (لتنويع هادئ ثابت داخل الجلسة) */
    function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

    /* ---------------- حل مصدر المنتجات ---------------- */
    function resolveSource(source, pool, ctx) {
        const src = source || { type: "featured" };
        const byId = ctx.byId;
        const newest = (a, b) => ts(b.created_at) - ts(a.created_at);
        switch (src.type) {
            case "manual": return (src.product_ids || []).map((id) => byId.get(String(id))).filter(Boolean).filter((p) => pool.has(p));
            case "category": return [...pool].filter((p) => p.categorySlug === src.category_slug).sort(newest);
            case "new": return [...pool].sort(newest);
            case "featured": return [...pool].filter((p) => p.is_featured === true).sort(newest);
            case "discount": return [...pool].filter((p) => { try { return !!(ctx.pricing && ctx.pricing(p).isDiscounted); } catch (e) { return false; } }).sort(newest);
            case "bestseller": return (ctx.bestsellerIds || []).map((id) => byId.get(String(id))).filter((p) => p && pool.has(p));
            case "clearance": return [...pool].filter((p) => { const s = stockOf(p); return s !== null && s > 0 && s <= 3; }).sort((a, b) => stockOf(a) - stockOf(b));
            default: return [];
        }
    }
    const FALLBACK_CHAIN = ["featured", "discount", "new"];

    /* ---------------- الاهتمامات ---------------- */
    /**
     * signals = {
     *   discovery: {categories:{slug:score}, eventsCount} | null,
     *   interests: [{id, categorySlug, type:"cart"|"saved"|"purchase"|..., createdAt}],
     *   views: [{id, categorySlug, viewedAt}],
     *   less: [slug], cartIds:[id], wishlistIds:[id]
     * }
     */
    function interestProfile(signals, settings, now) {
        const s = signals || {};
        const half = Math.max(1, settings.recency_half_life_days) * DAY;
        const maxAge = settings.max_signal_age_days * DAY;
        const strong = settings.strong_signal_counts_as;
        const scores = {};
        let count = 0;
        const add = (slug, w, at) => {
            if (!slug) return;
            const age = at ? now - at : 0;
            if (age > maxAge) return;
            scores[slug] = (scores[slug] || 0) + w * Math.pow(0.5, Math.max(0, age) / half);
        };
        (s.views || []).forEach((v) => { const at = ts(v.viewedAt); if (!at || now - at <= maxAge) { count += 1; add(v.categorySlug, 1, at); } });
        (s.interests || []).forEach((i) => {
            const at = ts(i.createdAt);
            if (at && now - at > maxAge) return;
            const w = i.type === "purchase" ? strong * 1.5 : (i.type === "cart" || i.type === "saved") ? strong : 1;
            count += w >= strong ? strong : 1;
            add(i.categorySlug, w, at);
        });
        const d = s.discovery && s.discovery.categories && typeof s.discovery.categories === "object" ? s.discovery.categories : null;
        if (d) {
            // درجات IBRSmartDiscovery متلاشية زمنياً أصلاً؛ نطبّعها إلى مقياس مقارب
            const vals = Object.values(d).map((x) => (typeof x === "object" && x ? Number(x.score) : Number(x))).filter(Number.isFinite);
            const max = Math.max(1, ...vals);
            Object.entries(d).forEach(([slug, v]) => { const n = typeof v === "object" && v ? Number(v.score) : Number(v); if (Number.isFinite(n) && n > 0) scores[slug] = (scores[slug] || 0) + (n / max) * strong; });
            count += Math.min(20, Number(s.discovery.eventsCount) || 0);
        }
        const less = new Set(s.less || []);
        less.forEach((slug) => { delete scores[slug]; });
        const ranked = Object.entries(scores).filter(([, v]) => v > 0.05).sort((a, b) => b[1] - a[1]);
        const top = ranked.length ? ranked[0][1] : 0;
        const normalized = Object.fromEntries(ranked.map(([k, v]) => [k, top ? v / top : 0]));
        return { scores: normalized, topCategories: ranked.slice(0, 3).map(([k]) => k), signalCount: Math.round(count), less, enough: count >= settings.min_signals && ranked.length > 0 };
    }

    /* ---------------- القائمة الشخصية ---------------- */
    function personalCandidates(pool, profile, ctx, settings, seed) {
        const cart = new Set((ctx.signals && ctx.signals.cartIds || []).map(String));
        const complementBoost = new Map();
        if (typeof ctx.complementsOf === "function") {
            const anchors = [...cart, ...((ctx.signals && ctx.signals.wishlistIds) || []).map(String)].slice(0, 6);
            anchors.forEach((id) => { const p = ctx.byId.get(id); if (!p) return; try { (ctx.complementsOf(p) || []).forEach((c) => { if (c && c.id) complementBoost.set(String(c.id), 0.6); }); } catch (e) { /* محرك مساند فقط */ } });
        }
        const list = [...pool]
            .filter((p) => !cart.has(String(p.id)) && !profile.less.has(p.categorySlug))
            .map((p) => {
                const cat = profile.scores[p.categorySlug] || 0;
                const comp = complementBoost.get(String(p.id)) || 0;
                const score = cat + comp + (p.is_featured ? 0.05 : 0) + (hash(seed + p.id) % 1000) / 100000;
                return { p, score, source: comp && comp >= cat ? "complement" : "personal" };
            })
            .filter((x) => x.score > 0.06)
            .sort((a, b) => b.score - a.score);
        return list;
    }

    /* ---------------- اختيار الحملة لكل شريط ---------------- */
    function pickCampaign(railId, campaigns, profile, freq, now) {
        const eligible = (campaigns || []).filter((c) => (c.rails || []).includes(railId))
            .filter((c) => !c.target_interest || (profile.enough && profile.topCategories.includes(c.target_interest)))
            .filter((c) => {
                if (!c.frequency_cap) return true;
                const hits = ((freq && freq[c.id]) || []).filter((t) => now - t < c.frequency_cap.days * DAY);
                return hits.length < c.frequency_cap.max;
            })
            .sort((a, b) => (b.priority - a.priority) || (ts(b.starts_at) - ts(a.starts_at)) || String(a.name).localeCompare(String(b.name)));
        return eligible[0] || null;
    }

    /** دمج متوازن: يحافظ على ترتيب كل قائمة ويوزع الشخصي بالتساوي، ويبدأ بالإداري */
    function interleave(admin, personal, n) {
        const out = [];
        let a = 0, p = 0;
        const pCount = Math.min(personal.length, n - Math.min(admin.length, n));
        for (let i = 0; i < n; i++) {
            const wantP = p < pCount && (a >= admin.length || (i > 0 && (p + 1) / pCount <= (i + 1) / n));
            if (wantP) out.push(personal[p++]); else if (a < admin.length) out.push(admin[a++]); else if (p < personal.length) out.push(personal[p++]);
        }
        return out.filter(Boolean);
    }

    /**
     * build({products, content, signals, pricing, bestsellerIds, complementsOf,
     *        freq, recovery, now, seed, sections})
     * → { rails:[...], sections:{id:[...]}, used:Set, profile, personalizationActive }
     */
    function build(input) {
        const now = input.now || Date.now();
        const content = input.content || {};
        const settings = content.settings || {};
                // منتجات أخفتها الإدارة من الصفحة الرئيسية فقط (تبقى ظاهرة في المتجر)
        const hidden = new Set((input.hiddenIds || []).map(String));
        const all = (input.products || []).filter((p) => isAvailable(p) && !hidden.has(String(p.id)));
        const byId = new Map(all.map((p) => [String(p.id), p]));
        const ctx = { byId, pricing: input.pricing, bestsellerIds: input.bestsellerIds || [], complementsOf: input.complementsOf, signals: input.signals || {} };
        const profile = interestProfile(input.signals, settings, now);
        const personalizationActive = settings.personalization_enabled !== false && profile.enough;
        const seed = String(input.seed || "ibr");
        const used = new Set();
                const take = (p) => { if (settings.dedupe_across_rails !== false) used.add(String(p.id)); };
        // المنتجات التي اختارها المدير يدوياً لأقسام ظاهرة محجوزة لها (لا تأخذها الأشرطة)
        const reserved = new Set();
        (input.sections || []).forEach((s) => { if (s.type === "products" && s.visible !== false && s.settings && s.settings.source && s.settings.source.type === "manual") (s.settings.source.product_ids || []).forEach((id) => { if (byId.has(String(id))) reserved.add(String(id)); }); });
        const free = (own) => new Set(all.filter((p) => !used.has(String(p.id)) && (!reserved.has(String(p.id)) || (own && own.has(String(p.id))))));

        // استعادة الاهتمام: منتج في المفضلة لم يُشترَ، مرة كل 7 أيام، بحد أقصى منتج واحد
        let recoveryItem = null;
        if (settings.recovery_enabled !== false && personalizationActive) {
            const shown = input.recovery || {};
            const cart = new Set(((input.signals && input.signals.cartIds) || []).map(String));
            const id = ((input.signals && input.signals.wishlistIds) || []).map(String).find((x) => byId.has(x) && !cart.has(x) && !(shown[x] && now - shown[x] < 7 * DAY));
            if (id) recoveryItem = byId.get(id);
        }

        const rails = [];
        (content.rails || []).forEach((rail) => {
            if (rail.visible === false || rail.enabled === false) return;
            const n = rail.count || 8;
            const campaign = pickCampaign(rail.id, content.campaigns, profile, input.freq, now);
            const pool = free();
            // 1) القائمة الإدارية: الحملة أولاً ثم مصدر الشريط ثم البدائل
            const adminItems = [];
            const pushAdmin = (list, source, campaignId) => list.forEach((p) => { if (adminItems.length < n && pool.has(p) && !adminItems.some((x) => x.product === p)) adminItems.push({ product: p, source, campaign_id: campaignId }); });
            const excluded = new Set([...(rail.exclude_ids || []), ...((campaign && campaign.exclude_ids) || [])].map(String));
            if (campaign) {
                const max = Math.min(n, campaign.max_products || n);
                const items = [...(campaign.pinned_ids || []).map((id) => byId.get(String(id))).filter(Boolean), ...resolveSource(campaign.source, pool, ctx)]
                    .filter((p) => !excluded.has(String(p.id)));
                pushAdmin(items.slice(0, max), "campaign", campaign.id);
            }
            pushAdmin(resolveSource(rail.source, pool, ctx).filter((p) => !excluded.has(String(p.id))), "admin", null);
            const adminFill = () => { for (const t of FALLBACK_CHAIN) { if (adminItems.length >= n) break; pushAdmin(resolveSource({ type: t }, pool, ctx).filter((p) => !excluded.has(String(p.id))), "fallback", null); } pushAdmin([...pool].filter((p) => !excluded.has(String(p.id))).sort((a, b) => ts(b.created_at) - ts(a.created_at)), "fallback", null); };

            // 2) النسب
            const locked = !!(campaign && campaign.locked);
            const ratio = Math.max(0, Math.min(100, rail.admin_ratio));
            let personalWanted = personalizationActive && !locked ? Math.min(n - Math.round((n * ratio) / 100), settings.max_personal_per_rail ?? n) : 0;
            personalWanted = Math.max(0, personalWanted);
            const adminWanted = n - personalWanted;

            // 3) القائمة الشخصية مع سقف التصنيف الواحد
            const personal = [];
            if (personalWanted > 0) {
                const cap = Math.max(1, Math.floor((personalWanted * (settings.max_category_share || 50)) / 100));
                const perCat = {};
                if (recoveryItem && pool.has(recoveryItem) && !excluded.has(String(recoveryItem.id))) { personal.push({ product: recoveryItem, source: "recovery", campaign_id: null }); perCat[recoveryItem.categorySlug] = 1; recoveryItem = null; }
                for (const c of personalCandidates(pool, profile, ctx, settings, seed + rail.id)) {
                    if (personal.length >= personalWanted) break;
                    if (excluded.has(String(c.p.id)) || personal.some((x) => x.product === c.p)) continue;
                    const k = c.p.categorySlug || "_";
                    if ((perCat[k] || 0) >= cap) continue;
                    perCat[k] = (perCat[k] || 0) + 1;
                    personal.push({ product: c.p, source: c.source, campaign_id: null });
                }
            }
            // الإداري يأخذ حصته؛ ما ينقص من الشخصي يُعوَّض بالإداري (لا مساحات فارغة)
            if (adminItems.length < adminWanted + (personalWanted - personal.length)) adminFill();
            const adminTake = adminItems.filter((x) => !personal.some((y) => y.product === x.product)).slice(0, n - personal.length);
            const items = interleave(adminTake, personal, n);
            items.forEach((x) => take(x.product));
            rails.push({
                                id: rail.id,
                title: (campaign && campaign.title) || (!personalizationActive && rail.new_visitor_title ? rail.new_visitor_title : rail.title),
                description: (campaign && campaign.description) || (!personalizationActive && rail.new_visitor_title ? rail.new_visitor_description : rail.description),
                cta: campaign && campaign.cta && campaign.cta.text && campaign.cta.url ? campaign.cta : rail.cta, style: rail.style,
                campaign: campaign ? { id: campaign.id, name: campaign.name, type: campaign.type } : null,
                items, mix: { admin: items.filter((x) => !["personal", "complement", "recovery"].includes(x.source)).length, personal: items.filter((x) => ["personal", "complement", "recovery"].includes(x.source)).length }
            });
        });

        // أقسام المنتجات الإدارية في وثيقة الصفحة الرئيسية (بعد الأشرطة)
        const sections = {};
        (input.sections || []).forEach((s) => {
            if (s.type !== "products" || s.visible === false) return;
            const n = s.settings.count || 8;
                        const manual = s.settings.source && s.settings.source.type === "manual";
            const pool = free(manual ? new Set((s.settings.source.product_ids || []).map(String)) : null);
            const ex = new Set((s.settings.exclude_ids || []).map(String));
            const list = [];
            const push = (arr, source) => arr.forEach((p) => { if (list.length < n && pool.has(p) && !ex.has(String(p.id)) && !list.some((x) => x.product === p)) list.push({ product: p, source, campaign_id: null }); });
            push(resolveSource(s.settings.source, pool, ctx), "admin");
                        // القسم اليدوي يعرض اختيار المدير فقط (إن لم يبقَ منه شيء متاح يُخفى القسم)
            if (!manual && list.length < Math.min(n, 2)) { for (const t of FALLBACK_CHAIN) push(resolveSource({ type: t }, pool, ctx), "fallback"); }
            list.forEach((x) => take(x.product));
            sections[s.id] = list;
        });

        return { rails, sections, used, profile: { topCategories: profile.topCategories, signalCount: profile.signalCount, enough: profile.enough }, personalizationActive };
    }

    return Object.freeze({ version: "1.0.0", isAvailable, resolveSource, interestProfile, pickCampaign, interleave, build, hash });
});
