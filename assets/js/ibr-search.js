/* =========================================================
   IBR20 — SEARCH & INTENT ENGINE
   File: assets/js/ibr-search.js   (Phase C)
   Standalone, no dependencies, no network. Exposes window.IBRSearch
   (and module.exports for the unit tests in Node).

   One engine for the whole store (catalog search, suggestions, the
   furniture advisor and the assistant page). It replaces the literal
   `name.includes(query)` matching; it does not replace
   IBRSmartDiscovery, which keeps ordering the catalog when the
   customer is browsing without a query.

   Pipeline
     raw → normalize (comparison only, display text never changes)
         → tokenize → drop stop/filler words → light Arabic stemming
         → lexicon concepts (synonyms, Saudi wording, English)
         → score every product with weighted field matches
         → controlled fuzzy matching only when exact matching is thin
         → threshold + coverage → sort (score, availability, order)
         → reasons ("why this matched")

   Lexicon concepts are bound to real category slugs. A concept only
   boosts products whose own name/category carries that concept, so a
   synonym never pulls in unrelated products.
   ========================================================= */

(function (root) {
    "use strict";

    /* ---------------- normalization ---------------- */
    const AR_DIGITS = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9", "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };

    function normalize(value) {
        return String(value ?? "")
            .toLowerCase()
            .replace(/[٠-٩۰-۹]/g, (d) => AR_DIGITS[d])
            .replace(/[ً-ٰٟۖ-ۭ]/g, "") // tashkeel
            .replace(/ـ/g, "") // tatweel
            .replace(/[أإآٱ]/g, "ا")
            .replace(/ؤ/g, "و")
            .replace(/ئ/g, "ي")
            .replace(/ى/g, "ي")
            .replace(/ة/g, "ه")
            .replace(/[^\p{L}\p{N}\s-]/gu, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    // words that describe the request, not the product
    const STOP = new Set(("من في على مع عن الى إلى او أو و ثم هذا هذه ذلك التي الذي اللي هل كم ما ماذا شي شيء ابي ابغى ابغا ابا ودي اريد أريد احتاج أحتاج ابحث أبحث عن ابحث_عن بدي عندي يكون تكون لي لـ ل به فيه حق حقت مناسب مناسبه يناسب تناسب افضل أفضل حلو حلوه جميل لو سمحت ممكن ايش وش " +
        "the a an and or for with to of in on i need want looking some any please good best nice").split(/\s+/).map(normalize));

    function stem(token) {
        let t = token;
        if (t.length > 4 && /^(وال|بال|كال|فال)/.test(t)) t = t.slice(3);
        else if (t.length > 4 && t.startsWith("لل")) t = t.slice(2);
        else if (t.length > 3 && t.startsWith("ال")) t = t.slice(2);
        if (t.length > 3 && /ا$/.test(t) && !/^(ا|ي)/.test(t.slice(-2, -1))) t = t.slice(0, -1); // مكتبًا → مكتب
        if (t.length > 4 && /(ات|ين|ون|يه)$/.test(t)) t = t.slice(0, -2);
        else if (t.length > 3 && /ه$/.test(t)) t = t.slice(0, -1);
        if (t.length > 4 && /ي$/.test(t) && !/^كرسي$/.test(t)) t = t.slice(0, -1); // خشبي → خشب
        return t;
    }

    function tokenize(value) {
        return normalize(value)
            .split(" ")
            .map((t) => t.replace(/^-+|-+$/g, ""))
            .filter((t) => t && !STOP.has(t) && !/^[\p{L}]$/u.test(t));
    }

    /* ---------------- lexicon (data only; extend freely) ----------------
       terms: Arabic (MSA + Saudi), common misspellings, English.
       categories: real slugs from the categories table.            */
    const LEXICON = [
        { id: "desk", label: "مكاتب", categories: ["desks"], terms: ["مكتب", "مكاتب", "مكتبي", "طاولة مكتب", "طاولة دراسة", "طاولة مذاكرة", "مكتب دراسة", "مكتب كمبيوتر", "desk", "desks", "office desk", "study desk", "workstation", "computer desk"] },
        { id: "chair", label: "كراسي", categories: ["chairs"], terms: ["كرسي", "كراسي", "كرسى", "كرسيه", "مقعد", "مقاعد", "chair", "chairs", "seat", "stool"] },
        { id: "table", label: "طاولات", categories: ["tables"], terms: ["طاولة", "طاوله", "طاولات", "ترابيزة", "ترابيزه", "طربيزة", "طربيزه", "طاولة قهوة", "طاولة جانبية", "table", "tables", "coffee table", "side table"] },
        { id: "dining", label: "طاولات الطعام", categories: ["tables", "table-chair-sets"], terms: ["سفرة", "سفره", "طاولة طعام", "طاولة اكل", "طاولة سفرة", "dining", "dining table"] },
        { id: "set", label: "أطقم طاولات وكراسي", categories: ["table-chair-sets"], terms: ["طقم", "اطقم", "طقم طاولة", "طاولة مع كراسي", "طاولة وكراسي", "طاولة مع كرسيين", "طاولة وكرسيين", "table set", "table and chairs", "set"] },
        { id: "kids", label: "أثاث الأطفال", categories: ["kids-furniture", "kids-corners", "kids-chairs"], terms: ["اطفال", "أطفال", "طفل", "اطفالي", "اولاد", "بيبي", "رضيع", "صغار", "kids", "kid", "children", "child", "baby"] },
        { id: "plant", label: "حوامل النباتات", categories: ["plant-stands"], terms: ["حامل نبات", "حامل نباتات", "حوامل النباتات", "ستاند نبات", "ستاند زرع", "حامل زرع", "حامل ورد", "نبات", "نباتات", "زرع", "plant", "plants", "plant stand", "planter"] },
        { id: "shelf", label: "رفوف", categories: [], terms: ["رف", "رفوف", "ارفف", "مكتبة كتب", "shelf", "shelves", "bookcase", "bookshelf"] },
        { id: "wood", label: "خشب", categories: [], kind: "material", terms: ["خشب", "خشبي", "خشبيه", "أثاث خشبي", "منتجات خشبية", "wood", "wooden"] },
    ];

    const COLORS = [
        { id: "brown", terms: ["بني", "بنيه", "بنّي", "brown", "walnut", "جوزي"] },
        { id: "white", terms: ["ابيض", "بيضاء", "white"] },
        { id: "black", terms: ["اسود", "سوداء", "black"] },
        { id: "natural", terms: ["طبيعي", "خشبي فاتح", "natural", "oak", "بلوط"] },
        { id: "beige", terms: ["بيج", "beige", "كريمي"] },
    ];

    const ROOMS = [
        { id: "office", label: "مساحة العمل", concepts: ["desk", "chair"], terms: ["مكتب منزلي", "مساحة عمل", "غرفه مكتب", "غرفة مكتبي", "شغل", "عمل", "دراسه", "مذاكره", "office", "work", "study"] },
        { id: "kids-room", label: "غرفة الأطفال", concepts: ["kids"], terms: ["غرفه اطفال", "غرفة الاطفال", "غرفة طفلي", "kids room", "nursery"] },
        { id: "dining-room", label: "مساحة الطعام", concepts: ["dining", "set"], terms: ["غرفه طعام", "مطبخ", "سفره", "dining room", "kitchen"] },
        { id: "living", label: "الصالة والمجلس", concepts: ["table"], terms: ["صاله", "صالون", "مجلس", "معيشه", "living", "living room", "lounge"] },
        { id: "balcony", label: "الشرفة والزوايا", concepts: ["plant"], terms: ["بلكونه", "شرفه", "حديقه", "سطح", "balcony", "garden"] },
    ];

    // descriptive words: used as soft boosts, never required for a match
    const SOFT_WORDS = ["مريح", "مريحه", "عملي", "عمليه", "انيق", "انيقه", "حديث", "عصري", "كلاسيكي", "بسيط", "هادي", "دافي",
        "للعمل", "للدراسه", "للمذاكره", "مساحه", "مساحتي", "غرفه", "غرفتي", "لغرفتي", "لغرفه", "بيتي", "منزلي", "للبيت", "للمنزل",
        "يومي", "استخدام", "comfortable", "practical", "modern", "simple", "elegant", "room", "space", "home"];

    const SIZE = {
        small: ["صغير", "صغيره", "ضيق", "ضيقه", "محدود", "محدوده", "صغيرة", "مساحه صغيره", "مساحه محدوده", "small", "compact", "tiny"],
        large: ["كبير", "كبيره", "واسع", "واسعه", "large", "big"],
    };

    // pre-normalised lookup tables
    const TERM_INDEX = new Map(); // normalized term -> concept id
    const PHRASES = []; // multi-word terms, longest first
    LEXICON.forEach((concept) => {
        concept.terms.forEach((term) => {
            const n = normalize(term);
            if (n.includes(" ")) PHRASES.push({ phrase: n, concept: concept.id });
            else {
                TERM_INDEX.set(n, concept.id);
                TERM_INDEX.set(stem(n), concept.id);
            }
        });
    });
    PHRASES.sort((a, b) => b.phrase.length - a.phrase.length);
    const CONCEPTS = new Map(LEXICON.map((c) => [c.id, c]));
    const SOFT = new Set();
    [...SOFT_WORDS, ...SIZE.small, ...SIZE.large, ...ROOMS.flatMap((r) => r.terms), ...COLORS.flatMap((c) => c.terms)]
        .forEach((w) => normalize(w).split(" ").forEach((p) => { if (p.length > 1 && !TERM_INDEX.has(p)) { SOFT.add(p); SOFT.add(stem(p)); } }));
    const isSoft = (t) => SOFT.has(t) || SOFT.has(stem(t)) || (t.length > 3 && /^ل/.test(t) && SOFT.has(t.slice(1)));

    function conceptsOf(text) {
        const n = " " + normalize(text) + " ";
        const found = new Set();
        PHRASES.forEach(({ phrase, concept }) => { if (n.includes(" " + phrase + " ")) found.add(concept); });
        n.trim().split(" ").forEach((t) => {
            let c = TERM_INDEX.get(t) || TERM_INDEX.get(stem(t));
            if (!c && t.length > 3 && t.startsWith("و")) c = TERM_INDEX.get(t.slice(1)) || TERM_INDEX.get(stem(t.slice(1)));
            if (c) found.add(c);
        });
        return found;
    }

    /* ---------------- intent ---------------- */
    function parseBudget(n) {
        const num = "(\\d{2,6}(?:[.,]\\d+)?)";
        const max = n.match(new RegExp("(?:تحت|اقل من|أقل من|ما يزيد عن|لا يزيد عن|حدود|بحدود|ميزانيتي|ميزانيه|ميزانية|budget|under|below|max|الى|إلى)\\s*" + num)) ||
            n.match(new RegExp(num + "\\s*(?:ريال|ر س|رس|sar|riyal)\\s*(?:او اقل|وأقل|واقل|كحد اقصى|max)?"));
        const min = n.match(new RegExp("(?:فوق|اكثر من|أكثر من|من|over|above|min)\\s*" + num + "\\s*(?:ريال|ر س|رس|sar)?\\s*(?:و ?فوق|فما فوق)?"));
        const between = n.match(new RegExp("بين\\s*" + num + "\\s*(?:و|الى|-)\\s*" + num));
        if (between) return { min: Number(between[1].replace(",", ".")), max: Number(between[2].replace(",", ".")) };
        const out = {};
        if (max) out.max = Number(max[1].replace(",", "."));
        if (min && (!max || min.index !== max.index) && /فوق|اكثر|over|above|min/.test(min[0])) out.min = Number(min[1].replace(",", "."));
        return out.max || out.min ? out : null;
    }

    function parseIntent(query) {
        const n = normalize(query);
        const padded = " " + n + " ";
        const stems = new Set(n.split(" ").flatMap((w) => [w, stem(w)]));
        const has = (terms) => terms.some((t) => {
            const nt = normalize(t);
            return padded.includes(" " + nt + " ") || stems.has(nt) || stems.has(stem(nt)) || (nt.length > 3 && n.includes(nt));
        });
        const concepts = conceptsOf(n);
        const room = ROOMS.find((r) => has(r.terms)) || null;
        if (room) room.concepts.forEach((c) => { if (!concepts.size) concepts.add(c); });
        const colors = COLORS.filter((c) => has(c.terms)).map((c) => c.id);
        const size = has(SIZE.small) ? "small" : has(SIZE.large) ? "large" : null;
        const budget = parseBudget(n);
        const productConcepts = [...concepts].filter((c) => CONCEPTS.get(c)?.kind !== "material");
        const materials = [...concepts].filter((c) => CONCEPTS.get(c)?.kind === "material");

        let kind = "browse";
        if (productConcepts.length && tokenize(query).length <= 2) kind = "product-type";
        if (room || size || budget || colors.length) kind = "need";
        if (/قارن|مقارنه|الفرق|افضل من|vs|versus|compare/.test(n)) kind = "compare";
        if (!productConcepts.length && !room && !budget && !colors.length && !materials.length) kind = tokenize(query).length ? "keyword" : "browse";

        return {
            kind,
            concepts: productConcepts,
            materials,
            room: room ? { id: room.id, label: room.label } : null,
            colors,
            size,
            budget,
            categories: [...new Set(productConcepts.flatMap((c) => CONCEPTS.get(c)?.categories || []))],
        };
    }

    /* ---------------- fuzzy ---------------- */
    function distance(a, b, limit) {
        if (Math.abs(a.length - b.length) > limit) return limit + 1;
        const prev = new Array(b.length + 1); const cur = new Array(b.length + 1); const prev2 = new Array(b.length + 1);
        for (let j = 0; j <= b.length; j++) prev[j] = j;
        for (let i = 1; i <= a.length; i++) {
            cur[0] = i; let rowMin = cur[0];
            for (let j = 1; j <= b.length; j++) {
                const cost = a[i - 1] === b[j - 1] ? 0 : 1;
                cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
                if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
                rowMin = Math.min(rowMin, cur[j]);
            }
            if (rowMin > limit) return limit + 1;
            for (let j = 0; j <= b.length; j++) { prev2[j] = prev[j]; prev[j] = cur[j]; }
        }
        return prev[b.length];
    }

    const fuzzyLimit = (token) => (token.length >= 7 ? 2 : token.length >= 4 ? 1 : 0);

    /* ---------------- index ---------------- */
    function fieldText(product) {
        const spec = product.specifications && typeof product.specifications === "object"
            ? Object.entries(product.specifications).map(([k, v]) => k + " " + (typeof v === "object" ? JSON.stringify(v) : v)).join(" ")
            : "";
        return {
            name: normalize(product.name),
            category: normalize([product.category, product.categoryName, product.categorySlug].filter(Boolean).join(" ")),
            sku: normalize(product.sku).replace(/-/g, ""),
            desc: normalize(product.desc || product.description),
            spec: normalize(spec),
        };
    }

    function buildIndex(products) {
        const docs = (Array.isArray(products) ? products : []).map((product, order) => {
            const f = fieldText(product);
            const nameTokens = f.name.split(" ").filter(Boolean);
            return {
                product, order, f,
                nameTokens,
                nameStems: nameTokens.map(stem),
                concepts: new Set([...conceptsOf(f.name), ...conceptsOf(f.category)]),
                categorySlug: String(product.categorySlug || product.category_slug || "").toLowerCase(),
            };
        });
        const vocabulary = new Set();
        docs.forEach((d) => d.nameTokens.forEach((t) => { if (t.length >= 3) vocabulary.add(t); }));
        return { docs, vocabulary: [...vocabulary] };
    }

    function price(product) {
        const p = Number(product.finalPrice ?? product.price);
        return Number.isFinite(p) ? p : null;
    }

    function available(product) {
        if (product.is_available === false) return false;
        const q = product.inventory_quantity;
        if (q === null || q === undefined || q === "") return true;
        return Number(q) > 0;
    }

    /**
     * @returns {{ results: Array<{product, score, reasons: string[]}>, intent, tokens, corrected: string|null }}
     */
    function search(index, query, options = {}) {
        const idx = index && index.docs ? index : buildIndex(index);
        const raw = String(query ?? "");
        const nq = normalize(raw);
        const tokens = tokenize(raw);
        const intent = parseIntent(raw);
        if (!nq) return { results: [], intent, tokens, corrected: null };

        const skuQuery = nq.replace(/[\s-]/g, "");
        const allWords = tokens.filter((t) => !/^\d+$/.test(t) && !["ريال", "رس", "sar", "تحت", "حدود", "بحدود", "ميزانيه", "ميزانيتي"].includes(t));
        const hard = allWords.filter((t) => !isSoft(t) && !(CONCEPTS.get(TERM_INDEX.get(t) || TERM_INDEX.get(stem(t)))?.kind === "material"));
        // descriptive and material words only count when nothing else was typed
        const meaningful = hard.length ? hard : allWords;
        const softWords = hard.length ? allWords.filter((t) => !hard.includes(t)) : [];
        const tokenConcept = meaningful.map((t) => TERM_INDEX.get(t) || TERM_INDEX.get(stem(t)) || null);
        const phraseConcepts = PHRASES.filter(({ phrase }) => (" " + nq + " ").includes(" " + phrase + " ")).map((p) => p.concept);

        // exact presence of each token anywhere in the catalog → decides fuzzy usage
        const exactAnywhere = meaningful.map((t) => {
            const s = stem(t);
            return idx.docs.some((d) => d.nameStems.includes(s) || d.f.name.includes(t) || d.f.category.includes(t) || d.f.desc.includes(t) || d.f.spec.includes(t));
        });

        const results = [];
        let usedFuzzy = false;

        idx.docs.forEach((d) => {
            let score = 0; let covered = 0; const reasons = new Set();
            const name = d.f.name;

            if (name === nq) { score += 100; reasons.add("name"); }
            else if (name.startsWith(nq) && nq.length >= 2) { score += 60; reasons.add("name"); }
            else if (nq.length >= 3 && name.includes(nq)) { score += 40; reasons.add("name"); }
            if (skuQuery.length >= 3 && d.f.sku && (d.f.sku === skuQuery || d.f.sku.startsWith(skuQuery))) { score += 90; reasons.add("sku"); covered = meaningful.length; }

            meaningful.forEach((t, i) => {
                const s = stem(t); let best = 0; let why = null;
                if (d.nameStems.includes(s) || d.nameTokens.includes(t)) { best = 30; why = "name"; }
                else if (t.length >= 3 && d.nameTokens.some((w) => w.startsWith(t) || w.startsWith(s))) { best = 20; why = "name"; }
                else if (t.length >= 3 && name.includes(s)) { best = 15; why = "name"; }
                const concept = tokenConcept[i];
                if (concept && d.concepts.has(concept) && best < 25) { best = Math.max(best, 25); why = why || "concept"; }
                if (concept && CONCEPTS.get(concept).categories.includes(d.categorySlug) && best < 22) { best = Math.max(best, 22); why = why || "category"; }
                if (!best && t.length >= 3 && d.f.category.includes(s)) { best = 22; why = "category"; }
                if (!best && t.length >= 3 && d.f.spec.includes(s)) { best = 10; why = "spec"; }
                if (!best && t.length >= 3 && d.f.desc.includes(s)) { best = 8; why = "description"; }
                if (!best && !exactAnywhere[i] && fuzzyLimit(t)) {
                    const lim = fuzzyLimit(t);
                    if (d.nameTokens.some((w) => w.length >= 3 && (distance(t, w, lim) <= lim || distance(s, stem(w), lim) <= lim))) { best = 14; why = "fuzzy"; usedFuzzy = true; }
                }
                if (best) { score += best; covered += 1; reasons.add(why); }
            });

            phraseConcepts.forEach((c) => {
                if (d.concepts.has(c) || CONCEPTS.get(c).categories.includes(d.categorySlug)) { score += 35; reasons.add("concept"); }
            });
            softWords.forEach((w) => {
                const s = stem(w);
                if (s.length >= 3 && (name.includes(s) || d.f.desc.includes(s) || d.f.spec.includes(s))) { score += 6; reasons.add(name.includes(s) ? "name" : "description"); }
            });

            const coverage = meaningful.length ? covered / meaningful.length : (score ? 1 : 0);
            if (meaningful.length >= 2 && coverage < 0.5 && score < 60) return;
            if (!score || score + coverage * 10 < (options.minScore ?? 14)) return;

            if (intent.budget) {
                const p = price(d.product);
                if (p !== null && ((intent.budget.max && p > intent.budget.max) || (intent.budget.min && p < intent.budget.min))) return;
                if (p !== null) reasons.add("budget");
            }
            if (options.category && d.categorySlug !== options.category && !(options.categories || []).includes(d.categorySlug)) return;

            score += coverage * 10;
            if (available(d.product)) score += 3;
            results.push({ product: d.product, score: Math.round(score * 10) / 10, reasons: [...reasons], order: d.order });
        });

        results.sort((a, b) => b.score - a.score || a.order - b.order);
        const limit = options.limit || results.length;

        let corrected = null;
        if (!results.length || usedFuzzy) corrected = correct(idx, meaningful);

        // nothing found but a confident correction exists: search it (reported to the UI)
        if (!results.length && corrected && !options._retry) {
            const retry = search(idx, corrected, { ...options, _retry: true });
            if (retry.results.length) return { ...retry, corrected, autoCorrected: true };
        }

        return { results: results.slice(0, limit).map(({ order, ...r }) => r), intent, tokens: meaningful, corrected, autoCorrected: false };
    }

    function correct(idx, tokens) {
        if (!tokens.length) return null;
        let changed = false;
        const out = tokens.map((t) => {
            if (idx.vocabulary.includes(t) || TERM_INDEX.has(t) || TERM_INDEX.has(stem(t))) return t;
            const lim = fuzzyLimit(t);
            if (!lim) return t;
            let best = null; let bestD = lim + 1;
            [...idx.vocabulary, ...TERM_INDEX.keys()].forEach((w) => {
                if (w.includes(" ") || w.length < 3) return;
                const dd = distance(t, w, lim);
                if (dd < bestD) { bestD = dd; best = w; }
            });
            if (best && bestD <= lim) { changed = true; return best; }
            return t;
        });
        return changed ? out.join(" ") : null;
    }

    const REASON_LABELS = {
        name: "يطابق اسم المنتج",
        sku: "يطابق رمز المنتج",
        concept: "من نفس نوع القطعة التي تبحث عنها",
        category: "من التصنيف المناسب",
        spec: "يطابق المواصفات",
        description: "مذكور في الوصف",
        fuzzy: "قريب من الكلمة التي كتبتها",
        budget: "ضمن الميزانية التي ذكرتها",
    };

    function explain(reasons) {
        return (reasons || []).map((r) => REASON_LABELS[r]).filter(Boolean);
    }

    /** Suggestions for a search box: product names, matching categories, correction. */
    function suggest(index, query, categories = [], limit = 5) {
        const nq = normalize(query);
        if (nq.length < 2) return { products: [], categories: [], corrected: null };
        const r = search(index, query, { limit });
        const intent = r.intent;
        const cats = (Array.isArray(categories) ? categories : []).filter((c) => {
            const cn = normalize(c.name) + " " + normalize(c.slug);
            return cn.includes(nq) || intent.categories.includes(String(c.slug));
        }).slice(0, 3);
        return { products: r.results.map((x) => x.product), categories: cats, corrected: r.corrected };
    }

    /** Related concepts for a no-result state (category slugs worth showing). */
    function relatedCategories(query) {
        const intent = parseIntent(query);
        return intent.categories;
    }

    const api = {
        version: "1.0.0",
        normalize, tokenize, stem, parseIntent, buildIndex, search, suggest, explain,
        relatedCategories, conceptsOf, distance, lexicon: LEXICON,
    };

    if (typeof module !== "undefined" && module.exports) module.exports = api;
    if (root) root.IBRSearch = Object.freeze(api);
})(typeof window !== "undefined" ? window : null);
