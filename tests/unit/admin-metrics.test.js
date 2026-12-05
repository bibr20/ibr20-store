/* node tests/unit/admin-metrics.test.js — pure tests for الادارة والتحكمات/js/admin-metrics.js */
const path = require("path");
const assert = require("assert");
const M = require(path.join(__dirname, "../../الادارة والتحكمات/js/admin-metrics.js"));
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log("PASS", name); } catch (e) { fail++; console.log("FAIL", name, "->", e.message); } };
const NOW = new Date("2026-12-03T09:00:00Z"); // 12:00 Riyadh
const R30 = M.resolveRange("30d", NOW);

t("riyadhDate converts across midnight", () => assert.strictEqual(M.riyadhDate("2026-12-03T22:30:00Z"), "2026-12-04"));
t("resolveRange presets + previous period of equal length", () => {
  const r = M.resolveRange("7d", NOW); assert.strictEqual(r.start, "2026-11-27"); assert.strictEqual(r.end, "2026-12-03"); assert.strictEqual(r.days, 7);
  assert.strictEqual(r.previous.end, "2026-11-26"); assert.strictEqual(r.previous.start, "2026-11-20");
  const lm = M.resolveRange("last_month", NOW); assert.deepStrictEqual([lm.start, lm.end], ["2026-11-01", "2026-11-30"]);
  const tm = M.resolveRange("this_month", NOW); assert.deepStrictEqual([tm.start, tm.end], ["2026-12-01", "2026-12-03"]);
  const y = M.resolveRange("yesterday", NOW); assert.deepStrictEqual([y.start, y.end], ["2026-12-02", "2026-12-02"]);
});
t("custom range validated; invalid falls back to 30d", () => {
  assert.strictEqual(M.resolveRange("custom", NOW, { start: "2026-10-01", end: "2026-10-10" }).days, 10);
  assert.strictEqual(M.resolveRange("custom", NOW, { start: "2026-10-10", end: "2026-10-01" }).preset, "30d");
});

const orders = [
  { id: "a", status: "delivered", total_amount: 500, created_at: "2026-12-01T10:00:00Z", customer_phone: "0500000001", customer_name: "أ" },
  { id: "b", status: "cancelled", total_amount: 900, created_at: "2026-12-02T10:00:00Z", customer_phone: "+966500000001" },
  { id: "c", status: "new", total_amount: 300, created_at: "2026-11-30T10:00:00Z", customer_phone: "0500000002" },
  { id: "p", status: "delivered", total_amount: 400, created_at: "2026-10-20T10:00:00Z", customer_phone: "0500000003" }
];
t("salesSummary excludes cancelled from revenue/AOV and compares to previous", () => {
  const s = M.salesSummary(orders, R30);
  assert.strictEqual(s.orders.value, 3); assert.strictEqual(s.revenue.value, 800); assert.strictEqual(s.aov.value, 400);
  assert.strictEqual(s.revenue.previous, 400); assert.strictEqual(s.revenue.change, 100); assert.strictEqual(s.cancelled.rate, 33.3);
  assert.strictEqual(s.orders.source, "real"); assert.strictEqual(s.revenue.source, "computed");
});
t("salesSummary with no orders: AOV unavailable, not zero", () => { const s = M.salesSummary([], R30); assert.strictEqual(s.aov.source, "unavailable"); assert.strictEqual(s.aov.value, null); });
t("dailySeries has one row per day, cancelled excluded", () => { const d = M.dailySeries(orders, R30); assert.strictEqual(d.length, 30); assert.strictEqual(d.find((r) => r.date === "2026-12-02").revenue, 0); });

const products = [{ id: "P1", name: "مكتب", category_id: "C1", is_active: true }, { id: "P2", name: "كرسي", category_id: "C2", is_active: true }, { id: "P3", name: "حامل", category_id: "C2", is_active: true }];
const items = [{ order_id: "a", product_id: "P1", quantity: 2, line_total: 400 }, { order_id: "b", product_id: "P2", quantity: 1, line_total: 900 }];
t("productPerformance: top sellers, viewed-not-bought needs report", () => {
  const p = M.productPerformance({ orders, items, products, categories: [{ id: "C1", name: "مكاتب" }, { id: "C2", name: "كراسي" }] }, R30);
  assert.strictEqual(p.top[0].product_id, "P1"); assert.strictEqual(p.top.length, 1); assert.strictEqual(p.viewedNotBought.source, "unavailable");
  assert.deepStrictEqual(p.noSales.map((x) => x.product_id).sort(), ["P2", "P3"]);
  const p2 = M.productPerformance({ orders, items, products, report: { top_products: [{ product_id: "P2", views: 30, unique_visitors: 20 }, { product_id: "P1", views: 10, unique_visitors: 8 }] } }, R30);
  assert.strictEqual(p2.viewedNotBought.value[0].product_id, "P2"); assert.strictEqual(p2.top[0].conversion, 12.5);
});
t("journey: funnel, friction, abandoned; unavailable without report", () => {
  assert.strictEqual(M.journey(null).available, false);
  const j = M.journey({ overview: { unique_visitors: 100, unique_sessions: 120 }, funnel: [{ event_name: "page_view", unique_visitors: 100 }, { event_name: "product_view", unique_visitors: 60 }, { event_name: "add_to_cart", unique_visitors: 12 }, { event_name: "checkout_started", unique_visitors: 8 }, { event_name: "order_completed", unique_visitors: 4 }] });
  assert.strictEqual(j.friction.key, "add_to_cart"); assert.strictEqual(j.friction.dropOff, 80); assert.strictEqual(j.conversion.value, 4); assert.strictEqual(j.abandoned.value, 4); assert.strictEqual(j.abandoned.rate, 50);
});
t("normalizePhone unifies 05 / +966 / 00966 / Arabic digits", () => {
  ["0500000001", "+966500000001", "00966500000001", "٠٥٠٠٠٠٠٠٠١"].forEach((p) => assert.strictEqual(M.normalizePhone(p), "500000001"));
  assert.strictEqual(M.normalizePhone("123"), "");
});
t("buildCustomers merges by phone and assigns segments", () => {
  const msgs = [{ customer_phone: "0500000009", customer_name: "مهتم", status: "answered", created_at: "2026-12-01T00:00:00Z" }, { customer_phone: "0500000002", status: "new", created_at: "2026-12-01T00:00:00Z" }];
  const c = M.buildCustomers(orders, msgs, NOW);
  const one = c.find((x) => x.key === "500000001"); assert.strictEqual(one.orders, 2); assert.strictEqual(one.validOrders, 1); assert.strictEqual(one.spent, 500); assert.strictEqual(one.segment, "new");
  assert.strictEqual(c.find((x) => x.key === "500000009").segment, "lead");
  assert.strictEqual(c.find((x) => x.key === "500000002").segment, "needs_reply");
});
t("serviceSummary overdue >24h and reply hours", () => {
  const s = M.serviceSummary([{ status: "new", created_at: "2026-12-01T09:00:00Z" }, { status: "answered", created_at: "2026-12-02T09:00:00Z", customer_reply_at: "2026-12-02T13:00:00Z" }], R30, NOW);
  assert.strictEqual(s.open.value, 1); assert.strictEqual(s.overdue.value, 1); assert.strictEqual(s.avgReplyHours.value, 4); assert.strictEqual(s.replyRate.value, 50);
});
t("dataQuality flags missing image/category/price and computes score", () => {
  const q = M.dataQuality({ products: [{ id: "x", name: "x", price: 0, category_id: "nope", description: "", specifications: {} }, { id: "y", name: "y", price: 10, category_id: "C1", description: "و".repeat(50), specifications: { a: 1 }, sku: "S" }], images: [{ product_id: "y" }], categories: [{ id: "C1", name: "c" }] });
  const by = Object.fromEntries(q.checks.map((c) => [c.key, c.count]));
  assert.strictEqual(by.no_image, 1); assert.strictEqual(by.no_category, 1); assert.strictEqual(by.no_price, 1); assert.ok(q.score > 0 && q.score < 100);
});
t("priorities: rules fire with links, critical first", () => {
  const p = M.priorities({ orders: [{ status: "new", created_at: "2026-12-01T00:00:00Z" }], messages: [{ status: "new", created_at: "2026-12-01T00:00:00Z" }], reviews: { pending: { value: 2 }, lowRated: 0 } }, NOW);
  assert.strictEqual(p[0].level, "critical"); assert.ok(p.some((x) => x.key === "reviews_pending")); assert.ok(p.every((x) => x.href));
});
t("assistantSummary is rule-based and states unavailable journey", () => {
  const s = M.assistantSummary({ range: R30, sales: M.salesSummary(orders, R30), journey: { available: false }, priorities: [] });
  assert.strictEqual(s.generatedBy, "rules"); assert.ok(s.lines.some((l) => /غير متاحة/.test(l)));
});
t("toCSV: BOM, quoting, formula-injection guard", () => {
  const csv = M.toCSV([{ a: "=HYPERLINK(1)", b: 'x,"y"' }], [{ label: "A", value: (r) => r.a }, { label: "B", value: (r) => r.b }]);
  assert.ok(csv.startsWith("﻿")); assert.ok(csv.includes("'=HYPERLINK(1)")); assert.ok(csv.includes('"x,""y"""'));
});
console.log(`\n${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
