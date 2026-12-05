/* =========================================================
   IBR20 — Home CMS & Campaigns E2E (offline stubs, no network, no real purchases)
   node tests/e2e/home-cms.js
   - رحلة المدير: فتح الصفحة، بنر + صورة، تعديل عنوان قسم، اختيار منتجات،
     ترتيب الأقسام، حفظ مسودة، معاينة، نشر، استرجاع — وانعكاس كل ذلك على المتجر.
   - صفحة الحملات: حملة جديدة مثبتة على شريط، نسبة، ترتيب، تقرير، مساعد، معاينة شخص.
   - رحلة العميل: البنر، الأقسام، الأشرطة، المقترحات، فتح منتج، السلة، المفضلة،
     الشراء المباشر (حتى صفحة السلة فقط)، وتسجيل التحليلات بموافقة.
   - حالات الفشل: الخدمة متوقفة، صور معطلة، منتجات غير متاحة، محتوى منتهٍ.
   - الحماية: غير مدير/غير مسجل، الوضع المحلي (قبل SQL 008) لا يكتب في القاعدة.
   ========================================================= */
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../..");
const ADMIN = "الادارة والتحكمات";
const ADMIN_STUB = fs.readFileSync(path.join(ROOT, "tests/fixtures/admin-supabase-stub.js"), "utf8");
const STORE_STUB = fs.readFileSync(path.join(ROOT, "tests/fixtures/supabase-stub.js"), "utf8");
const svgFor = require(path.join(ROOT, "tests/fixtures/img-stub.js"));
const SHOTS = path.join(ROOT, "docs/screenshots/home-cms");
fs.mkdirSync(SHOTS, { recursive: true });
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const results = [];
const rec = (id, name, ok, detail = "") => { results.push({ id, name, ok: !!ok, detail: String(detail).slice(0, 400) }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${detail ? " -> " + String(detail).slice(0, 220) : ""}`); };
const server = http.createServer((q, s) => { const p = decodeURIComponent(q.url.split("?")[0]); const f = path.join(ROOT, p === "/" ? "index.html" : p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { "content-type": p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : "text/html; charset=utf-8" }); fs.createReadStream(f).pipe(s); });
const base = () => `http://localhost:${server.address().port}`;
const adminUrl = (page) => `${base()}/${encodeURI(ADMIN)}/HTML/${page}`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function context(browser, { home = "remote", admin = "ok", width = 1366, consent = "denied", storeMode = "ok", report = false, brokenImages = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 500, hasTouch: width < 500 });
  await ctx.addInitScript((o) => {
    window.__ADMIN_STUB = o.admin; window.__ADMIN_HOME = o.home; window.__ADMIN_HOME_REPORT = o.report; window.__IBR_STUB_MODE = o.storeMode;
    try { sessionStorage.setItem("ibr-welcome-shown-v2", "1"); localStorage.setItem("ibr-analytics-consent-v1", o.consent); localStorage.setItem("__ibr_stub_catalog", "large"); } catch (e) { /* noop */ }
  }, { admin, home, report, consent, storeMode });
  const posts = [];
  await ctx.route("**/*", (r) => {
    const u = r.request().url();
    if (u.startsWith("http://localhost")) return r.continue();
    if (/supabase-js@2/.test(u)) { const fr = r.request().frame(); const isStore = fr && !/الادارة|%D8%A7%D9%84%D8%A7%D8%AF%D8%A7%D8%B1%D8%A9/.test(fr.url()); return r.fulfill({ contentType: "text/javascript", body: isStore ? STORE_STUB : ADMIN_STUB }); }
    if (/functions\/v1\/ibr-analytics/.test(u)) { posts.push(r.request().postData() || ""); return r.fulfill({ status: 200, contentType: "application/json", body: '{"success":true}' }); }
    if (u.startsWith("https://img.test/")) return brokenImages ? r.abort() : r.fulfill({ contentType: "image/svg+xml", body: svgFor(u) });
    return r.abort();
  });
  return { ctx, posts };
}
async function page(ctx, url, wait = 1800) {
  const pg = await ctx.newPage(); const errors = [];
  pg.on("pageerror", (e) => errors.push(e.message));
  pg.on("dialog", (d) => d.accept());
  await pg.goto(url); await pg.waitForTimeout(wait);
  return { pg, errors };
}
const db = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem("__ibr_stub_db") || "{}"));
const storeState = (pg) => pg.evaluate(() => ({
  source: window.IBRHomeContent && window.IBRHomeContent.current() && window.IBRHomeContent.current().source,
  order: [...document.querySelectorAll("main > [data-home-section]")].filter((e) => !e.classList.contains("ibr-home-off") && !e.hidden).map((e) => e.dataset.homeSectionId || e.dataset.homeSection),
  rails: [...document.querySelectorAll("#ibr-home-rails [data-zone]")].reduce((a, li) => { (a[li.dataset.zone] = a[li.dataset.zone] || []).push({ id: li.dataset.productId, source: li.dataset.source }); return a; }, {}),
  railTitles: [...document.querySelectorAll("#ibr-home-rails .ibr-rail-head h2, #ibr-home-rails .ibr-rail-head h3")].map((h) => h.textContent.trim()),
  managed: [...document.querySelectorAll("[data-home-managed]")].map((s) => ({ type: s.className, text: s.innerText.slice(0, 300), ids: [...s.querySelectorAll("[data-product-id]")].map((x) => x.dataset.productId) })),
  recs: [...document.querySelectorAll("#home-recommendations-list a[href*='id=']")].map((a) => new URL(a.href).searchParams.get("id")),
  recTitle: (document.querySelector('[data-home-text="recommendations.title"]') || {}).textContent,
  health: [].concat(window.IBRHomeContent ? window.IBRHomeContent.health() : [], window.IBRHomeRails ? window.IBRHomeRails.health() : [])
}));
// نص البنر داخل إطار banner.html؛ ينتظر حتى 5 ثوانٍ ظهور النص المتوقع (البنر يُحمَّل بعد المحتوى)
const bannerText = async (pg, expect) => { let t = ""; for (let i = 0; i < 10; i++) { const f = pg.frames().find((x) => /banner\.html/.test(x.url())); t = f ? await f.evaluate(() => document.body.innerText).catch(() => "") : ""; if (!expect || expect.test(t)) return t; await pg.waitForTimeout(500); } return t; };
const overflowX = (pg) => pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const modal = (pg) => pg.locator(".hc-modal").last();
const closeModal = async (pg) => { await modal(pg).locator("[data-close]").first().click(); await pg.waitForTimeout(200); };

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch();

  /* ================= رحلة المدير: إدارة الصفحة الرئيسية ================= */
  {
    const { ctx } = await context(browser, { home: "remote" });
    const { pg, errors } = await page(ctx, adminUrl("admin-homepage.html"), 3200);
    const tabs = await pg.$$eval("[data-hc-tabs] [role=tab]", (t) => t.map((x) => x.textContent));
    const localBanner = await pg.locator("[data-hc-bar] .cc-banner").count();
    rec("HA1", "Homepage CMS opens for admin (8 tabs, remote mode, no JS errors)", tabs.length === 8 && localBanner === 0 && !errors.length, `${tabs.join("|")} ${errors.join("|")}`);
    const navOk = await pg.$$eval(".cc-nav a", (a) => a.map((x) => x.getAttribute("href"))).then((h) => h.includes("admin-homepage.html") && h.includes("admin-campaigns.html"));
    rec("HA1b", "Unified sidebar links to both new pages", navOk);
    await pg.waitForTimeout(1500);
    await pg.screenshot({ path: path.join(SHOTS, "admin-homepage-overview.png"), fullPage: false });

    // البنر + صورة
    await pg.click('[data-tab="banners"]'); await pg.waitForTimeout(500);
    await pg.click("[data-add-banner]"); await pg.waitForTimeout(400);
    const m = modal(pg);
    await m.locator('input[type=file]').first().setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
    await pg.waitForTimeout(300);
    const badType = await m.locator("[data-err]").first().textContent();
    await m.locator('input[type=file]').first().setInputFiles({ name: "winter.png", mimeType: "image/png", buffer: PNG });
    await pg.waitForTimeout(900);
    const imgSrc = await modal(pg).locator(".hc-media-preview img").first().getAttribute("src").catch(() => "");
    rec("HA2", "Image upload: invalid type rejected, PNG uploaded to the existing media bucket and previewed", /غير مسموح/.test(badType) && /^https:\/\/img\.test\/media\/home\/\d{4}-\d{2}\//.test(imgSrc || ""), `${badType} | ${imgSrc}`);
    await modal(pg).getByLabel("العنوان الرئيسي", { exact: true }).fill("عرض الشتاء (اختبار)");
    await modal(pg).getByLabel("العنوان الفرعي / الوصف", { exact: true }).fill("مكاتب خشبية بخصم لفترة محدودة");
    await modal(pg).getByLabel("نص الزر", { exact: true }).fill("تسوّق المكاتب");
    const url = modal(pg).getByLabel("رابط الزر", { exact: true });
    await url.fill("javascript:alert(1)"); await pg.waitForTimeout(150);
    const urlWarn = await modal(pg).locator(".hc-field-error").filter({ hasText: "رابط غير صالح" }).count();
    await url.fill("products.html?category=desks");
    await modal(pg).getByLabel("وصف الصورة (لقارئ الشاشة)", { exact: true }).fill("مكتب خشبي في غرفة مضيئة");
    rec("HA3", "Banner form: unsafe javascript: link flagged; title/subtitle/CTA/alt editable", urlWarn === 1);
    await closeModal(pg);
    const bannerCard = await pg.locator("[data-i] h3").first().textContent();
    rec("HA4", "Banner card shows the new banner", /عرض الشتاء/.test(bannerCard), bannerCard);

    // تعديل عنوان قسم
    await pg.click('[data-tab="sections"]'); await pg.waitForTimeout(400);
    const recIdx = await pg.evaluate(() => window.__IBRHomepageAdmin.state.doc.sections.findIndex((s) => s.type === "recommendations"));
    await pg.locator(`.hc-order-item[data-i="${recIdx}"] [data-edit]`).click(); await pg.waitForTimeout(300);
    await modal(pg).getByLabel("العنوان", { exact: true }).fill("مختارات تناسب ذوقك (اختبار)");
    await closeModal(pg);

    // قسم منتجات بمنتجات يدوية (منها منتج غير متاح لاختبار الإخفاء)
    await pg.click('[data-add="products"]'); await pg.waitForTimeout(400);
    await modal(pg).getByLabel("العنوان", { exact: true }).fill("مختارات الورشة (اختبار)");
    await modal(pg).getByLabel("مصدر المنتجات", { exact: true }).selectOption("manual"); await pg.waitForTimeout(250);
    const picker = modal(pg).locator(".hc-picker").first();
    for (const q of ["رقم 21", "رقم 22", "رقم 14"]) { await picker.locator("input[type=search]").fill(q); await pg.waitForTimeout(150); await picker.locator(".hc-picker-results [data-add]").first().click(); await pg.waitForTimeout(120); }
    const unavailablePill = await picker.locator(".hc-picker-selected .cc-pill[data-tone=warn]").count();
    await picker.locator(".hc-picker-selected li").nth(1).locator("[data-up]").click();
    await modal(pg).getByLabel("ظاهر", { exact: true }).check();
    await closeModal(pg);
    const sec = await pg.evaluate(() => window.__IBRHomepageAdmin.state.doc.sections.find((s) => s.type === "products"));
    rec("HA5", "Product picker: search by name, manual order (▲), unavailable flagged, section enabled", sec && sec.enabled && JSON.stringify(sec.settings.source.product_ids) === JSON.stringify([U(22), U(21), U(14)]) && unavailablePill === 1, JSON.stringify(sec && sec.settings.source));

    // ترتيب: نقل "تعرّف على IBR20 AI" للأسفل، وإخفاء "دليل الاختيار"
    const before = await pg.evaluate(() => window.__IBRHomepageAdmin.state.doc.sections.map((s) => s.type));
    const aiIdx = before.indexOf("ai");
    await pg.locator(`.hc-order-item[data-i="${aiIdx}"] [data-down]`).click(); await pg.waitForTimeout(200);
    const guideIdx = await pg.evaluate(() => window.__IBRHomepageAdmin.state.doc.sections.findIndex((s) => s.type === "guide"));
    await pg.locator(`.hc-order-item[data-i="${guideIdx}"] [data-toggle]`).click(); await pg.waitForTimeout(200);
    const after = await pg.evaluate(() => window.__IBRHomepageAdmin.state.doc.sections.map((s) => s.type + (s.enabled ? "" : "(off)")));
    rec("HA6", "Sections reordered with arrows and a builtin section hidden (not deletable)", after.indexOf("ai") === aiIdx + 1 && after.includes("guide(off)") && (await pg.locator(`.hc-order-item[data-i="${after.indexOf("guide(off)")}"] [data-del]`).count()) === 0, after.join(","));
    await pg.screenshot({ path: path.join(SHOTS, "admin-homepage-sections.png"), fullPage: false });

    // حفظ مسودة
    await pg.click("[data-hc-bar] [data-save]"); await pg.waitForTimeout(700);
    let d = await db(pg);
    const draft = (d.versions || []).find((v) => v.doc_key === "homepage" && v.status === "draft");
    rec("HA7", "Save draft stores a draft only (nothing published yet) + audit entry", draft && !(d.versions || []).some((v) => v.status === "published") && d.audit.some((a) => a.action === "save_draft"), JSON.stringify((d.versions || []).map((v) => [v.id, v.status])));

    // المتجر قبل النشر: لا يتغير
    {
      const s2 = await page(ctx, `${base()}/index.html`, 2600);
      const st = await storeState(s2.pg);
      rec("HA8", "Storefront unchanged before publish (draft is not public)", !st.managed.length && !/مختارات تناسب/.test(st.recTitle || ""), JSON.stringify({ src: st.source, managed: st.managed.length }));
      await s2.pg.close();
    }

    // المعاينة
    await pg.click('[data-tab="overview"]'); await pg.waitForTimeout(3500);
    const pv = await pg.evaluate(() => { const f = document.querySelector(".hc-preview iframe"); const w = f.contentWindow; return { preview: w.IBRHomeContent && w.IBRHomeContent.isPreview, src: w.IBRHomeContent && w.IBRHomeContent.current() && w.IBRHomeContent.current().source, managed: [...w.document.querySelectorAll("[data-home-managed]")].map((s) => s.innerText.slice(0, 120)), recTitle: (w.document.querySelector('[data-home-text="recommendations.title"]') || {}).textContent, store: w.localStorage.getItem("ibr-cart") }; });
    rec("HA9", "Preview renders the unpublished draft inside the real homepage", pv.preview && pv.src === "preview" && pv.managed.some((t) => /مختارات الورشة/.test(t)) && /مختارات تناسب/.test(pv.recTitle || ""), JSON.stringify(pv).slice(0, 300));
    await pg.click('[data-device="mobile"]'); await pg.waitForTimeout(600);
    await pg.screenshot({ path: path.join(SHOTS, "admin-homepage-preview-mobile.png"), fullPage: false });
    await pg.click('[data-device="desktop"]');
    await pg.click("[data-health]"); await pg.waitForTimeout(2200);
    const health = await pg.$$eval("[data-health-out] .cc-alert strong", (a) => a.map((x) => x.textContent));
        const healthDone = await pg.locator("[data-health-out] .cc-skeleton").count() === 0 && (health.length > 0 || await pg.locator("[data-health-out] .cc-state").count() > 0);
    rec("HA10", "Health check runs (validation + links + images + live preview) and reports results", healthDone, health.join(" | ") || "no issues");

    // نشر
    await pg.click("[data-hc-bar] [data-publish]"); await pg.waitForTimeout(900);
    d = await db(pg);
    const pub1 = (d.versions || []).find((v) => v.doc_key === "homepage" && v.status === "published");
    rec("HA11", "Publish creates the published version with who/when + audit", pub1 && pub1.published_by_email === "admin@test.local" && d.audit.some((a) => a.action === "publish"), JSON.stringify(pub1 && { id: pub1.id, by: pub1.published_by_email }));

    // المتجر بعد النشر
    {
      const s2 = await page(ctx, `${base()}/index.html`, 3200);
      const st = await storeState(s2.pg);
      const bt = await bannerText(s2.pg, /عرض الشتاء/);
      const prodSec = st.managed.find((x) => /مختارات الورشة/.test(x.text));
      const aiPos = st.order.indexOf("ai"), benPos = st.order.indexOf("benefits");
      rec("HA12", "Storefront reflects publish: banner title/CTA from CMS", st.source === "live" && /عرض الشتاء/.test(bt) && /تسوّق المكاتب/.test(bt), bt.slice(0, 160));
      rec("HA13", "Storefront: product section in chosen order; unavailable product hidden; live prices", prodSec && JSON.stringify(prodSec.ids) === JSON.stringify([U(22), U(21)]), JSON.stringify(prodSec && prodSec.ids));
      rec("HA14", "Storefront: edited section title, new order, hidden section gone without a gap", /مختارات تناسب/.test(st.recTitle || "") && !st.order.includes("guide") && aiPos > benPos, st.order.join(","));
      await s2.pg.screenshot({ path: path.join(SHOTS, "store-home-after-publish-desktop.png"), fullPage: true });
      rec("HA15", "Storefront after publish: no JS errors", !s2.errors.length, s2.errors.join("|"));
      await s2.pg.close();
    }

    // تعديل ثانٍ ونشر ثم استرجاع
    await pg.click('[data-tab="sections"]'); await pg.waitForTimeout(300);
    const g = await pg.evaluate(() => window.__IBRHomepageAdmin.state.doc.sections.findIndex((s) => s.type === "about"));
    await pg.locator(`.hc-order-item[data-i="${g}"] [data-toggle]`).click(); await pg.waitForTimeout(150);
    await pg.click("[data-hc-bar] [data-publish]"); await pg.waitForTimeout(900);
    {
      const s2 = await page(ctx, `${base()}/index.html`, 2600);
      const st = await storeState(s2.pg);
      rec("HA16", "Second publish hides the about section on the store", !st.order.includes("about"), st.order.join(","));
      await s2.pg.close();
    }
    await pg.click('[data-tab="history"]'); await pg.waitForTimeout(800);
    const rows = await pg.$$eval("[data-v] tbody tr", (r) => r.map((x) => x.innerText.replace(/\s+/g, " ")));
    await pg.locator("[data-v] [data-rb]").first().click(); await pg.waitForTimeout(1000);
    d = await db(pg);
    const pubNow = (d.versions || []).find((v) => v.doc_key === "homepage" && v.status === "published");
    {
      const s2 = await page(ctx, `${base()}/index.html`, 2600);
      const st = await storeState(s2.pg);
      rec("HA17", "Rollback publishes the previous version as a new version (store shows about again)", pubNow && pubNow.source_version_id === pub1.id && st.order.includes("about") && d.audit.some((a) => a.action === "rollback"), JSON.stringify({ rows: rows.length, src: pubNow && pubNow.source_version_id, order: st.order }));
      await s2.pg.close();
    }
    const auditList = await pg.$$eval("[data-a] li", (l) => l.map((x) => x.textContent));
    rec("HA18", "Change log shows who and when for save/publish/rollback", auditList.some((x) => /نشر/.test(x) && /admin@test\.local/.test(x)) && auditList.some((x) => /استرجاع/.test(x)), auditList.slice(0, 3).join(" / "));

    // مكتبة الصور: منع حذف صورة مستخدمة في المنشور
    await pg.click('[data-tab="media"]'); await pg.waitForTimeout(1500);
    const mediaCards = await pg.$$eval("[data-grid] .hc-media-card", (c) => c.map((x) => ({ used: /مستخدمة في/.test(x.textContent), del: x.querySelector("[data-del]") ? x.querySelector("[data-del]").disabled : null })));
    rec("HA19", "Media library shows usage; delete is blocked for images used in published content", mediaCards.some((x) => x.used && x.del === true), JSON.stringify(mediaCards));
    await pg.screenshot({ path: path.join(SHOTS, "admin-homepage-media.png"), fullPage: false });
    rec("HA20", "Homepage admin: no JS errors through the whole journey", !errors.length, errors.join(" | "));

    /* ================= صفحة الحملات ================= */
    const c = await page(ctx, adminUrl("admin-campaigns.html"), 3000);
    rec("HC1", "Campaigns page opens (9 tabs, no JS errors)", (await c.pg.$$("[data-hc-tabs] [role=tab]")).length === 9 && !c.errors.length, c.errors.join("|"));
    await c.pg.screenshot({ path: path.join(SHOTS, "admin-campaigns-summary.png"), fullPage: false });
    await c.pg.click('[data-tab="campaigns"]'); await c.pg.waitForTimeout(400);
    await c.pg.click("[data-new]"); await c.pg.waitForTimeout(500);
    const cm = modal(c.pg);
    await cm.getByLabel("اسم الحملة (داخلي)", { exact: true }).fill("حملة الشتاء (اختبار)");
    await cm.getByLabel("الحالة", { exact: true }).selectOption("active");
    await cm.getByLabel("عنوان الشريط أثناء الحملة", { exact: true }).fill("دفء الخشب هذا الشتاء");
    await cm.getByLabel("مصدر المنتجات", { exact: true }).selectOption("featured"); await c.pg.waitForTimeout(200);
    const pinBox = cm.locator(".hc-picker").filter({ hasText: "منتجات مثبتة" });
    await pinBox.locator("input[type=search]").fill("رقم 33"); await c.pg.waitForTimeout(150);
    await pinBox.locator(".hc-picker-results [data-add]").first().click();
    await cm.getByLabel("مقفلة (بدون تخصيص)", { exact: true }).check();
    await closeModal(c.pg);
    // الأشرطة: نسبة وترتيب
    await c.pg.click('[data-tab="rails"]'); await c.pg.waitForTimeout(400);
    await c.pg.locator("#panel-rails [data-rails] > .cc-card").nth(2).locator("[data-up]").click(); await c.pg.waitForTimeout(300);
    const railOrder = await c.pg.evaluate(() => window.__IBRCampaignsAdmin.state.doc.rails.map((r) => r.id));
    await c.pg.screenshot({ path: path.join(SHOTS, "admin-campaigns-rails.png"), fullPage: false });
    await c.pg.click("[data-hc-bar] [data-publish]"); await c.pg.waitForTimeout(900);
    d = await db(c.pg);
    rec("HC2", "Campaign created, rails reordered, published", railOrder.join() === "r1,r3,r2" && (d.versions || []).some((v) => v.doc_key === "campaigns" && v.status === "published"), railOrder.join());
    {
      const s2 = await page(ctx, `${base()}/index.html`, 3000);
      const st = await storeState(s2.pg);
      const zones = Object.keys(st.rails);
      rec("HC3", "Store: campaign on rail 1 (pinned product first, campaign title, locked = no personal items)", st.rails.r1 && st.rails.r1[0].id === U(33) && st.rails.r1.every((x) => x.source === "campaign" || x.source === "fallback") && st.railTitles[0] === "دفء الخشب هذا الشتاء", JSON.stringify({ r1: st.rails.r1, t: st.railTitles }));
      rec("HC4", "Store: rails follow the admin order (r1, r3, r2) with no duplicates across rails or recommendations", zones.join() === "r1,r3,r2" && (() => { const all = Object.values(st.rails).flat().map((x) => x.id).concat(st.recs); return new Set(all).size === all.length; })(), zones.join() + " recs=" + st.recs.length);
      await s2.pg.close();
    }
    await c.pg.click('[data-tab="calendar"]'); await c.pg.waitForTimeout(300);
    rec("HC5", "Calendar shows the active campaign", (await c.pg.locator(".hc-cal-bar", { hasText: "حملة الشتاء" }).count()) > 0);
    await c.pg.click('[data-tab="performance"]'); await c.pg.waitForTimeout(1200);
    const perf = await c.pg.locator("#panel-performance").innerText();
    rec("HC6", "Performance tab without SQL 009 says 'unavailable' (never shows zeros)", /غير متاحة/.test(perf) && !/\b0 \/ 0\b/.test(perf), perf.slice(0, 160));
    await c.pg.click('[data-tab="assistant"]'); await c.pg.waitForTimeout(300);
    const tips = await c.pg.$$eval("#panel-assistant .cc-alert strong", (a) => a.map((x) => x.textContent));
    rec("HC7", "Assistant gives rule-based suggestions only", tips.length > 0 && (await c.pg.locator("#panel-assistant [data-apply], #panel-assistant [data-auto]").count()) === 0, tips.slice(0, 3).join(" | "));
    await c.pg.click('[data-tab="preview"]'); await c.pg.waitForTimeout(3500);
    await c.pg.locator("[data-persona]").selectOption("interest:kids-furniture"); await c.pg.waitForTimeout(2200);
    const exp = await c.pg.locator("[data-explain]").innerText();
    rec("HC8", "Preview by persona explains each item's source", /التخصيص مفعّل|لا تخصيص/.test(exp) && /حملة|إداري/.test(exp), exp.slice(0, 200));
    await c.pg.screenshot({ path: path.join(SHOTS, "admin-campaigns-preview.png"), fullPage: false });
    rec("HC9", "Campaigns admin: no JS errors", !c.errors.length, c.errors.join("|"));

    /* ================= رحلة العميل ================= */
    const cust = await page(ctx, `${base()}/index.html`, 3200);
    const st = await storeState(cust.pg);
    rec("HJ1", "Customer sees banner, sections and 3 rails", /عرض الشتاء/.test(await bannerText(cust.pg, /عرض الشتاء/)) && Object.keys(st.rails).length === 3 && st.order.length >= 6, JSON.stringify(Object.fromEntries(Object.entries(st.rails).map(([k, v]) => [k, v.length]))));
    rec("HJ2", "Recommendations shown and not duplicated by rails", st.recs.length > 0 && !st.recs.some((id) => Object.values(st.rails).flat().some((x) => x.id === id)), `recs=${st.recs.length}`);
    const card = cust.pg.locator('#ibr-home-rails [data-zone="r3"]').first();
    const pid = await card.getAttribute("data-product-id");
    await card.locator('[data-rail-action="cart"]').click(); await cust.pg.waitForTimeout(500);
    const cart = await cust.pg.evaluate(() => JSON.parse(localStorage.getItem("ibr-cart") || "[]"));
    rec("HJ3", "Add to cart from a rail uses the existing cart (ibr-cart)", cart.some((x) => String(x.id) === pid), JSON.stringify(cart).slice(0, 120));
    await card.locator('[data-rail-action="fav"]').click(); await cust.pg.waitForTimeout(1200);
    const wl = await cust.pg.evaluate(() => localStorage.getItem("ibr20_wishlist_v2") || "");
    rec("HJ4", "Wishlist heart uses the existing wishlist (ibr20_wishlist_v2)", wl.includes(pid), wl.slice(0, 120));
    const name = await cust.pg.locator('#ibr-home-rails [data-zone="r2"] .ibr-rail-name').first();
    const href = await name.getAttribute("href");
    await Promise.all([cust.pg.waitForNavigation(), name.click()]);
    rec("HJ5", "Opening a product goes to product.html", /product\.html\?id=/.test(cust.pg.url()) && /product\.html/.test(href), cust.pg.url().split("/").pop());
    await cust.pg.goBack(); await cust.pg.waitForTimeout(2600);
    const buyCard = cust.pg.locator('#ibr-home-rails [data-zone="r2"]').nth(1);
    const buyId = await buyCard.getAttribute("data-product-id");
    await Promise.all([cust.pg.waitForNavigation(), buyCard.locator('[data-rail-action="buy"]').click()]);
    const cart2 = await cust.pg.evaluate(() => JSON.parse(localStorage.getItem("ibr-cart") || "[]"));
    rec("HJ6", "Buy now adds to cart and opens cart.html (no real purchase made)", /cart\.html/.test(cust.pg.url()) && cart2.some((x) => String(x.id) === buyId), cust.pg.url().split("/").pop());
    rec("HJ7", "Customer journey: no JS errors", !cust.errors.length, cust.errors.join("|"));
    await cust.pg.close();
    await ctx.close();
  }

  /* ================= التحليلات (بموافقة) ================= */
  {
    const { ctx, posts } = await context(browser, { home: "remote", consent: "granted" });
    const seed = await page(ctx, adminUrl("admin-homepage.html"), 2400);
    await seed.pg.click("[data-hc-bar] [data-save]"); await seed.pg.waitForTimeout(500); await seed.pg.click("[data-hc-bar] [data-publish]"); await seed.pg.waitForTimeout(800);
    const s = await page(ctx, `${base()}/index.html`, 2800);
    await s.pg.locator("#ibr-home-rails").scrollIntoViewIfNeeded(); await s.pg.waitForTimeout(1800);
    const card = s.pg.locator('#ibr-home-rails [data-zone="r1"]').first();
    await card.locator('[data-rail-action="cart"]').click(); await s.pg.waitForTimeout(400);
    await s.pg.evaluate(() => window.IBRAnalytics && window.IBRAnalytics.flush && window.IBRAnalytics.flush()); await s.pg.waitForTimeout(1800);
    const all = posts.join("\n");
    rec("HT1", "Viewable impressions sent as recommendation_shown with encoded placement (zone|campaign|source)", /recommendation_shown/.test(all) && /home\|r1\|c=[^|]+\|s=(admin|campaign|personal|fallback)/.test(all), `posts=${posts.length}`);
    rec("HT2", "Add-to-cart recorded through the existing analytics; no names/phones in payloads", /add_to_cart/.test(all) && !/05\d{8}/.test(all), "");
    await ctx.close();
  }
  {
    const { ctx, posts } = await context(browser, { home: "remote", consent: "denied" });
    const s = await page(ctx, `${base()}/index.html`, 2600);
    await s.pg.mouse.wheel(0, 900); await s.pg.waitForTimeout(1800);
    await s.pg.evaluate(() => window.IBRAnalytics && window.IBRAnalytics.flush && window.IBRAnalytics.flush()); await s.pg.waitForTimeout(800);
    rec("HT3", "No analytics sent without consent", posts.length === 0, `posts=${posts.length}`);
    await ctx.close();
  }

  /* ================= الوضع المحلي (قبل SQL 008) والصلاحيات ================= */
  {
    const { ctx } = await context(browser, { home: "local" });
    const { pg, errors } = await page(ctx, adminUrl("admin-homepage.html"), 3000);
    const banner = await pg.locator("[data-hc-bar] .cc-banner").innerText().catch(() => "");
    const pubDisabled = await pg.locator("[data-hc-bar] [data-publish]").isDisabled();
    await pg.click('[data-tab="sections"]'); await pg.waitForTimeout(300);
    await pg.locator(".hc-order-item[data-i='1'] [data-toggle]").click();
    await pg.click("[data-hc-bar] [data-save]"); await pg.waitForTimeout(500);
    const local = await pg.evaluate(() => !!JSON.parse(localStorage.getItem("ibr-admin-home-local-v1") || "{}").homepage);
    const writes = await pg.evaluate(() => window.__STUB_WRITES.filter((w) => w[0] !== "storage").length);
    rec("HL1", "Before SQL 008: local draft mode, publish disabled, draft saved in this browser, zero DB writes", /المسودة المحلية/.test(banner) && pubDisabled && local && writes === 0 && !errors.length, `writes=${writes} ${errors.join("|")}`);
    await pg.click('[data-tab="overview"]'); await pg.waitForTimeout(3500);
    const pv = await pg.evaluate(() => { const w = document.querySelector(".hc-preview iframe").contentWindow; return w.IBRHomeContent && w.IBRHomeContent.current().source; });
    rec("HL2", "Preview works in local mode", pv === "preview", pv);
    await ctx.close();
  }
  for (const mode of ["not_admin", "logged_out"]) {
    for (const p of ["admin-homepage.html", "admin-campaigns.html"]) {
      const { ctx } = await context(browser, { admin: mode });
      const { pg } = await page(ctx, adminUrl(p), 2200);
      const leaked = await pg.evaluate(() => { const c = document.querySelector("[data-admin-content]"); return !!(c && !c.hidden) || !!document.querySelector(".hc-tabs [role=tab]"); });
      rec("HP1", `${p} [${mode}] shows nothing and redirects`, !leaked && /admin\.html/.test(decodeURI(pg.url()).split("/").pop()), decodeURI(pg.url()).split("/").pop());
      await ctx.close();
    }
  }

  /* ================= تقارير الأداء (محاكاة 009) ================= */
  {
    const { ctx } = await context(browser, { home: "remote", report: true });
    const { pg, errors } = await page(ctx, adminUrl("admin-campaigns.html") + "#performance", 3200);
    const kpis = await pg.$$eval("#panel-performance .cc-kpi-value", (k) => k.map((x) => x.textContent));
    const rows = await pg.$$eval("#panel-performance [data-t1] tbody tr", (r) => r.length);
    await pg.screenshot({ path: path.join(SHOTS, "admin-campaigns-performance.png"), fullPage: false });
    await pg.click('[data-tab="assistant"]'); await pg.waitForTimeout(300);
    const tips = await pg.$$eval("#panel-assistant .cc-alert strong", (a) => a.map((x) => x.textContent));
    rec("HR1", "Performance with report: KPIs, per rail/source table, personal vs admin", kpis.length === 4 && rows === 3 && !errors.length, kpis.join(" | "));
    rec("HR2", "Assistant flags low CTR rail from real numbers (suggestion only)", tips.some((t) => /نسبة نقر منخفضة/.test(t)), tips.join(" | ").slice(0, 200));
    await ctx.close();
  }

  /* ================= حالات الفشل ================= */
  {
    const { ctx } = await context(browser, { storeMode: "error" });
    const { pg, errors } = await page(ctx, `${base()}/index.html`, 3500);
    const st = await storeState(pg);
    const railsHidden = await pg.evaluate(() => { const r = document.getElementById("ibr-home-rails"); return !r || r.hidden || !r.querySelector("[data-product-id]"); });
    rec("HF1", "Supabase down: homepage keeps default sections, no empty rails box, no JS errors", st.order.includes("recommendations") && st.order.includes("benefits") && railsHidden && !errors.length, `${st.order.join(",")} ${errors.join("|")}`);
    await ctx.close();
  }
  {
    const { ctx } = await context(browser, { brokenImages: true });
    const { pg, errors } = await page(ctx, `${base()}/index.html`, 3500);
    const st = await storeState(pg);
    const vis = await pg.evaluate(() => [...document.querySelectorAll("#ibr-home-rails .ibr-rail-card")].filter((c) => c.getBoundingClientRect().height > 100).length);
    rec("HF2", "Broken product images: cards keep their layout, no JS errors", Object.keys(st.rails).length === 3 && vis > 0 && !errors.length, `cards=${vis}`);
    await ctx.close();
  }
  {
    const { ctx } = await context(browser, { home: "remote" });
    const pg0 = await ctx.newPage(); await pg0.goto(`${base()}/index.html`);
    await pg0.evaluate((ids) => {
      const S = window.IBRHomeSchema; const h = S.defaultHomepage(); const past = new Date(Date.now() - 86400000).toISOString();
      h.banners.push({ id: "b-ended", active: true, title: "بنر منتهٍ (اختبار)", subtitle: "", cta: { text: "", url: "", visible: false }, image: { desktop: "https://img.test/p1.png", mobile: "", alt: "x", position: "center" }, starts_at: null, ends_at: past, sort: 0 });
      h.sections.splice(1, 0, { type: "products", enabled: true, ends_at: past, settings: { title: "قسم منتهٍ (اختبار)", source: { type: "new", product_ids: [], category_slug: "" }, count: 4 } });
      h.sections.splice(1, 0, { type: "products", enabled: true, settings: { title: "قسم غير متاح (اختبار)", source: { type: "manual", product_ids: ids, category_slug: "" }, count: 4 } });
      localStorage.setItem("__ibr_stub_db", JSON.stringify({ versions: [{ id: 1, doc_key: "homepage", status: "published", content: S.normalizeHomepage(h) }] }));
      localStorage.removeItem("ibr-home-content-v1");
    }, [U(5), U(14)]);
    const { pg, errors } = await page(ctx, `${base()}/index.html`, 3200);
    const st = await storeState(pg);
    const bt = await bannerText(pg, /a^/);
    rec("HF3", "Ended banner/section not shown; all-unavailable section hidden; no gap", st.source === "live" && !/منتهٍ/.test(bt) && !st.managed.some((m) => /منتهٍ|غير متاح \(اختبار\)/.test(m.text)) && !errors.length, JSON.stringify(st.managed.map((m) => m.text.slice(0, 30))));
    await ctx.close();
  }

  /* ================= الجوال ================= */
  {
    const { ctx } = await context(browser, { home: "remote", width: 390 });
    const seed = await ctx.newPage(); await seed.goto(`${base()}/index.html`); await seed.close();
    const { pg, errors } = await page(ctx, `${base()}/index.html`, 3200);
    rec("HM1", "Mobile 390px homepage: no horizontal overflow, no JS errors", (await overflowX(pg)) <= 1 && !errors.length, `overflow=${await overflowX(pg)}`);
    await pg.screenshot({ path: path.join(SHOTS, "store-home-mobile.png"), fullPage: true });
    for (const p of ["admin-homepage.html", "admin-campaigns.html"]) {
      const a = await page(ctx, adminUrl(p), 2800);
      rec("HM2", `Mobile 390px ${p}: no horizontal overflow, no JS errors`, (await overflowX(a.pg)) <= 1 && !a.errors.length, `overflow=${await overflowX(a.pg)} ${a.errors.join("|")}`);
      await a.pg.screenshot({ path: path.join(SHOTS, `mobile-${p.replace(".html", ".png")}`), fullPage: false });
    }
    await ctx.close();
  }

  await browser.close(); server.close();
  const pass = results.filter((r) => r.ok).length;
  console.log(`\n${pass}/${results.length} passed`);
  fs.writeFileSync(path.join(ROOT, "docs/test-results-home-cms-e2e.json"), JSON.stringify({ when: new Date().toISOString(), pass, total: results.length, results }, null, 2));
  process.exit(pass === results.length ? 0 : 1);
})();
