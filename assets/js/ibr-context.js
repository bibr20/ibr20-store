/* =========================================================
   IBR20 — CUSTOMER CONTEXT LAYER
   File: assets/js/ibr-context.js   (Phase E)

   One read-only view over what the store ALREADY keeps on this device,
   plus a small store for preferences the customer TYPED themselves
   (advisor answers, space measured on a product page).

   Sources (no duplication — read through their own APIs):
   - IBR.getRecentViews / getCategoryPreferences       (store.js)
   - IBRSmartDiscovery.getPreferences                   (behaviour)
   - IBRWishlist.count / compareIds                     (wishlist.js)
   - cart: "ibr-cart" (read only)
   - stated preferences: NEW additive key "ibr-customer-context-v1"
     { v:1, updatedAt, prefs:{ type, room, budget, space:{width,depth},
       colors[], kids } }  — no name, phone, address or chat text.

   clear(): removes the stated preferences; clear({ behaviour:true }) also
   resets IBRSmartDiscovery through its own reset(). Nothing is sent to a
   server by this file.
   ========================================================= */

(function () {
    "use strict";

    if (window.IBRContext) return;

    const KEY = "ibr-customer-context-v1";
    const ALLOWED = ["type", "room", "budget", "space", "colors", "kids"];

    function read() {
        try {
            const data = JSON.parse(localStorage.getItem(KEY) || "null");
            return data && data.v === 1 && data.prefs && typeof data.prefs === "object" ? data : { v: 1, prefs: {} };
        } catch (error) {
            return { v: 1, prefs: {} };
        }
    }

    function sanitize(partial) {
        const out = {};
        ALLOWED.forEach((key) => {
            if (!(key in partial)) return;
            const value = partial[key];
            if (value === null || value === undefined || value === "") { out[key] = null; return; }
            if (key === "budget") { const n = Number(value); out[key] = Number.isFinite(n) && n > 0 && n < 1e7 ? Math.round(n) : null; return; }
            if (key === "space") {
                const w = Number(value?.width); const d = Number(value?.depth);
                out[key] = w > 0 && d > 0 && w < 5000 && d < 5000 ? { width: Math.round(w), depth: Math.round(d) } : null;
                return;
            }
            if (key === "colors") { out[key] = Array.isArray(value) ? value.map(String).filter((c) => /^[a-z-]{2,20}$/.test(c)).slice(0, 5) : []; return; }
            if (key === "kids") { out[key] = Boolean(value); return; }
            out[key] = /^[a-z-]{2,30}$/.test(String(value)) ? String(value) : null;
        });
        return out;
    }

    function setPreferences(partial, source = "user-stated") {
        if (!partial || typeof partial !== "object") return getPreferences();
        const data = read();
        data.prefs = { ...data.prefs, ...sanitize(partial) };
        Object.keys(data.prefs).forEach((k) => { if (data.prefs[k] === null) delete data.prefs[k]; });
        data.updatedAt = new Date().toISOString();
        data.source = source === "user-stated" ? source : "user-stated";
        try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (error) { /* storage full or blocked */ }
        try { document.dispatchEvent(new CustomEvent("ibr:context-updated", { detail: { prefs: { ...data.prefs } } })); } catch (error) { /* ignore */ }
        return { ...data.prefs };
    }

    function getPreferences() {
        return { ...read().prefs };
    }

    function cartCount() {
        try {
            const items = JSON.parse(localStorage.getItem("ibr-cart") || "[]");
            return Array.isArray(items) ? items.reduce((n, item) => n + (Number(item.qty) || 0), 0) : 0;
        } catch (error) {
            return 0;
        }
    }

    function safe(fn, fallback) {
        try { const v = fn(); return v === undefined ? fallback : v; } catch (error) { return fallback; }
    }

    /** Full read-only snapshot. Every field may be empty. */
    function getContext() {
        return {
            stated: getPreferences(),
            recentViews: safe(() => window.IBR.getRecentViews(), []),
            categoryPreferences: safe(() => window.IBR.getCategoryPreferences(), {}),
            behaviour: safe(() => window.IBRSmartDiscovery.getPreferences(), null),
            wishlistCount: safe(() => window.IBRWishlist.count(), 0),
            compareIds: safe(() => window.IBRWishlist.compareIds(), []),
            cartCount: cartCount(),
        };
    }

    let lastProduct = null;
    function recordProduct(product) {
        // views are already recorded by store.js; we only keep the latest in memory
        lastProduct = product ? { id: product.id, name: product.name, categorySlug: product.categorySlug } : null;
    }

    function clear(options = {}) {
        try { localStorage.removeItem(KEY); } catch (error) { /* ignore */ }
        if (options.behaviour) safe(() => window.IBRSmartDiscovery.reset(), null);
        try { document.dispatchEvent(new CustomEvent("ibr:context-updated", { detail: { prefs: {} } })); } catch (error) { /* ignore */ }
    }

    window.IBRContext = Object.freeze({
        version: "1.0.0", key: KEY,
        getContext, getPreferences, setPreferences, recordProduct, clear,
        lastProduct: () => lastProduct,
    });
})();
