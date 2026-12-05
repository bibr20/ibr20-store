/* =========================================================
   IBR20 ADMIN — MODULE REGISTRY
   File: الادارة والتحكمات/js/admin-modules.js
   Version: 1.0.0 (Admin Foundation)

   سجل وحدات مركز التحكم وحالتها الحقيقية:
     active            تعمل الآن ببيانات قاعدة البيانات الحالية
     partial           تعمل جزئياً (يُذكر الناقص)
     needs_activation  جاهزة في الواجهة وتحتاج تطبيق ملف SQL مقترح
     needs_approval    تحتاج تعديل Edge Function أو سياسة منشورة (موافقتك)
   الحالة الافتراضية هنا هي حالة الكود؛ صفحة النظام تحدّثها بعد
   فحص وجود الجداول المقترحة فعلياً (IBRAdminData.probeCapabilities).
   ========================================================= */
(function (root) {
    "use strict";
    const STATUS = Object.freeze({
        active: { label: "تعمل", tone: "ok" },
        partial: { label: "تعمل جزئياً", tone: "warn" },
        needs_activation: { label: "تحتاج تفعيل SQL", tone: "info" },
        needs_approval: { label: "تحتاج موافقتك", tone: "muted" }
    });

    const MODULES = [
        { key: "kpis", name: "مؤشرات الإدارة", page: "admin-control-center.html", status: "active",
          does: "الطلبات والإيراد ومتوسط الطلب والإلغاء والاستفسارات والتقييمات مع المقارنة بالفترة السابقة.",
          data: ["orders", "order_items", "customer_messages", "product_reviews"], needs: [] },
        { key: "alerts", name: "التنبيهات والأولويات الذكية", page: "admin-control-center.html", status: "active",
          does: "قواعد شفافة: طلبات جديدة بلا تواصل، تأخر التسليم، طلبات متوقفة، استفسارات بلا رد، تقييمات معلقة/منخفضة، انخفاض المبيعات، جودة البيانات.",
          data: ["orders", "customer_messages", "product_reviews", "products"], needs: ["admin_alert_rules (اختياري: لتخصيص الحدود وحفظها)"], migration: "003_admin_alerts_and_reports.sql" },
        { key: "assistant", name: "ملخص المساعد الإداري", page: "admin-control-center.html", status: "active",
          does: "ملخص نصي مبني على القواعد والأرقام الظاهرة؛ لا يرسل بيانات لأي خدمة ذكاء اصطناعي.", data: ["نتائج الحساب المحلي"], needs: [] },
        { key: "journey", name: "رحلة العميل وقمع الشراء", page: "admin-insights.html#journey", status: "partial",
          does: "الزيارة ← مشاهدة منتج ← السلة ← بدء الطلب ← الإتمام، وأكبر نقطة تسرّب، والسلات المتروكة من الأحداث.",
          data: ["rpc get_ibr_analytics_report"], needs: ["أحداث الزوار الموافقين فقط", "أحداث جديدة (إزالة من السلة، المقارنة، المساعد) تحتاج توسيع ibr-analytics"], migration: "005_analytics_events_extension.sql" },
        { key: "reports", name: "التقارير والتصدير", page: "admin-insights.html", status: "active",
          does: "تصدير CSV للمبيعات والمنتجات والتصنيفات والعملاء (مع حماية الصيغ في Excel).", data: ["نتائج الصفحة"], needs: ["admin_saved_reports (اختياري: حفظ التقارير)"], migration: "003_admin_alerts_and_reports.sql" },
        { key: "quality", name: "جودة البيانات", page: "admin-system.html#quality", status: "active",
          does: "منتجات بلا صورة/تصنيف/سعر/وصف/مواصفات/SKU، تعارض المخزون، تصنيفات فارغة، ودرجة جودة.", data: ["products", "product_images", "categories"], needs: [] },
        { key: "inquiries", name: "الاستفسارات", page: "admin-customers.html", status: "active",
          does: "قائمة الاستفسارات والرد والحالة والملاحظات والمرفقات (الصفحة الحالية) + مؤشرات زمن الرد هنا.", data: ["customer_messages", "ibr20-contact-attachments"], needs: [] },
        { key: "crm", name: "ملفات العملاء والشرائح", page: "admin-crm.html", status: "active",
          does: "عملاء مستنتجون من الطلبات والرسائل حسب الجوال، شرائح (مميز، متكرر، جديد، معرّض للانقطاع، غير نشط، مهتم، بانتظار رد) وملف لكل عميل.",
          data: ["orders", "order_items", "customer_messages"], needs: ["admin_customer_notes (اختياري: ملاحظات دائمة)"], migration: "004_admin_crm.sql" },
                { key: "home_content", name: "محتوى الصفحة الرئيسية", page: "admin-store.html", status: "active",
          does: "البنرات وصورة الصفحة الرئيسية (الصفحة الحالية).", data: ["banner_images", "home_feature_image", "ibr20-site-media"], needs: [] },
        { key: "home_cms", name: "إدارة الصفحة الرئيسية", page: "admin-homepage.html", status: "needs_activation",
          does: "بنرات مجدولة بصور كمبيوتر وجوال، ترتيب الأقسام وإخفاؤها، أقسام منتجات وترويج، مكتبة صور، نصوص وروابط، معاينة، نشر واسترجاع وسجل. تعمل الآن كمسودة محلية مع معاينة؛ النشر يتفعل بعد SQL 008.",
          data: ["home_content_versions", "home_content_audit", "ibr20-site-media", "banner_images"], needs: ["home_content_versions", "home_content_audit"], migration: "008_home_cms_and_campaigns.sql" },
        { key: "home_campaigns", name: "الحملات والواجهة الذكية", page: "admin-campaigns.html", status: "needs_activation",
          does: "حملات مجدولة بأولوية، الأشرطة الثلاثة بنسب إداري/شخصي، إعدادات التخصيص، تقويم، مساعد اقتراحات، وتقارير أداء ونسب شراء.",
          data: ["home_content_versions", "analytics events"], needs: ["home_content_versions", "get_home_report"], migration: "008_home_cms_and_campaigns.sql + 009_home_campaign_reporting.sql" },
        { key: "service_status", name: "حالة الخدمات", page: "admin-system.html#status", status: "active",
          does: "اتصال القاعدة وزمنه، الجلسة، صلاحية is_admin، ووجود الجداول والدوال المقترحة.", data: ["فحوص قراءة فقط"], needs: [] },
        { key: "activity_log", name: "سجل النشاط الإداري", page: "admin-system.html#activity", status: "needs_activation",
          does: "من غيّر ماذا ومتى (حالة طلب، اعتماد تقييم، تعديل منتج) عبر Trigger في القاعدة — لا يُكتب من المتصفح.", data: [], needs: ["admin_activity_log + triggers"], migration: "002_admin_activity_log.sql" },
        { key: "change_log", name: "سجل التغييرات والتراجع", page: "admin-system.html#activity", status: "needs_activation",
          does: "حفظ القيمة السابقة لكل تعديل على المنتجات والتصنيفات لإتاحة التراجع الآمن.", data: [], needs: ["admin_change_log + RPC admin_revert_change"], migration: "002_admin_activity_log.sql" },
        { key: "roles", name: "الأدوار والصلاحيات", page: "admin-system.html#roles", status: "partial",
          does: "اليوم: دور واحد (admin) يُتحقق منه بـ is_admin(). المقترح: أدوار (مالك، مدير، خدمة عملاء، محتوى، قراءة فقط) مفروضة في RLS.", data: ["rpc is_admin", "user_roles (مذكور في الإعدادات وغير مستخدم)"], needs: ["admin_role_permissions + دالة has_admin_permission"], migration: "006_admin_roles_and_settings.sql" },
        { key: "settings", name: "إعدادات الإدارة", page: "admin-system.html#settings", status: "needs_activation",
          does: "حدود التنبيهات، أهداف المبيعات، ساعات الرد المستهدفة — محفوظة في القاعدة بدل الكود.", data: [], needs: ["admin_settings"], migration: "006_admin_roles_and_settings.sql" },
        { key: "errors", name: "مراقبة الأخطاء", page: "admin-system.html#errors", status: "partial",
          does: "المتجر يرسل الأخطاء إلى Sentry (خارج القاعدة). المقترح: جدول client_error_log مجهّل لعرض الأخطاء هنا.", data: ["Sentry (خارجي)"], needs: ["client_error_log + Edge لاستقبالها"], migration: "007_admin_security_and_rls.sql" },
        { key: "ai_monitoring", name: "مراقبة مساعد IBR AI", page: "admin-system.html#ai", status: "needs_approval",
          does: "عدد المحادثات، معدل الإحالة للمنتجات، الأسئلة دون إجابة — بأرقام مجمّعة فقط، دون نص المحادثات.", data: [], needs: ["تعديل ibr-agentic-ai لتسجيل عدّادات مجمّعة (موافقتك)", "ai_usage_daily"], migration: "005_analytics_events_extension.sql" }
    ];

    root.IBRAdminModules = Object.freeze({ version: "1.0.0", STATUS, MODULES });
})(typeof window !== "undefined" ? window : globalThis);
