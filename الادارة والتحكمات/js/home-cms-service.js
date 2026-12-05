/* =========================================================
   IBR20 ADMIN — HOME CMS SERVICE
   File: الادارة والتحكمات/js/home-cms-service.js
   Version: 1.0.0

   خدمة واحدة تستخدمها صفحتا "إدارة الصفحة الرئيسية" و"إدارة الحملات
   والواجهة الذكية" (وثيقتان منفصلتان: homepage و campaigns).

   آلية الحفظ والنشر:
     وضع "remote" (بعد تطبيق SQL 008):
       المسودة  → rpc admin_home_save_draft   (تعارض التعديل المتزامن يُرفض)
       النشر    → rpc admin_home_publish       (المنشور السابق يُؤرشف)
       الاسترجاع→ rpc admin_home_rollback      (إصدار جديد من نسخة سابقة)
       القراءة  → home_content_versions (RLS: المدير فقط)
     وضع "local" (قبل تطبيق 008): المسودات تُحفظ في متصفح المدير فقط
       ويمكن معاينتها؛ النشر للعملاء معطل مع رسالة واضحة.

   الصور: نفس مخزن admin-store.js الحالي "ibr20-site-media" (مجلد home/)
   بنفس التحقق (صور فقط، ≤ 5MB). لا مخزن جديد.
   لا مفاتيح سرية؛ الحماية في القاعدة (is_admin + RLS).
   ========================================================= */
(function () {
    "use strict";
    if (window.IBRHomeCMS) return;

    const S = () => window.IBRHomeSchema;
    const LOCAL_KEY = "ibr-admin-home-local-v1";
    const BUCKET = "ibr20-site-media";
    const MEDIA_FOLDER = "home";
    const MAX_FILE = 5 * 1024 * 1024;
    const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

    let mode = null;          // "remote" | "local"
    let modeReason = "";
    const cache = {};

    function client() {
        const c = window.supabaseClient;
        if (!c || typeof c.from !== "function") throw new Error("اتصال Supabase غير متاح.");
        return c;
    }
    const errText = (e) => (e && (e.message || e.details || e.hint)) || String(e || "خطأ غير معروف");
    const missing = (e) => /does not exist|not find|schema cache|PGRST20[25]|42P01|42883/i.test(errText(e) + " " + ((e && e.code) || ""));

    /* ---------------- وضع التشغيل ---------------- */
    async function detectMode(force) {
        if (mode && !force) return { mode, reason: modeReason };
        try {
            const { error } = await client().from("home_content_versions").select("id", { head: true, count: "exact" }).limit(1);
            if (error) { mode = "local"; modeReason = missing(error) ? "لم يُطبَّق ملف SQL 008 بعد" : `تعذر الوصول لجدول المحتوى: ${errText(error)}`; }
            else { mode = "remote"; modeReason = ""; }
        } catch (e) { mode = "local"; modeReason = errText(e); }
        return { mode, reason: modeReason };
    }

    /* ---------------- التخزين المحلي (قبل 008) ---------------- */
    const readLocal = () => { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || "{}") || {}; } catch (e) { return {}; } };
    const writeLocal = (v) => localStorage.setItem(LOCAL_KEY, JSON.stringify(v));
    const normalize = (kind, doc) => (kind === "homepage" ? S().normalizeHomepage(doc) : S().normalizeCampaigns(doc));
    const defaults = (kind) => (kind === "homepage" ? S().defaultHomepage() : S().defaultCampaigns());

    /**
     * يحمّل حالة الوثيقة: {draft, published, draftMeta, publishedMeta, mode}
     * المسودة = آخر مسودة، وإلا المنشور، وإلا الافتراضي (شكل الصفحة الحالي).
     */
    async function load(kind) {
        await detectMode();
        if (mode === "local") {
            const l = readLocal()[kind] || {};
            const draft = l.draft ? normalize(kind, l.draft) : defaults(kind);
            return { mode, reason: modeReason, draft, published: null, draftMeta: l.draft ? { updated_at: l.updated_at, local: true } : null, publishedMeta: null };
        }
        const { data, error } = await client().from("home_content_versions")
            .select("id,status,content,note,created_by_email,updated_at,published_at,published_by_email")
            .eq("doc_key", kind).in("status", ["draft", "published"]);
        if (error) throw error;
        const d = (data || []).find((r) => r.status === "draft");
        const p = (data || []).find((r) => r.status === "published");
        return {
            mode, reason: "",
            draft: normalize(kind, d ? d.content : p ? p.content : null),
            published: p ? normalize(kind, p.content) : null,
            draftMeta: d ? { id: d.id, updated_at: d.updated_at, by: d.created_by_email, note: d.note } : null,
            publishedMeta: p ? { id: p.id, published_at: p.published_at, by: p.published_by_email, note: p.note } : null
        };
    }

    async function saveDraft(kind, doc, note, baseUpdatedAt) {
        const content = normalize(kind, doc);
        await detectMode();
        if (mode === "local") {
            const all = readLocal();
            const prev = all[kind] || {};
            const snapshots = (prev.snapshots || []).slice(-19);
            snapshots.push({ at: new Date().toISOString(), note: note || "", content });
            all[kind] = { draft: content, updated_at: new Date().toISOString(), snapshots };
            all.log = (all.log || []).slice(-99).concat({ at: new Date().toISOString(), action: "save_draft", doc_key: kind, note: note || "" });
            writeLocal(all);
            return { ok: true, local: true, updated_at: all[kind].updated_at };
        }
        const { data, error } = await client().rpc("admin_home_save_draft", { p_doc_key: kind, p_content: content, p_note: note || null, p_base_updated_at: baseUpdatedAt || null });
        if (error) {
            if (/conflict/i.test(errText(error)) || error.code === "40001") throw new Error("عدّل مسؤول آخر هذه المسودة بعد فتحك لها. أعد تحميل الصفحة لرؤية آخر نسخة قبل الحفظ.");
            throw error;
        }
        return { ok: true, id: data && data.id, updated_at: data && data.updated_at };
    }

    async function publish(kind, note) {
        await detectMode();
        if (mode === "local") throw new Error(`النشر للعملاء غير متاح: ${modeReason}. المسودة محفوظة في متصفحك ويمكنك معاينتها.`);
        const { data, error } = await client().rpc("admin_home_publish", { p_doc_key: kind, p_note: note || null });
        if (error) throw error;
        return data;
    }

    async function discardDraft(kind) {
        await detectMode();
        if (mode === "local") { const all = readLocal(); delete all[kind]; writeLocal(all); return { ok: true }; }
        const { error } = await client().rpc("admin_home_discard_draft", { p_doc_key: kind });
        if (error) throw error;
        return { ok: true };
    }

    async function versions(kind) {
        await detectMode();
        if (mode === "local") {
            return (readLocal()[kind] || {}).snapshots?.slice().reverse().map((s, i) => ({ id: "local-" + i, status: "local", at: s.at, by: "هذا المتصفح", note: s.note, content: s.content })) || [];
        }
        const { data, error } = await client().from("home_content_versions")
            .select("id,status,note,created_by_email,created_at,updated_at,published_at,published_by_email,source_version_id")
            .eq("doc_key", kind).order("id", { ascending: false }).limit(40);
        if (error) throw error;
        return (data || []).map((r) => ({ id: r.id, status: r.status, at: r.published_at || r.updated_at || r.created_at, by: r.published_by_email || r.created_by_email || "—", note: r.note, source: r.source_version_id }));
    }

    async function rollback(kind, versionId, localContent) {
        await detectMode();
        if (mode === "local") { if (!localContent) throw new Error("نسخة غير موجودة"); return saveDraft(kind, localContent, "استرجاع نسخة محلية"); }
        const { data, error } = await client().rpc("admin_home_rollback", { p_version_id: versionId, p_note: null });
        if (error) throw error;
        return data;
    }

    async function audit(limit = 50) {
        await detectMode();
        if (mode === "local") return (readLocal().log || []).slice().reverse().slice(0, limit).map((x) => ({ ...x, actor_email: "هذا المتصفح" }));
        const { data, error } = await client().from("home_content_audit").select("at,actor_email,action,doc_key,version_id,note").order("at", { ascending: false }).limit(limit);
        if (error) throw error;
        return data || [];
    }

    /* ---------------- المنتجات والتصنيفات (للاختيار والتحقق) ---------------- */
    async function catalog(force) {
        if (cache.catalog && !force) return cache.catalog;
        const c = client();
        const [p, i, k] = await Promise.all([
            c.from("products").select("id,name,slug,sku,price,price_mode,inventory_quantity,is_active,is_available,is_featured,category_id,created_at,discount_enabled,discount_type,discount_value,discount_starts_at,discount_ends_at").order("created_at", { ascending: false }).range(0, 999),
            c.from("product_images").select("product_id,image_url,is_primary,sort_order").range(0, 4999),
            c.from("categories").select("id,name,slug,parent_id,is_active,sort_order").order("sort_order", { ascending: true })
        ]);
        if (p.error) throw p.error;
        const cats = (k.data || []);
        const images = new Map();
        (i.data || []).slice().sort((a, b) => (b.is_primary - a.is_primary) || (a.sort_order || 0) - (b.sort_order || 0)).forEach((x) => { if (!images.has(x.product_id) && /^https?:\/\//.test(x.image_url || "")) images.set(x.product_id, x.image_url); });
        const products = (p.data || []).map((x) => {
            const cat = cats.find((c2) => c2.id === x.category_id) || {};
            return { ...x, image: images.get(x.id) || "", category: cat.name || "", categorySlug: cat.slug || "" };
        });
        cache.catalog = { products, categories: cats.filter((x) => x.is_active !== false) };
        return cache.catalog;
    }

    /* ---------------- مكتبة الصور ---------------- */
    function validateImageFile(file) {
        if (!file || typeof file !== "object") return "اختر ملف صورة.";
        if (!IMAGE_TYPES.includes(file.type)) return "نوع الملف غير مسموح. المسموح: JPG وPNG وWebP وAVIF فقط.";
        if (file.size > MAX_FILE) return `حجم الصورة ${(file.size / 1048576).toFixed(1)} ميجابايت — الحد 5 ميجابايت.`;
        return "";
    }
    function imageDimensions(src) {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight, ok: true });
            img.onerror = () => resolve({ width: 0, height: 0, ok: false });
            img.src = src;
        });
    }
    async function uploadImage(file) {
        const problem = validateImageFile(file);
        if (problem) throw new Error(problem);
        const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" }[file.type];
        const id = window.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const path = `${MEDIA_FOLDER}/${new Date().toISOString().slice(0, 7)}/${Date.now()}-${id}.${ext}`;
        const storage = client().storage.from(BUCKET);
        const { data, error } = await storage.upload(path, file, { cacheControl: "31536000", upsert: false, contentType: file.type });
        if (error) throw new Error(`تعذر رفع الصورة: ${errText(error)}`);
        const { data: pub } = storage.getPublicUrl(data.path);
        if (!pub || !pub.publicUrl) throw new Error("رُفعت الصورة لكن تعذر الحصول على رابطها العام.");
        cache.media = null;
        return { url: pub.publicUrl, path: data.path };
    }

    /** الصور المعروفة: مجلد home في المخزن + المستخدمة في الوثيقتين + بنرات banner_images + صورة من نحن */
    async function mediaLibrary(docs) {
        const items = new Map();
        const add = (url, origin) => { if (!/^https:\/\//i.test(url || "")) return; const x = items.get(url) || { url, origins: new Set(), usedIn: [] }; x.origins.add(origin); items.set(url, x); };
        let listed = true;
        try {
            const storage = client().storage.from(BUCKET);
            const months = await storage.list(MEDIA_FOLDER, { limit: 100, sortBy: { column: "name", order: "desc" } });
            if (months.error) throw months.error;
            for (const m of (months.data || []).filter((x) => !x.metadata)) {
                const files = await storage.list(`${MEDIA_FOLDER}/${m.name}`, { limit: 200, sortBy: { column: "created_at", order: "desc" } });
                (files.data || []).filter((f) => f.metadata).forEach((f) => { const { data } = storage.getPublicUrl(`${MEDIA_FOLDER}/${m.name}/${f.name}`); add(data.publicUrl, "مكتبة الصفحة الرئيسية"); const it = items.get(data.publicUrl); if (it) { it.size = f.metadata.size; it.path = `${MEDIA_FOLDER}/${m.name}/${f.name}`; it.created_at = f.created_at; } });
            }
        } catch (e) { listed = false; }
        try { const { data } = await client().from("banner_images").select("image_url,alt_text,is_active"); (data || []).forEach((b) => add(b.image_url, b.is_active ? "بنرات المتجر الحالية (نشطة)" : "بنرات المتجر الحالية")); } catch (e) { /* اختياري */ }
        try { const { data } = await client().from("home_feature_image").select("image_url"); (data || []).forEach((b) => add(b.image_url, "صورة قسم من نحن الحالية")); } catch (e) { /* اختياري */ }
        Object.entries(docs || {}).forEach(([label, doc]) => usages(doc).forEach((u) => { add(u.url, "محتوى"); items.get(u.url).usedIn.push(`${label}: ${u.where}`); }));
        return { items: Array.from(items.values()).map((x) => ({ ...x, origins: Array.from(x.origins) })), listed };
    }
    /** أين تُستخدم كل صورة داخل وثيقة */
    function usages(doc) {
        const out = [];
        if (!doc) return out;
        (doc.banners || []).forEach((b, i) => { if (b.image && b.image.desktop) out.push({ url: b.image.desktop, where: `البنر ${i + 1} (كمبيوتر)` }); if (b.image && b.image.mobile) out.push({ url: b.image.mobile, where: `البنر ${i + 1} (جوال)` }); });
        (doc.sections || []).forEach((s) => {
            if (s.settings && typeof s.settings.image === "string" && s.settings.image) out.push({ url: s.settings.image, where: `قسم ${s.type}` });
            if (s.settings && s.settings.image && typeof s.settings.image === "object") { if (s.settings.image.desktop) out.push({ url: s.settings.image.desktop, where: `قسم ترويجي (كمبيوتر)` }); if (s.settings.image.mobile) out.push({ url: s.settings.image.mobile, where: `قسم ترويجي (جوال)` }); }
        });
        (doc.campaigns || []).forEach((c) => { if (c.image) out.push({ url: c.image, where: `حملة ${c.name}` }); });
        return out;
    }
    async function deleteImage(item, publishedDocs) {
        const usedPublished = Object.values(publishedDocs || {}).some((d) => usages(d).some((u) => u.url === item.url));
        if (usedPublished) throw new Error("الصورة مستخدمة في محتوى منشور. أزلها من المحتوى وانشر أولاً.");
        if (!item.path) throw new Error("هذه الصورة ليست من مكتبة الصفحة الرئيسية (لا تُحذف من هنا).");
        const { error } = await client().storage.from(BUCKET).remove([item.path]);
        if (error) throw new Error(`تعذر الحذف: ${errText(error)}`);
        cache.media = null;
        return true;
    }

    /* ---------------- التقارير (SQL 009) ---------------- */
    async function report(start, end, windowDays) {
        try {
            const { data, error } = await client().rpc("get_home_report", { p_start: start, p_end: end, p_window_days: windowDays || 7 });
            if (error) return { available: false, reason: missing(error) ? "لم يُطبَّق ملف SQL 009 (تقارير الحملات) بعد" : errText(error) };
            return { available: true, data };
        } catch (e) { return { available: false, reason: errText(e) }; }
    }

    async function legacyBanners() {
        try { const { data, error } = await client().from("banner_images").select("id,image_url,alt_text,is_active,sort_order").order("sort_order", { ascending: true }); if (error) throw error; return data || []; } catch (e) { return null; }
    }

    window.IBRHomeCMS = Object.freeze({
        version: "1.0.0", BUCKET, IMAGE_TYPES, MAX_FILE,
        detectMode, mode: () => mode, load, saveDraft, publish, discardDraft, versions, rollback, audit,
        catalog, validateImageFile, imageDimensions, uploadImage, mediaLibrary, usages, deleteImage, report, legacyBanners
    });
})();
