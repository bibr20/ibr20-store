/* =========================================================
   IBR20 — COMPARE PAGE
   File: assets/js/ibr-compare.js   (Phase D)
   Page: compare.html  (?ids=uuid,uuid,… optional)

   Source of truth: IBR.loadProducts() (fresh Supabase data, or the cached
   copy with a visible "unconfirmed" notice). The list of products comes from
   ?ids= when present (shared link), otherwise from the wishlist compare list
   (IBRWishlist.compareIds, max 4). Nothing is invented: a missing value is
   shown as "غير مذكور في بيانات المنتج".
   ========================================================= */

(function () {
    "use strict";

    const MAX = 4;
    const MISSING = '<em class="ibr-missing">غير مذكور في بيانات المنتج</em>';
    const $ = (id) => document.getElementById(id);
    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    let ids = [];
    let fromUrl = false;
    let catalog = [];

    function readIds() {
        const param = new URLSearchParams(location.search).get("ids");
        if (param) {
            fromUrl = true;
            return [...new Set(param.split(",").map((s) => s.trim()).filter((s) => UUID.test(s)))].slice(0, MAX);
        }
        return (window.IBRWishlist?.compareIds?.() || []).slice(0, MAX);
    }

    function writeUrl() {
        const url = new URL(location.href);
        if (ids.length) url.searchParams.set("ids", ids.join(","));
        else url.searchParams.delete("ids");
        history.replaceState(null, "", url);
    }

    const productUrl = (p) => "product.html?" + (p.slug ? "slug=" + encodeURIComponent(p.slug) : "id=" + encodeURIComponent(p.id));

    function available(p) {
        if (p.is_available === false) return false;
        const q = p.inventory_quantity;
        return q === null || q === undefined || q === "" || Number(q) > 0;
    }

    function priceHTML(p) {
        const pricing = window.IBR.getProductPricing(p);
        if (pricing.mode === "quote") return "السعر حسب الاتفاق";
        if (!(pricing.finalPrice > 0)) return MISSING;
        const main = window.IBR.money(pricing.finalPrice);
        return pricing.isDiscounted
            ? `<strong>${main}</strong> <del>${window.IBR.money(pricing.basePrice)}</del>`
            : `<strong>${main}</strong>`;
    }

    function dimsText(p) {
        const d = window.IBRProductIntel?.dimensions(p);
        if (!d) return "";
        const parts = [];
        if (d.width !== null) parts.push(`العرض ${d.width} سم`);
        if (d.depth !== null) parts.push(`العمق ${d.depth} سم`);
        if (d.height !== null) parts.push(`الارتفاع ${d.height} سم`);
        return parts.join(" · ");
    }

    function specMap(p) {
        const spec = p.specifications;
        const out = new Map();
        if (Array.isArray(spec)) spec.forEach((r) => r && (r.label || r.name) && out.set(String(r.label || r.name).trim(), String(r.value ?? "").trim()));
        else if (spec && typeof spec === "object") Object.entries(spec).forEach(([k, v]) => out.set(String(k).trim(), typeof v === "object" ? JSON.stringify(v) : String(v ?? "").trim()));
        return out;
    }

    function rows(products) {
        const intel = window.IBRProductIntel;
        const base = [
            { label: "السعر", get: (p) => priceHTML(p), key: (p) => String(window.IBR.getProductPricing(p).finalPrice) },
            { label: "التوفر", get: (p) => (available(p) ? "متوفر" : "غير متوفر حالياً"), key: (p) => String(available(p)) },
            { label: "التصنيف", get: (p) => esc(p.category) || MISSING, key: (p) => p.categorySlug || "" },
            { label: "الأبعاد", get: (p) => esc(dimsText(p)) || MISSING, key: (p) => dimsText(p) },
            { label: "الخامة", get: (p) => esc((intel?.materials(p) || []).join("، ")) || MISSING, key: (p) => (intel?.materials(p) || []).join() },
            { label: "اللون", get: (p) => esc((intel?.colors(p) || []).join("، ")) || MISSING, key: (p) => (intel?.colors(p) || []).join() },
            { label: "رقم المنتج", get: (p) => esc(p.sku) || MISSING, key: (p) => p.sku || "" },
        ];
        const covered = /^(العرض|العمق|الطول|الارتفاع|الابعاد|الأبعاد|الخامة|اللون|width|depth|height|color|material)$/i;
        const specKeys = [];
        products.forEach((p) => specMap(p).forEach((_, k) => { if (!covered.test(k) && !specKeys.includes(k)) specKeys.push(k); }));
        specKeys.slice(0, 12).forEach((k) => base.push({ label: k, get: (p) => esc(specMap(p).get(k)) || MISSING, key: (p) => specMap(p).get(k) || "" }));
        base.push({ label: "الوصف", get: (p) => esc(String(p.desc || p.description || "").slice(0, 220)) || MISSING, key: () => "" });
        return base.map((row) => ({ ...row, diff: new Set(products.map(row.key)).size > 1 }));
    }

    function actionsHTML(p, stale) {
        const canBuy = available(p) && !stale && window.IBR.getProductPricing(p).mode !== "quote";
        return `<div class="ibr-compare-actions">
            ${canBuy ? `<button type="button" class="ibr-btn ibr-btn--primary" data-add="${esc(p.id)}">أضف إلى السلة</button>` : ""}
            <a class="ibr-btn ibr-btn--secondary" href="${productUrl(p)}">التفاصيل</a>
            <button type="button" class="ibr-btn ibr-btn--tertiary" data-remove="${esc(p.id)}" aria-label="إزالة ${esc(p.name)} من المقارنة">إزالة</button>
        </div>`;
    }

    function render() {
        const host = $("compare-content");
        const products = ids.map((id) => catalog.find((p) => String(p.id) === String(id))).filter(Boolean);
        const missingCount = ids.length - products.length;
        const stale = window.IBR.getCatalogState().status !== "fresh";
        $("compare-count").textContent = products.length ? `${products.length} من ${MAX}` : "";

        if (!products.length) {
            host.innerHTML = window.IBRUI.stateHTML({
                type: "empty",
                title: "لا توجد منتجات في المقارنة",
                text: "أضف منتجين أو أكثر من صفحة المنتج بزر «أضف للمقارنة»، أو ابحث عن منتج بالأسفل.",
                actions: [{ href: "products.html", label: "تصفح المنتجات", primary: true }],
            });
            return;
        }

        const list = rows(products);
        const onlyDiff = $("compare-diff").checked;
        const visible = list.filter((r) => !onlyDiff || r.diff);
        const head = (p) => `<div class="ibr-compare-head">
            ${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" width="200" height="150" loading="lazy">` : ""}
            <a class="name" href="${productUrl(p)}">${esc(p.name)}</a>
            ${actionsHTML(p, stale)}</div>`;

        host.innerHTML = `
            ${missingCount > 0 ? `<p class="ibr-notice ibr-notice--warning">${missingCount === 1 ? "منتج واحد" : missingCount + " منتجات"} في المقارنة لم يعد متاحاً في المتجر وأُخفي.</p>` : ""}
            ${products.length === 1 ? `<p class="ibr-notice ibr-notice--info">أضف منتجاً آخر على الأقل لرؤية الفروق.</p>` : ""}
            <div class="ibr-compare-wrap has-cards">
                <table class="ibr-compare-table">
                    <caption class="sr-only">مقارنة ${products.length} منتجات</caption>
                    <thead><tr><td></td>${products.map((p) => `<th scope="col">${head(p)}</th>`).join("")}</tr></thead>
                    <tbody>${visible.map((r) => `<tr class="${r.diff && products.length > 1 ? "is-diff" : ""}"><th scope="row">${esc(r.label)}</th>${products.map((p) => `<td>${r.get(p)}</td>`).join("")}</tr>`).join("")}</tbody>
                </table>
            </div>
            <div class="ibr-compare-cards">
                ${products.map((p) => `<article class="ibr-compare-card">${head(p)}
                    <dl>${visible.map((r) => `<dt class="${r.diff ? "is-diff" : ""}">${esc(r.label)}</dt><dd>${r.get(p)}</dd>`).join("")}</dl>
                </article>`).join("")}
            </div>
            ${onlyDiff && !visible.length ? `<p class="ibr-notice ibr-notice--info">لا توجد فروق في البيانات المتاحة بين هذه المنتجات.</p>` : ""}`;
    }

    function removeId(id) {
        ids = ids.filter((x) => String(x) !== String(id));
        if (window.IBRWishlist?.compareIds?.().includes(String(id))) window.IBRWishlist.toggleCompare(String(id));
        writeUrl();
        render();
        window.IBRUI?.notify("أُزيل المنتج من المقارنة.");
    }

    function addId(product) {
        if (ids.includes(String(product.id))) { window.IBRUI?.notify("المنتج موجود في المقارنة بالفعل."); return; }
        if (ids.length >= MAX) { window.IBRUI?.notify("الحد الأقصى أربعة منتجات. أزل منتجاً أولاً."); return; }
        ids.push(String(product.id));
        if (!fromUrl && window.IBRWishlist?.toggleCompare && !window.IBRWishlist.compareIds().includes(String(product.id))) {
            window.IBRWishlist.toggleCompare(product);
        }
        writeUrl();
        render();
    }

    function setupPicker() {
        const input = $("compare-add");
        const out = $("compare-add-results");
        if (!input || !window.IBRSearch) return;
        let index = null;
        let timer = null;
        input.addEventListener("input", () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                const q = input.value.trim();
                if (!q) { out.innerHTML = ""; return; }
                index = index || window.IBRSearch.buildIndex(catalog);
                const hits = window.IBRSearch.search(index, q, { limit: 6 }).results || [];
                out.innerHTML = hits.length
                    ? hits.map((h) => `<li><button type="button" class="ibr-btn ibr-btn--tertiary" data-pick="${esc(h.product.id)}">${esc(h.product.name)}</button></li>`).join("")
                    : `<li class="ibr-missing">لا توجد نتائج مطابقة.</li>`;
            }, 160);
        });
        out.addEventListener("click", (e) => {
            const id = e.target.closest("[data-pick]")?.dataset.pick;
            const product = catalog.find((p) => String(p.id) === id);
            if (product) { addId(product); input.value = ""; out.innerHTML = ""; }
        });
    }

    async function start() {
        $("compare-content").innerHTML = window.IBRUI.stateHTML({ type: "loading", title: "جاري تحميل بيانات المنتجات…" });
        ids = readIds();
        try {
            catalog = await window.IBR.loadProducts();
        } catch (error) {
            catalog = window.IBR.products() || [];
        }
        if (!catalog.length) {
            $("compare-content").innerHTML = window.IBRUI.stateHTML({
                type: "error",
                title: "تعذر تحميل بيانات المنتجات",
                text: "تحقق من الاتصال ثم أعد المحاولة. قائمة المقارنة محفوظة لديك.",
                actions: [{ id: "compare-retry", label: "إعادة المحاولة", primary: true }],
            });
            document.querySelector('[data-ibr-action="compare-retry"]')?.addEventListener("click", start);
            return;
        }
        render();
    }

    document.addEventListener("click", (e) => {
        const add = e.target.closest("[data-add]");
        if (add) { window.IBR.add(add.dataset.add); return; }
        const rm = e.target.closest("[data-remove]");
        if (rm) removeId(rm.dataset.remove);
    });

    document.addEventListener("DOMContentLoaded", () => {
        $("compare-diff")?.addEventListener("change", render);
        $("compare-copy")?.addEventListener("click", async () => {
            writeUrl();
            try { await navigator.clipboard.writeText(location.href); window.IBRUI.notify("نُسخ رابط المقارنة.", { type: "success" }); }
            catch (error) { window.IBRUI.notify("تعذر النسخ. انسخ الرابط من شريط العنوان."); }
        });
        setupPicker();
        start();
    });
})();
