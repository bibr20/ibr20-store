/* =========================================================
   IBR20 — FURNITURE DECISION ASSISTANT (engine)
   File: assets/js/ibr-advisor-engine.js   (Phase E)
   Pure function, no DOM, no network. Used by discover.html (UI) and unit
   tests. Requires IBRSearch and IBRProductIntel.

   recommend(products, answers) →
     { picks:[{product, score, reasons[], caveats[]}],
       nearMisses:[…same, with the reason they were not a direct match],
       relaxed:[constraint names that had to be loosened], total }

   Rules (transparent, deterministic, catalog data only):
   - unavailable products are never recommended;
   - type: required when chosen; a product matches when its name/category
     maps to the chosen concept (IBRSearch lexicon);
   - budget: price ≤ budget, "quote" price passes with a caveat;
   - space: IBRProductIntel.fitCheck; "too-big" is excluded, missing
     dimensions add a caveat ("تحقق من الأبعاد قبل الطلب");
   - colour: a boost only when the colour is written in the product data;
   - the data quality score is NOT used for ranking.
   ========================================================= */

(function (root) {
    "use strict";

    const lib = (name, file) => (root && root[name]) || (typeof require === "function" ? require(file) : null);
    const S = () => lib("IBRSearch", "./ibr-search.js");
    const I = () => lib("IBRProductIntel", "./ibr-product-intel.js");

    const ROOM_TYPES = {
        office: ["desk", "chair"],
        "kids-room": ["kids"],
        "dining-room": ["dining", "set", "chair"],
        living: ["table", "shelf"],
        balcony: ["plant"],
    };

    const TYPE_LABEL = { desk: "مكتب", chair: "كرسي", table: "طاولة", dining: "طاولة طعام", set: "طقم طاولة وكراسي", kids: "أثاث أطفال", plant: "حامل نباتات", shelf: "رف" };
    const COLOR_LABEL = { brown: "بني", white: "أبيض", black: "أسود", natural: "طبيعي", beige: "بيج" };
    const COLOR_FROM_LABEL = { "بني": "brown", "أبيض": "white", "أسود": "black", "طبيعي": "natural", "بيج": "beige" };

    function available(p) {
        if (p.is_available === false) return false;
        const q = p.inventory_quantity;
        return q === null || q === undefined || q === "" || Number(q) > 0;
    }

    function price(p) {
        if (p.price_mode === "quote") return { mode: "quote", value: null };
        const v = Number(p.finalPrice ?? p.price);
        return { mode: "fixed", value: Number.isFinite(v) && v > 0 ? v : null };
    }

    // the category is the most reliable type signal ("كرسي مكتب" is a chair,
    // not a desk); the name is used only when the category maps to nothing.
    function typesOf(p) {
        const lexicon = S()?.lexicon || [];
        const fromCategory = new Set(lexicon.filter((c) => c.kind !== "material" && p.categorySlug && c.categories.includes(p.categorySlug)).map((c) => c.id));
        const fromName = I().typesOf(p);
        if (!fromCategory.size) return fromName;
        // keep name concepts that agree with the category family (e.g. dining for a table)
        // a table is a dining table only when its data says so
        if (fromCategory.has("dining") && !fromName.has("dining") && p.categorySlug !== "table-chair-sets") fromCategory.delete("dining");
        fromName.forEach((t) => { if (t === "dining" || t === "kids") fromCategory.add(t); });
        return fromCategory;
    }

    function evaluate(p, answers) {
        const intel = I();
        const types = typesOf(p);
        const reasons = [];
        const caveats = [];
        const misses = [];
        let score = 0;

        if (answers.type && answers.type !== "any") {
            const ok = types.has(answers.type) || (answers.type === "dining" && types.has("set"));
            if (ok) { score += 40; reasons.push(`من نوع ${TYPE_LABEL[answers.type] || "القطعة"} الذي اخترته`); }
            else misses.push("type");
        }

        if (answers.room && ROOM_TYPES[answers.room]) {
            if (ROOM_TYPES[answers.room].some((t) => types.has(t))) { score += 12; if (!answers.type || answers.type === "any") reasons.push("مناسب للمساحة التي حددتها"); }
            else if (!answers.type || answers.type === "any") misses.push("room");
        }

        if (answers.kids && types.has("kids")) { score += 10; reasons.push("مخصص للأطفال"); }

        const pr = price(p);
        if (answers.budget > 0) {
            if (pr.mode === "quote") caveats.push("السعر حسب الاتفاق؛ استفسر قبل الطلب");
            else if (pr.value === null) caveats.push("السعر غير مسجل");
            else if (pr.value <= answers.budget) { score += 20; reasons.push(`ضمن ميزانيتك (${Math.round(pr.value).toLocaleString("ar-SA")} ر.س)`); }
            else { misses.push("budget"); caveats.push(`أعلى من ميزانيتك بـ ${Math.round(pr.value - answers.budget).toLocaleString("ar-SA")} ر.س`); }
        }

        if (answers.space && answers.space.width > 0 && answers.space.depth > 0) {
            const fit = intel.fitCheck(p, answers.space);
            if (fit.status === "fits") { score += 15; reasons.push("أبعاده المسجلة تناسب المساحة التي أدخلتها"); }
            else if (fit.status === "tight") { score += 5; caveats.push("يدخل في المساحة لكن الحركة حوله محدودة"); }
            else if (fit.status === "too-big") misses.push("space");
            else caveats.push("أبعاده غير مسجلة؛ تحقق منها قبل الطلب");
        }

        if (Array.isArray(answers.colors) && answers.colors.length) {
            const colors = intel.colors(p).map((c) => COLOR_FROM_LABEL[c]).filter(Boolean);
            const hit = answers.colors.find((c) => colors.includes(c));
            if (hit) { score += 8; reasons.push(`لونه ${COLOR_LABEL[hit]} حسب بيانات المنتج`); }
        }

        const materials = intel.materials(p);
        if (materials.length && reasons.length < 4) reasons.push(`الخامة: ${materials.join("، ")}`);
        if (p.is_featured === true) score += 1;

        return { product: p, score, reasons, caveats, misses };
    }

    function recommend(products, answers = {}, options = {}) {
        const limit = options.limit || 5;
        const pool = (products || []).filter(available);
        const scored = pool.map((p) => evaluate(p, answers));
        const order = (a, b) => b.score - a.score || String(a.product.name).localeCompare(String(b.product.name), "ar");

        const picks = scored.filter((r) => !r.misses.length && r.score > 0).sort(order).slice(0, limit);
        const relaxed = [];
        let nearMisses = [];

        if (picks.length < 3) {
            // loosen constraints one at a time, in this order, and say so
            for (const constraint of ["budget", "space", "room"]) {
                const extra = scored.filter((r) => !picks.includes(r) && r.misses.length === 1 && r.misses[0] === constraint).sort(order);
                if (extra.length) {
                    relaxed.push(constraint);
                    nearMisses = nearMisses.concat(extra.slice(0, 3 - Math.min(picks.length, 2)));
                }
                if (picks.length + nearMisses.length >= 3) break;
            }
        }

        return {
            picks: picks.map(({ misses, ...r }) => r),
            nearMisses: nearMisses.slice(0, 3).map(({ misses, ...r }) => ({ ...r, missed: misses[0] })),
            relaxed,
            total: pool.length,
        };
    }

    /** Builds a short Arabic summary of the answers (for the AI hand-off and the results header). */
    function describe(answers = {}) {
        const parts = [];
        if (answers.type && answers.type !== "any") parts.push(`أبحث عن ${TYPE_LABEL[answers.type]}`);
        const rooms = { office: "لمساحة عمل أو دراسة", "kids-room": "لغرفة أطفال", "dining-room": "لمساحة الطعام", living: "للصالة أو المجلس", balcony: "للشرفة أو زاوية نباتات" };
        if (answers.room) parts.push(rooms[answers.room]);
        if (answers.budget) parts.push(`بميزانية حتى ${Number(answers.budget).toLocaleString("ar-SA")} ريال`);
        if (answers.space) parts.push(`والمساحة المتاحة ${answers.space.width}×${answers.space.depth} سم`);
        if (answers.colors?.length) parts.push(`وأفضّل اللون ${answers.colors.map((c) => COLOR_LABEL[c]).join(" أو ")}`);
        return parts.filter(Boolean).join(" ");
    }

    const api = { version: "1.0.0", recommend, describe, evaluate, TYPE_LABEL, COLOR_LABEL, ROOM_TYPES };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    if (root) root.IBRAdvisor = Object.freeze(api);
})(typeof window !== "undefined" ? window : null);
