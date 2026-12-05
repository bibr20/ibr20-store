/* node tests/e2e/store-events.js — store→admin tracking bridge (offline stub) */
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../..");
const STUB = fs.readFileSync(path.join(ROOT, "tests/fixtures/supabase-stub.js"), "utf8");
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const results = []; const rec = (id, n, ok, d = "") => { results.push({ id, n, ok, d }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${n}${d ? " -> " + d : ""}`); };
const server = http.createServer((q, s) => { const p = decodeURIComponent(q.url.split("?")[0]); const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { "content-type": p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : "text/html; charset=utf-8" }); fs.createReadStream(f).pipe(s); });
async function open(b, page, consent = "denied") {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.addInitScript((c) => { window.__IBR_STUB_MODE = "ok"; sessionStorage.setItem("ibr-welcome-shown-v2", "1"); localStorage.setItem("ibr-analytics-consent-v1", c); localStorage.setItem("ibr-cart", JSON.stringify([{ id: "00000000-0000-4000-8000-000000000001", qty: 1 }])); }, consent);
  const pg = await ctx.newPage(); const errors = []; const posts = [];
  pg.on("pageerror", (e) => errors.push(e.message));
  await pg.route("**/*", (r) => { const u = r.request().url(); if (u.startsWith("http://localhost")) return r.continue(); if (/supabase-js@2/.test(u)) return r.fulfill({ contentType: "text/javascript", body: STUB }); if (/functions\/v1\/ibr-analytics/.test(u)) { posts.push(r.request().postData() || ""); return r.fulfill({ status: 200, contentType: "application/json", body: '{"success":true}' }); } return r.abort(); });
  await pg.goto(`http://localhost:${server.address().port}/${page}`); await pg.waitForTimeout(1300);
  return { ctx, pg, errors, posts };
}
(async () => {
  await new Promise((r) => server.listen(0, r)); const b = await chromium.launch();
  {
    const { ctx, pg, errors } = await open(b, `product.html?id=${U(1)}`);
    await pg.evaluate((id) => window.IBRWishlist.toggle({ id, name: "x", price: 1 }), U(1)); await pg.waitForTimeout(300);
    await pg.evaluate((id) => window.IBRWishlist.toggle({ id, name: "x", price: 1 }), U(1)); await pg.waitForTimeout(300);
    const s = await pg.evaluate(() => window.IBRStoreEvents.stats());
    rec("SE1", "Favorite add forwarded (core), remove held (extended, disabled)", s.forwarded === 1 && s.heldExtended === 1 && !errors.length, JSON.stringify(s));
    await ctx.close();
  }
  {
    const { ctx, pg, errors } = await open(b, "cart.html");
    const before = await pg.evaluate(() => JSON.parse(localStorage.getItem("ibr-cart")).length);
    await pg.evaluate(() => window.IBR?.remove ? window.IBR.remove("00000000-0000-4000-8000-000000000001") : document.querySelector("[data-remove],.remove-item,.cart-remove")?.click());
    await pg.waitForTimeout(400);
    const after = await pg.evaluate(() => JSON.parse(localStorage.getItem("ibr-cart") || "[]").length);
    const s = await pg.evaluate(() => window.IBRStoreEvents.stats());
    rec("SE2", "Cart removal still works and emits remove_from_cart (held)", before === 1 && after === 0 && s.heldExtended === 1 && !errors.length, JSON.stringify({ before, after, s }));
    await ctx.close();
  }
  {
    const { ctx, pg, errors } = await open(b, `product.html?id=${U(1)}`);
    await pg.evaluate(() => { for (let i = 0; i < 5; i++) window.dispatchEvent(new CustomEvent("ibr:track", { detail: { event: "inquiry_submitted" } })); }); await pg.waitForTimeout(300);
    const s = await pg.evaluate(() => window.IBRStoreEvents.stats());
    rec("SE3", "Duplicate events within 2s are deduplicated", s.forwarded === 1 && s.deduped === 4, JSON.stringify(s));
    await ctx.close();
  }
  {
    const { ctx, pg, errors, posts } = await open(b, "contact.html", "denied");
    const s = await pg.evaluate(() => ({ a: !!window.IBRAnalytics, e: !!window.IBRStoreEvents, banner: !!document.querySelector(".ibr-privacy-banner,[data-ibr-consent]") }));
    await pg.waitForTimeout(500);
    rec("SE4", "contact.html loads analytics+bridge without consent UI and sends nothing when consent denied", s.a && s.e && !s.banner && posts.length === 0 && !errors.length, JSON.stringify({ ...s, posts: posts.length, errors }));
    await ctx.close();
  }
  {
    const { ctx, pg, posts } = await open(b, `product.html?id=${U(1)}`, "granted");
    await pg.evaluate((id) => window.IBRWishlist.toggle({ id, name: "مكتب", price: 1, category_id: null }), U(1));
    await pg.waitForTimeout(400); await pg.evaluate(() => window.IBRAnalytics?.flush?.()); await pg.waitForTimeout(1500);
    const all = posts.join("\n");
    rec("SE5", "With consent: favorite event sent; payload has no names/phones", /"favorite"/.test(all) && !/05\d{8}|مكتب/.test(all), `posts=${posts.length}`);
    await ctx.close();
  }
  await b.close(); server.close();
  const pass = results.filter((r) => r.ok).length; console.log(`\n${pass}/${results.length} passed`);
  fs.writeFileSync(path.join(ROOT, "docs/test-results-store-events.json"), JSON.stringify({ when: new Date().toISOString(), pass, total: results.length, results }, null, 2));
  process.exit(pass === results.length ? 0 : 1);
})();
