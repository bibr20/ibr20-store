/* =========================================================
   IBR20 — Admin foundation E2E (offline, admin stub)
   node tests/e2e/admin-foundation.js
   - كل صفحات الإدارة (القديمة والجديدة) تُحمَّل دون أخطاء JavaScript
   - الحماية: غير مسجل / ليس مديراً ← لا تظهر البيانات ويعاد التوجيه
   - الصفحات الجديدة لا تكتب أي شيء في القاعدة (قراءة فقط)
   - مصادر الأرقام ظاهرة، وحالات الخطأ/عدم التوفر لا تُعرض كأصفار
   - فلاتر الزمن، الجدول (بحث/ترتيب/تصفية/تصدير)، ملف العميل، القائمة على الجوال
   ========================================================= */
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../..");
const ADMIN = "الادارة والتحكمات";
const STUB = fs.readFileSync(path.join(ROOT, "tests/fixtures/admin-supabase-stub.js"), "utf8");
const results = [];
const rec = (id, name, ok, detail = "") => { results.push({ id, name, ok, detail: String(detail).slice(0, 300) }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${detail ? " -> " + String(detail).slice(0, 200) : ""}`); };
const server = http.createServer((q, s) => { const p = decodeURIComponent(q.url.split("?")[0]); const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { "content-type": p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : "text/html; charset=utf-8" }); fs.createReadStream(f).pipe(s); });
const url = (page) => `http://localhost:${server.address().port}/${encodeURI(ADMIN)}/HTML/${page}`;

async function open(browser, page, { mode = "ok", width = 1366, wait = 1600 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript((m) => { window.__ADMIN_STUB = m; }, mode);
  const pg = await ctx.newPage(); const errors = [];
  pg.on("pageerror", (e) => errors.push(e.message));
  await pg.route("**/*", (r) => { const u = r.request().url(); if (u.startsWith("http://localhost")) return r.continue(); if (/supabase-js@2/.test(u)) return r.fulfill({ contentType: "text/javascript", body: STUB }); return r.abort(); });
  await pg.goto(url(page)); await pg.waitForTimeout(wait);
  return { ctx, pg, errors };
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch();
  const NEW = ["admin-control-center.html", "admin-insights.html", "admin-crm.html", "admin-system.html"];
  const OLD = ["admin.html", "admin-store.html", "admin-customers.html", "admin-analytics.html"];

  for (const p of NEW.concat(OLD)) {
    const { ctx, pg, errors } = await open(browser, p, { wait: 2200 });
    const visible = await pg.evaluate(() => { const c = document.querySelector("[data-admin-content]"); return c ? !c.hidden : !!document.querySelector("#admin-dashboard:not([hidden]), main"); });
    rec("AD1", `${p} loads as admin without JS errors`, visible && !errors.length, errors.join(" | "));
    if (NEW.includes(p)) {
      const writes = await pg.evaluate(() => window.__STUB_WRITES.length);
      rec("AD2", `${p} performs no database writes`, writes === 0, `writes=${writes}`);
      const nav = await pg.$$eval(".cc-nav a", (a) => a.map((x) => x.getAttribute("href")));
      rec("AD3", `${p} unified sidebar links to all 8 admin pages`, NEW.concat(OLD).every((h) => nav.includes(h)), nav.join(","));
    } else {
      const has = await pg.evaluate(() => ["admin-control-center.html", "admin-insights.html", "admin-crm.html", "admin-system.html"].every((h) => document.querySelector(`a[href="${h}"]`)));
      rec("AD3b", `${p} links to the new control-center pages`, has);
    }
    await ctx.close();
  }

  for (const mode of ["logged_out", "not_admin"]) {
    for (const p of NEW) {
      const { ctx, pg } = await open(browser, p, { mode, wait: 2000 });
      const leaked = await pg.evaluate(() => { const c = document.querySelector("[data-admin-content]"); return !!(c && !c.hidden) || /TEST-10|عميل اختبار/.test(document.body.innerText); });
      const where = decodeURI(pg.url()).split("/").pop();
      rec("AD4", `${p} [${mode}] shows no data and redirects`, !leaked && /admin\.html/.test(where), `url=${where}`);
      await ctx.close();
    }
  }

  {
    const { ctx, pg } = await open(browser, "admin-control-center.html", { wait: 2200 });
    const k = await pg.$$eval("[data-cc-kpis] .cc-kpi", (els) => els.map((e) => ({ label: e.querySelector(".cc-kpi-label").textContent, src: e.querySelector(".cc-src")?.dataset.src })));
    rec("AD5", "Every KPI carries a data-source badge", k.length === 8 && k.every((x) => ["real", "computed", "estimated", "unavailable"].includes(x.src)), JSON.stringify(k));
    const prio = await pg.$$eval("[data-cc-priorities] .cc-alert", (a) => a.map((x) => x.dataset.level));
    rec("AD6", "Priorities rendered, critical first", prio.length > 0 && prio[0] === "critical", prio.join(","));
    const before = await pg.$eval("[data-cc-kpis] .cc-kpi-value", (e) => e.textContent);
    await pg.click('[data-preset="7d"]'); await pg.waitForTimeout(800);
    const after = await pg.$eval("[data-cc-kpis] .cc-kpi-value", (e) => e.textContent);
    rec("AD7", "Time filter re-computes and is kept in the URL", /range=7d/.test(pg.url()) && before !== after, `${before} -> ${after}`);
    await pg.click('[data-preset="custom"]'); await pg.fill("#ccFrom", "2026-12-10"); await pg.fill("#ccTo", "2026-12-01"); await pg.click("[data-apply]"); await pg.waitForTimeout(300);
    rec("AD8", "Invalid custom range is rejected with a message", /range=7d/.test(pg.url()) && /غير صالحة/.test(await pg.evaluate(() => document.querySelector(".cc-toast")?.textContent || "")));
    await ctx.close();
  }
  {
    const { ctx, pg } = await open(browser, "admin-control-center.html", { mode: "no_report", wait: 2200 });
    const conv = await pg.$$eval("[data-cc-kpis] .cc-kpi", (els) => els.filter((e) => /التحويل|زوار/.test(e.textContent)).map((e) => [e.querySelector(".cc-kpi-value").textContent.trim(), e.querySelector(".cc-src").dataset.src]));
    const banner = await pg.$eval("[data-cc-banner]", (e) => e.innerText);
    rec("AD9", "Missing analytics report → 'unavailable', never 0, and banner names the source", conv.every(([v, s]) => v === "—" && s === "unavailable") && /تقرير أحداث الزوار/.test(banner), JSON.stringify(conv));
    await ctx.close();
  }
  {
    const { ctx, pg, errors } = await open(browser, "admin-control-center.html", { mode: "db_down", wait: 2200 });
    const t = await pg.evaluate(() => document.body.innerText);
    rec("AD10", "Database down → error banner + unavailable states, no crash", /مصادر لم تُقرأ/.test(t) && !errors.length, errors.join("|"));
    await ctx.close();
  }
  {
    const { ctx, pg } = await open(browser, "admin-insights.html", { wait: 2400 });
    const pii = await pg.evaluate(() => /0500000|عميل اختبار/.test(document.body.innerText));
    rec("AD11", "Insights page shows no customer names or phones", !pii);
    const rows = () => pg.$$eval("[data-cc-products-table] tbody tr", (r) => r.length);
    const n0 = await rows(); await pg.fill("#products-q", "مكتب"); await pg.waitForTimeout(150); const n1 = await rows();
    rec("AD12", "Table search filters rows", n0 > 1 && n1 === 1, `${n0} -> ${n1}`);
    await pg.fill("#products-q", ""); await pg.click('[data-cc-products-table] [data-sort="units"]'); await pg.waitForTimeout(100);
    const sortAttr = await pg.$eval('[data-cc-products-table] [data-sort="units"]', (b) => b.closest("th").getAttribute("aria-sort"));
    rec("AD13", "Sortable headers expose aria-sort", sortAttr === "descending", sortAttr);
    const [dl] = await Promise.all([pg.waitForEvent("download"), pg.click("[data-cc-products-table] [data-export]")]);
    const csv = fs.readFileSync(await dl.path(), "utf8");
    rec("AD14", "CSV export downloads with BOM and Arabic headers", csv.startsWith("﻿") && /المنتج/.test(csv), dl.suggestedFilename());
    const funnel = await pg.$$eval("[data-cc-funnel] li", (l) => l.length);
    const answers = await pg.$$eval("[data-cc-answers] tr", (r) => r.length);
    rec("AD15", "Journey funnel (5 steps) and 10 direct answers rendered", funnel === 5 && answers === 10, `${funnel}/${answers}`);
    await ctx.close();
  }
  {
    const { ctx, pg } = await open(browser, "admin-crm.html", { width: 390, wait: 2200 });
    const n = await pg.$$eval("[data-cc-customers] tbody tr", (r) => r.length);
    await pg.click('[data-seg="needs_reply"]'); await pg.waitForTimeout(150);
    const seg = await pg.$$eval("[data-cc-customers] tbody tr", (r) => r.length);
    rec("AD16", "CRM list + segment filter", n === 5 && seg === 2, `${n} -> ${seg}`);
    await pg.click("[data-cc-customers] tbody tr[data-clickable]"); await pg.waitForTimeout(400);
    const open1 = await pg.evaluate(() => document.querySelector("[data-cc-drawer]").classList.contains("is-open") && /الطلبات/.test(document.querySelector("[data-cc-profile]").innerText) && document.activeElement?.hasAttribute("data-cc-close"));
    await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
    const closed = await pg.evaluate(() => !document.querySelector("[data-cc-drawer]").classList.contains("is-open") && document.querySelector("[data-cc-profile]").innerHTML === "");
    rec("AD17", "Customer profile drawer opens (focus moved), Escape closes and clears PII from DOM", open1 && closed);
    const stored = await pg.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    rec("AD18", "No customer data persisted in browser storage", !/0500000|عميل اختبار/.test(stored));
    await pg.click("[data-cc-menu]"); await pg.waitForTimeout(350);
    const side = await pg.evaluate(() => document.getElementById("ccSidebar").classList.contains("is-open"));
    await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
    rec("AD19", "Mobile sidebar opens from menu button and closes on Escape", side && !(await pg.evaluate(() => document.getElementById("ccSidebar").classList.contains("is-open"))));
    await ctx.close();
  }
  {
    const { ctx, pg } = await open(browser, "admin-system.html", { wait: 2600 });
    const t = await pg.evaluate(() => document.body.innerText);
    const missing = await pg.$$eval("[data-cc-proposed] tbody tr", (r) => r.length);
    rec("AD20", "System page: service status, proposed objects probed (read-only), quality table", /قاعدة البيانات/.test(t) && missing === 13 /* 9 سابقة + 4 للصفحة الرئيسية والحملات (008/009) */ && /جودة البيانات/.test(t) && (await pg.evaluate(() => window.__STUB_WRITES.length)) === 0, `proposed=${missing}`);
    await ctx.close();
  }

  await browser.close(); server.close();
  const pass = results.filter((r) => r.ok).length;
  console.log(`\n${pass}/${results.length} passed`);
  fs.writeFileSync(path.join(ROOT, "docs/test-results-admin.json"), JSON.stringify({ when: new Date().toISOString(), pass, total: results.length, results }, null, 2));
  process.exit(pass === results.length ? 0 : 1);
})();
