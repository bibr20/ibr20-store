#!/usr/bin/env node
/* Unit tests for assets/js/ibr-product-intel.js (synthetic data). */
"use strict";
const assert = require("assert");
global.window = undefined;
const I = require("../../assets/js/ibr-product-intel.js");
const tests = []; const t = (n, f) => tests.push({ n, f });

t("dimensions from separate keys (Arabic, cm)", () => assert.deepStrictEqual(I.dimensions({ specifications: { "العرض": "120 سم", "العمق": "60 سم", "الارتفاع": "75 سم" } }), { width: 120, depth: 60, height: 75 }));
t("dimensions from combined value 120×60×75", () => assert.deepStrictEqual(I.dimensions({ specifications: { "الأبعاد": "120×60×75 سم" } }), { width: 120, depth: 60, height: 75 }));
t("dimensions in metres and English keys", () => assert.deepStrictEqual(I.dimensions({ specifications: { width: "1.2 m", depth: "0.6 m" } }), { width: 120, depth: 60, height: null }));
t("dimensions from array specifications", () => assert.strictEqual(I.dimensions({ specifications: [{ label: "الطول", value: "90 سم" }] }).depth, 90));
t("no dimensions → null (never guessed)", () => { assert.strictEqual(I.dimensions({ specifications: { "اللون": "بني" } }), null); assert.strictEqual(I.dimensions({}), null); });
t("fit: fits with margin", () => assert.strictEqual(I.fitCheck({ specifications: { "العرض": "100", "العمق": "50" } }, { width: 200, depth: 150 }).status, "fits"));
t("fit: tight", () => assert.strictEqual(I.fitCheck({ specifications: { "العرض": "100", "العمق": "50" } }, { width: 120, depth: 70 }).status, "tight"));
t("fit: too big", () => assert.strictEqual(I.fitCheck({ specifications: { "العرض": "200", "العمق": "90" } }, { width: 150, depth: 80 }).status, "too-big"));
t("fit: rotated", () => assert.strictEqual(I.fitCheck({ specifications: { "العرض": "150", "العمق": "60" } }, { width: 100, depth: 220 }).rotated, true));
t("fit: unknown without product dimensions", () => assert.strictEqual(I.fitCheck({}, { width: 100, depth: 100 }).status, "unknown"));
t("materials from specifications", () => assert.deepStrictEqual(I.materials({ specifications: { "الخامة": "خشب الزان" } }), ["خشب الزان"]));
t("colors from specifications", () => assert.deepStrictEqual(I.colors({ specifications: { "اللون": "بني غامق" } }), ["بني"]));
t("quality: complete product scores 100, missing list empty", () => {
    const q = I.quality({ name: "مكتب خشبي", desc: "x".repeat(90), image: "https://a/b.jpg", images: ["1", "2"], price: 100, categorySlug: "desks", inventory_quantity: 3, specifications: { "العرض": "100", "العمق": "60", "الخامة": "زان" } });
    assert.strictEqual(q.score, 100); assert.strictEqual(q.missing.length, 0);
});
t("quality: lists what is missing", () => { const q = I.quality({ name: "مكتب", price: 0 }); assert.ok(q.score < 30); assert.ok(q.missing.some((m) => m.id === "image")); });
t("integrity: duplicates, invalid price, missing image, stock contradiction", () => {
    const issues = I.integrity([
        { id: 1, name: "أ", slug: "a", sku: "S1", price: 10, image: "https://x/1.jpg", categorySlug: "desks", inventory_quantity: 2, desc: "وصف كافٍ للمنتج الأول هنا" },
        { id: 2, name: "ب", slug: "a", sku: "S2", price: 0, image: "", categorySlug: "desks", inventory_quantity: 0, desc: "وصف كافٍ للمنتج الثاني هنا" },
    ], [{ slug: "desks" }]);
    const codes = issues.map((i) => i.code);
    ["duplicate-slug", "invalid-price", "missing-image", "available-without-stock"].forEach((c) => assert.ok(codes.includes(c), c));
    assert.strictEqual(issues[0].severity, "critical");
});
t("related: complementary chair for a desk, similar by category, no self", () => {
    global.window = undefined;
    const S = require("../../assets/js/ibr-search.js");
    const desk = { id: 1, name: "مكتب خشبي", categorySlug: "desks", price: 400 };
    const list = [desk, { id: 2, name: "كرسي مكتب", categorySlug: "chairs", price: 200 }, { id: 3, name: "مكتب صغير", categorySlug: "desks", price: 380 }, { id: 4, name: "حامل نبات", categorySlug: "plant-stands", price: 90 }];
    const r = I.related(desk, list);
    assert.strictEqual(r.similar[0].product.id, 3); assert.strictEqual(r.complementary[0].product.id, 2);
    assert.ok(!r.complementary.some((x) => x.product.id === 4));
    assert.ok(S);
});
let failed = 0;
for (const { n, f } of tests) { try { f(); console.log("PASS", n); } catch (e) { failed++; console.log("FAIL", n, "->", e.message); } }
console.log(`\n${tests.length - failed}/${tests.length} passed`); process.exitCode = failed ? 1 : 0;
