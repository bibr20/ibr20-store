/* =========================================================
   IBR20 — PRODUCT PAGE EXTRAS (decision support)
   File: assets/js/ibr-product-extras.js   (Phase D)
   Listens to "ibr:product-rendered" from product.html.
   Needs: ibr-product-intel.js, ibr-search.js; optional IBRWishlist, IBR,
   IBRContext, IBRUI. Every block is optional: if data or a module is
   missing the block is simply not shown.

   Blocks
   - Trust strip: payment on delivery, order tracking, WhatsApp (facts only).
   - Compare button (max 4, shared with the wishlist compare list).
   - "Will it fit my space?" — only for products whose specifications
     contain real width and depth. Clearly marked as an estimate.
   - Complementary pieces — explicit type rules, each with its reason.
   ========================================================= */

(function () {
    "use strict";

    if (window.IBRProductExtras) return;

    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const notify = (m, o) => (window.IBRUI ? window.IBRUI.notify(m, o) : null);
    const num = (n) => Number(n).toLocaleString("ar-SA", { maximumFractionDigits: 1 });

    function toCatalogShape(raw) {
        const category = Array.isArray(raw.categories) ? raw.categories[0] : raw.categories;
        return {
            ...raw,
            category: category?.name || raw.category || "",
            categorySlug: category?.slug || raw.categorySlug || "",
            desc: raw.description || raw.desc || "",
        };
    }

    function productUrl(p) {
        return "product.html?" + (p.slug ? "slug=" + encodeURIComponent(p.slug) : "id=" + encodeURIComponent(p.id));
    }

    /* ---------------- trust ---------------- */
    function renderTrust() {
        const host = document.getElementById("ibr-product-trust");
        if (!host) return;
        host.innerHTML = `
            <ul class="ibr-trust" aria-label="معلومات الطلب">
                <li><span aria-hidden="true">✓</span> الدفع عند الاستلام</li>
                <li><span aria-hidden="true">✓</span> <a href="track-order.html">تتبّع طلبك برقم الطلب</a></li>
                <li><span aria-hidden="true">✓</span> <a href="https://wa.me/966595811980" target="_blank" rel="noopener noreferrer">أسئلة قبل الشراء؟ تواصل عبر واتساب</a></li>
            </ul>`;
    }

    /* ---------------- compare ---------------- */
    function renderCompareButton(product) {
        const actions = document.querySelector(".product-detail-actions");
        const wishlist = window.IBRWishlist;
        if (!actions || !wishlist || typeof wishlist.toggleCompare !== "function") return;

        let button = document.getElementById("detail-compare");
        if (!button) {
            button = document.createElement("button");
            button.type = "button";
            button.id = "detail-compare";
            button.className = "detail-compare";
            actions.insertBefore(button, actions.querySelector(".detail-whatsapp") || null);
        }

        const sync = () => {
            const ids = wishlist.compareIds();
            const inCompare = ids.includes(String(product.id));
            button.setAttribute("aria-pressed", String(inCompare));
            button.textContent = inCompare ? `في المقارنة (${ids.length}/${wishlist.maxCompare})` : "أضف للمقارنة";
        };

        button.onclick = () => {
            const result = wishlist.toggleCompare({ ...product, image: product.image || product.product_images?.[0]?.image_url });
            if (!result.ok && result.reason === "max") {
                notify("يمكنك مقارنة أربعة منتجات كحد أقصى. أزل منتجاً من المقارنة أولاً.", { action: { label: "فتح المقارنة", href: "compare.html" } });
            } else if (result.ok && result.inCompare) {
                const saved = result.savedToWishlist ? " وحُفظ في المفضلة." : ".";
                notify(result.count >= 2 ? "أضيف المنتج للمقارنة" + saved : "أضيف المنتج للمقارنة" + saved + " أضف منتجاً آخر لعرض الفروق.", {
                    type: "success",
                    action: result.count >= 2 ? { label: "قارن الآن", href: "compare.html" } : undefined,
                });
            }
            sync();
        };

        sync();
        window.addEventListener("ibr:wishlist-updated", sync);
    }

    /* ---------------- fit check ---------------- */
    function renderFit(host, product) {
        const intel = window.IBRProductIntel;
        const dims = intel?.dimensions(product);
        if (!dims || dims.width === null || dims.depth === null) return "";

        const id = "ibr-fit";
        const html = `
            <section class="product-extra-section ibr-fit" id="${id}" aria-labelledby="${id}-title">
                <h2 id="${id}-title">هل تناسب القطعة مساحتك؟</h2>
                <p class="ibr-fit__dims">أبعاد المنتج حسب بياناته: العرض ${num(dims.width)} سم × العمق ${num(dims.depth)} سم${dims.height ? ` × الارتفاع ${num(dims.height)} سم` : ""}.</p>
                <form class="ibr-fit__form" novalidate>
                    <label>عرض المكان (سم)<input type="number" inputmode="decimal" min="10" max="2000" step="1" name="width" required></label>
                    <label>عمق المكان (سم)<input type="number" inputmode="decimal" min="10" max="2000" step="1" name="depth" required></label>
                    <button type="submit" class="ibr-btn ibr-btn--secondary">تحقق من المقاس</button>
                </form>
                <p class="ibr-fit__result" role="status" aria-live="polite"></p>
                <p class="ibr-fit__note">النتيجة تقديرية تعتمد على الأبعاد المسجلة للمنتج وما أدخلته. قِس المكان فعلياً، واترك مساحة للحركة وفتح الأدراج والأبواب.</p>
            </section>`;
        return { html, bind: () => {
            const form = host.querySelector(".ibr-fit__form");
            const result = host.querySelector(".ibr-fit__result");
            // prefill from the space the customer chose to save in the advisor (read only)
            const saved = window.IBRContext?.getPreferences?.().space;
            if (form && saved && !form.width.value && !form.depth.value) { form.width.value = saved.width; form.depth.value = saved.depth; }
            form?.addEventListener("submit", (event) => {
                event.preventDefault();
                const width = Number(form.width.value);
                const depth = Number(form.depth.value);
                [form.width, form.depth].forEach((i) => window.IBRUI?.clearFieldError(i));
                if (!(width > 0)) { window.IBRUI?.fieldError(form.width, "أدخل عرض المكان بالسنتيمتر."); return; }
                if (!(depth > 0)) { window.IBRUI?.fieldError(form.depth, "أدخل عمق المكان بالسنتيمتر."); return; }
                const fit = intel.fitCheck(product, { width, depth });
                const messages = {
                    fits: `مناسبة: تبقى مساحة تقريبية ${num(fit.free?.width)} سم في العرض و${num(fit.free?.depth)} سم في العمق${fit.rotated ? " (بعد تدوير القطعة)" : ""}.`,
                    tight: `تدخل القطعة، لكن المساحة المتبقية محدودة (${num(fit.free?.width)} سم × ${num(fit.free?.depth)} سم). تأكد من مساحة الحركة.`,
                    "too-big": "القطعة أكبر من المساحة التي أدخلتها. قد يناسبك منتج أصغر.",
                    unknown: "لا تتوفر أبعاد كافية لهذا المنتج للحكم.",
                };
                result.textContent = messages[fit.status];
                result.dataset.status = fit.status;
            });
        } };
    }

    /* ---------------- complementary ---------------- */
    function renderComplements(product) {
        const intel = window.IBRProductIntel;
        const all = window.IBR?.products?.() || [];
        if (!intel || !all.length) return "";
        const { complementary } = intel.related(product, all, { limit: 4 });
        if (!complementary.length) return "";
        return `
            <section class="product-extra-section ibr-complements" aria-labelledby="ibr-complements-title">
                <h2 id="ibr-complements-title">قد يكمل اختيارك</h2>
                <div class="ibr-mini-grid">
                    ${complementary.map(({ product: p, reason }) => `
                        <a class="ibr-mini-card" href="${productUrl(p)}">
                            ${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" width="320" height="240">` : `<span class="ibr-mini-card__ph" aria-hidden="true"></span>`}
                            <strong>${esc(p.name)}</strong>
                            <span class="ibr-mini-card__reason">${esc(reason)}</span>
                        </a>`).join("")}
                </div>
            </section>`;
    }

    function onRendered(event) {
        const raw = event.detail?.product;
        if (!raw) return;
        const product = toCatalogShape(raw);

        renderTrust();
        renderCompareButton(product);

        const host = document.getElementById("ibr-product-extras");
        if (!host) return;

        const fit = renderFit(host, product);
        const draw = () => {
            host.innerHTML = (fit ? fit.html : "") + renderComplements(product);
            fit?.bind?.();
        };
        draw();

        // complementary pieces need the catalog; redraw once it is loaded
        if (!(window.IBR?.products?.() || []).length && window.IBR?.loadProducts) {
            window.IBR.loadProducts().then(draw).catch(() => {});
        }

        try { window.IBRContext?.recordProduct?.(product); } catch (error) { /* optional */ }
    }

    document.addEventListener("ibr:product-rendered", onRendered);
    // the page may have rendered before this file loaded
    if (window.__IBR_PRODUCT_RENDERED) onRendered({ detail: window.__IBR_PRODUCT_RENDERED });
    window.IBRProductExtras = Object.freeze({ version: "1.0.0" });
})();
