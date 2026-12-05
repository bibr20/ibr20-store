#!/usr/bin/env node
/* =========================================================
   IBR20 — Phase G functional & quality tests (Playwright, offline)
   usage: node tests/e2e/phaseG-functional.js [site-root] [--json out.json]

   Same safety rules as phase0-acceptance.js: every non-localhost request
   is intercepted; Supabase is the synthetic stub; no real order, AI or
   analytics request leaves the machine.
   ========================================================= */
"use strict";

const H = require("./harness.js");
const { chromium, BASE, PAGES, PRODUCT_ID, pageUrl, server, results, record, openPage, fs, path, ROOT, JSON_OUT } = H;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function check(id, name, scope, fn) {
    try {
        const out = await fn();
        record(id, name, scope, out === undefined ? true : out.ok, out?.detail || "");
    } catch (error) {
        record(id, name, scope, false, error.message);
    }
}

/* ---------------- G1 search ---------------- */
async function testSearch(browser) {
    const cases = [
        ["مكتب", (r) => r.first.includes("مكتب"), "Arabic keyword → desk first"],
        ["طاوله", (r) => r.names.some((n) => n.includes("طاولة")), "ة/ه normalisation"],
        ["مكتبب", (r) => r.names.some((n) => n.includes("مكتب")), "typo tolerance"],
        ["desk", (r) => r.first.includes("مكتب"), "English synonym"],
        ["كرسي للأطفال", (r) => r.count >= 1, "mixed intent (type + audience)"],
        ["زززززز", (r) => r.count === 0 && r.noResults && r.alternatives <= 4, "nonsense → no-results panel with a few labelled alternatives, not the whole catalog"],
    ];
    for (const [q, ok, label] of cases) {
        await check("G1", "Search: " + label, "products.html?q=" + q, async () => {
            const { ctx, page, log } = await openPage(browser, "products.html?q=" + encodeURIComponent(q), { wait: 1300 });
            const r = await page.evaluate(() => {
                const names = [...document.querySelectorAll("#products-grid .product-card h3, #products-grid .product-card h2")].map((e) => e.textContent.trim());
                const cards = document.querySelectorAll("#products-grid .product-card");
                const alternatives = document.querySelectorAll(".catalog-alternatives .product-card").length;
                return { count: cards.length - alternatives, alternatives, names, first: names[0] || "", noResults: !!document.querySelector(".catalog-no-results") };
            });
            await ctx.close();
            return { ok: ok(r) && !log.pageErrors.length, detail: JSON.stringify(r).slice(0, 250) + (log.pageErrors[0] || "") };
        });
    }

    await check("G1", "Search: suggestions combobox with keyboard", "products.html", async () => {
        const { ctx, page } = await openPage(browser, "products.html", { wait: 1200 });
        await page.fill("#search", "كرس");
        await wait(400);
        await page.keyboard.press("ArrowDown");
        const r = await page.evaluate(() => ({
            expanded: document.querySelector("#search").getAttribute("aria-expanded"),
            options: document.querySelectorAll("[role=option]").length,
            active: document.querySelector("#search").getAttribute("aria-activedescendant"),
        }));
        await ctx.close();
        return { ok: r.expanded === "true" && r.options > 0 && !!r.active, detail: JSON.stringify(r) };
    });

    await check("G1", "Catalog URL state (?category & available) is applied", "products.html", async () => {
        const { ctx, page } = await openPage(browser, "products.html?category=desks&available=1", { wait: 1300 });
        const r = await page.evaluate(() => ({ cards: document.querySelectorAll("#products-grid .product-card").length, avail: document.querySelector("#available-filter")?.checked }));
        await ctx.close();
        return { ok: r.cards === 1 && r.avail === true, detail: JSON.stringify(r) };
    });
}

/* ---------------- G2 compare ---------------- */
async function testCompare(browser) {
    await check("G2", "Compare: add from product pages, view, differences only, remove", "product→compare", async () => {
        const { ctx, page, log } = await openPage(browser, `product.html?id=${PRODUCT_ID(1)}`, { wait: 1200 });
        await page.click("#detail-compare");
        await page.goto(BASE + `product.html?id=${PRODUCT_ID(2)}`); await wait(1100);
        await page.click("#detail-compare");
        const label = await page.textContent("#detail-compare");
        await page.goto(BASE + "compare.html"); await wait(1200);
        const cols = await page.evaluate(() => document.querySelectorAll(".ibr-compare-table thead th").length);
        const rowsAll = await page.evaluate(() => document.querySelectorAll(".ibr-compare-table tbody tr").length);
        await page.check("#compare-diff"); await wait(100);
        const rowsDiff = await page.evaluate(() => document.querySelectorAll(".ibr-compare-table tbody tr").length);
        await page.click(".ibr-compare-table [data-remove]"); await wait(200);
        const url = page.url();
        const after = await page.evaluate(() => document.querySelectorAll(".ibr-compare-table thead th").length);
        const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("ibr20_wishlist_v2") || "{}").compare || []);
        await ctx.close();
        const ok = /2\/4/.test(label) && cols === 2 && rowsDiff <= rowsAll && /ids=/.test(url) && after === 1 && stored.length === 1 && !log.pageErrors.length;
        return { ok, detail: JSON.stringify({ label, cols, rowsAll, rowsDiff, after, stored: stored.length, err: log.pageErrors[0] }) };
    });

    await check("G2", "Compare: shared ?ids= link, unavailable shown without add-to-cart, invalid ids ignored", "compare.html?ids=", async () => {
        const ids = [PRODUCT_ID(1), PRODUCT_ID(5), "not-a-uuid"].join(",");
        const { ctx, page } = await openPage(browser, "compare.html?ids=" + ids, { wait: 1300 });
        const r = await page.evaluate(() => ({
            cols: document.querySelectorAll(".ibr-compare-table thead th").length,
            addButtons: document.querySelectorAll(".ibr-compare-table [data-add]").length,
            missing: document.querySelectorAll(".ibr-compare-table .ibr-missing").length,
        }));
        await ctx.close();
        return { ok: r.cols === 2 && r.addButtons === 1 && r.missing > 0, detail: JSON.stringify(r) };
    });

    await check("G2", "Compare: mobile shows cards instead of the wide table", "compare.html @390", async () => {
        const { ctx, page } = await openPage(browser, `compare.html?ids=${PRODUCT_ID(1)},${PRODUCT_ID(2)}`, { viewport: "mobile", wait: 1300 });
        const r = await page.evaluate(() => ({
            table: getComputedStyle(document.querySelector(".ibr-compare-wrap")).display,
            cards: document.querySelectorAll(".ibr-compare-card").length,
            overflow: document.documentElement.scrollWidth > innerWidth + 1,
        }));
        await ctx.close();
        return { ok: r.table === "none" && r.cards === 2 && !r.overflow, detail: JSON.stringify(r) };
    });
}

/* ---------------- G3 product decision support ---------------- */
async function testProductExtras(browser) {
    await check("G3", "Product: trust info, fit check (only with real dimensions), complements with reasons", "product.html", async () => {
        const { ctx, page } = await openPage(browser, `product.html?id=${PRODUCT_ID(1)}`, { wait: 1300 });
        await page.fill(".ibr-fit__form input[name=width]", "90");
        await page.fill(".ibr-fit__form input[name=depth]", "40");
        await page.click(".ibr-fit__form button");
        const r1 = await page.evaluate(() => ({
            trust: document.querySelectorAll(".ibr-trust li").length,
            fit: document.querySelector(".ibr-fit__result")?.dataset.status,
            comp: [...document.querySelectorAll(".ibr-complements .ibr-mini-card")].map((a) => a.querySelector(".ibr-mini-card__reason")?.textContent || ""),
        }));
        await page.goto(BASE + `product.html?id=${PRODUCT_ID(3)}`); await wait(1200);
        const noDims = await page.evaluate(() => !document.querySelector(".ibr-fit"));
        await ctx.close();
        const ok = r1.trust === 3 && r1.fit === "too-big" && r1.comp.length >= 1 && r1.comp.every(Boolean) && noDims;
        return { ok, detail: JSON.stringify({ ...r1, noDims }) };
    });
}

/* ---------------- G4 advisor ---------------- */
async function testAdvisor(browser) {
    await check("G4", "Advisor: guided flow → real products with reasons; preferences saved only by opt-in; clear", "discover.html", async () => {
        const { ctx, page, log } = await openPage(browser, "discover.html", { wait: 1200 });
        await page.click(".ibr-choice[data-value=desk]");
        await page.click("[data-nav=next]");
        await page.fill("#advisor-budget", "500");
        await page.click("[data-nav=results]");
        await wait(200);
        const r = await page.evaluate(() => ({
            picks: [...document.querySelectorAll("#advisor-results .ibr-result-card h3")].map((h) => h.textContent.trim()),
            reasons: document.querySelectorAll("#advisor-results .ibr-result-card ul li").length,
            saved: localStorage.getItem("ibr-customer-context-v1"),
        }));
        await page.click("[data-nav=restart]");
        await page.check("#advisor-remember");
        await page.click(".ibr-choice[data-value=chair]");
        await page.click("[data-nav=next]");
        await page.click("[data-nav=results]");
        const savedAfter = await page.evaluate(() => JSON.parse(localStorage.getItem("ibr-customer-context-v1") || "null")?.prefs?.type);
        await page.click("#advisor-clear");
        const cleared = await page.evaluate(() => localStorage.getItem("ibr-customer-context-v1"));
        await ctx.close();
        const ok = r.picks.length >= 1 && r.picks.every((n) => n.includes("(اختبار)")) && r.picks[0].includes("مكتب") && r.reasons > 0 && r.saved === null && savedAfter === "chair" && cleared === null && !log.pageErrors.length;
        return { ok, detail: JSON.stringify({ ...r, savedAfter, cleared }) };
    });

    await check("G4", "Advisor: keyboard only (Tab + Enter) reaches results", "discover.html", async () => {
        const { ctx, page } = await openPage(browser, "discover.html", { wait: 1200 });
        await page.focus(".ibr-choice[data-value=dining]");
        await page.keyboard.press("Enter");
        await page.focus("[data-nav=next]");
        await page.keyboard.press("Enter");
        await page.focus("[data-nav=results]");
        await page.keyboard.press("Enter");
        await wait(150);
        const r = await page.evaluate(() => ({ visible: !document.getElementById("advisor-results").hidden, focus: document.activeElement.id }));
        await ctx.close();
        return { ok: r.visible && r.focus === "advisor-results-title", detail: JSON.stringify(r) };
    });
}

/* ---------------- G5 IBR AI bridge ---------------- */
async function testAIBridge(browser) {
    await check("G5", "IBR AI: ?q= prefill (not sent), labelled real-catalog matches, nothing for small talk, message text never leaves the browser", "ibr-ai.html", async () => {
        const q = "أبغى مكتب خشبي تحت 500 ريال";
        const { ctx, page, log } = await openPage(browser, "ibr-ai.html?q=" + encodeURIComponent(q), { wait: 1300 });
        const urls = [];
        page.on("request", (req) => urls.push(req.url() + " " + (req.postData() || "")));
        const pre = await page.inputValue("#aiMessageInput");
        const aiCallsBefore = log.aiCalls;
        await page.evaluate(() => document.getElementById("aiMessageForm").requestSubmit());
        await wait(900);
        const r = await page.evaluate(() => ({
            hidden: document.getElementById("aiCatalogMatches")?.hidden,
            names: [...document.querySelectorAll("#aiCatalogMatches .ibr-mini-card strong")].map((s) => s.textContent),
            label: document.querySelector("#aiCatalogMatches .ibr-ai-matches__head")?.textContent || "",
        }));
        const leaked = urls.filter((u) => !u.startsWith(BASE) && !/functions\/v1\/ibr-agentic-ai/.test(u) && (u.includes(encodeURIComponent("مكتب")) || u.includes("مكتب")));
        await page.fill("#aiMessageInput", "السلام عليكم");
        await page.evaluate(() => { document.getElementById("aiCatalogMatches").hidden = true; document.getElementById("aiMessageForm").requestSubmit(); });
        await wait(600);
        const smallTalk = await page.evaluate(() => document.getElementById("aiCatalogMatches").hidden);
        await ctx.close();
        const ok = pre === q && aiCallsBefore === 0 && r.hidden === false && r.names.length > 0 && r.names.every((n) => n.includes("(اختبار)")) && /منفصلة عن رد المساعد/.test(r.label) && smallTalk === true && leaked.length === 0;
        return { ok, detail: JSON.stringify({ pre: pre.slice(0, 20), aiCallsBefore, ...r, smallTalk, leaked: leaked.slice(0, 2) }) };
    });
}

/* ---------------- G6 outage & recovery ---------------- */
async function testRecovery(browser) {
    await check("G6", "Supabase down → clear error with retry; service back → retry loads the catalog", "products.html", async () => {
        const { ctx, page, log } = await openPage(browser, "products.html", { mode: "error", wait: 1300 });
        const before = await page.evaluate(() => ({ cards: document.querySelectorAll("#products-grid .product-card").length, text: document.querySelector("#products-grid")?.innerText.slice(0, 120) || "", retry: !!document.querySelector("#products-grid [data-ibr-action], #products-grid button") }));
        await page.evaluate(() => { window.__IBR_STUB_MODE = "ok"; });
        await page.click("#products-grid button");
        await wait(1200);
        const after = await page.evaluate(() => document.querySelectorAll("#products-grid .product-card").length);
        await ctx.close();
        const raw = /STUB_DOWN|TEST STUB|supabase/i.test(before.text);
        return { ok: before.cards === 0 && before.retry && after > 0 && !raw && !log.pageErrors.length, detail: JSON.stringify({ before, after, raw }) };
    });

    await check("G6", "Compare and advisor stay usable from the saved catalog when Supabase is down", "compare/discover", async () => {
        const seed = { "ibr-products": JSON.stringify([{ id: PRODUCT_ID(1), name: "مكتب خشبي صغير (اختبار)", price: 450, categorySlug: "desks", category: "المكاتب", is_available: true, inventory_quantity: 5, specifications: {} }]), "ibr-products-meta-v1": JSON.stringify({ savedAt: "2026-12-01T10:00:00Z", count: 1 }) };
        const a = await openPage(browser, `compare.html?ids=${PRODUCT_ID(1)}`, { mode: "error", storage: seed, wait: 1300 });
        const r1 = await a.page.evaluate(() => ({ cols: document.querySelectorAll(".ibr-compare-table thead th").length, add: document.querySelectorAll(".ibr-compare-table [data-add]").length }));
        await a.ctx.close();
        const b = await openPage(browser, "discover.html", { mode: "error", storage: seed, wait: 1300 });
        await b.page.click(".ibr-choice[data-value=desk]");
        await b.page.click("[data-nav=next]");
        await b.page.click("[data-nav=results]");
        const r2 = await b.page.evaluate(() => ({ warn: !!document.querySelector("#advisor-results .ibr-notice--warning"), picks: document.querySelectorAll("#advisor-results .ibr-result-card").length }));
        await b.ctx.close();
        return { ok: r1.cols === 1 && r1.add === 0 && r2.warn && r2.picks === 1, detail: JSON.stringify({ r1, r2 }) };
    });
}

/* ---------------- G7 order form ---------------- */
async function testOrder(browser) {
    const cart = { "ibr-cart": JSON.stringify([{ id: PRODUCT_ID(1), qty: 1 }]) };
    await check("G7", "Order: inline field errors, focus on first invalid, no RPC while invalid", "order.html", async () => {
        const { ctx, page } = await openPage(browser, "order.html", { storage: cart, wait: 1300 });
        await page.evaluate(() => document.querySelector("#checkout-form").requestSubmit());
        await wait(200);
        const r = await page.evaluate(() => ({
            errors: document.querySelectorAll(".ibr-field-error").length,
            invalid: document.querySelectorAll("[aria-invalid=true]").length,
            focus: document.activeElement.id,
            rpc: (window.__IBR_STUB_CALLS || []).filter((c) => /submit_ibr_order/.test(JSON.stringify(c))).length,
        }));
        await ctx.close();
        return { ok: r.errors >= 3 && r.invalid === r.errors && r.focus === "order-name" && r.rpc === 0, detail: JSON.stringify(r) };
    });

    await check("G7", "Order (stub success) → order number → tracking link pre-fills it", "order→track", async () => {
        const { ctx, page, log } = await openPage(browser, "order.html", { storage: { ...cart, __ibr_stub_order_ok: "1" }, wait: 1300 });
        await page.fill("#order-name", "عميل اختبار");
        await page.fill("#order-phone", "0500000000");
        await page.fill("#order-city", "مكة");
        await page.fill("#order-neighborhood", "حي اختبار");
        await page.fill("#order-address", "عنوان اختبار");
        await page.evaluate(() => document.querySelector("#checkout-form").requestSubmit());
        await wait(1500);
        const link = await page.evaluate(() => document.querySelector('a[href*="track-order.html?order="]')?.getAttribute("href") || "");
        let prefilled = "";
        if (link) { await page.goto(BASE + link); await wait(900); prefilled = await page.inputValue("#orderNumber"); }
        await ctx.close();
        return { ok: /TEST-0001/.test(link) && prefilled === "TEST-0001" && !log.pageErrors.length, detail: JSON.stringify({ link, prefilled, err: log.pageErrors[0] }) };
    });
}

/* ---------------- G8 accessibility basics ---------------- */
async function testA11y(browser) {
    for (const p of PAGES) {
        await check("G8", "A11y basics: lang/dir, one h1, img alt, named controls, labelled fields, unique ids", p, async () => {
            const { ctx, page } = await openPage(browser, pageUrl(p), { wait: 1300 });
            const r = await page.evaluate(() => {
                const name = (el) => (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") && document.getElementById(el.getAttribute("aria-labelledby"))?.textContent || el.textContent || el.title || el.querySelector("img")?.alt || "").trim();
                const shown = (el) => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && (b.width > 0 || b.height > 0); };
                const issues = [];
                if (document.documentElement.lang !== "ar" || document.documentElement.dir !== "rtl") issues.push("lang/dir");
                const h1 = [...document.querySelectorAll("h1")].filter(shown).length;
                if (h1 !== 1) issues.push("h1=" + h1);
                document.querySelectorAll("img").forEach((i) => { if (!i.hasAttribute("alt")) issues.push("img-no-alt:" + (i.id || i.src.slice(-30))); });
                document.querySelectorAll("button, a[href], [role=button]").forEach((b) => { if (shown(b) && !name(b)) issues.push("unnamed:" + b.outerHTML.slice(0, 60)); });
                document.querySelectorAll("input:not([type=hidden]), select, textarea").forEach((f) => {
                    if (!shown(f)) return;
                    const labelled = f.labels?.length || f.getAttribute("aria-label") || f.getAttribute("aria-labelledby") || f.title;
                    if (!labelled) issues.push("field-no-label:" + (f.id || f.name));
                });
                const ids = {}; document.querySelectorAll("[id]").forEach((e) => { ids[e.id] = (ids[e.id] || 0) + 1; });
                Object.entries(ids).forEach(([id, n]) => { if (n > 1) issues.push("dup-id:" + id); });
                return issues;
            });
            await ctx.close();
            return { ok: r.length === 0, detail: r.slice(0, 6).join(" | ") };
        });
    }

    await check("G8", "Keyboard: Tab from page start reaches the menu and focus is visible", "index.html", async () => {
        const { ctx, page } = await openPage(browser, "index.html", { wait: 1000 });
        const seen = [];
        for (let i = 0; i < 6; i++) {
            await page.keyboard.press("Tab");
            seen.push(await page.evaluate(() => {
                const el = document.activeElement; const s = getComputedStyle(el);
                return { tag: el.tagName, outline: s.outlineStyle !== "none" || s.boxShadow !== "none" };
            }));
        }
        await ctx.close();
        return { ok: seen.some((s) => s.tag === "A" || s.tag === "BUTTON") && seen.filter((s) => s.tag !== "BODY").every((s) => s.outline), detail: JSON.stringify(seen) };
    });
}

/* ---------------- G9 console / network / links ---------------- */
async function testHealth(browser) {
    for (const p of PAGES) {
        for (const viewport of ["desktop", "mobile"]) {
            await check("G9", "No page errors, console errors, local 404s, horizontal overflow", `${p} @${viewport}`, async () => {
                const { ctx, page, log } = await openPage(browser, pageUrl(p), { viewport, wait: 1300 });
                const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
                await ctx.close();
                const bad = [...log.pageErrors, ...log.consoleErrors, ...log.local404, overflow ? "overflow" : ""].filter(Boolean);
                return { ok: bad.length === 0, detail: bad.slice(0, 4).join(" | ") };
            });
        }
    }

    await check("G9", "404 page works from a nested path (root-absolute assets and links)", "/a/b/missing", async () => {
        const { ctx, page, log } = await openPage(browser, "404.html", { wait: 900 });
        const r = await page.evaluate(() => ({
            relative: [...document.querySelectorAll("link[href], script[src], a[href]")].map((e) => e.getAttribute("href") || e.getAttribute("src")).filter((u) => !/^(https?:|\/|#|mailto:|tel:)/.test(u)),
            styled: getComputedStyle(document.body).fontFamily.includes("Tajawal"),
        }));
        await ctx.close();
        return { ok: r.relative.length === 0 && r.styled && !log.local404.length, detail: JSON.stringify(r).slice(0, 200) };
    });

    await check("G9", "sitemap.xml lists only existing pages; robots.txt points to it", "sitemap/robots", async () => {
        const xml = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
        const locs = [...xml.matchAll(/<loc>https:\/\/ibr20\.store\/([^<]*)<\/loc>/g)].map((m) => m[1] || "index.html");
        const missing = locs.filter((f) => !fs.existsSync(path.join(ROOT, f)));
        const robots = fs.readFileSync(path.join(ROOT, "robots.txt"), "utf8");
        return { ok: locs.length > 0 && !missing.length && /Sitemap: https:\/\/ibr20\.store\/sitemap\.xml/.test(robots), detail: missing.join(",") };
    });
}

/* ---------------- G10 SEO meta ---------------- */
async function testSEO(browser) {
    const privatePages = ["cart.html", "order.html", "account.html", "login.html", "wishlist.html", "track-order.html", "track-inquiry.html", "review.html", "compare.html", "404.html"];
    for (const p of PAGES) {
        await check("G10", "Title, description, robots, Open Graph", p, async () => {
            const html = fs.readFileSync(path.join(ROOT, p), "utf8");
            const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
            const desc = /<meta\s+name="description"\s+content="[^"]{20,}"/s.test(html);
            const robots = (html.match(/<meta name="robots" content="([^"]+)"/) || [])[1] || "";
            const og = /property="og:title"/.test(html) && /property="og:description"/.test(html);
            const wantNoindex = privatePages.includes(p);
            const ok = title.includes("IBR20") && desc && og && (wantNoindex ? robots.startsWith("noindex") : robots.startsWith("index"));
            return { ok, detail: JSON.stringify({ title, desc, robots, og }) };
        });
    }
    await check("G10", "Product JSON-LD from fresh data only (Product + Offer + Breadcrumb), none from stale cache", "product.html", async () => {
        const a = await openPage(browser, `product.html?id=${PRODUCT_ID(1)}`, { wait: 1300 });
        const fresh = await a.page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent)));
        await a.ctx.close();
        const seed = { "ibr-products": JSON.stringify([{ id: PRODUCT_ID(1), name: "مكتب خشبي صغير (اختبار)", price: 450, categorySlug: "desks", is_available: true, inventory_quantity: 5 }]) };
        const b = await openPage(browser, `product.html?id=${PRODUCT_ID(1)}`, { mode: "error", storage: seed, wait: 1300 });
        const stale = await b.page.evaluate(() => !!document.getElementById("ibr-product-structured-data"));
        await b.ctx.close();
        const product = fresh.find((j) => j["@type"] === "Product");
        const ok = product?.offers?.price === 450 && product.brand?.name === "IBR20" && !product.aggregateRating && fresh.some((j) => j["@type"] === "BreadcrumbList") && !stale;
        return { ok, detail: JSON.stringify({ types: fresh.map((j) => j["@type"]), stale }) };
    });
}

/* ---------------- G11 security & privacy (static) ---------------- */
async function testSecurity() {
    const files = [];
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((d) => {
        if ([".git", "node_modules", "tests", "docs", "supabase"].includes(d.name)) return;
        const f = path.join(dir, d.name);
        if (d.isDirectory()) walk(f); else if (/\.(html|js|css)$/.test(d.name)) files.push(f);
    });
    walk(ROOT);
    await check("G11", "No secret keys in frontend (service_role, sk-, JWT secrets, private keys)", "all frontend files", async () => {
        const hits = [];
        files.forEach((f) => {
            const s = fs.readFileSync(f, "utf8");
            if (/service_role|sb_secret_|sk-[A-Za-z0-9]{20,}|-----BEGIN (RSA )?PRIVATE KEY|SUPABASE_SERVICE/.test(s)) hits.push(path.relative(ROOT, f));
        });
        return { ok: hits.length === 0, detail: hits.join(",") };
    });
    await check("G11", "External links opened in a new tab use rel=noopener", "all pages", async () => {
        const bad = [];
        files.filter((f) => f.endsWith(".html")).forEach((f) => {
            const s = fs.readFileSync(f, "utf8");
            (s.match(/<a\b[^>]*target="_blank"[^>]*>/g) || []).forEach((a) => { if (!/rel="[^"]*noopener/.test(a)) bad.push(path.basename(f)); });
        });
        return { ok: bad.length === 0, detail: [...new Set(bad)].join(",") };
    });
    await check("G11", "New modules never write chat text or personal data to storage", "ibr-ai-catalog.js, ibr-context.js, ibr-advisor.js", async () => {
        const bad = ["ibr-ai-catalog.js", "ibr-advisor.js"].filter((f) => /localStorage\.setItem|sessionStorage\.setItem/.test(fs.readFileSync(path.join(ROOT, "assets/js", f), "utf8")));
        const ctxSrc = fs.readFileSync(path.join(ROOT, "assets/js/ibr-context.js"), "utf8");
        const allowed = (ctxSrc.match(/const ALLOWED = \[([^\]]+)\]/) || [])[1] || "";
        const personal = /name|phone|address|message|email/.test(allowed);
        return { ok: !bad.length && !personal, detail: JSON.stringify({ bad, allowed }) };
    });
}

/* ---------------- G12 performance (local, informative + budget) ---------------- */
async function testPerformance(browser) {
    for (const p of ["index.html", "products.html", "product.html", "discover.html", "compare.html"]) {
        await check("G12", "Local load budget: DOMContentLoaded < 2.5s, CLS < 0.1, local JS+CSS < 600 KB", p, async () => {
            const { ctx, page } = await openPage(browser, pageUrl(p), { viewport: "mobile", wait: 1500 });
            const r = await page.evaluate(() => {
                const nav = performance.getEntriesByType("navigation")[0];
                const res = performance.getEntriesByType("resource").filter((e) => e.name.startsWith(location.origin) && /\.(js|css)(\?|$)/.test(e.name));
                return { dcl: Math.round(nav.domContentLoadedEventEnd), kb: Math.round(res.reduce((n, e) => n + (e.decodedBodySize || 0), 0) / 1024) };
            });
            const cls = await page.evaluate(() => new Promise((resolve) => {
                let v = 0; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) v += e.value; })).observe({ type: "layout-shift", buffered: true }); } catch (e) { /* unsupported */ }
                setTimeout(() => resolve(Math.round(v * 1000) / 1000), 300);
            }));
            await ctx.close();
            return { ok: r.dcl < 2500 && cls < 0.1 && r.kb < 600, detail: JSON.stringify({ ...r, cls }) };
        });
    }
}

(async () => {
    await new Promise((resolve) => server.listen(Number(process.env.IBR_TEST_PORT || 8791), resolve));
    const browser = await chromium.launch();
    try {
        await testSearch(browser);
        await testCompare(browser);
        await testProductExtras(browser);
        await testAdvisor(browser);
        await testAIBridge(browser);
        await testRecovery(browser);
        await testOrder(browser);
        await testA11y(browser);
        await testHealth(browser);
        await testSEO(browser);
        await testSecurity();
        await testPerformance(browser);
    } finally {
        await browser.close();
        server.close();
    }
    const failed = results.filter((r) => !r.ok);
    for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.id} [${r.scope}] ${r.name}${r.ok ? "" : " -> " + r.detail}${r.ok && r.id === "G12" ? " " + r.detail : ""}`);
    console.log(`\n${results.length - failed.length}/${results.length} passed`);
    if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify({ ranAt: new Date().toISOString(), root: ROOT, results }, null, 1));
    process.exitCode = failed.length ? 1 : 0;
})();
