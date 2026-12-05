/* =========================================================
   IBR20 — Admin Supabase stub (OFFLINE TESTS ONLY)
   بيانات اختبار وهمية واضحة التسمية ("اختبار") لتشغيل صفحات الإدارة
   دون شبكة. لا تُستخدم في الموقع المنشور.
      window.__ADMIN_STUB = "ok" | "not_admin" | "logged_out" | "db_down" | "no_report"
   [Home CMS] window.__ADMIN_HOME = "local" (افتراضي: كأن SQL 008 غير مطبق) | "remote"
   في وضع remote تُحاكى جداول home_content_* ودوال admin_home_* وget_home_report والمخزن،
   وتُحفظ في localStorage "__ibr_stub_db" المشترك مع supabase-stub.js (المتجر) لاختبار
   رحلة: تعديل في الإدارة ← نشر ← ظهور في المتجر.
   ========================================================= */
(function () {
  const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const mode = () => window.__ADMIN_STUB || "ok";
  const day = (offset, h = 10) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - offset); d.setUTCHours(h, 0, 0, 0); return d.toISOString(); };
  const dateOnly = (offset) => day(offset).slice(0, 10);
  const categories = [["المكاتب", "desks"], ["الكراسي", "chairs"], ["الطاولات", "tables"], ["أثاث الأطفال", "kids-furniture"], ["حوامل النباتات", "plant-stands"]]
    .map(([name, slug], i) => ({ id: U(900 + i), name, slug, parent_id: null, is_active: true, sort_order: i }));
  const products = [
    { n: 1, name: "مكتب اختبار", c: 0, price: 450, specs: { "العرض": "100 سم" }, desc: "وصف منتج اختبار طويل بما يكفي لتجاوز فحص جودة الوصف في اللوحة." },
    { n: 2, name: "كرسي اختبار", c: 1, price: 220, specs: {}, desc: "قصير" },
    { n: 3, name: "طاولة اختبار", c: 2, price: 900, specs: { "الخامة": "زان" }, desc: "وصف منتج اختبار طويل بما يكفي لتجاوز فحص جودة الوصف في اللوحة." },
    { n: 4, name: "حامل نباتات اختبار", c: 4, price: 0, specs: {}, desc: "" },
    { n: 5, name: "طاولة أطفال اختبار", c: 3, price: 260, specs: { "الارتفاع": "50 سم" }, desc: "وصف منتج اختبار طويل بما يكفي لتجاوز فحص جودة الوصف في اللوحة.", stock: 0 }
  ].map((p) => ({ id: U(p.n), name: p.name, slug: "test-" + p.n, sku: p.n === 2 ? "" : "TST-" + p.n, description: p.desc, price: p.price, compare_at_price: null, price_mode: "fixed", inventory_quantity: p.stock ?? 5, is_active: true, is_available: true, is_featured: false, specifications: p.specs, category_id: categories[p.c].id, created_at: day(60) }));
  const product_images = [1, 2, 3, 5].map((n) => ({ id: U(500 + n), product_id: U(n), is_primary: true }));
  const people = [["عميل اختبار أ", "0500000001", "مكة"], ["عميل اختبار ب", "0500000002", "جدة"], ["عميل اختبار ج", "0500000003", "مكة"], ["عميل اختبار د", "0500000004", "الطائف"]];
  const orderDefs = [[0, 2, "new", 0, 1], [0, 1, "delivered", 3, 3], [1, 2, "delivered", 8, 1], [1, 3, "preparing", 2, 1], [2, 1, "cancelled", 5, 2], [0, 4, "delivered", 20, 5], [3, 1, "shipped", 1, 3], [1, 1, "delivered", 40, 1], [2, 2, "new", 50, 2]];
  const orders = [], order_items = [];
  orderDefs.forEach(([who, qty, status, ago, prod], i) => {
    const p = products.find((x) => x.id === U(prod)); const total = p.price * qty + 50;
    const id = U(100 + i);
    orders.push({ id, order_number: "TEST-" + (1000 + i), customer_name: people[who][0], customer_phone: people[who][1], city: people[who][2], subtotal: p.price * qty, shipping_fee: 50, total_amount: total, payment_method: "cod", status, created_at: day(ago, 8), updated_at: day(Math.max(0, ago - 1), 9), expected_delivery_date: status === "shipped" ? dateOnly(2) : null, delivered_at: status === "delivered" ? day(Math.max(0, ago - 2)) : null });
    order_items.push({ id: U(200 + i), order_id: id, product_id: p.id, product_name: p.name, unit_price: p.price, quantity: qty, line_total: p.price * qty, created_at: day(ago, 8) });
  });
  const customer_messages = [
    { id: U(300), customer_name: "عميل اختبار أ", customer_phone: "0500000001", message_type: "product_question", status: "new", created_at: day(3), updated_at: day(3), customer_reply_at: null, product_id: U(1), inquiry_number: "INQ-T1" },
    { id: U(301), customer_name: "عميل اختبار هـ", customer_phone: "0500000005", message_type: "general", status: "answered", created_at: day(4), updated_at: day(3), customer_reply_at: day(3), product_id: null, inquiry_number: "INQ-T2" },
    { id: U(302), customer_name: "عميل اختبار ب", customer_phone: "0500000002", message_type: "complaint", status: "in_review", created_at: day(0, 1), updated_at: day(0, 1), customer_reply_at: null, product_id: null, inquiry_number: "INQ-T3" }
  ];
  const product_reviews = [
    { id: U(400), product_id: U(1), rating: 5, status: "approved", created_at: day(2) },
    { id: U(401), product_id: U(3), rating: 2, status: "approved", created_at: day(5) },
    { id: U(402), product_id: U(1), rating: 4, status: "pending", created_at: day(1) }
  ];
    const tables = { categories, products, product_images, orders, order_items, customer_messages, product_reviews, banner_images: [], home_feature_image: [] };
  /* ---------- [Home CMS] ---------- */
  const HOME = () => window.__ADMIN_HOME || "local";
  const HOME_TABLES = ["home_content_versions", "home_content_audit"];
  if (window.__ADMIN_HOME) {
    // نفس معرفات كتالوج المتجر الوهمي (1..6 و11..40) حتى تتطابق الاختيارات بين الإدارة والمتجر
    products.push({ ...products[0], id: U(6), name: "حامل نباتات ثلاثي (اختبار)", slug: "test-6", sku: "TST-6", category_id: categories[4].id, price: 120 });
    for (let n = 11; n <= 40; n++) {
      const c = [0, 1, 2, 2, 3, 4][n % 6];
      const x = { ...products[0], id: U(n), name: `منتج رقم ${n} (اختبار)`, slug: "test-" + n, sku: "TST-" + n, price: 100 + n * 10, category_id: categories[c].id, is_featured: n % 5 === 0, created_at: `2026-10-${String(n - 10).padStart(2, "0")}T10:00:00Z`, inventory_quantity: n === 13 ? 2 : 5, is_available: n !== 14, discount_enabled: false };
      if (n % 7 === 0) Object.assign(x, { discount_enabled: true, discount_type: "percentage", discount_value: 15, discount_starts_at: "2026-01-01T00:00:00Z", discount_ends_at: "2099-01-01T00:00:00Z" });
      products.push(x);
    }
    products.forEach((p) => { p.is_featured = p.is_featured || false; const n = Number(p.id.slice(-12)); if (!product_images.some((i) => i.product_id === p.id)) product_images.push({ id: U(500 + n), product_id: p.id, is_primary: true }); });
    product_images.forEach((i) => { i.image_url = `https://img.test/p${Number(i.product_id.slice(-12))}.png`; i.sort_order = 0; });
  }
  const readDb = () => { try { return JSON.parse(localStorage.getItem("__ibr_stub_db") || "null") || {}; } catch (e) { return {}; } };
  const writeDb = (db) => localStorage.setItem("__ibr_stub_db", JSON.stringify(db));
  const homeDb = () => { const db = readDb(); db.versions = db.versions || []; db.audit = db.audit || []; db.media = db.media || []; db.seq = db.seq || 0; return db; };
  const nowIso = () => new Date(Date.now() + (window.__stubTick = (window.__stubTick || 0) + 1)).toISOString();
  const homeRows = (t) => { const db = homeDb(); return t === "home_content_versions" ? db.versions.map((v) => ({ ...v })) : db.audit.map((a) => ({ ...a })); };
  function audit(db, action, doc_key, version_id, note) { db.audit.push({ id: db.audit.length + 1, at: nowIso(), actor_email: "admin@test.local", action, doc_key, version_id, note: note || null }); }
  function homeRpc(name, a) {
    const db = homeDb();
    const find = (k, s) => db.versions.find((v) => v.doc_key === k && v.status === s);
    if (name === "admin_home_save_draft") {
      if (!["homepage", "campaigns"].includes(a.p_doc_key)) return fail("invalid doc_key", "22023");
      if (JSON.stringify(a.p_content).length > 262144) return fail("content too large", "22023");
      let d = find(a.p_doc_key, "draft");
      if (d && a.p_base_updated_at && d.updated_at !== a.p_base_updated_at) return fail("conflict: draft changed", "40001");
      if (!d) { d = { id: ++db.seq, doc_key: a.p_doc_key, status: "draft", created_at: nowIso(), created_by_email: "admin@test.local" }; db.versions.push(d); }
      Object.assign(d, { content: a.p_content, note: a.p_note, updated_at: nowIso() });
      audit(db, "save_draft", a.p_doc_key, d.id, a.p_note); writeDb(db);
      return { data: { id: d.id, updated_at: d.updated_at }, error: null };
    }
    if (name === "admin_home_publish") {
      const d = find(a.p_doc_key, "draft"); if (!d) return fail("no draft to publish", "P0002");
      const p = find(a.p_doc_key, "published"); if (p) p.status = "archived";
      Object.assign(d, { status: "published", published_at: nowIso(), published_by_email: "admin@test.local" });
      audit(db, "publish", a.p_doc_key, d.id, a.p_note); writeDb(db);
      return { data: { id: d.id, published_at: d.published_at }, error: null };
    }
    if (name === "admin_home_discard_draft") {
      db.versions = db.versions.filter((v) => !(v.doc_key === a.p_doc_key && v.status === "draft"));
      audit(db, "discard_draft", a.p_doc_key, null, null); writeDb(db); return { data: true, error: null };
    }
    if (name === "admin_home_rollback") {
      const src = db.versions.find((v) => v.id === Number(a.p_version_id)); if (!src) return fail("version not found", "P0002");
      const p = find(src.doc_key, "published"); if (p) p.status = "archived";
      db.versions = db.versions.filter((v) => !(v.doc_key === src.doc_key && v.status === "draft"));
      const n = { id: ++db.seq, doc_key: src.doc_key, status: "published", content: src.content, note: "rollback", source_version_id: src.id, created_at: nowIso(), updated_at: nowIso(), created_by_email: "admin@test.local", published_at: nowIso(), published_by_email: "admin@test.local" };
      db.versions.push(n); audit(db, "rollback", src.doc_key, n.id, null); writeDb(db);
      return { data: { id: n.id }, error: null };
    }
    if (name === "get_home_report") {
      if (!window.__ADMIN_HOME_REPORT) return fail("Could not find the function public.get_home_report in the schema cache", "PGRST202");
      return { data: { success: true, by_key: [
        { zone: "r1", campaign_id: null, source: "admin", impressions: 640, clicks: 38, add_to_cart: 9, wishlist_adds: 4, purchases: 3, revenue: 1890, purchases_first_click: 3, orders_contributed: 4 },
        { zone: "r2", campaign_id: null, source: "personal", impressions: 420, clicks: 41, add_to_cart: 12, wishlist_adds: 7, purchases: 4, revenue: 2310, purchases_first_click: 2, orders_contributed: 5 },
        { zone: "r3", campaign_id: null, source: "admin", impressions: 380, clicks: 1, add_to_cart: 0, wishlist_adds: 0, purchases: 0, revenue: 0, purchases_first_click: 0, orders_contributed: 0 }],
        by_product: [{ product_id: U(1), impressions: 120, clicks: 14, add_to_cart: 4 }, { product_id: U(21), impressions: 90, clicks: 6, add_to_cart: 1 }],
        held_events: [], orders_total: 12, orders_attributed: 7, revenue_attributed: 4200 }, error: null };
    }
    return null;
  }
  function storageFor(bucket) {
    const pub = (p) => `https://img.test/media/${p}`;
    return {
      async upload(path, file) { const db = homeDb(); if (db.media.some((m) => m.path === path)) return { data: null, error: { message: "The resource already exists" } }; db.media.push({ bucket, path, size: file.size || 0, created_at: nowIso() }); writeDb(db); window.__STUB_WRITES.push(["storage", "upload", path]); return { data: { path }, error: null }; },
      getPublicUrl(path) { return { data: { publicUrl: pub(path) } }; },
      async list(prefix) {
        if (HOME() !== "remote") return { data: null, error: { message: "stub: storage list disabled" } };
        const db = homeDb(); const under = db.media.filter((m) => m.path.startsWith(prefix + "/"));
        const parts = new Map(); under.forEach((m) => { const rest = m.path.slice(prefix.length + 1); const head = rest.split("/")[0]; if (rest.includes("/")) parts.set(head, { name: head, metadata: null }); else parts.set(head, { name: head, created_at: m.created_at, metadata: { size: m.size } }); });
        return { data: [...parts.values()], error: null };
      },
      async remove(paths) { const db = homeDb(); db.media = db.media.filter((m) => !paths.includes(m.path)); writeDb(db); window.__STUB_WRITES.push(["storage", "remove", paths.join(",")]); return { data: paths, error: null }; },
      createSignedUrl: async () => ({ data: null, error: { message: "stub" } })
    };
  }
  const report = {
    success: true,
    overview: { page_views: 420, product_views: 260, unique_visitors: 120, unique_sessions: 150, add_to_cart: 40, checkout_started: 18, order_completed: 6, total_events: 800 },
    funnel: [{ event_name: "page_view", unique_visitors: 120, unique_sessions: 150, event_count: 420 }, { event_name: "product_view", unique_visitors: 80, unique_sessions: 95, event_count: 260 }, { event_name: "add_to_cart", unique_visitors: 22, unique_sessions: 25, event_count: 40 }, { event_name: "checkout_started", unique_visitors: 12, unique_sessions: 13, event_count: 18 }, { event_name: "order_completed", unique_visitors: 6, unique_sessions: 6, event_count: 6 }],
    top_products: [{ product_id: U(1), views: 90, unique_visitors: 50 }, { product_id: U(2), views: 70, unique_visitors: 40 }, { product_id: U(4), views: 55, unique_visitors: 33 }],
    top_pages: [{ page_path: "/products.html", views: 200, unique_visitors: 90 }, { page_path: "/index.html", views: 150, unique_visitors: 100 }],
    traffic_sources: [{ source: "instagram", medium: "social", campaign: null, visitors: 60 }, { source: "direct", medium: "(none)", campaign: null, visitors: 50 }],
    event_breakdown: [], daily: []
  };
  window.__STUB_WRITES = [];
  const fail = (msg, code) => ({ data: null, error: { message: msg, code } });
  function builder(table) {
        const homeT = HOME_TABLES.includes(table) && HOME() === "remote";
    let rows = homeT ? homeRows(table) : (tables[table] || []).slice(); let head = false; let single = false; let write = null;
    const known = table in tables || homeT;
    const b = {
      select(_c, opts) { if (opts && opts.head) head = true; return b; },
      order(col, o) { rows.sort((a, c) => (a[col] > c[col] ? 1 : -1) * (o && o.ascending === false ? -1 : 1)); return b; },
      range(from, to) { rows = rows.slice(from, to + 1); return b; }, limit(n) { rows = rows.slice(0, n); return b; },
      eq(c, v) { rows = rows.filter((r) => String(r[c]) === String(v)); return b; }, neq() { return b; }, not() { return b; }, is() { return b; }, or() { return b; }, ilike() { return b; },
      in(c, vals) { rows = rows.filter((r) => vals.map(String).includes(String(r[c]))); return b; },
      gte(c, v) { rows = rows.filter((r) => Date.parse(r[c]) >= Date.parse(v)); return b; }, lte(c, v) { rows = rows.filter((r) => Date.parse(r[c]) <= Date.parse(v)); return b; },
      gt() { return b; }, lt() { return b; }, maybeSingle() { single = true; return b; }, single() { single = true; return b; },
      insert(x) { write = ["insert", x]; return b; }, update(x) { write = ["update", x]; return b; }, upsert(x) { write = ["upsert", x]; return b; }, delete() { write = ["delete"]; return b; },
      then(res, rej) {
        if (write) window.__STUB_WRITES.push([table, ...write]);
        let out;
        if (mode() === "db_down") out = fail("TEST STUB: database unavailable", "STUB_DOWN");
        else if (!known) out = fail(`Could not find the table 'public.${table}' in the schema cache`, "PGRST205");
        else out = { data: head ? null : single ? rows[0] || null : rows, error: null, count: rows.length };
        return Promise.resolve(out).then(res, rej);
      }
    };
    return b;
  }
  const session = () => (mode() === "logged_out" ? null : { access_token: "test", user: { id: U(1), email: "admin@test.local" } });
  const client = {
    from: builder,
        async rpc(name, args) {
      if (name === "is_admin") return mode() === "not_admin" ? { data: false, error: null } : { data: true, error: null };
      if (mode() === "db_down") return fail("TEST STUB: database unavailable");
            if (HOME() === "remote") { const r = homeRpc(name, args || {}); if (r) { if (/^admin_home_/.test(name)) window.__STUB_WRITES.push(["rpc", name]); return r; } }
      if (name === "get_ibr_analytics_report") return mode() === "no_report" ? fail("TEST STUB: report disabled") : { data: report, error: null };
      return fail(`Could not find the function public.${name} in the schema cache`, "PGRST202");
    },
    auth: {
      async getSession() { return { data: { session: session() }, error: null }; },
      async getUser() { const s = session(); return { data: { user: s ? s.user : null }, error: null }; },
      onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; },
      async signOut() { return { error: null }; }, async signInWithPassword() { return { data: {}, error: { message: "stub" } }; }
    },
    functions: { async invoke(n) { return { data: null, error: { message: "TEST STUB: edge " + n } }; } },
        storage: { from: storageFor }
  };
  window.supabase = { createClient: () => client };
})();
