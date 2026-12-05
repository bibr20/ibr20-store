/* node tests/unit/home-merchandising.test.js
   محرك الأشرطة + مخطط المحتوى: الحالات الوظيفية المطلوبة (بيانات اختبار) */
const path = require("path");
const assert = require("assert");
const S = require(path.join(__dirname, "../../assets/js/ibr-home-schema.js"));
const M = require(path.join(__dirname, "../../assets/js/ibr-home-merchandising.js"));
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log("PASS", name); } catch (e) { fail++; console.log("FAIL", name, "->", e.message); } };

const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const cats = ["desks", "chairs", "tables", "kids-furniture", "plant-stands"];
const products = [];
for (let n = 1; n <= 40; n++) {
    products.push({ id: U(n), name: "P" + n, categorySlug: cats[n % 5], category: cats[n % 5], price: 100 + n, is_active: true, is_available: true, inventory_quantity: 5, is_featured: n % 4 === 0, created_at: `2026-10-${String((n % 28) + 1).padStart(2, "0")}T00:00:00Z`, discounted: n % 6 === 0 });
}
products[2].is_available = false;          // U(3) غير متاح
products[6].inventory_quantity = 0;         // U(7) نفد
const pricing = (p) => ({ isDiscounted: !!p.discounted });
const NOW = Date.parse("2026-12-04T10:00:00Z");
const day = (d) => new Date(NOW + d * 86400000).toISOString();
const content = (mut) => { const c = S.publicView(S.defaultHomepage(), mut ? mut(S.defaultCampaigns()) : S.defaultCampaigns(), NOW).campaigns; return c; };
const build = (opts = {}) => M.build({ products, content: opts.content || content(), signals: opts.signals || {}, pricing, now: NOW, seed: "t", bestsellerIds: opts.best || [], complementsOf: opts.complementsOf, freq: opts.freq, recovery: opts.recovery, hiddenIds: opts.hidden, sections: opts.sections });
const allIds = (r) => r.rails.flatMap((x) => x.items.map((i) => String(i.product.id)));
const kidsSignals = { views: [1, 2, 3].map((i) => ({ id: U(i * 5 + 3), categorySlug: "kids-furniture", viewedAt: day(0) })), interests: [{ id: U(8), categorySlug: "kids-furniture", type: "cart", createdAt: day(0) }], cartIds: [U(8)] };

t("1 زائر جديد: محتوى إداري فقط، 3 أشرطة ممتلئة، لا تخصيص", () => {
    const r = build();
    assert.strictEqual(r.personalizationActive, false);
    assert.strictEqual(r.rails.length, 3);
    r.rails.forEach((x) => { assert.strictEqual(x.items.length, 8); assert.strictEqual(x.mix.personal, 0); });
});
t("1b الشريط الثالث يعرض عنوان الزائر الجديد", () => { assert.strictEqual(build().rails[2].title, "اكتشف من ورشتنا"); });
t("2 اهتمام واضح بالأطفال: الشريط 3 يغلب عليه الأطفال، الشريط 1 إداري 100%", () => {
    const r = build({ signals: kidsSignals });
    assert.ok(r.personalizationActive);
    assert.strictEqual(r.rails[0].mix.personal, 0);
    const r3 = r.rails[2].items.filter((x) => x.source !== "admin" && x.source !== "fallback" && x.source !== "campaign");
    assert.ok(r3.length >= 3, "personal items in r3: " + r3.length); // سقف 50% لتصنيف واحد يمنع الحصر في تصنيف واحد
    assert.ok(r3.filter((x) => x.product.categorySlug === "kids-furniture").length >= 2);
});
t("2b لا مبالغة: مشاهدة واحدة لا تكفي للتخصيص", () => {
    const r = build({ signals: { views: [{ id: U(4), categorySlug: "kids-furniture", viewedAt: day(0) }] } });
    assert.strictEqual(r.personalizationActive, false);
});
t("3 تصنيفات متعددة: سقف التصنيف الواحد 50% في الجزء الشخصي", () => {
    const sig = { views: ["kids-furniture", "kids-furniture", "kids-furniture", "desks", "desks"].map((c, i) => ({ id: U(i + 20), categorySlug: c, viewedAt: day(0) })) };
    const r = build({ signals: sig });
    r.rails.forEach((x) => {
        const pers = x.items.filter((i) => i.source === "personal");
        if (pers.length < 2) return;
        const max = Math.max(...Object.values(pers.reduce((a, i) => ((a[i.product.categorySlug] = (a[i.product.categorySlug] || 0) + 1), a), {})));
        assert.ok(max <= Math.max(1, Math.floor((pers.length * 50) / 100)) + 1, `rail ${x.id} cat max ${max}/${pers.length}`);
    });
});
t("4 منتج في السلة لا يُقترح شخصياً، والمكملات تأخذ دفعة", () => {
    const r = build({ signals: kidsSignals, complementsOf: (p) => (String(p.id) === U(8) ? [products[9]] : []) });
    const personal = r.rails.flatMap((x) => x.items).filter((i) => ["personal", "complement"].includes(i.source));
    assert.ok(!personal.some((i) => String(i.product.id) === U(8)));
    assert.ok(personal.some((i) => String(i.product.id) === U(10) && i.source === "complement") || allIds(r).includes(U(10)));
});
t("5 المفضلة: استعادة الاهتمام مرة واحدة ثم تهدأ 7 أيام", () => {
    const sig = { ...kidsSignals, wishlistIds: [U(33)] };
    const r = build({ signals: sig });
    assert.ok(r.rails.flatMap((x) => x.items).some((i) => i.source === "recovery" && String(i.product.id) === U(33)));
    const r2 = build({ signals: sig, recovery: { [U(33)]: NOW - 86400000 } });
    assert.ok(!r2.rails.flatMap((x) => x.items).some((i) => i.source === "recovery"));
});
const camp = (extra) => S.cleanCampaign({ name: "رمضان", status: "active", rails: ["r1"], priority: 50, source: { type: "manual", product_ids: [U(11), U(12), U(13)] }, ...extra });
t("6 حملة مجدولة لم تبدأ لا تظهر", () => {
    const c = content((d) => { d.campaigns = [camp({ starts_at: day(2) })]; return d; });
    assert.strictEqual(c.campaigns.length, 0);
    assert.strictEqual(build({ content: c }).rails[0].campaign, null);
});
t("7 حملة نشطة تظهر أولاً في شريطها بعنوانها", () => {
    const c = content((d) => { d.campaigns = [camp({ title: "استعد لرمضان مع IBR20", starts_at: day(-1), ends_at: day(5) })]; return d; });
    const r = build({ content: c });
    assert.strictEqual(r.rails[0].title, "استعد لرمضان مع IBR20");
    assert.deepStrictEqual(r.rails[0].items.slice(0, 3).map((i) => String(i.product.id)), [U(11), U(12), U(13)]);
    assert.ok(r.rails[0].items.slice(0, 3).every((i) => i.source === "campaign"));
});
t("8 حملة منتهية تختفي ويعود الشريط لمصدره", () => {
    const c = content((d) => { d.campaigns = [camp({ starts_at: day(-10), ends_at: day(-1) })]; return d; });
    const r = build({ content: c });
    assert.strictEqual(r.rails[0].campaign, null);
    assert.strictEqual(r.rails[0].title, "اختيارات IBR20");
});
t("9 منتج غير متاح أثناء الحملة يُستبعد ويُعوَّض", () => {
    const c = content((d) => { d.campaigns = [camp({ source: { type: "manual", product_ids: [U(3), U(7), U(11)] } })]; return d; });
    const r = build({ content: c });
    const ids = allIds(r);
    assert.ok(!ids.includes(U(3)) && !ids.includes(U(7)));
    assert.strictEqual(r.rails[0].items.length, 8);
});
t("10 حملتان متعارضتان: الأعلى أولوية تفوز، والتحقق يحذّر", () => {
    const a = camp({ name: "أ", priority: 40, source: { type: "manual", product_ids: [U(11)] } });
    const b = camp({ name: "ب", priority: 80, source: { type: "manual", product_ids: [U(12)] } });
    const c = content((d) => { d.campaigns = [a, b]; return d; });
    assert.strictEqual(build({ content: c }).rails[0].campaign.name, "ب");
    const same = S.validate("campaigns", { ...S.defaultCampaigns(), campaigns: [a, { ...b, priority: 40 }] }, products, NOW);
    assert.ok(same.warnings.some((w) => /تعارض/.test(w)));
});
t("11 إيقاف التخصيص: لا منتجات شخصية رغم الاهتمامات", () => {
    const c = content((d) => { d.settings.personalization_enabled = false; return d; });
    const r = build({ content: c, signals: kidsSignals });
    assert.strictEqual(r.personalizationActive, false);
    r.rails.forEach((x) => assert.strictEqual(x.mix.personal, 0));
});
t("12 تعطل التوصيات (complementsOf يرمي خطأ): المحتوى الإداري يستمر", () => {
    const r = build({ signals: kidsSignals, complementsOf: () => { throw new Error("down"); } });
    r.rails.forEach((x) => assert.strictEqual(x.items.length, 8));
});
t("15 لا تكرار بين الأشرطة وأقسام المنتجات", () => {
    const sections = [S.normalizeHomepage({ sections: [{ type: "products", settings: { source: { type: "new" }, count: 8 } }] }).sections.find((s) => s.type === "products")].map((s) => ({ ...s, visible: true }));
    const r = build({ signals: kidsSignals, sections });
    const ids = allIds(r).concat(Object.values(r.sections).flat().map((x) => String(x.product.id)));
    assert.strictEqual(new Set(ids).size, ids.length);
});
t("نسب الشريط 2: 70% إداري / 30% شخصي تتغير فعلياً بتغيير النسبة", () => {
    const r70 = build({ signals: kidsSignals });
    const c = content((d) => { d.rails[1].admin_ratio = 25; return d; });
    const r25 = build({ content: c, signals: kidsSignals });
    assert.ok(r25.rails[1].mix.personal > r70.rails[1].mix.personal, `${r70.rails[1].mix.personal} -> ${r25.rails[1].mix.personal}`);
});
t("حملة مقفلة لا يغيّرها التخصيص", () => {
    const c = content((d) => { d.campaigns = [camp({ rails: ["r2"], locked: true })]; return d; });
    assert.strictEqual(build({ content: c, signals: kidsSignals }).rails[1].mix.personal, 0);
});
t("حملة موجهة حسب الاهتمام تظهر للمهتم فقط", () => {
    const c = content((d) => { d.campaigns = [camp({ rails: ["r3"], target_interest: "kids-furniture", name: "أطفال" })]; return d; });
    assert.strictEqual(build({ content: c }).rails[2].campaign, null);
    assert.strictEqual(build({ content: c, signals: kidsSignals }).rails[2].campaign.name, "أطفال");
});
t("تحديد التكرار يوقف الحملة بعد الحد", () => {
    const x = camp({ frequency_cap: { max: 2, days: 1 } });
    const c = content((d) => { d.campaigns = [x]; return d; });
    assert.ok(build({ content: c, freq: { [x.id]: [NOW - 1000] } }).rails[0].campaign);
    assert.strictEqual(build({ content: c, freq: { [x.id]: [NOW - 1000, NOW - 2000] } }).rails[0].campaign, null);
});
t("منتج مخفي من الصفحة الرئيسية لا يظهر في أي شريط", () => {
    const r = build({ hidden: [U(4), U(8)] });
    assert.ok(!allIds(r).includes(U(4)) && !allIds(r).includes(U(8)));
});
t("الاهتمامات القديمة أضعف من الحديثة", () => {
    const p = M.interestProfile({ views: [{ categorySlug: "desks", viewedAt: day(-40) }, { categorySlug: "desks", viewedAt: day(-40) }, { categorySlug: "chairs", viewedAt: day(0) }] }, S.normalizeCampaigns({}).settings, NOW);
    assert.strictEqual(p.topCategories[0], "chairs");
});
t("المصادر: جديد/مميز/خصم/الأكثر مبيعاً/تصنيف", () => {
    const pool = new Set(products.filter(M.isAvailable));
    const ctx = { byId: new Map(products.map((p) => [String(p.id), p])), pricing, bestsellerIds: [U(9), U(3), U(5)] };
    assert.ok(M.resolveSource({ type: "featured" }, pool, ctx).every((p) => p.is_featured));
    assert.ok(M.resolveSource({ type: "discount" }, pool, ctx).every((p) => p.discounted));
    assert.deepStrictEqual(M.resolveSource({ type: "bestseller" }, pool, ctx).map((p) => p.id), [U(9), U(5)]);
    assert.ok(M.resolveSource({ type: "category", category_slug: "chairs" }, pool, ctx).every((p) => p.categorySlug === "chairs"));
});
t("المخطط: روابط وصور غير آمنة تُرفض، والنصوص تُنظف من الوسوم", () => {
    assert.strictEqual(S.safeUrl("javascript:alert(1)"), "");
    assert.strictEqual(S.safeUrl("products.html?category=desks"), "products.html?category=desks");
    assert.strictEqual(S.safeUrl("http://evil.test"), "");
    assert.strictEqual(S.safeImage("http://x/y.png"), "");
    const h = S.normalizeHomepage({ banners: [{ title: "<b>عنوان</b>", image: { desktop: "https://a/b.jpg" }, cta: { text: "اذهب", url: "javascript:x" } }] });
    assert.strictEqual(h.banners[0].title, "bعنوان/b");
    assert.strictEqual(h.banners[0].cta.url, "");
});
t("المخطط: المسودات والمجدول لا تظهر في النسخة العامة", () => {
    const v = S.publicView({ banners: [{ image: { desktop: "https://a/1.jpg" }, starts_at: day(1) }, { image: { desktop: "https://a/2.jpg" } }, { image: { desktop: "https://a/3.jpg" }, active: false }] }, { campaigns: [camp({ status: "draft" }), camp({ status: "paused" }), camp({})] }, NOW);
    assert.strictEqual(v.homepage.banners.length, 1);
    assert.strictEqual(v.campaigns.campaigns.length, 1);
});
t("المخطط: الأقسام المدمجة لا تُحذف ولا تتكرر", () => {
    const h = S.normalizeHomepage({ sections: [{ type: "ai" }, { type: "ai" }, { type: "promo", settings: { title: "x" } }] });
    assert.strictEqual(h.sections.filter((s) => s.type === "ai").length, 1);
    S.DEFAULT_SECTION_ORDER.forEach((tp) => assert.ok(h.sections.some((s) => s.type === tp)));
});
t("التحقق يمنع النشر: بنر بلا صورة، زر بلا رابط، نهاية قبل البداية", () => {
    const v = S.validate("homepage", { banners: [{ title: "x", cta: { text: "اذهب", url: "" } }, { image: { desktop: "https://a/1.jpg" }, starts_at: day(2), ends_at: day(1) }] }, products, NOW);
    assert.ok(v.errors.length >= 3, JSON.stringify(v.errors));
});
t("placement ≤ 100 حرف وقابل للقراءة", () => {
    const pl = S.placement("r2", U(99), "personal");
    assert.ok(pl.length <= 100);
    assert.deepStrictEqual(S.parsePlacement(pl), { zone: "r2", campaign_id: U(99), source: "personal" });
    assert.strictEqual(S.parsePlacement("home|r1|c=-|s=admin").campaign_id, null);
});
t("قسم منتجات يدوي: اختيار المدير محجوز له بالترتيب، بلا حشو، والمنتج غير المتاح يُتجاوز", () => {
    // U(8) و U(12) مميزة (تظهر عادة في الشريط 1)؛ U(3) غير متاح
    const sections = [{ id: "products-x", type: "products", visible: true, settings: { count: 8, source: { type: "manual", product_ids: [U(12), U(8), U(3)] } } }];
    const r = M.build({ products, content: content(), signals: {}, pricing, now: NOW, seed: "t", sections });
    assert.deepStrictEqual(r.sections["products-x"].map((x) => String(x.product.id)), [U(12), U(8)]);
    assert.ok(!allIds(r).includes(U(12)) && !allIds(r).includes(U(8)), "الأشرطة لا تأخذ المنتجات المحجوزة");
    const hiddenSec = [{ id: "products-y", type: "products", visible: false, settings: { count: 8, source: { type: "manual", product_ids: [U(12)] } } }];
    assert.ok(allIds(M.build({ products, content: content(), signals: {}, pricing, now: NOW, seed: "t", sections: hiddenSec })).includes(U(12)), "القسم المخفي لا يحجز منتجاته");
});
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
