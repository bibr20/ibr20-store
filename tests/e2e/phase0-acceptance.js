#!/usr/bin/env node
/* =========================================================
   IBR20 — Phase 0 acceptance tests (Playwright, offline)

   usage:  node tests/e2e/phase0-acceptance.js [site-root] [--json out.json]
   needs:  npm i playwright && npx playwright install chromium

   Safety: every request outside localhost is intercepted. Supabase is
   replaced by tests/fixtures/supabase-stub.js (synthetic data, names end
   with "(اختبار)"). No real order, review, analytics or AI request is sent.
   ========================================================= */
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");

function loadPlaywright() {
    for (const id of ["playwright", "/opt/node22/lib/node_modules/playwright"]) {
        try { return require(id); } catch (error) { /* next */ }
    }
    throw new Error("Playwright is not installed (npm i playwright)");
}

const { chromium } = loadPlaywright();
const ROOT = path.resolve(process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : path.join(__dirname, "..", ".."));
const JSON_OUT = process.argv.includes("--json") ? process.argv[process.argv.indexOf("--json") + 1] : null;
const STUB = fs.readFileSync(path.join(__dirname, "..", "fixtures", "supabase-stub.js"), "utf8");
const STUB_ESM = STUB + "\nexport const createClient = (...args) => window.supabase.createClient(...args);\nexport default { createClient };\n";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const PORT = 8790;
const BASE = `http://localhost:${PORT}/`;
const PAGES = fs.readdirSync(ROOT).filter((f) => f.endsWith(".html")).sort();
const PRODUCT_ID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const pageUrl = (p) => (p === "product.html" ? `product.html?id=${PRODUCT_ID(1)}` : p);
const VIEWPORTS = {
    desktop: { width: 1366, height: 900 },
    mobile: { width: 390, height: 844, isMobile: true, hasTouch: true },
    small: { width: 320, height: 640, isMobile: true, hasTouch: true },
};
const FAKE_SAMPLE = /كرسي أطفال خشبي|طاولة مع كرسيين|kids-chair/;

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json" };
const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (p === "/") p = "/index.html";
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); return res.end("not found");
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
});

const results = [];
function record(id, name, scope, ok, detail = "") {
    results.push({ id, name, scope, ok: Boolean(ok), detail: String(detail).slice(0, 400) });
}

/**
 * opts: viewport, mode ("ok"|"error"), cdn ("stub"|"block"),
 *       storage: {key: value} seeded before page scripts, consent: "granted"|"denied"|null|undefined(=denied, banner suppressed)
 */
async function openPage(browser, url, opts = {}) {
    const vp = VIEWPORTS[opts.viewport || "desktop"];
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch, locale: "ar-SA" });
    const seed = { ...(opts.storage || {}) };
    if (opts.consent !== null) {
        const decision = opts.consent || "denied";
        seed["ibr-analytics-consent-v1"] = decision;
        seed["ibr-analytics-consent-meta-v1"] = JSON.stringify({ decision, policyVersion: "1.0.0", decidedAt: "2026-12-01T00:00:00Z" });
    }
    await ctx.addInitScript(({ mode, seed, welcome }) => {
        window.__IBR_STUB_MODE = mode;
        try {
            if (!sessionStorage.getItem("__seeded")) {
                Object.entries(seed).forEach(([k, v]) => localStorage.setItem(k, v));
                sessionStorage.setItem("__seeded", "1");
            }
            if (!welcome) sessionStorage.setItem("ibr-welcome-shown-v2", "1");
        } catch (error) { /* ignore */ }
    }, { mode: opts.mode || "ok", seed, welcome: !!opts.welcome });
    const page = await ctx.newPage();
    const log = { pageErrors: [], consoleErrors: [], local404: [], analyticsPosts: 0, aiCalls: 0, external: new Set() };
    await page.route("**/*", (route) => {
        const u = route.request().url();
        if (u.startsWith(BASE)) return route.continue();
        const host = new URL(u).host; log.external.add(host);
        if (/supabase-js@2\/\+esm/.test(u)) return opts.cdn === "block" ? route.abort() : route.fulfill({ contentType: "text/javascript", body: STUB_ESM });
        if (/supabase-js@2/.test(u)) return opts.cdn === "block" ? route.abort() : route.fulfill({ contentType: "text/javascript", body: STUB });
        if (host === "img.test") return route.fulfill({ contentType: "image/png", body: PNG });
        if (/functions\/v1\/ibr-analytics/.test(u)) { log.analyticsPosts++; return route.fulfill({ status: 204, body: "" }); }
        if (/functions\/v1\/ibr-agentic-ai/.test(u)) { log.aiCalls++; return route.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false,"error":{"code":"TEST_OFFLINE"}}' }); }
        return route.abort();
    });
    page.on("pageerror", (e) => log.pageErrors.push(e.message));
    page.on("console", (m) => {
        if (m.type() !== "error") return;
        const where = (m.location() && m.location().url) || "";
        const text = m.text();
        if (/Failed to load resource/.test(text) && !where.startsWith(BASE)) return; // blocked external
        if (/net::ERR_FAILED|ERR_BLOCKED/.test(text)) return;
        log.consoleErrors.push(text);
    });
    page.on("response", (r) => { if (r.url().startsWith(BASE) && r.status() >= 400) log.local404.push(r.status() + " " + decodeURIComponent(r.url().slice(BASE.length))); });
    page.on("dialog", (d) => { log.lastDialog = d.message(); d.accept(); });
    await page.goto(BASE + url, { waitUntil: "load" });
    await page.waitForTimeout(opts.wait || 900);
    return { ctx, page, log };
}

const visible = (page, sel) => page.evaluate((s) => {
    const el = document.querySelector(s); if (!el) return false;
    const st = getComputedStyle(el); const r = el.getBoundingClientRect();
    return st.display !== "none" && st.visibility !== "hidden" && r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth;
}, sel);

/* ---------------------------------------------------------------- 1. menu */
async function testMenus(browser) {
    for (const p of PAGES) {
        const { ctx, page, log } = await openPage(browser, pageUrl(p), { viewport: "mobile" });
        const steps = [];
        try {
            const toggle = "[data-nav-toggle]";
            if (!(await visible(page, toggle))) throw new Error("toggle not visible");
            if (await visible(page, "#ibrMainNav")) throw new Error("drawer visible before opening");
            const state = () => page.evaluate(() => ({
                open: document.getElementById("ibrMainNav").classList.contains("open"),
                aria: document.querySelector("[data-nav-toggle]").getAttribute("aria-expanded"),
                lock: document.body.classList.contains("ibr-nav-open") && getComputedStyle(document.body).overflow === "hidden",
                focusIn: document.getElementById("ibrMainNav").contains(document.activeElement),
                focusToggle: document.activeElement === document.querySelector("[data-nav-toggle]"),
            }));
            const openIt = async () => { await page.click(toggle); await page.waitForTimeout(350); const s = await state(); if (!(s.open && s.aria === "true" && s.lock && await visible(page, "#ibrMainNav"))) throw new Error("open failed " + JSON.stringify(s)); return s; };
            const shut = async (how) => { await page.waitForTimeout(350); const s = await state(); if (s.open || s.aria !== "false" || s.lock) throw new Error(how + " did not close " + JSON.stringify(s)); return s; };

            let s = await openIt(); steps.push("open:focusInside=" + s.focusIn); if (!s.focusIn) throw new Error("focus not moved into drawer");
            // all links of the drawer are visible inside the viewport or reachable by internal scroll
            const geo = await page.evaluate(() => { const n = document.getElementById("ibrMainNav"); const r = n.getBoundingClientRect(); return { right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, vw: innerWidth, scrollable: n.scrollHeight <= n.clientHeight + 1 || getComputedStyle(n).overflowY !== "visible", links: n.querySelectorAll("a[href]").length }; });
            if (geo.right < geo.vw - 1 || geo.bottom < geo.vh - 2 || !geo.scrollable) throw new Error("drawer geometry " + JSON.stringify(geo));
            steps.push(`drawer right-anchored, full height (${geo.top}-${geo.bottom}), links=${geo.links}`);
            await page.keyboard.press("Escape"); s = await shut("Escape"); if (!s.focusToggle) throw new Error("focus not returned to toggle"); steps.push("Escape+focus return");
            await openIt(); await page.click(toggle); await shut("toggle"); steps.push("toggle");
            await openIt(); await page.mouse.click(10, 500); await shut("backdrop"); steps.push("backdrop");
            await openIt();
            await page.evaluate(() => { const a = document.querySelector("#ibrMainNav a[href]"); a.addEventListener("click", (e) => e.preventDefault(), { once: true }); a.click(); });
            await shut("link"); steps.push("link");
            // tab trap
            await openIt();
            for (let i = 0; i < 25; i++) await page.keyboard.press("Tab");
            const trapped = await page.evaluate(() => document.getElementById("ibrMainNav").contains(document.activeElement) || document.activeElement === document.querySelector("[data-nav-toggle]"));
            if (!trapped) throw new Error("focus escaped drawer");
            steps.push("focus trap");
            await page.keyboard.press("Escape");
            record("T1", "Mobile menu: open/close by toggle, backdrop, Escape, link; scroll lock; focus", p + " @390", true, steps.join(", "));
        } catch (error) {
            record("T1", "Mobile menu: open/close by toggle, backdrop, Escape, link; scroll lock; focus", p + " @390", false, error.message + " | " + steps.join(", "));
        }
        await ctx.close();

        // desktop dropdowns
        const d = await openPage(browser, pageUrl(p), { viewport: "desktop" });
        try {
            if (!(await visible(d.page, "#ibrMainNav"))) throw new Error("nav hidden on desktop");
            if (await d.page.evaluate(() => document.querySelector("[data-nav-toggle]").getBoundingClientRect().width) > 0) throw new Error("mobile toggle visible on desktop");
            const groups = await d.page.$$(".site-header .nav-group-toggle");
            for (const g of groups) {
                await g.click(); await d.page.waitForTimeout(250);
                const ok = await d.page.evaluate(() => { const grp = document.querySelector(".site-header .nav-group.is-open"); if (!grp) return false; const m = grp.querySelector(".nav-submenu"); return getComputedStyle(m).visibility === "visible" && grp.querySelector(".nav-group-toggle").getAttribute("aria-expanded") === "true"; });
                if (!ok) throw new Error("dropdown did not open by click");
                await d.page.keyboard.press("Escape"); await d.page.waitForTimeout(250);
                if (await d.page.evaluate(() => !!document.querySelector(".site-header .nav-group.is-open"))) throw new Error("Escape did not close dropdown");
            }
            const current = await d.page.evaluate(() => [...document.querySelectorAll('#ibrMainNav a[aria-current="page"]')].map((a) => a.getAttribute("href")));
            record("T1", "Desktop menu: visible, dropdowns open by click and close by Escape, current page marked", p + " @1366", true, "aria-current=" + (current.join(",") || "none (page not in menu)"));
        } catch (error) {
            record("T1", "Desktop menu: visible, dropdowns open by click and close by Escape, current page marked", p + " @1366", false, error.message);
        }
        await d.ctx.close();
    }
}

/* ------------------------------------------- 2,3,4,11. links, errors, 404, overflow */
async function testPagesHealth(browser) {
    for (const vpName of ["desktop", "mobile", "small"]) {
        for (const p of PAGES) {
            const urls = p === "product.html" ? [pageUrl(p), "product.html?slug=test-product-3", "product.html?id=" + PRODUCT_ID(999)] : [p];
            for (const url of urls) {
                const { ctx, page, log } = await openPage(browser, url, { viewport: vpName, wait: 1200 });
                const info = await page.evaluate(() => {
                    const links = [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
                    const overflow = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth;
                    return { links, overflow, fake: /كرسي أطفال خشبي|طاولة مع كرسيين/.test(document.body.innerText) };
                });
                const scope = `${url} @${VIEWPORTS[vpName].width}`;
                if (vpName !== "small") {
                    record("T3", "No uncaught JavaScript errors", scope, log.pageErrors.length === 0, [...new Set(log.pageErrors)].join(" | "));
                    if (log.consoleErrors.length) record("T3i", "Info: handled errors logged with console.error", scope, true, [...new Set(log.consoleErrors)].join(" | "));
                    record("T4", "No local file returns 404", scope, log.local404.length === 0, [...new Set(log.local404)].join(" | "));
                }
                record("T11", "No horizontal overflow", scope, info.overflow <= 1, "overflow=" + info.overflow + "px");
                if (vpName === "desktop") {
                    const broken = [...new Set(info.links)].filter((h) => h && !/^(https?:|mailto:|tel:|#|javascript:|\/\/)/.test(h) && !h.includes("${"))
                        .map((h) => decodeURIComponent(h.split("#")[0].split("?")[0])).filter((h) => h && !fs.existsSync(path.join(ROOT, h)));
                    record("T2", "Internal links point to existing files", scope, broken.length === 0, broken.join(", ") || `${info.links.length} links checked`);
                    record("T5", "No invented sample products on screen", scope, !info.fake, info.fake ? "sample product names visible" : "");
                }
                await ctx.close();
            }
        }
    }
}

/* ------------------------------------------- 5,6. Supabase down, cached data */
function cachedCatalog() {
    const product = (n, name, price) => ({ id: PRODUCT_ID(n), name: name + " (نسخة محفوظة)", slug: "test-product-" + n, category: "المكاتب", categorySlug: "desks", price, compare_at_price: null, price_mode: "fixed", discount_enabled: false, discount_type: null, discount_value: 0, desc: "نسخة محفوظة للاختبار", image: "https://img.test/p" + n + ".png", images: ["https://img.test/p" + n + ".png"], sku: "TST-" + n, inventory_quantity: 5, is_active: true, is_available: true, is_featured: true, specifications: {} });
    return JSON.stringify([product(1, "مكتب خشبي صغير", 450), product(2, "كرسي مكتب خشبي", 220)]);
}

async function testOffline(browser) {
    const cart = JSON.stringify([{ id: PRODUCT_ID(1), qty: 1 }]);
    for (const [label, opts] of [["library blocked", { cdn: "block" }], ["API error", { mode: "error" }]]) {
        for (const p of ["index.html", "cart.html", "order.html", "products.html"]) {
            const { ctx, page, log } = await openPage(browser, p, { ...opts, storage: { "ibr-cart": cart }, wait: 1300 });
            const s = await page.evaluate(() => ({
                notice: document.getElementById("ibr-catalog-notice")?.className || "",
                text: document.body.innerText,
                state: window.IBR?.getCatalogState?.().status,
                submitDisabled: document.getElementById("order-submit")?.disabled,
                cart: localStorage.getItem("ibr-cart"),
            }));
            const fake = FAKE_SAMPLE.test(s.text);
            let ok = !fake && s.cart && s.cart.includes(PRODUCT_ID(1));
            let detail = `state=${s.state} notice=${s.notice || "-"}`;
            if (p === "products.html") ok = ok && /تعذر/.test(s.text);
            else if (p === "order.html") { ok = ok && s.submitDisabled === true && /تعذر/.test(s.text); detail += " submitDisabled=" + s.submitDisabled; }
            else ok = ok && s.state === "error" && /ibr-catalog-notice--error/.test(s.notice);
            record("T5", `Supabase unavailable (${label}): clear error, no fake data, cart kept`, p, ok, detail + (fake ? " FAKE DATA" : "") + (log.pageErrors.length ? " pageErrors=" + log.pageErrors.join("|") : ""));
            await ctx.close();
        }
    }

    const seed = { "ibr-products": cachedCatalog(), "ibr-products-meta-v1": JSON.stringify({ savedAt: "2026-11-30T09:00:00Z", count: 2 }), "ibr-cart": cart };
    for (const p of ["index.html", "cart.html", "order.html", "product.html"]) {
        const { ctx, page } = await openPage(browser, pageUrl(p), { mode: "error", storage: seed, wait: 1300 });
        const s = await page.evaluate(() => ({
            notice: document.getElementById("ibr-catalog-notice")?.innerText || "",
            cls: document.getElementById("ibr-catalog-notice")?.className || "",
            state: window.IBR?.getCatalogState?.().status,
            submitDisabled: document.getElementById("order-submit")?.disabled,
            text: document.body.innerText,
            ld: !!document.getElementById("ibr-product-structured-data"),
            buy: [...document.querySelectorAll("button")].filter((b) => /السلة|اشتر/.test(b.textContent)).map((b) => b.disabled),
        }));
        let ok; let detail = `state=${s.state}`;
        if (p === "product.html") {
            ok = /نسخة محفوظة/.test(s.text) && /غير مؤكدين/.test(s.text) && !s.ld && s.buy.length > 0 && s.buy.every(Boolean);
            detail += ` buyDisabled=${JSON.stringify(s.buy)} structuredData=${s.ld}`;
        } else if (p === "order.html") {
            ok = s.submitDisabled === true && /تعذر تأكيد الأسعار/.test(s.text);
            detail += " submitDisabled=" + s.submitDisabled;
        } else {
            ok = s.state === "cached-stale" && /cached-stale/.test(s.cls) && /قد لا تكون الأسعار والتوفر محدّثة/.test(s.notice) && /آخر تحديث/.test(s.notice);
            detail += " notice=" + s.notice.replace(/\s+/g, " ").slice(0, 120);
        }
        record("T6", "Cached data shown as not-updated; price/availability not confirmed; checkout blocked", p, ok, detail);
        await ctx.close();
    }

    // retry recovers when Supabase comes back
    const { ctx, page } = await openPage(browser, "cart.html", { mode: "error", storage: { "ibr-cart": cart } });
    await page.evaluate(() => { window.__IBR_STUB_MODE = "ok"; });
    await page.click(".ibr-catalog-retry"); await page.waitForTimeout(800);
    const after = await page.evaluate(() => ({ state: window.IBR.getCatalogState().status, notice: !!document.getElementById("ibr-catalog-notice") }));
    record("T6", "Retry button reloads the catalog when Supabase is back", "cart.html", after.state === "fresh" && !after.notice, JSON.stringify(after));
    await ctx.close();
}

/* ------------------------------------------- 7. consent */
async function testConsent(browser) {
    for (const p of ["cart.html", "track-order.html"]) {
        const { ctx, page, log } = await openPage(browser, p, { consent: null, wait: 1200 });
        const steps = [];
        try {
            if (log.pageErrors.length) throw new Error("page errors: " + log.pageErrors.join("|"));
            if (!(await visible(page, "#ibr-privacy-banner"))) throw new Error("banner not shown to new visitor");
            const before = log.analyticsPosts;
            const tracking = await page.evaluate(() => window.IBRAnalytics?.hasConsent?.());
            steps.push("new visitor: banner shown, analytics consent=" + tracking + ", analytics requests=" + before);
            if (tracking === true || before > 0) throw new Error("analytics active before consent");
            await page.click('[data-ibr-consent="allow"]'); await page.waitForTimeout(300);
            let st = await page.evaluate(() => localStorage.getItem("ibr-analytics-consent-v1"));
            if (st !== "granted" || await visible(page, "#ibr-privacy-banner")) throw new Error("allow not saved / banner still visible: " + st);
            steps.push("allow saved");
            // reopen settings
            if (await page.$("[data-ibr-open-privacy]")) {
                await page.evaluate(() => document.querySelector("[data-ibr-open-privacy]").click()); steps.push("reopened from footer link");
            } else {
                if (!(await visible(page, ".ibr-privacy-settings"))) throw new Error("no way to reopen settings");
                await page.click(".ibr-privacy-settings"); steps.push("reopened from settings button");
            }
            await page.waitForTimeout(300);
            if (!(await visible(page, "#ibr-privacy-banner"))) throw new Error("settings did not open");
            const detailsOpen = await page.evaluate(() => document.querySelector("#ibr-privacy-banner .ibr-privacy-details")?.open ?? null);
            steps.push("details open=" + detailsOpen);
            await page.click('[data-ibr-consent="reject"]'); await page.waitForTimeout(300);
            st = await page.evaluate(() => ({ v: localStorage.getItem("ibr-analytics-consent-v1"), m: JSON.parse(localStorage.getItem("ibr-analytics-consent-meta-v1") || "{}").decision, active: window.IBRAnalytics?.hasConsent?.() }));
            if (st.v !== "denied" || st.m !== "denied" || st.active === true) throw new Error("withdrawal failed " + JSON.stringify(st));
            steps.push("withdrawn (denied)");
            record("T7", "Consent: new visitor, allow, reopen settings, withdraw", p, true, steps.join(", "));
        } catch (error) {
            record("T7", "Consent: new visitor, allow, reopen settings, withdraw", p, false, error.message + " | " + steps.join(", "));
        }
        await ctx.close();
        for (const decision of ["granted", "denied"]) {
            const r = await openPage(browser, p, { consent: decision });
            const shown = await visible(r.page, "#ibr-privacy-banner");
            const active = await r.page.evaluate(() => window.IBRAnalytics?.hasConsent?.());
            record("T7", `Consent: returning visitor (${decision}) sees no banner; analytics follows the decision`, p, !shown && r.log.pageErrors.length === 0 && active === (decision === "granted"), `bannerVisible=${shown} analyticsConsent=${active}`);
            await r.ctx.close();
        }
    }
}

/* ------------------------------------------- 8. wishlist */
async function testWishlist(browser) {
    // catalog heart -> unified store
    let r = await openPage(browser, "products.html", { wait: 1300 });
    const id = await r.page.evaluate(() => { const b = document.querySelector('[data-action="favorite"]'); b.click(); return b.closest(".product-card")?.dataset.productId; });
    await r.page.waitForTimeout(300);
    let s = await r.page.evaluate((pid) => ({ v2: (localStorage.getItem("ibr20_wishlist_v2") || "").includes(pid), legacy: localStorage.getItem("ibr-favorites"), heart: document.querySelector(`.product-card[data-product-id="${pid}"] [data-action="favorite"]`)?.textContent.trim() }), id);
    record("T8", "Catalog favorite is stored in the unified wishlist (ibr20_wishlist_v2), legacy key not written", "products.html", s.v2 && s.legacy === null, JSON.stringify(s));
    const ctxStorage = await r.ctx.storageState(); await r.ctx.close();

    // remove on wishlist page -> reload -> must not come back
    const ctx = await browser.newContext({ storageState: ctxStorage });
    await ctx.addInitScript(() => { window.__IBR_STUB_MODE = "ok"; sessionStorage.setItem("ibr-welcome-shown-v2", "1"); });
    const page = await ctx.newPage();
    await page.route("**/*", (route) => { const u = route.request().url(); if (u.startsWith(BASE)) return route.continue(); if (/supabase-js@2/.test(u)) return route.fulfill({ contentType: "text/javascript", body: STUB }); if (u.includes("img.test")) return route.fulfill({ contentType: "image/png", body: PNG }); return route.abort(); });
    await page.goto(BASE + "wishlist.html"); await page.waitForTimeout(1200);
    const had = await page.evaluate((pid) => window.IBRWishlist.has(pid), id);
    await page.evaluate((pid) => window.IBRWishlist.remove(pid, "default"), id);
    await page.reload(); await page.waitForTimeout(1200);
    const back = await page.evaluate((pid) => window.IBRWishlist.has(pid), id);
    record("T8", "Item removed on the wishlist page does not come back after reload", "wishlist.html", had && !back, `before=${had} afterReload=${back}`);
    await ctx.close();

    // legacy key migrates once, then is removed
    r = await openPage(browser, "wishlist.html", { storage: { "ibr-favorites": JSON.stringify([PRODUCT_ID(3)]) }, wait: 1300 });
    s = await r.page.evaluate((pid) => ({ has: window.IBRWishlist.has(pid), legacy: localStorage.getItem("ibr-favorites") }), PRODUCT_ID(3));
    await r.page.evaluate((pid) => window.IBRWishlist.remove(pid, "default"), PRODUCT_ID(3));
    await r.page.reload(); await r.page.waitForTimeout(1200);
    const zombie = await r.page.evaluate((pid) => window.IBRWishlist.has(pid), PRODUCT_ID(3));
    record("T8", "Legacy 'ibr-favorites' is migrated once and deleted (no zombie items)", "wishlist.html", s.has && s.legacy === null && !zombie, `migrated=${s.has} legacyAfter=${s.legacy} zombieAfterRemove=${zombie}`);
    await r.ctx.close();

    // product page saved state after reload
    r = await openPage(browser, `product.html?id=${PRODUCT_ID(3)}`, { wait: 1300 });
    await r.page.evaluate(() => document.getElementById("detail-save-product").click()); await r.page.waitForTimeout(300);
    const states = [];
    for (let i = 0; i < 3; i++) { await r.page.reload(); await r.page.waitForTimeout(1200); states.push(await r.page.$eval("#detail-save-product", (b) => b.getAttribute("aria-pressed"))); }
    record("T8", "Product page shows a saved product as saved after reload (no accidental removal)", "product.html", states.every((x) => x === "true"), "aria-pressed after 3 reloads: " + states.join(","));
    await r.ctx.close();
}

/* ------------------------------------------- 9. cart and order */
async function testCartOrder(browser) {
    for (const outcome of ["success", "failure"]) {
        const storage = outcome === "success" ? { __ibr_stub_order_ok: "1" } : {};
        const { ctx, page, log } = await openPage(browser, `product.html?id=${PRODUCT_ID(1)}`, { viewport: "mobile", storage, wait: 1300 });
        const steps = [];
        try {
            const added = await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /أضف إلى السلة/.test(x.textContent) && !x.disabled); if (b) b.click(); return !!b; });
            await page.waitForTimeout(400);
            const cart = await page.evaluate(() => JSON.parse(localStorage.getItem("ibr-cart") || "[]"));
            if (!added || cart.length !== 1) throw new Error("add to cart failed " + JSON.stringify(cart));
            steps.push("added");
            await page.goto(BASE + "cart.html"); await page.waitForTimeout(1200);
            const plus = await page.$(`button[onclick="IBR.change('${"00000000-0000-4000-8000-000000000001"}',1)"]`);
            if (plus) { await plus.click(); await page.waitForTimeout(300); }
            const qty = await page.evaluate(() => JSON.parse(localStorage.getItem("ibr-cart"))[0].qty);
            steps.push("qty=" + qty);
            const cartText = await page.evaluate(() => document.querySelector("#cart-items")?.innerText || "");
            if (!/مكتب خشبي صغير/.test(cartText)) throw new Error("cart row missing");
            await page.goto(BASE + "order.html"); await page.waitForTimeout(1500);
            const summary = await page.evaluate(() => ({ items: document.getElementById("order-items")?.innerText || "", disabled: document.getElementById("order-submit")?.disabled }));
            if (!/مكتب خشبي صغير/.test(summary.items) || summary.disabled) throw new Error("order summary " + JSON.stringify(summary));
            steps.push("order summary ok");
            await page.evaluate(() => { const f = document.getElementById("checkout-form"); const set = (n, v) => { f.querySelector(`[name=${n}]`).value = v; }; set("name", "عميل اختبار"); set("phone", "0500000000"); set("city", "الرياض"); set("neighborhood", "حي اختبار"); set("address", "عنوان اختبار"); f.requestSubmit(); });
            await page.waitForTimeout(1000);
            const after = await page.evaluate(() => ({ cart: JSON.parse(localStorage.getItem("ibr-cart") || "[]").length, key: !!localStorage.getItem("ibr-order-idempotency-key"), last: localStorage.getItem("ibr-last-order-number"), text: document.body.innerText, calls: window.__IBR_STUB_CALLS.filter((c) => c.startsWith("rpc:")), btn: document.getElementById("order-submit")?.disabled }));
            if (!after.calls.includes("rpc:submit_ibr_order")) throw new Error("RPC not called");
            if (outcome === "success") {
                if (after.cart !== 0 || after.last !== "TEST-0001" || !/TEST-0001/.test(after.text)) throw new Error("success path " + JSON.stringify({ ...after, text: "" }));
                steps.push("stub RPC success: order number shown, cart cleared");
            } else {
                if (after.cart !== 1 || !after.key || after.btn) throw new Error("failure path " + JSON.stringify({ ...after, text: "" }));
                steps.push("stub RPC failure: cart kept, idempotency key kept, button re-enabled, message=" + (log.lastDialog || "").slice(0, 40));
            }
            record("T9", `Cart and order flow (${outcome}) with stubbed RPC`, "product→cart→order @390", true, steps.join(", "));
        } catch (error) {
            record("T9", `Cart and order flow (${outcome}) with stubbed RPC`, "product→cart→order @390", false, error.message + " | " + steps.join(", "));
        }
        await ctx.close();
    }
}

/* ------------------------------------------- 10. assistant page */
async function testAssistant(browser) {
    for (const vp of ["desktop", "mobile"]) {
        const { ctx, page, log } = await openPage(browser, "ibr-ai.html", { viewport: vp, wait: 1500 });
        const s = await page.evaluate(() => ({
            ai: !!window.IBRAI, form: !!document.getElementById("aiMessageForm"), input: !!document.getElementById("aiMessageInput"),
            css: [...document.styleSheets].map((x) => (x.href || "").split("/").pop()).filter(Boolean),
            sentry: !!document.querySelector('script[src*="ibr-sentry"]'), oldMenu: !!document.getElementById("aiMobileNavigation"),
        }));
        const ok = s.ai && s.form && s.input && s.css.includes("ibr-ai.css") && s.css.includes("ibr-ai-handoff.css") && s.css.includes("ibr-header.css") && !s.sentry && log.pageErrors.length === 0;
        record("T10", "Assistant page loads (chat form, ibr-ai.css + handoff + header), no Sentry, no errors", "ibr-ai.html @" + VIEWPORTS[vp].width, ok, `IBRAI=${s.ai} css=${s.css.join(",")} sentry=${s.sentry} aiCallsAtLoad=${log.aiCalls} errors=${log.pageErrors.join("|")}`);
        await ctx.close();
    }
}

/* ------------------------------------------- 12. touch targets */
async function testTouchTargets(browser) {
    for (const p of PAGES) {
        const { ctx, page } = await openPage(browser, pageUrl(p), { viewport: "mobile", consent: null, wait: 1200 });
        await page.click("[data-nav-toggle]"); await page.waitForTimeout(350);
        const r = await page.evaluate(() => {
            const sel = ".site-header .menu-toggle, .site-header .header-action, .site-header .ibr-account-nav, #ibrMainNav a, #ibrMainNav .nav-group-toggle, .ibr-privacy-btn, .ibr-catalog-retry";
            const small = [...document.querySelectorAll(sel)].filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && (b.height < 44 || b.width < 44); }).map((el) => (el.className || el.tagName) + ` ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`);
            document.querySelector("[data-nav-toggle]").click();
            const all = [...document.querySelectorAll("a, button, input, select, textarea, [role=button]")].filter((el) => { const b = el.getBoundingClientRect(); const s = getComputedStyle(el); return b.width > 0 && b.height > 0 && s.visibility !== "hidden" && !el.closest(".site-header") && (b.height < 44 || b.width < 44) && !(el.tagName === "A" && getComputedStyle(el).display === "inline"); }).length;
            return { small, pageWide: all };
        });
        record("T12", "Touch targets >= 44px (header, drawer, consent, retry)", p + " @390", r.small.length === 0, r.small.slice(0, 6).join(" | ") || "all >= 44px");
        record("T12i", "Info: other interactive elements under 44px (Phase B scope)", p + " @390", true, String(r.pageWide));
        await ctx.close();
    }
}

(async () => {
    await new Promise((resolve) => server.listen(PORT, resolve));
    const browser = await chromium.launch();
    try {
        await testMenus(browser);
        await testPagesHealth(browser);
        await testOffline(browser);
        await testConsent(browser);
        await testWishlist(browser);
        await testCartOrder(browser);
        await testAssistant(browser);
        await testTouchTargets(browser);
    } finally {
        await browser.close();
        server.close();
    }
    const failed = results.filter((r) => !r.ok);
    for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.id} [${r.scope}] ${r.name}${r.ok ? "" : " -> " + r.detail}`);
    console.log(`\n${results.length - failed.length}/${results.length} passed`);
    if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify({ ranAt: new Date().toISOString(), root: ROOT, results }, null, 1));
    process.exitCode = failed.length ? 1 : 0;
})();
