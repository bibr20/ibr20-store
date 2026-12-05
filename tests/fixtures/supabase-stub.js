/* =========================================================
   TEST-ONLY Supabase stub — never loaded by the store itself.
   Injected by tests/e2e/phase0-acceptance.js in place of the
   supabase-js CDN file. All data is synthetic and every product
   name ends with "(اختبار)". No network requests are made.

   Mode (window.__IBR_STUB_MODE, set by the test before page scripts):
     "ok"    normal synthetic catalog
     "error" every query/RPC resolves with an error (Supabase down)
   RPC submit_ibr_order succeeds only when localStorage
   "__ibr_stub_order_ok" === "1" (returns order_number TEST-0001).
   ========================================================= */
(function () {
  const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const cat = (n, name, slug) => ({ id: U(900 + n), name, slug, parent_id: null, description: "", image_url: null, is_active: true, sort_order: n });
  const categories = [cat(1, "المكاتب", "desks"), cat(2, "الكراسي", "chairs"), cat(3, "الطاولات", "tables"),
    cat(4, "أطقم الطاولات والكراسي", "table-chair-sets"), cat(5, "أثاث الأطفال", "kids-furniture"), cat(6, "حوامل النباتات", "plant-stands")];
  const p = (n, name, c, price, extra = {}) => ({
    id: U(n), name, slug: `test-product-${n}`, sku: `TST-${n}`, description: `وصف منتج اختبار رقم ${n}`, price,
    compare_at_price: null, price_mode: "fixed", discount_enabled: false, discount_type: null, discount_value: 0,
    discount_starts_at: null, discount_ends_at: null, discount_badge: "", inventory_quantity: 5, is_active: true,
    is_available: true, is_featured: n % 2 === 0, specifications: {}, created_at: "2026-11-0" + n + "T10:00:00Z",
    category_id: categories[c].id, categories: { name: categories[c].name, slug: categories[c].slug },
    product_images: [{ id: U(500 + n), image_url: `https://img.test/p${n}.png`, alt_text: "", is_primary: true, sort_order: 0 }], ...extra });
  const products = [p(1, "مكتب خشبي صغير (اختبار)", 0, 450, { specifications: { "العرض": "100 سم", "العمق": "50 سم", "الارتفاع": "75 سم", "الخامة": "خشب الزان", "اللون": "بني" } }), p(2, "كرسي مكتب خشبي (اختبار)", 1, 220, { specifications: { "الخامة": "خشب الصنوبر", "اللون": "طبيعي" } }),
    p(3, "طاولة طعام (اختبار)", 2, 900), p(4, "طقم طاولة وكرسيين (اختبار)", 3, 640),
        p(5, "طاولة أطفال (اختبار)", 4, 260, { inventory_quantity: 0 }), p(6, "حامل نباتات ثلاثي (اختبار)", 5, 120)];
  // [Home CMS tests] كتالوج موسع اختياري: localStorage "__ibr_stub_catalog" = "large"
  // 30 منتج اختبار إضافية موزعة على التصنيفات، بعضها بخصم ساري وبعضها بخصم منتهٍ
  try {
    if (localStorage.getItem("__ibr_stub_catalog") === "large") {
      const names = ["مكتب", "كرسي", "طاولة", "طقم", "سرير أطفال", "حامل"];
      for (let n = 11; n <= 40; n++) {
        const c = n % 6;
        const extra = { created_at: `2026-10-${String(n - 10).padStart(2, "0")}T10:00:00Z`, is_featured: n % 5 === 0 };
        if (n % 7 === 0) Object.assign(extra, { discount_enabled: true, discount_type: "percentage", discount_value: 15, discount_starts_at: "2026-01-01T00:00:00Z", discount_ends_at: "2099-01-01T00:00:00Z" });
        if (n === 12) Object.assign(extra, { discount_enabled: true, discount_type: "percentage", discount_value: 30, discount_starts_at: "2025-01-01T00:00:00Z", discount_ends_at: "2025-02-01T00:00:00Z" });
        if (n === 13) extra.inventory_quantity = 2;
        if (n === 14) extra.is_available = false;
        products.push(p(n, `${names[c]} رقم ${n} (اختبار)`, c, 100 + n * 10, extra));
      }
    }
  } catch (e) { /* noop */ }
    // تقييمات اختبار (لصفحة المنتج 1 فقط) — بيانات اختبار وليست تقييمات حقيقية
  const rv = (n, rating, text, d) => ({ id: U(700 + n), product_id: U(1), customer_name: "عميل اختبار " + n, rating, review_text: text, created_at: d });
  const public_product_reviews = [rv(1, 5, "نص تقييم اختبار أول", "2026-11-20T10:00:00Z"), rv(2, 4, "نص تقييم اختبار ثانٍ", "2026-11-18T10:00:00Z"), rv(3, 5, "", "2026-11-10T10:00:00Z")];
  const tables = { products, categories, public_product_reviews, public_review_images: [], home_feature_image: [], banner_images: [],
    store_recommendation_settings: [{ id: 1, views_reset_version: 1, recommendations_reset_version: 1 }] };
  const mode = () => window.__IBR_STUB_MODE || "ok";
  const fail = { message: "TEST STUB: Supabase unavailable", code: "STUB_DOWN" };
  window.__IBR_STUB_CALLS = window.__IBR_STUB_CALLS || [];
  function builder(table) {
    let rows = (tables[table] || []).slice(); let single = false;
    const b = {
      select() { return b; }, order() { return b; }, limit(n) { rows = rows.slice(0, n); return b; }, range() { return b; },
      eq(col, val) { rows = rows.filter((r) => !(col in r) || String(r[col]) === String(val)); return b; },
      neq() { return b; }, in(col, vals) { rows = rows.filter((r) => !(col in r) || vals.map(String).includes(String(r[col]))); return b; },
      or() { return b; }, ilike() { return b; }, gt() { return b; }, gte() { return b; }, lt() { return b; }, lte() { return b; }, not() { return b; }, is() { return b; },
      maybeSingle() { single = true; return b; }, single() { single = true; return b; },
      insert() { return b; }, update() { return b; }, upsert() { return b; }, delete() { return b; },
      then(res, rej) {
        window.__IBR_STUB_CALLS.push("from:" + table);
                const out = mode() === "error" ? { data: null, error: fail } : { data: single ? rows[0] || null : rows, error: null, count: rows.length };
        return Promise.resolve(out).then(res, rej);
      },
    };
    return b;
  }
  const client = {
    from: builder,
    rpc(name) {
      window.__IBR_STUB_CALLS.push("rpc:" + name);
      if (mode() !== "error" && name === "submit_ibr_order" && localStorage.getItem("__ibr_stub_order_ok") === "1") {
        return Promise.resolve({ data: { order_number: "TEST-0001" }, error: null });
      }
            // [Home CMS tests] المحتوى المنشور يُقرأ من مخزن الاختبار المشترك مع لوحة الإدارة
      // (localStorage "__ibr_stub_db"). بدونه تتصرف الدالة كأن SQL 008 غير مطبق.
      if (mode() !== "error" && name === "get_home_content") {
        try {
          const db = JSON.parse(localStorage.getItem("__ibr_stub_db") || "null");
          if (!db || !db.versions) return Promise.resolve({ data: null, error: { message: "Could not find the function public.get_home_content", code: "PGRST202" } });
          const pub = (k) => db.versions.find((v) => v.doc_key === k && v.status === "published");
          const h = pub("homepage"), c = pub("campaigns");
          const S = window.IBRHomeSchema;
          const view = S ? S.publicView(h ? h.content : null, c ? c.content : null, Date.now()) : { homepage: h && h.content, campaigns: c && c.content };
          return Promise.resolve({ data: { success: true, homepage: h ? view.homepage : null, campaigns: c ? view.campaigns : null, version: { homepage: h ? h.id : null, campaigns: c ? c.id : null }, server_time: new Date().toISOString(), bestseller_ids: db.bestseller_ids || [] }, error: null });
        } catch (e) { return Promise.resolve({ data: null, error: { message: String(e) } }); }
      }
      return Promise.resolve({ data: null, error: { message: "TEST STUB: rpc " + name + " disabled" } });
    },
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }), getUser: async () => ({ data: { user: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({ error: null }),
      exchangeCodeForSession: async () => ({ error: { message: "stub" } }),
    },
    functions: { invoke: async (n) => { window.__IBR_STUB_CALLS.push("fn:" + n); return { data: null, error: { message: "TEST STUB" } }; } },
    storage: { from: () => ({ upload: async () => ({ error: { message: "stub" } }), getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
  };
  window.supabase = { createClient: () => client };
})();
