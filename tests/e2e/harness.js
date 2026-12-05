/* Shared offline Playwright harness (extracted from phase0-acceptance.js, Phase G). */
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
const PORT = Number(process.env.IBR_TEST_PORT || 8791);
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

module.exports = { chromium, ROOT, JSON_OUT, BASE, PAGES, PRODUCT_ID, pageUrl, VIEWPORTS, server, results, record, openPage, visible, fs, path };
