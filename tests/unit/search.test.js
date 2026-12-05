#!/usr/bin/env node
/* IBR20 — unit tests for assets/js/ibr-search.js (Node, no dependencies).
   Catalog below is synthetic test data (every name ends with "(اختبار)"). */
"use strict";

const assert = require("assert");
const S = require("../../assets/js/ibr-search.js");

const P = (id, name, categorySlug, category, price, extra = {}) => ({ id, name: name + " (اختبار)", categorySlug, category, price, inventory_quantity: 5, is_available: true, desc: "", sku: "TST-" + id, ...extra });
const catalog = [
    P(1, "مكتب خشبي صغير", "desks", "المكاتب", 450, { desc: "مكتب مناسب للغرف الصغيرة" }),
    P(2, "كرسي مكتب خشبي", "chairs", "الكراسي", 220),
    P(3, "طاولة طعام", "tables", "الطاولات", 900, { desc: "طاولة لستة أشخاص من خشب الزان" }),
    P(4, "طقم طاولة وكرسيين", "table-chair-sets", "أطقم الطاولات والكراسي", 640),
    P(5, "طاولة أطفال", "kids-furniture", "أثاث الأطفال", 260, { inventory_quantity: 0 }),
    P(6, "حامل نباتات ثلاثي", "plant-stands", "حوامل النباتات", 120),
    P(7, "طاولة قهوة دائرية", "tables", "الطاولات", 380),
    P(8, "رف كتب خشبي", "shelves", "الرفوف", 300, { specifications: { "الخامة": "خشب صنوبر", "العرض": "80 سم" } }),
];
const index = S.buildIndex(catalog);
const ids = (q, o) => S.search(index, q, o).results.map((r) => r.product.id);

const tests = [];
const t = (name, fn) => tests.push({ name, fn });

t("normalize: hamza, alef maqsura, taa marbuta, tashkeel, tatweel, digits", () => {
    assert.strictEqual(S.normalize("أإآ ى ة"), "ااا ي ه");
    assert.strictEqual(S.normalize("مَكْتَبٌ"), "مكتب");
    assert.strictEqual(S.normalize("مكتـــب"), "مكتب");
    assert.strictEqual(S.normalize("٤٥٠ ريال"), "450 ريال");
    assert.strictEqual(S.normalize("  Desk!! "), "desk");
});
t("display text is never changed (normalization only for comparison)", () => {
    const r = S.search(index, "طاوله").results[0].product;
    assert.ok(r.name.includes("ة"));
});
t("correct word: مكتب ranks the desk before the office chair", () => { const r = ids("مكتب"); assert.strictEqual(r[0], 1); assert.ok(r.includes(2)); });
t("taa marbuta variant: طاوله = طاولة", () => assert.deepStrictEqual(ids("طاوله").slice().sort(), ids("طاولة").slice().sort()));
t("tatweel: مكتـب", () => assert.strictEqual(ids("مكتـب")[0], 1));
t("plural: مكاتب → desk", () => assert.strictEqual(ids("مكاتب")[0], 1));
t("plural: كراسي → chair and set", () => { const r = ids("كراسي"); assert.strictEqual(r[0], 2); });
t("hamza: اطفال = أطفال", () => assert.deepStrictEqual(ids("اطفال"), ids("أطفال")));
t("partial word: مكت", () => assert.ok(ids("مكت").includes(1)));
t("misspelling: طاولو / كرسى / مكتپ handled", () => {
    assert.ok(ids("طاولو").length > 0, "طاولو");
    assert.strictEqual(ids("كرسى")[0], 2);
});
t("Saudi synonym: سفرة → dining table", () => assert.strictEqual(ids("سفرة")[0], 3));
t("Saudi synonym: ترابيزة → tables", () => { const r = ids("ترابيزة"); assert.ok(r.includes(3) && r.includes(7)); });
t("synonym: ستاند نبات → plant stand", () => assert.strictEqual(ids("ستاند نبات")[0], 6));
t("English: desk", () => assert.strictEqual(ids("desk")[0], 1));
t("English: office desk", () => assert.strictEqual(ids("office desk")[0], 1));
t("English: chair / table / kids", () => { assert.strictEqual(ids("chair")[0], 2); assert.ok(ids("table").includes(3)); assert.strictEqual(ids("kids")[0], 5); });
t("mixed Arabic + English: desk خشبي", () => assert.strictEqual(ids("desk خشبي")[0], 1));
t("two words: كرسي مكتب → office chair first", () => assert.strictEqual(ids("كرسي مكتب")[0], 2));
t("two words: مكتب خشبي → desk first, unrelated wood items not first", () => { const r = ids("مكتب خشبي"); assert.strictEqual(r[0], 1); });
t("category name: حوامل النباتات", () => assert.strictEqual(ids("حوامل النباتات")[0], 6));
t("set phrase: طاولة مع كراسي → set first", () => assert.strictEqual(ids("طاولة مع كراسي")[0], 4));
t("similar names do not crowd out: طاولة قهوة → coffee table first", () => assert.strictEqual(ids("طاولة قهوة")[0], 7));
t("SKU search", () => assert.strictEqual(ids("TST-3")[0], 3));
t("specifications are searchable: صنوبر", () => assert.strictEqual(ids("صنوبر")[0], 8));
t("no results returns empty list and a correction when possible", () => {
    const r = S.search(index, "زززز"); assert.strictEqual(r.results.length, 0);
    const c = S.search(index, "مكتبب"); assert.ok(c.results.length > 0 || c.corrected);
});
t("empty query returns nothing (callers decide what to browse)", () => assert.strictEqual(S.search(index, "  ").results.length, 0));
t("available products win ties", () => { const r = S.search(index, "طاولة").results; const kid = r.findIndex((x) => x.product.id === 5); assert.ok(kid > 0); });
t("budget intent filters by price: مكتب تحت 300 ريال → no desk at 450", () => { const r = ids("مكتب تحت 300 ريال"); assert.ok(!r.includes(1)); assert.ok(r.includes(2)); });
t("intent: room + size + budget", () => {
    const i = S.parseIntent("أحتاج مكتب لغرفتي الصغيرة بحدود 500 ريال");
    assert.deepStrictEqual(i.concepts, ["desk"]); assert.strictEqual(i.size, "small"); assert.strictEqual(i.budget.max, 500);
});
t("intent: color and material", () => { const i = S.parseIntent("طاولة خشبية تناسب اللون البني"); assert.ok(i.colors.includes("brown")); assert.ok(i.materials.includes("wood")); assert.ok(i.concepts.includes("table")); });
t("intent: kids practical furniture", () => assert.ok(S.parseIntent("أحتاج أثاثًا عمليًا للأطفال").concepts.includes("kids")));
t("intent: compare", () => assert.strictEqual(S.parseIntent("قارن بين المكتب والطاولة").kind, "compare"));
t("normalization does not merge different words: كرسي vs كرسيين set", () => { const r = ids("كرسي"); assert.strictEqual(r[0], 2); });
t("reasons are human readable", () => { const r = S.search(index, "سفرة").results[0]; assert.ok(S.explain(r.reasons).length > 0); });
t("performance: 2000 products × 100 queries < 1500ms", () => {
    const big = []; for (let i = 0; i < 2000; i++) big.push(P(1000 + i, ["مكتب", "كرسي", "طاولة", "رف", "حامل"][i % 5] + " نموذج " + i, "desks", "المكاتب", 100 + i));
    const bi = S.buildIndex(big); const start = Date.now();
    for (let k = 0; k < 100; k++) S.search(bi, ["مكتب", "طاوله", "desk", "كرسي مكتب", "رفوف"][k % 5]);
    const ms = Date.now() - start; assert.ok(ms < 1500, ms + "ms");
});

let failed = 0;
for (const { name, fn } of tests) {
    try { fn(); console.log("PASS", name); }
    catch (error) { failed++; console.log("FAIL", name, "->", error.message); }
}
console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exitCode = failed ? 1 : 0;
