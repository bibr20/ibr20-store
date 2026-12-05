/* =========================================================
   IBR20 — IBR AI ⇄ CATALOG BRIDGE (frontend only)
   File: assets/js/ibr-ai-catalog.js   (Phase E)   Page: ibr-ai.html

   - ?q=<text>: puts a suggested question in the message box (never sends).
   - When the customer sends a message that describes furniture (type, room,
     budget, colour…), this file searches the REAL catalog locally with
     IBRSearch and shows up to 4 products in a separate, clearly labelled
     panel "من منتجات المتجر". Prices, availability and links come from the
     catalog itself, so the panel can never show an invented product.
   - Nothing is sent anywhere: the message text stays in the browser, is not
     stored, and the assistant's request/response contract is unchanged.
   - Any failure here hides the panel; the conversation keeps working.
   ========================================================= */

(function () {
    "use strict";

    if (window.IBRAICatalog) return;

    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    let index = null;
    let panel = null;

    const productUrl = (p) => "product.html?" + (p.slug ? "slug=" + encodeURIComponent(p.slug) : "id=" + encodeURIComponent(p.id));

    function available(p) {
        if (p.is_available === false) return false;
        const q = p.inventory_quantity;
        return q === null || q === undefined || q === "" || Number(q) > 0;
    }

    function ensurePanel() {
        if (panel) return panel;
        const composer = document.querySelector(".ai-composer");
        if (!composer) return null;
        panel = document.createElement("section");
        panel.className = "ibr-ai-matches";
        panel.id = "aiCatalogMatches";
        panel.hidden = true;
        panel.setAttribute("aria-live", "polite");
        panel.setAttribute("aria-label", "منتجات من المتجر قد تناسب طلبك");
        composer.parentNode.insertBefore(panel, composer);
        return panel;
    }

    async function catalogIndex() {
        if (index) return index;
        const products = await window.IBR.loadProducts();
        index = window.IBRSearch.buildIndex((products || []).filter(available));
        return index;
    }

    function wantsProducts(intent) {
        return Boolean(intent && (intent.concepts.length || intent.room || intent.budget || intent.colors.length || intent.kind === "compare"));
    }

    async function showMatches(text) {
        const host = ensurePanel();
        if (!host || !window.IBRSearch || !window.IBR) return;
        const intent = window.IBRSearch.parseIntent(text);
        if (!wantsProducts(intent)) return;

        const idx = await catalogIndex();
        const { results } = window.IBRSearch.search(idx, text, { limit: 4 });
        if (!results.length) { host.hidden = true; return; }

        const stale = window.IBR.getCatalogState().status !== "fresh";
        host.innerHTML = `
            <div class="ibr-ai-matches__head">
                <strong>من منتجات المتجر</strong>
                <span>نتائج بحث في الكتالوج حسب رسالتك — منفصلة عن رد المساعد${stale ? "، والأسعار غير مؤكدة الآن" : ""}.</span>
                <button type="button" class="ibr-ai-matches__close" aria-label="إخفاء المنتجات المقترحة">×</button>
            </div>
            <div class="ibr-mini-grid">
                ${results.map(({ product: p, reasons }) => {
                    const pricing = window.IBR.getProductPricing(p);
                    const price = pricing.mode === "quote" ? "السعر حسب الاتفاق" : pricing.finalPrice > 0 ? window.IBR.money(pricing.finalPrice) : "";
                    const why = window.IBRSearch.explain(reasons).slice(0, 1)[0] || "";
                    return `<a class="ibr-mini-card" href="${productUrl(p)}">
                        ${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" width="320" height="240">` : ""}
                        <strong>${esc(p.name)}</strong>
                        ${price ? `<span>${esc(price)}</span>` : ""}
                        ${why ? `<span class="ibr-mini-card__reason">${esc(why)}</span>` : ""}
                    </a>`;
                }).join("")}
            </div>
            <p class="ibr-ai-matches__more"><a href="discover.html">جرّب مستشار الاختيار</a> · <a href="products.html?q=${encodeURIComponent(text.slice(0, 80))}">كل النتائج في المتجر</a></p>`;
        host.hidden = false;
        host.querySelector(".ibr-ai-matches__close").addEventListener("click", () => { host.hidden = true; });
    }

    function prefill() {
        const q = new URLSearchParams(location.search).get("q");
        const input = document.getElementById("aiMessageInput");
        if (!q || !input) return;
        input.value = q.slice(0, 600);
        input.dispatchEvent(new Event("input", { bubbles: true }));
    }

    document.addEventListener("submit", (event) => {
        if (event.target?.id !== "aiMessageForm") return;
        const text = String(document.getElementById("aiMessageInput")?.value || "").trim();
        if (!text) return;
        showMatches(text).catch(() => { if (panel) panel.hidden = true; });
    }, true);

    document.addEventListener("DOMContentLoaded", () => setTimeout(prefill, 0));

    window.IBRAICatalog = Object.freeze({ version: "1.0.0", showMatches });
})();
