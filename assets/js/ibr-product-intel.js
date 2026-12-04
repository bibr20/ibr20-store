/* =========================================================
   IBR20 — PRODUCT INTELLIGENCE
   File: assets/js/ibr-product-intel.js   (Phase D/E)
   Standalone, read-only, no network. Exposes window.IBRProductIntel
   (and module.exports for unit tests).

   Works ONLY from data the catalog really has. Nothing is guessed:
   when a field is missing the result says so (null / "missing").

   - dimensions(product): width/depth/height in cm from `specifications`
     (keys such as العرض/الطول/العمق/الارتفاع/width/depth/height/الأبعاد,
     values like "120 سم", "1.2 م", "120×60×75 cm"). null if not found.
   - fitCheck(product, space): compares the footprint with a room/area the
     customer typed (cm), with a movement margin. "unknown" without data.
   - materials(product) / colors(product): from specifications or name.
   - quality(product): Product Data Quality Score (internal, 0–100) and the
     list of missing fields. Never shown to customers, never used for price,
     availability or ranking.
   - integrity(products): Catalog Integrity Monitor (duplicates, missing
     images, invalid prices, bad slugs, stock contradictions...).
   - related(product, products): relationship graph — similar, complementary
     (explicit type rules only), alternative — each with a reason.
   ========================================================= */

(function (root) {
    "use strict";

    const S = () => (root && root.IBRSearch) || (typeof require === "function" ? require("./ibr-search.js") : null);

    const norm = (v) => {
        const s = S();
        return s ? s.normalize(v) : String(v ?? "").toLowerCase().trim();
    };

    function specEntries(product) {
        const spec = product && product.specifications;
        if (!spec || typeof spec !== "object") return [];
        if (Array.isArray(spec)) {
            return spec.map((row) => row && typeof row === "object"
                ? [row.label ?? row.name ?? row.key ?? "", row.value ?? row.val ?? ""]
                : ["", row]).filter(([k, v]) => k !== "" || v !== "");
        }
        return Object.entries(spec);
    }

    /* ---------------- dimensions ---------------- */
    const AXES = {
        width: ["العرض", "عرض", "width", "w"],
        depth: ["العمق", "عمق", "depth", "d", "الطول", "طول", "length", "l"],
        height: ["الارتفاع", "ارتفاع", "height", "h"],
    };
    const COMBINED = ["الابعاد", "الأبعاد", "ابعاد", "المقاس", "المقاسات", "مقاس", "dimensions", "size", "measurements"];

    function toCm(number, unitText) {
        const u = norm(unitText || "");
        let n = Number(String(number).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(",", "."));
        if (!Number.isFinite(n) || n <= 0) return null;
        if (/(^|\s)(مم|mm|ملم)/.test(u)) n = n / 10;
        else if (/(^|\s)(م|متر|m|meter)(\s|$)/.test(u) && !/سم|cm/.test(u)) n = n * 100;
        return Math.round(n * 10) / 10;
    }

    function parseNumbers(text) {
        const t = String(text ?? "").replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
        const unit = (t.match(/(سم|cm|مم|mm|ملم|متر|م\b|m\b)/i) || [""])[0];
        const nums = (t.match(/\d+(?:[.,]\d+)?/g) || []).map((n) => toCm(n, unit)).filter((n) => n !== null);
        return nums;
    }

    function dimensions(product) {
        const out = { width: null, depth: null, height: null };
        const entries = specEntries(product);
        entries.forEach(([key, value]) => {
            const k = norm(key);
            if (COMBINED.some((c) => k.includes(norm(c)))) {
                const nums = parseNumbers(value);
                if (nums.length >= 2) {
                    out.width = out.width ?? nums[0];
                    out.depth = out.depth ?? nums[1];
                    if (nums[2]) out.height = out.height ?? nums[2];
                }
                return;
            }
            Object.entries(AXES).forEach(([axis, names]) => {
                if (out[axis] !== null) return;
                if (names.some((n) => k === norm(n) || (n.length > 2 && k.includes(norm(n))))) {
                    const nums = parseNumbers(value);
                    if (nums.length) out[axis] = nums[0];
                }
            });
        });
        if (out.width === null && out.depth === null && out.height === null) return null;
        return out;
    }

    /**
     * space: { width, depth } in cm (what the customer measured).
     * margin: free space recommended around the piece (default 60 cm on the
     * usable sides, 0 if the customer chooses "against the wall").
     */
    function fitCheck(product, space, options = {}) {
        const dims = dimensions(product);
        const w = Number(space?.width); const d = Number(space?.depth);
        if (!dims || dims.width === null || dims.depth === null) {
            return { status: "unknown", reason: "missing-dimensions", dims };
        }
        if (!(w > 0) || !(d > 0)) return { status: "unknown", reason: "missing-space", dims };
        const margin = Number.isFinite(options.margin) ? options.margin : 60;
        const fitsRotated = (dims.depth <= w && dims.width <= d);
        const fitsAsIs = (dims.width <= w && dims.depth <= d);
        if (!fitsAsIs && !fitsRotated) {
            return { status: "too-big", dims, space: { width: w, depth: d }, free: null };
        }
        const pw = fitsAsIs ? dims.width : dims.depth;
        const pd = fitsAsIs ? dims.depth : dims.width;
        const free = { width: Math.round((w - pw) * 10) / 10, depth: Math.round((d - pd) * 10) / 10 };
        const comfortable = free.width >= margin || free.depth >= margin;
        return {
            status: comfortable ? "fits" : "tight",
            dims, space: { width: w, depth: d }, free, rotated: !fitsAsIs,
            areaShare: Math.round((pw * pd) / (w * d) * 100),
        };
    }

    /* ---------------- materials / colours ---------------- */
    const MATERIALS = { "زان": "خشب الزان", "صنوبر": "خشب الصنوبر", "بلوط": "خشب البلوط", "جوز": "خشب الجوز", "سنديان": "خشب السنديان", "mdf": "MDF", "ام دي اف": "MDF", "خشب": "خشب", "wood": "خشب", "pine": "خشب الصنوبر", "oak": "خشب البلوط", "beech": "خشب الزان" };
    const COLORS = { "بني": "بني", "ابيض": "أبيض", "اسود": "أسود", "طبيعي": "طبيعي", "بيج": "بيج", "رمادي": "رمادي", "brown": "بني", "white": "أبيض", "black": "أسود", "natural": "طبيعي" };

    function collect(product, dict, keyHints) {
        const found = new Set();
        const scan = (text) => {
            const n = " " + norm(text) + " ";
            const words = new Set(norm(text).split(" ").map((w) => (w.length > 3 && w.startsWith("ال") ? w.slice(2) : w)));
            Object.entries(dict).forEach(([k, label]) => {
                const nk = norm(k);
                if (n.includes(" " + nk + " ") || words.has(nk) || (nk.length > 3 && n.includes(nk))) found.add(label);
            });
        };
        specEntries(product).forEach(([k, v]) => { if (keyHints.some((h) => norm(k).includes(norm(h)))) scan(v); });
        if (!found.size) scan(product?.name);
        return [...found];
    }

    const materials = (p) => {
        const list = collect(p, MATERIALS, ["خامه", "الخامه", "ماده", "material", "wood", "خشب"]);
        return list.length > 1 ? list.filter((m) => m !== "خشب") : list;
    };
    const colors = (p) => collect(p, COLORS, ["لون", "اللون", "color", "colour", "finish", "تشطيب"]);

    /* ---------------- quality score (internal) ---------------- */
    function quality(product) {
        const checks = [
            ["name", 10, String(product?.name || "").trim().split(/\s+/).length >= 2, "اسم واضح"],
            ["description", 15, String(product?.desc || product?.description || "").trim().length >= 80, "وصف لا يقل عن 80 حرفاً"],
            ["image", 20, Boolean(product?.image), "صورة رئيسية"],
            ["gallery", 10, Array.isArray(product?.images) && product.images.length >= 2, "صورتان أو أكثر"],
            ["price", 15, product?.price_mode === "quote" || Number(product?.price) > 0, "سعر صالح أو (حسب الاتفاق)"],
            ["category", 10, Boolean(product?.categorySlug || product?.category_slug), "تصنيف"],
            ["stock", 10, product?.inventory_quantity !== null && product?.inventory_quantity !== undefined && product?.inventory_quantity !== "", "كمية مخزون مسجلة"],
            ["dimensions", 5, Boolean(dimensions(product)), "الأبعاد في المواصفات"],
            ["material", 5, materials(product).length > 0, "الخامة في المواصفات"],
        ];
        let score = 0; const missing = [];
        checks.forEach(([id, weight, ok, label]) => { if (ok) score += weight; else missing.push({ id, label }); });
        return { score, missing };
    }

    /* ---------------- integrity monitor ---------------- */
    function integrity(products, categories = []) {
        const issues = [];
        const add = (severity, code, product, detail) => issues.push({ severity, code, id: product?.id ?? null, name: product?.name ?? "", detail });
        const seen = { slug: new Map(), sku: new Map(), name: new Map() };
        const catSlugs = new Set((categories || []).map((c) => c.slug));
        (products || []).forEach((p) => {
            ["slug", "sku"].forEach((field) => {
                const v = String(p[field] || "").trim().toLowerCase();
                if (!v) { if (field === "slug") add("medium", "missing-slug", p, "المنتج بلا slug، فالرابط يعتمد على المعرّف فقط"); return; }
                if (seen[field].has(v)) add("high", "duplicate-" + field, p, `مكرر مع ${seen[field].get(v)}`);
                else seen[field].set(v, p.id);
            });
            const n = norm(p.name);
            if (n && seen.name.has(n)) add("medium", "duplicate-name", p, `الاسم مكرر مع ${seen.name.get(n)}`); else if (n) seen.name.set(n, p.id);
            if (!p.image) add("high", "missing-image", p, "لا توجد صورة");
            else if (!/^https:\/\//.test(p.image)) add("medium", "insecure-image", p, "رابط صورة ليس https");
            if (p.price_mode !== "quote" && !(Number(p.price) > 0)) add("critical", "invalid-price", p, "سعر غير صالح لمنتج بسعر ثابت");
            if (p.slug && !/^[a-z0-9؀-ۿ-]+$/i.test(p.slug)) add("low", "slug-format", p, "slug يحتوي رموزاً غير متوقعة");
            if (catSlugs.size && p.categorySlug && !catSlugs.has(p.categorySlug)) add("medium", "unknown-category", p, "تصنيف غير موجود في جدول التصنيفات");
            if (!p.categorySlug) add("medium", "missing-category", p, "بلا تصنيف");
            if (p.is_available !== false && p.inventory_quantity !== null && p.inventory_quantity !== undefined && Number(p.inventory_quantity) <= 0) add("high", "available-without-stock", p, "معروض كمتاح والمخزون صفر");
            if (p.discount_enabled && p.discount_ends_at && Date.parse(p.discount_ends_at) < Date.now()) add("low", "expired-discount", p, "خصم منتهٍ ما زال مفعّلاً");
            if (String(p.desc || p.description || "").trim().length < 20) add("low", "short-description", p, "وصف قصير جداً");
        });
        const order = { critical: 0, high: 1, medium: 2, low: 3 };
        issues.sort((a, b) => order[a.severity] - order[b.severity]);
        return issues;
    }

    /* ---------------- relationship graph ---------------- */
    // explicit, conservative complement rules between product types (concept ids from IBRSearch)
    const COMPLEMENTS = {
        desk: { with: ["chair"], reason: "كرسي يُستخدم مع المكتب" },
        chair: { with: ["desk"], reason: "مكتب يُستخدم مع الكرسي" },
        dining: { with: ["chair"], reason: "كراسي تُستخدم مع طاولة الطعام" },
    };

    function typesOf(product) {
        const s = S();
        if (!s) return new Set();
        return s.conceptsOf([product.name, product.category, product.categorySlug].filter(Boolean).join(" "));
    }

    function priceOf(p) {
        const n = Number(p?.finalPrice ?? p?.price);
        return Number.isFinite(n) && n > 0 ? n : null;
    }

    function isAvailable(p) {
        if (p.is_available === false) return false;
        const q = p.inventory_quantity;
        return q === null || q === undefined || q === "" || Number(q) > 0;
    }

    function related(product, products, options = {}) {
        if (!product) return { similar: [], complementary: [], alternatives: [] };
        const myTypes = typesOf(product);
        const myPrice = priceOf(product);
        const others = (products || []).filter((p) => String(p.id) !== String(product.id) && isAvailable(p));
        const limit = options.limit || 4;

        const similar = others.filter((p) => p.categorySlug && p.categorySlug === product.categorySlug)
            .map((p) => {
                const pr = priceOf(p);
                const close = myPrice && pr ? Math.abs(pr - myPrice) / myPrice <= 0.3 : false;
                return { product: p, score: close ? 2 : 1, reason: close ? "من نفس التصنيف وبسعر قريب" : "من نفس التصنيف" };
            }).sort((a, b) => b.score - a.score).slice(0, limit);

        const wanted = new Map();
        myTypes.forEach((t) => { const rule = COMPLEMENTS[t]; if (rule) rule.with.forEach((w) => wanted.set(w, rule.reason)); });
        const complementary = wanted.size
            ? others.filter((p) => { const t = typesOf(p); return !t.has("set") && [...t].some((x) => wanted.has(x)) && !similar.some((s) => s.product === p); })
                .map((p) => ({ product: p, reason: wanted.get([...typesOf(p)].find((t) => wanted.has(t))) })).slice(0, limit)
            : [];

        const alternatives = others.filter((p) => [...typesOf(p)].some((t) => myTypes.has(t)) && p.categorySlug !== product.categorySlug)
            .map((p) => ({ product: p, reason: "بديل من نوع القطعة نفسه" })).slice(0, limit);

        return { similar, complementary, alternatives };
    }

    const api = { version: "1.0.0", dimensions, fitCheck, materials, colors, quality, integrity, related, typesOf };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    if (root) root.IBRProductIntel = Object.freeze(api);
})(typeof window !== "undefined" ? window : null);
