/* =========================================================
   IBR20 — FURNITURE DECISION ASSISTANT (page UI)
   File: assets/js/ibr-advisor.js   (Phase E)   Page: discover.html
   Short guided questions → 3–5 real products with reasons and caveats.
   Every step can be skipped; results can be shown at any time after the
   first answer. Answers are saved on this device only if the customer ticks
   "احفظ إجاباتي" (IBRContext); a clear button removes them.
   ========================================================= */

(function () {
    "use strict";

    const $ = (id) => document.getElementById(id);
    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

    const STEPS = [
        { id: "type", title: "ما القطعة التي تبحث عنها؟", kind: "single", options: [
            ["desk", "مكتب"], ["chair", "كرسي"], ["dining", "طاولة طعام"], ["set", "طقم طاولة وكراسي"], ["table", "طاولة"], ["kids", "أثاث أطفال"], ["plant", "حامل نباتات"], ["any", "لست متأكداً"]] },
        { id: "room", title: "أين ستستخدمها؟", kind: "single", options: [
            ["office", "مساحة عمل أو دراسة"], ["dining-room", "مساحة الطعام"], ["kids-room", "غرفة أطفال"], ["living", "الصالة أو المجلس"], ["balcony", "شرفة أو زاوية نباتات"]] },
        { id: "budget", title: "ما الحد الأعلى لميزانيتك؟", kind: "budget", hint: "اختياري. نعرض ما يناسب ميزانيتك أولاً، ونوضح إن احتجنا لتجاوزها." },
        { id: "space", title: "كم المساحة المتاحة؟", kind: "space", hint: "اختياري. قِس العرض والعمق بالسنتيمتر. نقارن فقط مع المنتجات التي لها أبعاد مسجلة." },
        { id: "colors", title: "هل تفضّل لوناً معيناً؟", kind: "multi", options: [["brown", "بني"], ["natural", "خشبي طبيعي"], ["white", "أبيض"], ["black", "أسود"], ["beige", "بيج"]],
            hint: "اختياري. نعتمد على اللون المكتوب في بيانات المنتج فقط." },
    ];

    const answers = {};
    let step = 0;
    let catalog = [];
    const selected = new Set();

    function load() {
        const saved = window.IBRContext?.getPreferences?.() || {};
        ["type", "room", "budget", "space", "colors", "kids"].forEach((k) => { if (saved[k] !== undefined) answers[k] = saved[k]; });
        if (Object.keys(saved).length) {
            $("advisor-saved").hidden = false;
            $("advisor-remember").checked = true;
        }
    }

    function persist() {
        if (!$("advisor-remember").checked) return;
        window.IBRContext?.setPreferences?.({ ...answers, kids: answers.type === "kids" || answers.room === "kids-room" }, "user-stated");
        $("advisor-saved").hidden = false;
    }

    function progress() {
        $("advisor-progress").innerHTML = STEPS.map((_, i) => `<li class="${i <= step ? "is-done" : ""}"></li>`).join("");
        $("advisor-progress").setAttribute("aria-label", `السؤال ${step + 1} من ${STEPS.length}`);
    }

    function renderStep() {
        const s = STEPS[step];
        progress();
        let body = "";
        if (s.kind === "single" || s.kind === "multi") {
            const current = answers[s.id];
            body = `<div class="ibr-choice-grid" role="group" aria-labelledby="advisor-q">${s.options.map(([value, label]) => {
                const on = s.kind === "multi" ? (current || []).includes(value) : current === value;
                return `<button type="button" class="ibr-choice" data-value="${value}" aria-pressed="${on}">${esc(label)}</button>`;
            }).join("")}</div>`;
        } else if (s.kind === "budget") {
            body = `<div class="ibr-field-row"><label>الميزانية بالريال<input type="number" id="advisor-budget" inputmode="numeric" min="1" step="1" value="${answers.budget || ""}" placeholder="مثال: 800"></label></div>`;
        } else if (s.kind === "space") {
            body = `<div class="ibr-field-row">
                <label>العرض (سم)<input type="number" id="advisor-w" inputmode="numeric" min="10" value="${answers.space?.width || ""}"></label>
                <label>العمق (سم)<input type="number" id="advisor-d" inputmode="numeric" min="10" value="${answers.space?.depth || ""}"></label></div>`;
        }
        $("advisor-step").innerHTML = `
            <h2 id="advisor-q" tabindex="-1">${esc(s.title)}</h2>
            ${s.hint ? `<p class="ibr-missing">${esc(s.hint)}</p>` : ""}
            ${body}
            <div class="ibr-toolbar" style="margin-top:18px">
                ${step > 0 ? `<button type="button" class="ibr-btn ibr-btn--tertiary" data-nav="back">السابق</button>` : ""}
                <span class="ibr-spacer"></span>
                ${step > 0 ? `<button type="button" class="ibr-btn ibr-btn--secondary" data-nav="results">اعرض النتائج الآن</button>` : ""}
                <button type="button" class="ibr-btn ibr-btn--primary" data-nav="next">${step === STEPS.length - 1 ? "اعرض النتائج" : "التالي"}</button>
            </div>`;
        $("advisor-results").hidden = true;
        $("advisor-step").hidden = false;
        $("advisor-q").focus({ preventScroll: true });
    }

    function collect() {
        const s = STEPS[step];
        if (s.kind === "budget") {
            const v = Number($("advisor-budget")?.value);
            if (v > 0) answers.budget = Math.round(v); else delete answers.budget;
        }
        if (s.kind === "space") {
            const w = Number($("advisor-w")?.value); const d = Number($("advisor-d")?.value);
            if (w > 0 && d > 0) answers.space = { width: Math.round(w), depth: Math.round(d) };
            else delete answers.space;
        }
    }

    function priceText(p) {
        const pricing = window.IBR.getProductPricing(p);
        if (pricing.mode === "quote") return "السعر حسب الاتفاق";
        return pricing.finalPrice > 0 ? window.IBR.money(pricing.finalPrice) : "";
    }

    const productUrl = (p) => "product.html?" + (p.slug ? "slug=" + encodeURIComponent(p.slug) : "id=" + encodeURIComponent(p.id));

    function card(r, i, near) {
        const p = r.product;
        return `<article class="ibr-result-card">
            ${i === 0 && !near ? `<span class="ibr-badge">الأقرب لإجاباتك</span>` : ""}
            ${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" width="320" height="240" loading="lazy">` : ""}
            <h3><a href="${productUrl(p)}">${esc(p.name)}</a></h3>
            <span class="price">${esc(priceText(p))}</span>
            ${r.reasons.length ? `<ul aria-label="لماذا هذا الاقتراح">${r.reasons.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
            ${r.caveats.map((c) => `<p class="caveat">${esc(c)}</p>`).join("")}
            <div class="ibr-compare-actions">
                <a class="ibr-btn ibr-btn--primary" href="${productUrl(p)}">التفاصيل</a>
                <label class="ibr-switch"><input type="checkbox" data-select="${esc(p.id)}" ${selected.has(String(p.id)) ? "checked" : ""}> للمقارنة</label>
            </div>
        </article>`;
    }

    function showResults() {
        collect();
        persist();
        const result = window.IBRAdvisor.recommend(catalog, answers, { limit: 5 });
        const summary = window.IBRAdvisor.describe(answers);
        const relaxedText = { budget: "الميزانية", space: "المساحة", room: "مكان الاستخدام" };
        const host = $("advisor-results");
        $("advisor-step").hidden = true;
        host.hidden = false;

        const stale = window.IBR.getCatalogState().status !== "fresh";
        const aiHref = "ibr-ai.html?q=" + encodeURIComponent((summary ? summary + ". " : "") + "ما الأنسب لي؟");

        host.innerHTML = `
            <h2 id="advisor-results-title" tabindex="-1">${result.picks.length ? "اقتراحات من منتجات المتجر" : "لم نجد تطابقاً كاملاً"}</h2>
            ${summary ? `<p class="ibr-missing">${esc(summary)}.</p>` : ""}
            ${stale ? `<p class="ibr-notice ibr-notice--warning">تعذر تأكيد الأسعار والتوفر الآن؛ النتائج من آخر نسخة محفوظة.</p>` : ""}
            ${result.picks.length ? `<div class="ibr-result-grid">${result.picks.map((r, i) => card(r, i, false)).join("")}</div>` : ""}
            ${result.nearMisses.length ? `
                <h3 style="margin-top:22px">قريبة من طلبك ${result.relaxed.length ? `(بعد التوسع في ${result.relaxed.map((x) => relaxedText[x]).join(" و")})` : ""}</h3>
                <div class="ibr-result-grid">${result.nearMisses.map((r, i) => card(r, i, true)).join("")}</div>` : ""}
            ${!result.picks.length && !result.nearMisses.length ? `<p>لا توجد حالياً منتجات متاحة تطابق هذه الإجابات. جرّب تغيير نوع القطعة أو تصفح كل المنتجات.</p>` : ""}
            <div class="ibr-toolbar" style="margin-top:20px">
                <button type="button" class="ibr-btn ibr-btn--secondary" id="advisor-compare" ${selected.size >= 2 ? "" : "disabled"}>قارن المختار (${selected.size})</button>
                <a class="ibr-btn ibr-btn--secondary" href="${aiHref}">ناقش الخيارات مع مساعد IBR</a>
                <a class="ibr-btn ibr-btn--tertiary" href="products.html">تصفح كل المنتجات</a>
                <span class="ibr-spacer"></span>
                <button type="button" class="ibr-btn ibr-btn--tertiary" data-nav="restart">ابدأ من جديد</button>
            </div>
            <p class="ibr-missing" style="margin-top:12px">الاقتراحات مبنية على بيانات المنتجات المسجلة وإجاباتك فقط، دون أي تقييمات أو أسعار مفترضة.</p>`;
        $("advisor-results-title").focus({ preventScroll: false });
        // no analytics event here: adding event types changes the analytics contract (needs approval)
    }

    function onClick(event) {
        const choice = event.target.closest(".ibr-choice");
        if (choice) {
            const s = STEPS[step];
            const value = choice.dataset.value;
            if (s.kind === "multi") {
                const list = new Set(answers[s.id] || []);
                list.has(value) ? list.delete(value) : list.add(value);
                answers[s.id] = [...list];
                choice.setAttribute("aria-pressed", String(list.has(value)));
            } else {
                answers[s.id] = answers[s.id] === value ? undefined : value;
                if (answers[s.id] === undefined) delete answers[s.id];
                document.querySelectorAll("#advisor-step .ibr-choice").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.value === answers[s.id])));
                // a type that already implies the room skips the room question
                if (s.id === "type" && answers.type) {
                    const implied = { desk: "office", dining: "dining-room", set: "dining-room", kids: "kids-room", plant: "balcony" }[answers.type];
                    if (implied) answers.room = implied;
                }
            }
            return;
        }
        const nav = event.target.closest("[data-nav]")?.dataset.nav;
        if (nav === "next") {
            collect();
            if (step === 0 && answers.room && answers.type && answers.type !== "any" && ["desk", "dining", "set", "kids", "plant"].includes(answers.type)) step = 2;
            else step += 1;
            if (step >= STEPS.length) showResults(); else renderStep();
        } else if (nav === "back") {
            collect();
            step = Math.max(0, step - 1);
            renderStep();
        } else if (nav === "results") {
            showResults();
        } else if (nav === "restart") {
            Object.keys(answers).forEach((k) => delete answers[k]);
            selected.clear();
            step = 0;
            renderStep();
        }
        if (event.target.id === "advisor-compare" && selected.size >= 2) {
            location.href = "compare.html?ids=" + [...selected].slice(0, 4).map(encodeURIComponent).join(",");
        }
        if (event.target.id === "advisor-clear") {
            window.IBRContext?.clear?.();
            $("advisor-saved").hidden = true;
            $("advisor-remember").checked = false;
            window.IBRUI?.notify("حُذفت تفضيلاتك المحفوظة من هذا الجهاز.", { type: "success" });
        }
    }

    function onChange(event) {
        const id = event.target.dataset?.select;
        if (!id) return;
        if (event.target.checked) {
            if (selected.size >= 4) { event.target.checked = false; window.IBRUI?.notify("يمكن مقارنة أربعة منتجات كحد أقصى."); return; }
            selected.add(id);
        } else selected.delete(id);
        const btn = $("advisor-compare");
        if (btn) { btn.disabled = selected.size < 2; btn.textContent = `قارن المختار (${selected.size})`; }
    }

    async function start() {
        $("advisor-step").innerHTML = window.IBRUI.stateHTML({ type: "loading", title: "جاري تحميل المنتجات…" });
        try { catalog = await window.IBR.loadProducts(); } catch (error) { catalog = window.IBR.products() || []; }
        if (!catalog.length) {
            $("advisor-step").innerHTML = window.IBRUI.stateHTML({
                type: "error", title: "تعذر تحميل المنتجات",
                text: "لا يمكن تقديم اقتراحات دون بيانات المنتجات. أعد المحاولة بعد قليل.",
                actions: [{ id: "advisor-retry", label: "إعادة المحاولة", primary: true }],
            });
            document.querySelector('[data-ibr-action="advisor-retry"]')?.addEventListener("click", start);
            return;
        }
        load();
        renderStep();
    }

    document.addEventListener("DOMContentLoaded", () => {
        const root = $("advisor");
        root.addEventListener("click", onClick);
        root.addEventListener("change", onChange);
        $("advisor-remember").addEventListener("change", (e) => { if (e.target.checked) persist(); });
        start();
    });
})();
