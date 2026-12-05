/* =========================================================
   IBR20 — Phase A fixes acceptance tests (offline, Supabase stub)
   node tests/e2e/phaseA-fixes.js
   A1 category tiles (desktop mouse, mobile tap, + search/sort/select/drag/URL)
   A2 mobile drawer (groups, Escape, backdrop, links, scroll lock, widths)
   A3 product reviews (approved view, distribution, empty, error states)
   ========================================================= */
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../..");
const STUB = fs.readFileSync(path.join(ROOT, "tests/fixtures/supabase-stub.js"), "utf8");
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const results = [];
const rec = (id, name, ok, detail = "") => { results.push({ id, name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${detail ? " -> " + detail : ""}`); };
const types = { ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
const server = http.createServer((q, s) => { const p = decodeURIComponent(q.url.split("?")[0]); const f = path.join(ROOT, p === "/" ? "index.html" : p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { "content-type": types[path.extname(f)] || "text/html; charset=utf-8" }); fs.createReadStream(f).pipe(s); });

async function open(browser, page, { width = 1366, mode = "ok" } = {}) {
  const mobile = width < 800;
  const ctx = await browser.newContext({ viewport: { width, height: mobile ? 844 : 900 }, isMobile: width < 500, hasTouch: mobile });
  await ctx.addInitScript((m) => { window.__IBR_STUB_MODE = m; try { sessionStorage.setItem("ibr-welcome-shown-v2", "1"); localStorage.setItem("ibr-analytics-consent-v1", "denied"); } catch (e) {} }, mode);
  const pg = await ctx.newPage(); const errors = [];
  pg.on("pageerror", (e) => errors.push(e.message));
  await pg.route("**/*", (r) => { const u = r.request().url(); if (u.startsWith("http://localhost")) return r.continue(); if (/supabase-js@2/.test(u)) return r.fulfill({ contentType: "text/javascript", body: STUB }); return r.abort(); });
  await pg.goto(`http://localhost:${server.address().port}/${page}`); await pg.waitForTimeout(1200);
  return { ctx, pg, errors };
}
const cards = (pg) => pg.$$eval("#products-grid .product-card", (e) => e.length);
const active = (pg) => pg.$eval("#category-tiles .category-tile.is-active", (e) => e.dataset.category);

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch();

  /* ---------- A1 ---------- */
  for (const width of [1366, 768, 390]) {
    const { ctx, pg, errors } = await open(browser, "products.html", { width });
    const expect = { chairs: 1, tables: 1, desks: 1, "plant-stands": 1, "": 6 };
    let ok = true; const seen = [];
    for (const [slug, n] of Object.entries(expect)) {
      const t = pg.locator(`#category-tiles button[data-category="${slug}"]`); await t.scrollIntoViewIfNeeded();
      if (width < 800) await t.tap(); else await t.click();
      await pg.waitForTimeout(350);
      const c = await cards(pg), a = await active(pg), sel = await pg.$eval("#category", (e) => e.value);
      seen.push(`${slug || "all"}:${c}`); if (c !== n || a !== slug || sel !== slug) ok = false;
    }
    rec("A1.1", `Category tiles filter grid, sync select + active tile @${width}`, ok && !errors.length, seen.join(" ") + (errors.length ? " ERR " + errors[0] : ""));
    await ctx.close();
  }
  {
    const { ctx, pg } = await open(browser, "products.html?category=chairs");
    rec("A1.2", "URL ?category= preselects tile", (await cards(pg)) === 1 && (await active(pg)) === "chairs");
    await pg.click('#category-tiles button[data-category=""]'); await pg.waitForTimeout(300);
    await pg.fill("#search", "طاولة"); await pg.waitForTimeout(600); const withSearch = await cards(pg);
    await pg.click('#category-tiles button[data-category="tables"]'); await pg.waitForTimeout(400);
    rec("A1.3", "Tile + search combine (search kept)", (await pg.inputValue("#search")) === "طاولة" && (await cards(pg)) <= withSearch && (await cards(pg)) >= 1, `search=${withSearch} search+tables=${await cards(pg)}`);
    const box = await pg.locator('#category-tiles button[data-category="desks"]').boundingBox();
    await pg.mouse.move(box.x + 20, box.y + 20); await pg.mouse.down(); await pg.mouse.move(box.x + 140, box.y + 22, { steps: 8 }); await pg.mouse.up(); await pg.waitForTimeout(300);
    rec("A1.4", "Dragging the carousel does not select a category", (await active(pg)) === "tables");
    await pg.selectOption("#category", "desks"); await pg.waitForTimeout(400);
    rec("A1.5", "Category <select> keeps tiles in sync", (await active(pg)) === "desks");
    await ctx.close();
  }

  /* ---------- A2 ---------- */
  const navState = (pg) => pg.evaluate(() => ({ open: document.getElementById("ibrMainNav").classList.contains("open"), html: document.documentElement.style.overflow, body: getComputedStyle(document.body).overflow,
    groups: [...document.querySelectorAll(".site-header .nav-group")].map((g) => ({ open: g.classList.contains("is-open"), shown: getComputedStyle(g.querySelector(".nav-submenu")).display !== "none", aria: g.querySelector(".nav-group-toggle").getAttribute("aria-expanded"), controls: g.querySelector(".nav-group-toggle").getAttribute("aria-controls") })) }));
  for (const width of [320, 390, 430, 768]) {
    const { ctx, pg, errors } = await open(browser, "contact.html", { width });
    const T = pg.locator(".site-header .nav-group-toggle");
    let s0 = await navState(pg);
    await pg.tap("[data-nav-toggle]"); await pg.waitForTimeout(350); let s = await navState(pg);
    const openOk = s.open && s.html === "hidden" && s.body === "hidden" && s.groups[1].open && s.groups[1].shown && !s.groups[0].shown && s.groups.every((g) => g.controls);
    await T.nth(0).tap(); await pg.waitForTimeout(200); s = await navState(pg);
    const g1 = s.groups[0].open && s.groups[0].shown && s.groups[0].aria === "true" && !s.groups[1].shown;
    await T.nth(0).tap(); await pg.waitForTimeout(200); s = await navState(pg);
    const g2 = !s.groups[0].shown && s.groups[0].aria === "false";
    await pg.keyboard.press("Escape"); await pg.waitForTimeout(300); s = await navState(pg);
    const esc = !s.open && s.html === "";
    await pg.tap("[data-nav-toggle]"); await pg.waitForTimeout(350); await pg.touchscreen.tap(8, 600); await pg.waitForTimeout(300); s = await navState(pg);
    const outside = !s.open && s.html === "";
    await pg.tap("[data-nav-toggle]"); await pg.waitForTimeout(350); await pg.tap("[data-nav-toggle]"); await pg.waitForTimeout(300); s = await navState(pg);
    const tog = !s.open;
    await pg.tap("[data-nav-toggle]"); await pg.waitForTimeout(350); await T.nth(0).tap(); await pg.waitForTimeout(200);
    await pg.locator('.nav-submenu a[href$="products.html"]').tap(); await pg.waitForTimeout(900);
    const nav = new URL(pg.url()).pathname.endsWith("/products.html"); s = await navState(pg);
    rec("A2.1", `Mobile drawer @${width}: opens+locks, current section expanded`, openOk && !s0.open, JSON.stringify(s0.groups.map((g) => g.shown)));
    rec("A2.2", `Mobile drawer @${width}: submenu toggles open/closed with aria-expanded`, g1 && g2);
    rec("A2.3", `Mobile drawer @${width}: Escape, backdrop/outside tap, toggle close + unlock`, esc && outside && tog);
    rec("A2.4", `Mobile drawer @${width}: submenu link navigates, drawer closed`, nav && !s.open && !errors.length, errors.join("|"));
    await ctx.close();
  }
  {
    const { ctx, pg } = await open(browser, "products.html", { width: 1366 });
    await pg.click(".site-header .nav-group-toggle >> nth=0"); await pg.waitForTimeout(200);
    const shown = await pg.$eval(".site-header .nav-group", (g) => getComputedStyle(g.querySelector(".nav-submenu")).visibility !== "hidden");
    await pg.mouse.click(700, 600); await pg.waitForTimeout(200);
    const closed = await pg.$eval(".site-header .nav-group", (g) => !g.classList.contains("is-open"));
    rec("A2.5", "Desktop dropdown opens on click and closes on outside click", shown && closed);
    await ctx.close();
  }

  /* ---------- A3 ---------- */
  {
    const { ctx, pg, errors } = await open(browser, `product.html?id=${U(1)}`);
    const r = await pg.evaluate(() => ({ svc: !!window.IBRReviewsService, cards: document.querySelectorAll("#product-reviews .review-card").length, avg: document.querySelector(".reviews-average")?.textContent.trim(), bars: document.querySelectorAll(".reviews-distribution li").length, note: !!document.querySelector(".reviews-note a[href='review.html']"), hidden: document.getElementById("product-reviews-section").hidden }));
    rec("A3.1", "Approved reviews render: average, count, 5-row distribution, cards, note+link", r.svc && r.cards === 3 && r.bars === 5 && r.note && !r.hidden && !errors.length, JSON.stringify(r));
    await pg.selectOption("#reviews-rating", "4"); await pg.waitForTimeout(400);
    rec("A3.2", "Rating filter re-queries the approved view", (await pg.$$eval("#product-reviews .review-card", (e) => e.length)) >= 1);
    const calls = await pg.evaluate(() => window.__IBR_STUB_CALLS.filter((c) => /review/.test(c)));
    rec("A3.3", "Store reads only public (approved) review views; no admin function calls", calls.every((c) => /from:public_(product_reviews|review_images)/.test(c)) && calls.length > 0, [...new Set(calls)].join(","));
    await ctx.close();
  }
  {
    const { ctx, pg } = await open(browser, `product.html?id=${U(3)}`, { width: 390 });
    const t = await pg.$eval("#product-reviews", (e) => e.innerText);
    rec("A3.4", "Empty state shown (no fabricated reviews)", /لا توجد تقييمات منشورة/.test(t) && !(await pg.$(".review-card")));
    await ctx.close();
  }
  {
    const { ctx, pg } = await open(browser, `product.html?id=${U(1)}`, { mode: "error" });
    const t = await pg.evaluate(() => document.getElementById("product-reviews")?.innerText || "");
    rec("A3.5", "Service error: product falls back, reviews never claim 'no reviews'", !/لا توجد تقييمات منشورة/.test(t), t.slice(0, 80));
    await ctx.close();
  }

  await browser.close(); server.close();
  const pass = results.filter((r) => r.ok).length;
  console.log(`\n${pass}/${results.length} passed`);
  fs.mkdirSync(path.join(ROOT, "docs"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "docs/test-results-phaseA.json"), JSON.stringify({ when: new Date().toISOString(), pass, total: results.length, results }, null, 2));
  process.exit(pass === results.length ? 0 : 1);
})();
