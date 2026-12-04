/* =========================================================
   IBR20 — SEARCH SUGGESTIONS (combobox)
   File: assets/js/ibr-search-ui.js   (Phase C)
   Needs: ibr-search.js, store.js (window.IBR). Optional on any page with
   <input role="combobox" aria-controls="..."> marked data-ibr-suggest
   or the catalog search field #search.

   - Suggestions appear from 2 characters, after a short debounce.
   - Shows real products (name + price + link), matching categories and a
     "did you mean" correction. Never lists the whole catalog.
   - Keyboard: ↓/↑ move, Enter opens, Escape closes. Touch friendly.
   - Selecting a category on the catalog page applies the filter in place;
     elsewhere it opens products.html?category=slug.
   ========================================================= */

(function () {
    "use strict";

    if (window.IBRSearchUI) return;

    const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

    function money(value) {
        if (window.IBR && typeof window.IBR.money === "function") return window.IBR.money(value);
        return Number(value).toLocaleString("ar-SA") + " ر.س";
    }

    function finalPrice(product) {
        if (product.price_mode === "quote") return null;
        try {
            const pricing = window.IBR?.getProductPricing?.(product);
            if (pricing && Number.isFinite(Number(pricing.finalPrice)) && Number(pricing.finalPrice) > 0) return Number(pricing.finalPrice);
        } catch (error) { /* ignore */ }
        const p = Number(product.price);
        return Number.isFinite(p) && p > 0 ? p : null;
    }

    function attach(input) {
        if (!input || input.dataset.ibrSuggestReady) return;
        input.dataset.ibrSuggestReady = "1";

        const list = document.getElementById(input.getAttribute("aria-controls"));
        if (!list || !window.IBRSearch) return;

        let index = null;
        let indexSize = -1;
        let categories = [];
        let options = [];
        let active = -1;
        let timer = null;

        window.IBR?.loadCategories?.().then((c) => { categories = c || []; }).catch(() => {});

        function getIndex() {
            const products = window.IBR?.products?.() || [];
            if (!index || indexSize !== products.length) {
                index = window.IBRSearch.buildIndex(products);
                indexSize = products.length;
            }
            return index;
        }

        function close() {
            list.hidden = true;
            list.innerHTML = "";
            options = [];
            active = -1;
            input.setAttribute("aria-expanded", "false");
            input.removeAttribute("aria-activedescendant");
        }

        function setActive(i) {
            options.forEach((o, k) => o.el.setAttribute("aria-selected", String(k === i)));
            active = i;
            if (i >= 0 && options[i]) {
                input.setAttribute("aria-activedescendant", options[i].el.id);
                options[i].el.scrollIntoView({ block: "nearest" });
            } else {
                input.removeAttribute("aria-activedescendant");
            }
        }

        function choose(option) {
            if (!option) return;
            if (option.type === "product") {
                window.location.href = option.href;
            } else if (option.type === "category") {
                const select = document.getElementById("category");
                if (select && document.getElementById("category-tiles")) {
                    input.value = "";
                    select.value = option.slug;
                    select.dispatchEvent(new Event("change"));
                    close();
                } else {
                    window.location.href = "products.html?category=" + encodeURIComponent(option.slug);
                }
            } else if (option.type === "term") {
                input.value = option.term;
                input.dispatchEvent(new Event("input", { bubbles: true }));
                close();
                input.focus();
            }
        }

        function render() {
            const query = input.value.trim();
            if (window.IBRSearch.normalize(query).length < 2) return close();

            const result = window.IBRSearch.suggest(getIndex(), query, categories, 5);
            const items = [];

            if (result.corrected) items.push({ type: "term", term: result.corrected, html: `هل تقصد: <strong>${escapeHTML(result.corrected)}</strong>؟` });
            result.categories.forEach((c) => items.push({ type: "category", slug: c.slug, html: `<span class="ibr-suggest-kind">تصنيف</span> ${escapeHTML(c.name)}` }));
            result.products.forEach((p) => {
                const price = finalPrice(p);
                items.push({
                    type: "product",
                    href: "product.html?" + (p.slug ? "slug=" + encodeURIComponent(p.slug) : "id=" + encodeURIComponent(p.id)),
                    html: `${p.image ? `<img src="${escapeHTML(p.image)}" alt="" loading="lazy" width="44" height="44">` : `<span class="ibr-suggest-thumb" aria-hidden="true"></span>`}
                        <span class="ibr-suggest-name">${escapeHTML(p.name)}</span>
                        <span class="ibr-suggest-price">${price ? escapeHTML(money(price)) : "السعر حسب الاتفاق"}</span>`,
                });
            });

            if (!items.length) {
                list.innerHTML = `<li class="ibr-suggest-empty" role="presentation">لا اقتراحات مطابقة. اضغط Enter لعرض النتائج القريبة.</li>`;
                list.hidden = false;
                input.setAttribute("aria-expanded", "true");
                options = [];
                return;
            }

            list.innerHTML = items.map((item, i) => `<li id="ibr-suggest-${i}" role="option" aria-selected="false" class="ibr-suggest ibr-suggest--${item.type}">${item.html}</li>`).join("");
            options = items.map((item, i) => ({ ...item, el: document.getElementById("ibr-suggest-" + i) }));
            options.forEach((o, i) => {
                o.el.addEventListener("mousedown", (e) => e.preventDefault());
                o.el.addEventListener("click", () => choose(options[i]));
            });
            list.hidden = false;
            input.setAttribute("aria-expanded", "true");
            setActive(-1);
        }

        input.addEventListener("input", () => {
            clearTimeout(timer);
            timer = setTimeout(render, 120);
        });

        input.addEventListener("keydown", (event) => {
            if (list.hidden && event.key === "ArrowDown") { render(); return; }
            if (list.hidden) return;
            if (event.key === "ArrowDown") { event.preventDefault(); if (options.length) setActive((active + 1) % options.length); }
            else if (event.key === "ArrowUp") { event.preventDefault(); if (options.length) setActive(active <= 0 ? options.length - 1 : active - 1); }
            else if (event.key === "Enter") { if (active >= 0) { event.preventDefault(); choose(options[active]); } else close(); }
            else if (event.key === "Escape") { event.preventDefault(); close(); }
        });

        input.addEventListener("blur", () => setTimeout(close, 150));
        input.addEventListener("focus", () => { if (input.value.trim().length >= 2) render(); });
    }

    function init() {
        document.querySelectorAll('#search[role="combobox"], [data-ibr-suggest]').forEach(attach);
    }

    window.IBRSearchUI = Object.freeze({ attach });

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
    else init();
})();
