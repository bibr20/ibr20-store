#!/usr/bin/env node
/* Unit tests for assets/js/ibr-advisor-engine.js (synthetic catalog). */
"use strict";
const assert = require("assert");
global.window = undefined;
const A = require("../../assets/js/ibr-advisor-engine.js");
const P = (id, name, cat, price, extra = {}) => ({ id, name, categorySlug: cat, category: cat, price, is_available: true, inventory_quantity: 3, ...extra });
const catalog = [
    P(1, "مكتب خشبي صغير", "desks", 450, { specifications: { "العرض": "100", "العمق": "50", "اللون": "بني" } }),
    P(2, "مكتب كبير", "desks", 1200, { specifications: { "العرض": "180", "العمق": "80" } }),
    P(3, "كرسي مكتب", "chairs", 220),
    P(4, "طاولة طعام", "tables", 900),
    P(5, "طاولة أطفال", "kids-furniture", 260, { inventory_quantity: 0 }),
    P(6, "مكتب دراسة", "desks", 0, { price_mode: "quote" }),
];
const tests = []; const t = (n, f) => tests.push({ n, f });
t("type filter: only desks, with reasons", () => {
    const r = A.recommend(catalog, { type: "desk" });
    assert.deepStrictEqual(r.picks.map((x) => x.product.id).sort(), [1, 2, 6]);
    assert.ok(r.picks[0].reasons.length);
});
t("budget excludes expensive, quote passes with caveat", () => {
    const r = A.recommend(catalog, { type: "desk", budget: 600 });
    const ids = r.picks.map((x) => x.product.id);
    assert.ok(ids.includes(1) && ids.includes(6) && !ids.includes(2));
    assert.ok(r.picks.find((x) => x.product.id === 6).caveats.some((c) => c.includes("الاتفاق")));
});
t("space excludes too-big, unknown dims get caveat", () => {
    const r = A.recommend(catalog, { type: "desk", space: { width: 140, depth: 70 } });
    const ids = r.picks.map((x) => x.product.id);
    assert.ok(ids.includes(1) && !ids.includes(2));
    assert.ok(r.picks.find((x) => x.product.id === 6).caveats.some((c) => c.includes("أبعاد")));
});
t("unavailable never recommended", () => {
    const r = A.recommend(catalog, { type: "kids" });
    assert.ok(!r.picks.concat(r.nearMisses).some((x) => x.product.id === 5));
});
t("relaxes budget and says so when too few picks", () => {
    const r = A.recommend(catalog, { type: "desk", budget: 100 });
    assert.ok(r.relaxed.includes("budget"));
    assert.ok(r.nearMisses.every((x) => x.missed === "budget"));
});
t("colour boost only from product data", () => {
    const r = A.recommend(catalog, { type: "desk", colors: ["brown"] });
    assert.strictEqual(r.picks[0].product.id, 1);
});
t("room → office includes desks and chairs", () => {
    const ids = A.recommend(catalog, { room: "office" }).picks.map((x) => x.product.id);
    assert.ok(ids.includes(3) && ids.includes(1) && !ids.includes(4));
});
t("dining: only tables described as dining (or sets)", () => {
    const list = catalog.concat([P(7, "طاولة قهوة", "tables", 300), P(8, "طقم طاولة وكرسيين", "table-chair-sets", 700)]);
    const ids = A.recommend(list, { type: "dining" }).picks.map((x) => x.product.id);
    assert.ok(ids.includes(4) && ids.includes(8) && !ids.includes(7));
});
t("describe builds a readable sentence", () => assert.ok(A.describe({ type: "desk", budget: 500 }).includes("مكتب")));
let failed = 0;
for (const { n, f } of tests) { try { f(); console.log("PASS", n); } catch (e) { failed++; console.log("FAIL", n, "->", e.message); } }
console.log(`\n${tests.length - failed}/${tests.length} passed`); process.exitCode = failed ? 1 : 0;
