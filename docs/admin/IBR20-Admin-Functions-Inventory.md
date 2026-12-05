# IBR20 — جرد وظائف لوحة الإدارة (IBR20-Admin-Functions-Inventory)

> مولَّد من الكود مباشرة (سكربت تحليل ثابت) ثم صُنّف يدوياً على مستوى الملف. التصنيف على مستوى كل دالة مذكور في تقرير التدقيق للوظائف المهمة.
> **مهم:** وجود دالة أو زر ليس دليلاً على أنها تعمل؛ عمود "الحالة" يعتمد على قراءة الكود واختبار offline ببيانات اختبار، ولم يُختبر أي شيء على قاعدة Supabase الحقيقية.

## الملخص حسب الملف

| الملف | الدور | الصفحة | مصدر البيانات | الحالة | عدد الدوال |
|---|---|---|---|---|---|
| `js/admin-analytics.js` | التحليلات التفصيلية | admin-analytics.html | Supabase: orders, order_items, products, categories, customer_messages, product_reviews (select *) + RPC refresh_ibr_analytics_daily_stats / get_ibr_analytics_report | يعمل بشرط RLS والدوال؛ يحتاج تحسيناً (يجلب كل الصفوف وكل الأعمدة بما فيها بيانات شخصية، والتصفية الزمنية في المتصفح، ويستدعي دالة التجميع "الكاتبة" عند كل تحميل) | 64 |
| `js/admin-common.js` | مشترك: الاتصال، التحقق is_admin، الدخول/الخروج، القائمة الجانبية، التنبيهات | كل صفحات الإدارة | Supabase auth + RPC is_admin | يعمل (الحماية الحقيقية في القاعدة عبر is_admin + RLS) | 25 |
| `js/admin-customers.js` | العملاء والطلبات والرسائل والتقييمات والدعوات | admin-customers.html | orders, customer_messages (عبر الخدمات) + Edge ibr-create-review-invitation + Storage ibr20-contact-attachments | يعمل؛ فيه تكرار لثلاث دوال (التعريف الثاني يلغي الأول) — يحتاج تنظيفاً لاحقاً دون حذف الآن | 93 |
| `js/admin-dashboard.js` | لوحة البداية | admin.html | orders, products, customer_messages (limit 100) | يعمل؛ الأرقام "المحمّلة" محدودة بـ100 سجل (الصفحة توضح ذلك) — يحتاج تحسيناً | 36 |
| `js/admin-data.js` | [جديد] طبقة القراءة الموحدة | الصفحات الجديدة | قراءة فقط بأعمدة محددة | جديد | 12 |
| `js/admin-foundation.js` | [جديد] المكونات المشتركة | الصفحات الجديدة | — | جديد | 33 |
| `js/admin-metrics.js` | [جديد] محرك الحساب النقي | الصفحات الجديدة | لا شبكة | جديد — مختبر 15/15 | 36 |
| `js/admin-page-guard.js` | حارس صفحات الإدارة | store/customers/analytics + الصفحات الجديدة | IBRAdmin.requireAdmin | يعمل | 4 |
| `js/admin-reviews.js` | مراجعة التقييمات (اعتماد/رفض/ملاحظة/حذف) | admin-customers.html | IBRReviewsService → Edge ibr-admin-product-reviews | يعمل إذا كانت الدالة ibr-admin-product-reviews منشورة (غير موجودة في المستودع — تحتاج تحققاً) | 21 |
| `js/admin-store.js` | المنتجات والتصنيفات والصور والبنرات وصورة الرئيسية | admin-store.html | products, categories, product_images, banner_images, home_feature_image + Storage product-images, ibr20-site-media | يعمل بشرط RLS للمدير؛ select("*")، حد 500 منتج | 50 |
| `js/customer-communications.js` | رسائل واتساب/اتصال/بريد جاهزة وسجل تواصل | admin-customers.html | محلي (ذاكرة فقط) | تجميلي جزئياً: سجل التواصل يُمسح عند إعادة التحميل (الملف يصرّح بذلك) | 30 |
| `js/customer-profile.js` | ملف العميل من الطلبات والرسائل | admin-customers.html | IBRCustomersService | يعمل | 22 |
| `js/customer-reports.js` | تقارير وتصدير CSV للعملاء والطلبات والرسائل | admin-customers.html | خدمات الطلبات/الرسائل | يعمل | 49 |
| `js/customer-tasks.js` | مهام المتابعة | admin-customers.html | ذاكرة فقط (موائم تخزين اختياري غير مربوط) | تجميلي حالياً: المهام تضيع عند إعادة التحميل؛ الجدول المقترح admin_tasks (004) | 50 |
| `js/customers-service.js` | بناء العملاء من الطلبات والرسائل | admin-customers.html | orders, order_items, customer_messages | يعمل | 23 |
| `js/messages-service.js` | الاستفسارات: جلب/بحث/حالة/ملاحظة/رد/مرفقات | admin-customers.html | customer_messages + Storage ibr20-contact-attachments (روابط موقعة) | يعمل بشرط RLS | 42 |
| `js/order-timeline.js` | الخط الزمني لحالة الطلب والانتقالات | admin-customers.html | محلي (حساب) | يعمل | 37 |
| `js/orders-service.js` | الطلبات: جلب/بحث/تحديث الحالة/الملاحظة/موعد التسليم | admin-customers.html | orders, order_items | يعمل بشرط RLS؛ التحديث مباشر من المتصفح (يُفضّل RPC لاحقاً) | 30 |
| `js/page-control-center.js` | [جديد] صفحة مركز التحكم | admin-control-center.html | IBRAdminData | جديد | 5 |
| `js/page-crm.js` | [جديد] صفحة ملفات العملاء | admin-crm.html | IBRAdminData.loadCustomers | جديد | 7 |
| `js/page-insights.js` | [جديد] صفحة مركز التحليلات | admin-insights.html | IBRAdminData (بدون بيانات شخصية) | جديد | 4 |
| `js/page-system.js` | [جديد] صفحة النظام | admin-system.html | فحوص قراءة فقط | جديد | 10 |
| `js/reviews-service.js` | التقييمات: عامة (معتمدة) + إدارية عبر Edge | admin-customers.html + product.html (المتجر) | public_product_reviews, public_review_images, Storage ibr20-review-images, Edge ibr-admin-product-reviews | يعمل للقراءة العامة إن وُجدت الواجهتان؛ الإدارة عبر Edge | 38 |

## التكرارات المكتشفة (لم يُحذف شيء)

| الملف | الدالة | الأسطر | الأثر |
|---|---|---|---|
| `js/admin-customers.js` | `closeMessageDetails` | 2586, 3667 | تعريفان لنفس الاسم في نفس النطاق: الثاني يلغي الأول (الأول كود ميت فعلياً) |
| `js/admin-customers.js` | `renderMessageDetails` | 2673, 3762 | تعريفان لنفس الاسم في نفس النطاق: الثاني يلغي الأول (الأول كود ميت فعلياً) |
| `js/admin-customers.js` | `showMessageDetails` | 2932, 3686 | تعريفان لنفس الاسم في نفس النطاق: الثاني يلغي الأول (الأول كود ميت فعلياً) |
| `js/admin-metrics.js` | `get` | 56, 226 | دالتان مساعدتان باسم set داخل دوال مختلفة (ليس تكراراً ضاراً) |
| `js/admin-store.js` | `set` | 854, 997 | دالتان مساعدتان باسم set داخل دوال مختلفة (ليس تكراراً ضاراً) |

## الجرد الكامل (اسم الدالة، السطر، الاستخدام)

العمود "مراجع داخل الملف" = عدد مرات ذكر الاسم في ملفه عدا التعريف؛ "مستخدمة في" = ملفات أخرى تذكر الاسم.

### `js/admin-analytics.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `$` | 71 | 0 | — |
| `$$` | 72 | 0 | — |
| `escapeHTML` | 78 | 22 | `admin-common.js`, `admin-customers.js`, `admin-dashboard.js`, `admin-reviews.js` |
| `getClient` | 88 | 1 | `admin-common.js`, `admin-store.js`, `customers-service.js`, `messages-service.js` |
| `number` | 92 | 31 | `admin-customers.js`, `admin-foundation.js`, `admin-metrics.js`, `admin-store.js` |
| `safePercent` | 97 | 9 | — |
| `money` | 101 | 6 | — |
| `integer` | 109 | 26 | — |
| `decimal` | 115 | 0 | — |
| `dateOf` | 122 | 2 | — |
| `formatDate` | 128 | 3 | `admin-common.js`, `admin-customers.js`, `admin-dashboard.js`, `admin-reviews.js` |
| `todayInRiyadh` | 140 | 3 | — |
| `dateStringInRiyadh` | 149 | 3 | — |
| `shiftDateString` | 167 | 7 | — |
| `daysBetweenInclusive` | 183 | 3 | — |
| `rangeForPeriod` | 189 | 4 | — |
| `inRange` | 234 | 3 | `admin-metrics.js` |
| `isInDateRange` | 244 | 1 | — |
| `fetchAll` | 256 | 1 | — |
| `loadSource` | 286 | 6 | — |
| `analyticsDateRange` | 299 | 1 | — |
| `loadBehaviorAnalytics` | 319 | 1 | — |
| `load` | 371 | 7 | `admin-customers.js`, `admin-dashboard.js`, `admin-reviews.js`, `admin-store.js` |
| `setLoading` | 431 | 2 | `admin-customers.js`, `admin-dashboard.js` |
| `showError` | 448 | 4 | `admin-customers.js`, `admin-dashboard.js`, `admin-page-guard.js` |
| `hideError` | 456 | 2 | — |
| `setAlert` | 465 | 1 | — |
| `getCurrentData` | 477 | 3 | — |
| `isDelivered` | 517 | 10 | — |
| `isCancelled` | 521 | 3 | `order-timeline.js` |
| `sumDelivered` | 525 | 6 | — |
| `distinctCustomers` | 531 | 2 | — |
| `changePercent` | 542 | 1 | — |
| `renderChange` | 548 | 4 | — |
| `setKpi` | 570 | 7 | — |
| `renderKPIs` | 579 | 1 | — |
| `renderSalesChart` | 654 | 1 | — |
| `renderBreakdown` | 759 | 3 | — |
| `countBy` | 790 | 3 | — |
| `renderOrderStatuses` | 804 | 1 | — |
| `getItemProductName` | 816 | 1 | — |
| `renderProductPerformance` | 826 | 1 | — |
| `renderCustomers` | 974 | 1 | — |
| `renderInquiries` | 1065 | 1 | — |
| `renderReviews` | 1079 | 1 | `admin-customers.js` |
| `getRiyadhDateParts` | 1150 | 2 | — |
| `renderActivity` | 1183 | 1 | — |
| `renderInsights` | 1270 | 1 | — |
| `ensureBehaviorSection` | 1363 | 1 | — |
| `renderLiveKpis` | 1470 | 1 | — |
| `renderLiveDaily` | 1528 | 1 | — |
| `funnelLabel` | 1572 | 1 | — |
| `renderLiveFunnel` | 1583 | 1 | — |
| `renderLiveList` | 1629 | 4 | — |
| `renderLiveTraffic` | 1667 | 1 | — |
| `eventLabel` | 1687 | 1 | — |
| `renderLiveEvents` | 1705 | 1 | — |
| `renderBehaviorAnalytics` | 1716 | 1 | — |
| `render` | 1798 | 3 | `admin-customers.js`, `admin-foundation.js`, `admin-reviews.js`, `page-crm.js` |
| `updatePeriodButtons` | 1872 | 2 | — |
| `exportCSV` | 1885 | 1 | — |
| `bindEvents` | 1947 | 1 | `admin-customers.js`, `admin-dashboard.js`, `admin-reviews.js`, `admin-store.js` |
| `getAgentContext` | 2033 | 1 | — |
| `init` | 2124 | 3 | `admin-customers.js`, `admin-dashboard.js`, `admin-reviews.js`, `admin-store.js` |

### `js/admin-common.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `getClient` | 41 | 7 | `admin-analytics.js`, `admin-store.js`, `customers-service.js`, `messages-service.js` |
| `escapeHTML` | 68 | 1 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `admin-reviews.js` |
| `formatCurrency` | 88 | 1 | `admin-customers.js`, `customer-communications.js`, `customer-profile.js`, `customer-reports.js` |
| `formatDate` | 112 | 1 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `admin-reviews.js` |
| `debounce` | 150 | 1 | — |
| `getElement` | 170 | 6 | `admin-dashboard.js` |
| `showAlert` | 182 | 3 | `admin-customers.js`, `admin-customers.html` |
| `clearAlert` | 232 | 1 | — |
| `getCurrentUser` | 264 | 2 | — |
| `verifyAdmin` | 321 | 3 | `admin.html` |
| `requireAdmin` | 449 | 1 | `admin-customers.js`, `admin-page-guard.js` |
| `redirectToPage` | 546 | 3 | — |
| `signIn` | 604 | 1 | — |
| `signOut` | 694 | 4 | `admin-foundation.js`, `admin.html` |
| `getAdmin` | 731 | 1 | `admin-foundation.js` |
| `isAdminVerified` | 752 | 2 | `admin-customers.js`, `admin-page-guard.js` |
| `setupSidebar` | 770 | 2 | — |
| `closeSidebar` | 822 | 6 | — |
| `openSidebar` | 856 | 1 | — |
| `setActiveNavigation` | 962 | 2 | — |
| `setupLogoutButtons` | 1039 | 2 | — |
| `hideProtectedContent` | 1118 | 1 | — |
| `showProtectedContent` | 1134 | 1 | — |
| `watchAuthChanges` | 1161 | 1 | — |
| `checkConnection` | 1214 | 1 | — |

### `js/admin-customers.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `isPlainObject` | 239 | 3 | `admin-dashboard.js`, `messages-service.js` |
| `mergeConfig` | 261 | 3 | `admin-dashboard.js` |
| `escapeHTML` | 307 | 71 | `admin-analytics.js`, `admin-common.js`, `admin-dashboard.js`, `admin-reviews.js` |
| `notify` | 338 | 40 | `admin-dashboard.js`, `admin-store.js` |
| `element` | 374 | 9 | `admin-common.js`, `admin-dashboard.js`, `admin-reviews.js`, `admin-store.js` |
| `getTable` | 397 | 5 | — |
| `getField` | 404 | 1 | `admin-dashboard.js`, `customer-communications.js`, `customer-profile.js`, `customer-reports.js` |
| `getValue` | 411 | 38 | `admin-store.js` |
| `formatNumber` | 509 | 17 | `admin-dashboard.js`, `customer-reports.js` |
| `formatDate` | 516 | 4 | `admin-analytics.js`, `admin-common.js`, `admin-dashboard.js`, `admin-reviews.js` |
| `formatCurrency` | 541 | 6 | `admin-common.js`, `customer-communications.js`, `customer-profile.js`, `customer-reports.js` |
| `safeErrorMessage` | 572 | 11 | `customer-reports.js` |
| `validateClient` | 584 | 3 | — |
| `getService` | 600 | 23 | — |
| `configureServices` | 628 | 2 | — |
| `setLoading` | 665 | 2 | `admin-analytics.js`, `admin-dashboard.js` |
| `showError` | 693 | 3 | `admin-analytics.js`, `admin-dashboard.js`, `admin-page-guard.js` |
| `clearError` | 728 | 1 | `admin-dashboard.js` |
| `loadOrders` | 749 | 1 | `admin-dashboard.js` |
| `loadMessages` | 791 | 1 | `admin-dashboard.js` |
| `loadReviews` | 833 | 1 | — |
| `load` | 846 | 4 | `admin-analytics.js`, `admin-dashboard.js`, `admin-reviews.js`, `admin-store.js` |
| `updateCounts` | 1037 | 1 | — |
| `setText` | 1109 | 4 | `admin-dashboard.js`, `admin-store.js` |
| `normalizeSearch` | 1126 | 2 | — |
| `filterRecords` | 1135 | 2 | — |
| `getSearchGroup` | 1211 | 1 | — |
| `bindSearch` | 1236 | 1 | — |
| `getFilterGroup` | 1270 | 1 | — |
| `bindFilters` | 1301 | 1 | — |
| `statusLabel` | 1383 | 2 | `customer-communications.js`, `customers-service.js`, `order-timeline.js` |
| `statusClass` | 1395 | 2 | — |
| `statusHTML` | 1453 | 2 | — |
| `statusSelectHTML` | 1464 | 3 | — |
| `updateOrderStatus` | 1504 | 4 | `orders-service.js` |
| `createOrGetReviewInvitation` | 1606 | 1 | — |
| `showReviewInvitationModal` | 1663 | 1 | — |
| `prepareReviewInvitation` | 2011 | 2 | — |
| `updateMessageStatus` | 2045 | 4 | `messages-service.js` |
| `saveOrderNote` | 2142 | 2 | — |
| `saveMessageNote` | 2233 | 2 | — |
| `ensureMessageModalStyles` | 2318 | 2 | — |
| `closeMessageDetails` | 2586 | 7 | — |
| `getMessageAttachmentPaths` | 2602 | 1 | — |
| `getMessageAttachmentLinks` | 2630 | 1 | — |
| `renderMessageDetails` | 2673 | 2 | — |
| `showMessageDetails` | 2932 | 3 | — |
| `saveMessageReply` | 3007 | 2 | — |
| `renderOrders` | 3083 | 1 | — |
| `ensureMessageDetailsStyles` | 3316 | 1 | — |
| `getSafeMessageUrl` | 3577 | 3 | — |
| `ensureMessageDetailsModal` | 3605 | 1 | — |
| `closeMessageDetails` | 3667 | 7 | — |
| `showMessageDetails` | 3686 | 3 | — |
| `renderMessageDetails` | 3762 | 2 | — |
| `renderMessages` | 4099 | 1 | — |
| `renderReviews` | 4270 | 1 | `admin-analytics.js` |
| `renderAll` | 4301 | 8 | — |
| `normalizePhone` | 4318 | 3 | `admin-metrics.js`, `customer-communications.js`, `customer-profile.js`, `customer-reports.js` |
| `openWhatsApp` | 4355 | 2 | `customer-communications.js` |
| `copyText` | 4391 | 2 | `customer-communications.js` |
| `getCustomerProfile` | 4469 | 3 | — |
| `showCustomerProfile` | 4486 | 3 | — |
| `escape` | 4487 | 45 | `admin-foundation.js` |
| `value` | 4488 | 84 | `admin-analytics.js`, `admin-common.js`, `admin-dashboard.js`, `admin-data.js` |
| `safeImage` | 4491 | 2 | — |
| `formatDateTime` | 4500 | 3 | `admin-dashboard.js`, `customer-reports.js`, `customer-tasks.js`, `messages-service.js` |
| `statusText` | 4510 | 2 | — |
| `getOrderTimeline` | 4783 | 1 | `order-timeline.js` |
| `getCustomerTasks` | 4801 | 1 | — |
| `createCustomerTask` | 4814 | 1 | — |
| `updateCustomerTask` | 4827 | 1 | — |
| `completeCustomerTask` | 4843 | 1 | — |
| `deleteCustomerTask` | 4856 | 1 | — |
| `createOrderFollowupTasks` | 4869 | 3 | — |
| `createMessageFollowupTasks` | 4884 | 3 | — |
| `getReportsService` | 4904 | 0 | — |
| `getCustomerReports` | 4914 | 4 | — |
| `getCommunicationsService` | 4956 | 1 | — |
| `getCommunicationHistory` | 4966 | 3 | `customer-communications.js` |
| `getCommunicationStats` | 4975 | 3 | `customer-communications.js` |
| `buildCustomerWhatsAppMessage` | 4987 | 1 | — |
| `bindTabs` | 5003 | 1 | — |
| `toggleControlRow` | 5059 | 2 | — |
| `bindActions` | 5094 | 1 | — |
| `bindRefresh` | 5651 | 1 | — |
| `bindEvents` | 5683 | 2 | `admin-analytics.js`, `admin-dashboard.js`, `admin-reviews.js`, `admin-store.js` |
| `verifyAdminAccess` | 5702 | 1 | — |
| `init` | 5757 | 1 | `admin-analytics.js`, `admin-dashboard.js`, `admin-reviews.js`, `admin-store.js` |
| `configure` | 5859 | 3 | `admin-analytics.js`, `admin-dashboard.js`, `customer-tasks.js`, `customers-service.js` |
| `getData` | 5898 | 0 | `admin-analytics.js`, `admin-dashboard.js`, `admin-store.js` |
| `getConfig` | 5913 | 0 | `admin-dashboard.js`, `order-timeline.js` |
| `getState` | 5920 | 0 | `admin-reviews.js` |

### `js/admin-dashboard.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `mergeConfig` | 76 | 3 | `admin-customers.js` |
| `isPlainObject` | 78 | 3 | `admin-customers.js`, `messages-service.js` |
| `escapeHTML` | 121 | 4 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-reviews.js` |
| `formatNumber` | 138 | 5 | `admin-customers.js`, `customer-reports.js` |
| `formatDate` | 146 | 0 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-reviews.js` |
| `formatDateTime` | 162 | 3 | `admin-customers.js`, `customer-reports.js`, `customer-tasks.js`, `messages-service.js` |
| `notify` | 180 | 3 | `admin-customers.js`, `admin-store.js` |
| `getElement` | 189 | 10 | `admin-common.js` |
| `setText` | 195 | 1 | `admin-customers.js`, `admin-store.js` |
| `setHTML` | 203 | 0 | — |
| `showElement` | 211 | 1 | — |
| `getTableName` | 219 | 3 | — |
| `getField` | 223 | 5 | `admin-customers.js`, `customer-communications.js`, `customer-profile.js`, `customer-reports.js` |
| `validateConfiguration` | 231 | 1 | — |
| `fetchTable` | 251 | 3 | — |
| `loadOrders` | 274 | 1 | `admin-customers.js` |
| `loadProducts` | 281 | 1 | `admin-store.js` |
| `loadMessages` | 288 | 1 | `admin-customers.js` |
| `countPending` | 299 | 2 | — |
| `calculateStatistics` | 313 | 1 | — |
| `renderStat` | 368 | 4 | — |
| `renderStatistics` | 381 | 1 | — |
| `sortByDate` | 416 | 2 | `customer-profile.js`, `customers-service.js` |
| `renderRecentOrders` | 435 | 1 | — |
| `renderRecentMessages` | 495 | 1 | — |
| `setLoading` | 555 | 2 | `admin-analytics.js`, `admin-customers.js` |
| `showError` | 577 | 1 | `admin-analytics.js`, `admin-customers.js`, `admin-page-guard.js` |
| `clearError` | 595 | 1 | `admin-customers.js` |
| `load` | 610 | 3 | `admin-analytics.js`, `admin-customers.js`, `admin-reviews.js`, `admin-store.js` |
| `bindEvents` | 686 | 2 | `admin-analytics.js`, `admin-customers.js`, `admin-reviews.js`, `admin-store.js` |
| `init` | 704 | 1 | `admin-analytics.js`, `admin-customers.js`, `admin-reviews.js`, `admin-store.js` |
| `configure` | 734 | 1 | `admin-analytics.js`, `admin-customers.js`, `customer-tasks.js`, `customers-service.js` |
| `getData` | 758 | 0 | `admin-analytics.js`, `admin-customers.js`, `admin-store.js` |
| `getConfig` | 762 | 0 | `admin-customers.js`, `order-timeline.js` |
| `isLoading` | 766 | 0 | `admin-analytics.js` |
| `isInitialized` | 770 | 0 | — |

### `js/admin-data.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `client` | 45 | 6 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-dashboard.js` |
| `isoStart` | 50 | 1 | — |
| `isoEnd` | 51 | 1 | — |
| `errText` | 52 | 12 | — |
| `fetchPaged` | 54 | 10 | — |
| `source` | 66 | 13 | `admin-analytics.js`, `admin-foundation.js`, `admin-metrics.js`, `customer-profile.js` |
| `loadCore` | 81 | 1 | `page-control-center.js`, `page-insights.js`, `page-system.js` |
| `mergeById` | 107 | 2 | — |
| `loadCustomers` | 134 | 1 | `page-crm.js` |
| `probeCapabilities` | 160 | 1 | `admin-modules.js`, `page-system.js` |
| `serviceStatus` | 180 | 1 | `page-system.js` |
| `clearCache` | 193 | 1 | `page-system.js` |

### `js/admin-foundation.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `M` | 22 | 6 | `page-control-center.js` |
| `esc` | 24 | 31 | `admin-metrics.js`, `page-control-center.js`, `page-crm.js`, `page-insights.js` |
| `fmtNum` | 25 | 10 | `page-control-center.js`, `page-crm.js`, `page-insights.js`, `page-system.js` |
| `fmtMoney` | 26 | 1 | `page-control-center.js`, `page-crm.js`, `page-insights.js` |
| `fmtPct` | 27 | 1 | `page-control-center.js`, `page-crm.js`, `page-insights.js` |
| `fmtDate` | 28 | 1 | `page-crm.js` |
| `navHTML` | 52 | 1 | — |
| `shell` | 61 | 4 | `page-control-center.js`, `page-crm.js`, `page-insights.js`, `page-system.js` |
| `setOpen` | 78 | 3 | — |
| `readRange` | 93 | 2 | — |
| `writeRange` | 97 | 1 | — |
| `rangeBar` | 104 | 2 | `page-control-center.js`, `page-insights.js` |
| `sync` | 111 | 2 | — |
| `sourceBadge` | 127 | 3 | `page-control-center.js`, `page-insights.js`, `page-system.js` |
| `delta` | 131 | 3 | — |
| `kpi` | 137 | 6 | `admin-analytics.js`, `page-control-center.js`, `page-crm.js`, `page-insights.js` |
| `bars` | 148 | 2 | `page-control-center.js`, `page-crm.js`, `page-insights.js`, `admin-analytics.html` |
| `lineChart` | 155 | 1 | `page-control-center.js`, `page-insights.js` |
| `x` | 159 | 5 | `admin-metrics.js`, `order-timeline.js`, `page-crm.js`, `page-insights.js` |
| `y` | 160 | 3 | `admin-customers.js` |
| `state` | 177 | 8 | `admin-analytics.js`, `admin-customers.js`, `admin-data.js`, `admin-reviews.js` |
| `skeleton` | 181 | 2 | `page-control-center.js`, `page-crm.js`, `page-insights.js`, `page-system.js` |
| `toast` | 184 | 4 | — |
| `table` | 194 | 8 | `admin-analytics.js`, `admin-customers.js`, `messages-service.js`, `page-crm.js` |
| `val` | 197 | 6 | — |
| `norm` | 198 | 2 | — |
| `filtered` | 209 | 2 | — |
| `draw` | 219 | 8 | — |
| `fire` | 234 | 2 | — |
| `download` | 243 | 3 | `admin-analytics.js`, `customer-reports.js`, `page-insights.js` |
| `whenReady` | 250 | 2 | `page-control-center.js`, `page-crm.js`, `page-insights.js`, `page-system.js` |
| `run` | 253 | 3 | — |
| `sourceStatusBanner` | 259 | 1 | `page-control-center.js`, `page-crm.js`, `page-insights.js` |

### `js/admin-metrics.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `num` | 43 | 19 | `admin-foundation.js`, `page-crm.js`, `page-insights.js`, `page-system.js` |
| `ts` | 44 | 11 | — |
| `round` | 45 | 17 | `admin-analytics.js`, `admin-data.js`, `admin-foundation.js`, `customer-tasks.js` |
| `pct` | 46 | 8 | `admin-analytics.js` |
| `change` | 47 | 12 | `admin-analytics.js`, `admin-customers.js`, `admin-foundation.js`, `admin-reviews.js` |
| `metric` | 48 | 23 | — |
| `unavailable` | 49 | 10 | `admin-customers.js`, `admin-data.js`, `admin-foundation.js`, `page-control-center.js` |
| `riyadhDate` | 52 | 5 | — |
| `get` | 56 | 9 | `admin-analytics.js`, `admin-dashboard.js`, `admin-data.js`, `admin-foundation.js` |
| `addDays` | 59 | 9 | — |
| `daysBetween` | 60 | 1 | — |
| `resolveRange` | 66 | 1 | `admin-foundation.js`, `page-crm.js`, `page-system.js` |
| `inRange` | 92 | 10 | `admin-analytics.js` |
| `salesSummary` | 95 | 1 | `page-control-center.js`, `page-insights.js` |
| `calc` | 98 | 2 | `admin-reviews.js` |
| `dailySeries` | 120 | 1 | `page-control-center.js`, `page-insights.js` |
| `statusBreakdown` | 131 | 1 | `page-control-center.js` |
| `productPerformance` | 139 | 1 | `page-control-center.js`, `page-insights.js` |
| `ensure` | 142 | 2 | — |
| `catName` | 166 | 1 | — |
| `journey` | 194 | 15 | `admin-modules.js`, `page-control-center.js`, `page-insights.js`, `admin-insights.html` |
| `normalizePhone` | 214 | 3 | `admin-customers.js`, `customer-communications.js`, `customer-profile.js`, `customer-reports.js` |
| `buildCustomers` | 224 | 1 | `customer-reports.js`, `customers-service.js`, `page-crm.js` |
| `get` | 226 | 9 | `admin-analytics.js`, `admin-dashboard.js`, `admin-data.js`, `admin-foundation.js` |
| `touch` | 230 | 2 | — |
| `segmentOf` | 254 | 1 | — |
| `customerSummary` | 263 | 1 | `page-crm.js` |
| `serviceSummary` | 277 | 1 | `page-control-center.js`, `page-insights.js` |
| `reviewsSummary` | 292 | 1 | `page-control-center.js` |
| `dataQuality` | 303 | 1 | `page-control-center.js`, `page-system.js` |
| `priorities` | 331 | 2 | `customer-tasks.js`, `page-control-center.js`, `admin-control-center.html` |
| `add` | 333 | 14 | `admin-analytics.js`, `admin-common.js`, `admin-foundation.js`, `admin-store.js` |
| `assistantSummary` | 365 | 1 | `page-control-center.js` |
| `fmt` | 367 | 6 | — |
| `toCSV` | 383 | 1 | `admin-foundation.js`, `page-insights.js` |
| `esc` | 384 | 2 | `admin-foundation.js`, `page-control-center.js`, `page-crm.js`, `page-insights.js` |

### `js/admin-page-guard.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `hideContent` | 58 | 2 | — |
| `showLoading` | 74 | 1 | — |
| `showError` | 107 | 1 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js` |
| `escapeText` | 177 | 1 | — |

### `js/admin-reviews.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `service` | 41 | 5 | `admin-customers.js`, `customer-profile.js`, `customer-reports.js`, `customer-tasks.js` |
| `element` | 43 | 3 | `admin-common.js`, `admin-customers.js`, `admin-dashboard.js`, `admin-store.js` |
| `escapeHTML` | 46 | 18 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-dashboard.js` |
| `formatDate` | 56 | 1 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-dashboard.js` |
| `statusInfo` | 74 | 1 | — |
| `renderStars` | 96 | 1 | — |
| `getContainer` | 111 | 5 | — |
| `setCount` | 113 | 1 | — |
| `injectStyles` | 121 | 1 | — |
| `renderToolbar` | 399 | 3 | — |
| `renderImages` | 437 | 1 | — |
| `renderReview` | 461 | 1 | — |
| `renderPagination` | 548 | 1 | — |
| `render` | 577 | 2 | `admin-analytics.js`, `admin-customers.js`, `admin-foundation.js`, `page-crm.js` |
| `load` | 607 | 13 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `admin-store.js` |
| `updateStatus` | 682 | 1 | — |
| `saveNote` | 710 | 1 | — |
| `deleteReview` | 738 | 2 | `reviews-service.js` |
| `bindEvents` | 766 | 1 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `admin-store.js` |
| `bindTabRefresh` | 875 | 1 | — |
| `init` | 893 | 3 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `admin-store.js` |

### `js/admin-store.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `$` | 46 | 0 | — |
| `$$` | 49 | 0 | — |
| `getClient` | 58 | 24 | `admin-analytics.js`, `admin-common.js`, `customers-service.js`, `messages-service.js` |
| `getData` | 67 | 0 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js` |
| `escapeHTML` | 77 | 29 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-dashboard.js` |
| `notify` | 91 | 15 | `admin-customers.js`, `admin-dashboard.js` |
| `feedback` | 104 | 28 | `admin-store.html`, `admin.html` |
| `slugify` | 114 | 2 | — |
| `formatPrice` | 124 | 10 | — |
| `getProductName` | 137 | 1 | — |
| `getCategoryName` | 145 | 1 | — |
| `getPrimaryImage` | 153 | 4 | — |
| `ensureReady` | 168 | 3 | — |
| `toDateTimeLocal` | 176 | 2 | — |
| `init` | 286 | 1 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `admin-reviews.js` |
| `loadAll` | 314 | 1 | — |
| `loadCategories` | 354 | 3 | — |
| `loadProducts` | 376 | 5 | `admin-dashboard.js` |
| `loadBanners` | 422 | 3 | — |
| `loadHomeFeature` | 441 | 2 | — |
| `populateCategoryFilters` | 461 | 1 | — |
| `populateProductSelects` | 490 | 3 | — |
| `renderCategories` | 549 | 2 | — |
| `applyProductFilters` | 610 | 2 | — |
| `renderProducts` | 656 | 5 | — |
| `showProductEditor` | 846 | 3 | — |
| `set` | 854 | 18 | `admin-analytics.js`, `admin-dashboard.js`, `admin-data.js`, `admin-foundation.js` |
| `hideProductEditor` | 957 | 2 | — |
| `showCategoryEditor` | 989 | 2 | — |
| `set` | 997 | 18 | `admin-analytics.js`, `admin-dashboard.js`, `admin-data.js`, `admin-foundation.js` |
| `hideCategoryEditor` | 1026 | 2 | — |
| `saveProduct` | 1046 | 1 | — |
| `saveCategory` | 1385 | 1 | — |
| `setProductActive` | 1477 | 1 | — |
| `setCategoryActive` | 1502 | 1 | — |
| `uploadFile` | 1522 | 3 | — |
| `uploadProductImage` | 1585 | 1 | — |
| `setPrimaryImage` | 1667 | 1 | — |
| `saveBanner` | 1710 | 1 | — |
| `deleteBanner` | 1811 | 1 | — |
| `saveHomeFeature` | 1837 | 1 | — |
| `renderBanners` | 1937 | 2 | — |
| `renderHomeFeature` | 1984 | 2 | — |
| `updatePricePreview` | 2017 | 4 | — |
| `getValue` | 2023 | 7 | `admin-customers.js` |
| `getChecked` | 2028 | 1 | — |
| `setText` | 2053 | 36 | `admin-customers.js`, `admin-dashboard.js` |
| `renderSelectedImagePreviews` | 2313 | 1 | — |
| `bindEvents` | 2352 | 1 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `admin-reviews.js` |
| `start` | 2802 | 19 | `admin-analytics.js`, `admin-customers.js`, `admin-data.js`, `admin-foundation.js` |

### `js/customer-communications.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `getField` | 85 | 17 | `admin-customers.js`, `admin-dashboard.js`, `customer-profile.js`, `customer-reports.js` |
| `cleanText` | 117 | 19 | `customer-tasks.js`, `customers-service.js`, `messages-service.js`, `order-timeline.js` |
| `toNumber` | 128 | 2 | `customer-profile.js`, `customer-reports.js`, `customers-service.js`, `order-timeline.js` |
| `normalizePhone` | 151 | 4 | `admin-customers.js`, `admin-metrics.js`, `customer-profile.js`, `customer-reports.js` |
| `validatePhone` | 207 | 5 | — |
| `buildWhatsAppUrl` | 239 | 2 | `admin-customers.js`, `messages-service.js` |
| `buildPhoneUrl` | 273 | 1 | — |
| `buildEmailUrl` | 287 | 2 | — |
| `formatCurrency` | 352 | 0 | `admin-common.js`, `admin-customers.js`, `customer-profile.js`, `customer-reports.js` |
| `formatDate` | 372 | 1 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-dashboard.js` |
| `getOrderCustomerName` | 430 | 5 | — |
| `getOrderNumber` | 443 | 4 | — |
| `getOrderTotal` | 456 | 1 | `customer-reports.js` |
| `buildOrderConfirmationMessage` | 474 | 1 | — |
| `buildOrderFollowupMessage` | 537 | 1 | — |
| `buildOrderStatusMessage` | 586 | 1 | — |
| `buildInquiryReplyMessage` | 640 | 1 | — |
| `buildDeliveryMessage` | 728 | 1 | — |
| `recordCommunication` | 788 | 6 | — |
| `getOrderCommunicationData` | 913 | 0 | — |
| `getMessageCommunicationData` | 944 | 0 | — |
| `openWhatsApp` | 994 | 1 | `admin-customers.js` |
| `openPhone` | 1055 | 1 | — |
| `openEmail` | 1096 | 1 | — |
| `copyText` | 1144 | 1 | `admin-customers.js` |
| `recordCommunicationNote` | 1255 | 1 | — |
| `getCommunicationHistory` | 1272 | 1 | `admin-customers.js` |
| `clearCommunicationHistory` | 1362 | 1 | — |
| `getCommunicationStats` | 1375 | 1 | `admin-customers.js` |
| `getStorageInfo` | 1419 | 1 | — |

### `js/customer-profile.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `getCustomersService` | 35 | 3 | `customer-reports.js` |
| `normalizePhone` | 50 | 6 | `admin-customers.js`, `admin-metrics.js`, `customer-communications.js`, `customer-reports.js` |
| `formatPhone` | 55 | 5 | `customers-service.js` |
| `samePhone` | 60 | 1 | — |
| `toNumber` | 66 | 10 | `customer-communications.js`, `customer-reports.js`, `customers-service.js`, `order-timeline.js` |
| `getTimestamp` | 74 | 4 | `customer-reports.js`, `customers-service.js`, `order-timeline.js` |
| `getField` | 80 | 3 | `admin-customers.js`, `admin-dashboard.js`, `customer-communications.js`, `customer-reports.js` |
| `firstValue` | 91 | 28 | — |
| `sortByDate` | 99 | 2 | `admin-dashboard.js`, `customers-service.js` |
| `normalizeOrder` | 107 | 3 | `customer-reports.js`, `customers-service.js`, `order-timeline.js`, `orders-service.js` |
| `normalizeMessage` | 141 | 3 | `customer-reports.js`, `customers-service.js`, `messages-service.js` |
| `getLatestActivity` | 158 | 1 | — |
| `calculateStats` | 173 | 2 | `reviews-service.js` |
| `collectProductSummary` | 229 | 2 | — |
| `collectCustomerDetails` | 260 | 2 | — |
| `buildProfile` | 291 | 2 | — |
| `getProfileByPhone` | 333 | 3 | `admin-customers.js` |
| `refreshProfile` | 371 | 1 | — |
| `getQuickSummary` | 375 | 1 | — |
| `getCustomerSegment` | 394 | 2 | `admin-customers.js` |
| `formatCurrency` | 403 | 1 | `admin-common.js`, `admin-customers.js`, `customer-communications.js`, `customer-reports.js` |
| `formatDate` | 411 | 1 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-dashboard.js` |

### `js/customer-reports.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `getField` | 122 | 45 | `admin-customers.js`, `admin-dashboard.js`, `customer-communications.js`, `customer-profile.js` |
| `hasValue` | 148 | 10 | — |
| `toNumber` | 159 | 15 | `customer-communications.js`, `customer-profile.js`, `customers-service.js`, `order-timeline.js` |
| `normalizeDigits` | 190 | 2 | `messages-service.js` |
| `normalizePhone` | 218 | 2 | `admin-customers.js`, `admin-metrics.js`, `customer-communications.js`, `customer-profile.js` |
| `getDate` | 250 | 8 | — |
| `getTimestamp` | 265 | 7 | `customer-profile.js`, `customers-service.js`, `order-timeline.js` |
| `getOrderStatus` | 276 | 7 | — |
| `getOrderTotal` | 289 | 4 | `customer-communications.js` |
| `getOrderItems` | 305 | 2 | — |
| `getCustomerName` | 321 | 7 | — |
| `getCustomerPhone` | 337 | 7 | — |
| `getCustomerEmail` | 352 | 4 | — |
| `formatNumber` | 370 | 1 | `admin-customers.js`, `admin-dashboard.js` |
| `formatCurrency` | 384 | 3 | `admin-common.js`, `admin-customers.js`, `customer-communications.js`, `customer-profile.js` |
| `formatDate` | 400 | 2 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-dashboard.js` |
| `formatDateTime` | 421 | 1 | `admin-customers.js`, `admin-dashboard.js`, `customer-tasks.js`, `messages-service.js` |
| `getOrdersService` | 438 | 1 | `customers-service.js` |
| `getMessagesService` | 456 | 1 | — |
| `getCustomersService` | 474 | 2 | `customer-profile.js` |
| `validateLimit` | 487 | 1 | — |
| `getCustomerOrdersCount` | 505 | 7 | — |
| `getCustomerSpent` | 544 | 7 | — |
| `getCustomerLastActivity` | 592 | 6 | — |
| `getCustomerFirstActivity` | 609 | 1 | — |
| `getCustomerOrderArray` | 622 | 0 | — |
| `getCustomerMessageArray` | 636 | 0 | — |
| `buildOrdersReport` | 663 | 2 | — |
| `buildCustomersReport` | 851 | 2 | — |
| `buildMessagesReport` | 984 | 2 | — |
| `getTopCustomers` | 1144 | 2 | — |
| `getMostActiveCustomers` | 1196 | 2 | — |
| `getTopProducts` | 1271 | 2 | — |
| `buildCustomersFromOrdersAndMessages` | 1486 | 2 | — |
| `getOrCreateCustomer` | 1545 | 2 | `customers-service.js` |
| `updateActivity` | 1594 | 2 | — |
| `filterByDateRange` | 1699 | 3 | — |
| `fetchReportData` | 1825 | 2 | — |
| `safeErrorMessage` | 1941 | 3 | `admin-customers.js` |
| `generateReport` | 1979 | 2 | — |
| `escapeCSV` | 2144 | 3 | — |
| `convertToCSV` | 2179 | 4 | — |
| `addCSVBom` | 2265 | 2 | — |
| `downloadCSV` | 2276 | 4 | — |
| `exportCustomersCSV` | 2357 | 1 | — |
| `exportOrdersCSV` | 2425 | 1 | — |
| `exportMessagesCSV` | 2529 | 1 | — |
| `getCoverageWarning` | 2616 | 1 | — |
| `getReportSummary` | 2627 | 1 | — |

### `js/customer-tasks.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `nowISO` | 86 | 6 | — |
| `makeId` | 90 | 2 | — |
| `cleanText` | 104 | 14 | `customer-communications.js`, `customers-service.js`, `messages-service.js`, `order-timeline.js` |
| `normalizeDate` | 114 | 8 | `order-timeline.js` |
| `normalizePhone` | 128 | 9 | `admin-customers.js`, `admin-metrics.js`, `customer-communications.js`, `customer-profile.js` |
| `normalizeStatus` | 160 | 1 | `order-timeline.js` |
| `normalizePriority` | 166 | 1 | — |
| `normalizeType` | 172 | 1 | — |
| `isValidId` | 178 | 3 | — |
| `cloneTask` | 183 | 9 | — |
| `toArray` | 187 | 2 | — |
| `normalizeTask` | 203 | 8 | — |
| `validateTask` | 330 | 4 | — |
| `configure` | 411 | 2 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `customers-service.js` |
| `getConfiguration` | 447 | 3 | — |
| `validateAdapter` | 458 | 2 | — |
| `ensureLoaded` | 471 | 7 | — |
| `unwrapAdapterResult` | 505 | 3 | — |
| `createTask` | 530 | 2 | `admin-customers.js` |
| `getTasks` | 605 | 11 | `admin-customers.js` |
| `getTaskById` | 798 | 3 | — |
| `getTasksByCustomer` | 810 | 3 | — |
| `updateTask` | 844 | 4 | `admin-customers.js` |
| `setTaskStatus` | 938 | 6 | — |
| `startTask` | 955 | 2 | — |
| `completeTask` | 962 | 2 | `admin-customers.js` |
| `cancelTask` | 969 | 2 | — |
| `reopenTask` | 976 | 2 | — |
| `deleteTask` | 987 | 3 | `admin-customers.js` |
| `isOverdue` | 1037 | 6 | — |
| `getOverdueTasks` | 1063 | 2 | — |
| `getUpcomingTasks` | 1071 | 3 | — |
| `getTasksDueToday` | 1103 | 3 | — |
| `getTaskStats` | 1137 | 2 | — |
| `getTasksGroupedByStatus` | 1223 | 2 | — |
| `getTasksGroupedByPriority` | 1240 | 2 | — |
| `getCustomerTaskSummary` | 1261 | 2 | — |
| `getTasksByOrder` | 1294 | 2 | — |
| `getTasksByMessage` | 1302 | 2 | — |
| `addTaskNote` | 1310 | 2 | — |
| `clearCompletedTasks` | 1343 | 2 | — |
| `getStatusLabel` | 1376 | 2 | `order-timeline.js` |
| `getPriorityLabel` | 1380 | 2 | — |
| `getTypeLabel` | 1384 | 2 | — |
| `formatDate` | 1388 | 2 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-dashboard.js` |
| `formatDateTime` | 1408 | 2 | `admin-customers.js`, `admin-dashboard.js`, `customer-reports.js`, `messages-service.js` |
| `getTaskState` | 1428 | 3 | — |
| `getTaskStateLabel` | 1452 | 2 | — |
| `refresh` | 1471 | 2 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `admin-reviews.js` |
| `resetMemory` | 1483 | 2 | — |

### `js/customers-service.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `getClient` | 107 | 3 | `admin-analytics.js`, `admin-common.js`, `admin-store.js`, `messages-service.js` |
| `getOrdersService` | 139 | 2 | `customer-reports.js` |
| `configure` | 165 | 3 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `customer-tasks.js` |
| `normalizePhone` | 217 | 8 | `admin-customers.js`, `admin-metrics.js`, `customer-communications.js`, `customer-profile.js` |
| `formatPhone` | 262 | 2 | `customer-profile.js` |
| `cleanText` | 305 | 22 | `customer-communications.js`, `customer-tasks.js`, `messages-service.js`, `order-timeline.js` |
| `toNumber` | 322 | 10 | `customer-communications.js`, `customer-profile.js`, `customer-reports.js`, `order-timeline.js` |
| `getTimestamp` | 334 | 14 | `customer-profile.js`, `customer-reports.js`, `order-timeline.js` |
| `sortByDate` | 351 | 2 | `admin-dashboard.js`, `customer-profile.js` |
| `getLimit` | 368 | 6 | `orders-service.js`, `reviews-service.js` |
| `normalizeOrderItem` | 409 | 2 | — |
| `normalizeOrder` | 478 | 2 | `customer-profile.js`, `customer-reports.js`, `order-timeline.js`, `orders-service.js` |
| `normalizeMessage` | 615 | 2 | `customer-profile.js`, `customer-reports.js`, `messages-service.js` |
| `fetchOrders` | 711 | 4 | `admin-customers.js`, `customer-reports.js`, `orders-service.js` |
| `fetchMessages` | 780 | 2 | `admin-customers.js`, `customer-reports.js`, `messages-service.js` |
| `buildCustomers` | 905 | 2 | `admin-metrics.js`, `customer-reports.js`, `page-crm.js` |
| `getOrCreateCustomer` | 913 | 2 | `customer-reports.js` |
| `getCustomers` | 1321 | 2 | — |
| `searchCustomers` | 1378 | 1 | — |
| `getCustomerByPhone` | 1479 | 2 | — |
| `fetchCustomerByPhone` | 1513 | 1 | `customer-profile.js` |
| `getCustomerStats` | 1567 | 1 | — |
| `getCustomerSummary` | 1646 | 1 | — |

### `js/messages-service.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `isPlainObject` | 206 | 1 | `admin-customers.js`, `admin-dashboard.js` |
| `cleanText` | 220 | 20 | `customer-communications.js`, `customer-tasks.js`, `customers-service.js`, `order-timeline.js` |
| `normalizeDigits` | 232 | 2 | `customer-reports.js` |
| `normalizeSearchText` | 258 | 2 | `orders-service.js`, `reviews-service.js` |
| `getCurrentTime` | 280 | 2 | — |
| `getClient` | 290 | 12 | `admin-analytics.js`, `admin-common.js`, `admin-store.js`, `customers-service.js` |
| `configure` | 335 | 1 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `customer-tasks.js` |
| `handleError` | 375 | 7 | `orders-service.js`, `reviews-service.js` |
| `validateMessageId` | 406 | 5 | — |
| `validateStatus` | 432 | 2 | `orders-service.js` |
| `validateType` | 458 | 1 | — |
| `normalizeLimit` | 484 | 2 | — |
| `normalizeOffset` | 505 | 1 | — |
| `validateDate` | 530 | 2 | — |
| `parseAttachmentPaths` | 567 | 4 | — |
| `validateAttachmentPath` | 642 | 3 | — |
| `createAttachmentUrl` | 668 | 3 | — |
| `createAttachmentUrls` | 794 | 2 | — |
| `prepareAttachments` | 993 | 2 | — |
| `normalizeMessage` | 1057 | 4 | `customer-profile.js`, `customer-reports.js`, `customers-service.js` |
| `prepareMessage` | 1193 | 6 | — |
| `prepareMessages` | 1236 | 2 | — |
| `buildMessagesQuery` | 1261 | 2 | — |
| `fetchMessages` | 1451 | 2 | `admin-customers.js`, `customer-reports.js`, `customers-service.js` |
| `fetchMessagesPage` | 1554 | 1 | — |
| `getMessageById` | 1693 | 1 | `admin-customers.js` |
| `getMessageByInquiryNumber` | 1757 | 1 | — |
| `searchMessages` | 1842 | 1 | — |
| `filterMessages` | 1910 | 1 | — |
| `updateMessageStatus` | 2017 | 1 | `admin-customers.js` |
| `updateAdminNote` | 2098 | 1 | `admin-customers.js`, `admin-reviews.js`, `orders-service.js`, `reviews-service.js` |
| `saveCustomerReply` | 2221 | 1 | `admin-customers.js` |
| `getMessageStats` | 2331 | 1 | — |
| `formatDuration` | 2595 | 2 | `order-timeline.js` |
| `formatDate` | 2660 | 3 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-dashboard.js` |
| `formatDateTime` | 2702 | 1 | `admin-customers.js`, `admin-dashboard.js`, `customer-reports.js`, `customer-tasks.js` |
| `normalizeSaudiPhone` | 2731 | 2 | — |
| `buildWhatsAppUrl` | 2805 | 1 | `admin-customers.js`, `customer-communications.js` |
| `buildWhatsAppReply` | 2855 | 1 | `admin-customers.js` |
| `clearAttachmentUrlCache` | 2911 | 2 | — |
| `refreshAttachmentUrl` | 2931 | 1 | — |
| `getServiceInfo` | 2954 | 1 | — |

### `js/order-timeline.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `isObject` | 131 | 3 | — |
| `cleanText` | 142 | 7 | `customer-communications.js`, `customer-tasks.js`, `customers-service.js`, `messages-service.js` |
| `toNumber` | 157 | 0 | `customer-communications.js`, `customer-profile.js`, `customer-reports.js`, `customers-service.js` |
| `getTimestamp` | 178 | 8 | `customer-profile.js`, `customer-reports.js`, `customers-service.js` |
| `getField` | 195 | 11 | `admin-customers.js`, `admin-dashboard.js`, `customer-communications.js`, `customer-profile.js` |
| `getNow` | 220 | 7 | — |
| `normalizeDate` | 231 | 7 | `customer-tasks.js` |
| `formatDate` | 251 | 4 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-dashboard.js` |
| `getDuration` | 294 | 4 | — |
| `formatDuration` | 364 | 2 | `messages-service.js` |
| `getElapsedDays` | 401 | 2 | — |
| `normalizeStatus` | 417 | 15 | `customer-tasks.js` |
| `isValidStatus` | 427 | 4 | — |
| `getStatusLabel` | 436 | 8 | `customer-tasks.js` |
| `getStatusDescription` | 447 | 7 | — |
| `getStatusIcon` | 458 | 6 | — |
| `isTerminalStatus` | 469 | 5 | — |
| `getStatusIndex` | 478 | 6 | — |
| `getStatusColor` | 487 | 6 | — |
| `getProgress` | 517 | 3 | — |
| `getSteps` | 606 | 5 | — |
| `normalizeOrder` | 635 | 13 | `customer-profile.js`, `customer-reports.js`, `customers-service.js`, `orders-service.js` |
| `createTimelineEvent` | 711 | 2 | — |
| `buildTimeline` | 760 | 2 | `admin-customers.js` |
| `normalizeCustomEvent` | 941 | 2 | — |
| `getCurrentStep` | 1024 | 2 | — |
| `getNextStep` | 1066 | 2 | — |
| `getPreviousStep` | 1112 | 2 | — |
| `getOrderDuration` | 1144 | 2 | — |
| `getStatusDuration` | 1171 | 2 | — |
| `getDeliveryInfo` | 1202 | 2 | — |
| `getTimelineSummary` | 1342 | 2 | — |
| `canTransition` | 1429 | 2 | — |
| `prepareStatusTransition` | 1551 | 1 | — |
| `getStatusPresentation` | 1650 | 1 | — |
| `getOrderTimeline` | 1682 | 1 | `admin-customers.js` |
| `compareOrderTimelines` | 1727 | 1 | — |

### `js/orders-service.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `getClient` | 56 | 10 | `admin-analytics.js`, `admin-common.js`, `admin-store.js`, `customers-service.js` |
| `configure` | 69 | 1 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `customer-tasks.js` |
| `handleError` | 79 | 7 | `messages-service.js`, `reviews-service.js` |
| `toNumber` | 85 | 7 | `customer-communications.js`, `customer-profile.js`, `customer-reports.js`, `customers-service.js` |
| `normalizeArabicDigits` | 93 | 2 | `reviews-service.js` |
| `normalizePhone` | 102 | 1 | `admin-customers.js`, `admin-metrics.js`, `customer-communications.js`, `customer-profile.js` |
| `validateOrderId` | 111 | 5 | — |
| `validateOrderNumber` | 118 | 2 | — |
| `validateStatus` | 124 | 2 | `messages-service.js` |
| `normalizeItem` | 131 | 4 | — |
| `normalizeOrder` | 151 | 6 | `customer-profile.js`, `customer-reports.js`, `customers-service.js`, `order-timeline.js` |
| `uniqueIds` | 170 | 1 | — |
| `fetchOrderItems` | 176 | 4 | — |
| `attachItemsToOrders` | 191 | 3 | — |
| `getLimit` | 205 | 2 | `customers-service.js`, `reviews-service.js` |
| `applyOrderFilters` | 214 | 2 | — |
| `fetchOrders` | 236 | 3 | `admin-customers.js`, `customer-reports.js`, `customers-service.js` |
| `fetchOrdersPage` | 251 | 1 | — |
| `getCustomerOrders` | 288 | 1 | — |
| `getOrderById` | 297 | 1 | — |
| `getOrderByNumber` | 305 | 1 | — |
| `normalizeSearchText` | 319 | 3 | `messages-service.js`, `reviews-service.js` |
| `searchOrders` | 328 | 1 | — |
| `updateOrderStatus` | 346 | 1 | `admin-customers.js` |
| `updateAdminNote` | 363 | 1 | `admin-customers.js`, `admin-reviews.js`, `messages-service.js`, `reviews-service.js` |
| `validateDeliveryDate` | 379 | 1 | — |
| `updateExpectedDeliveryDate` | 394 | 1 | — |
| `getOrderStats` | 408 | 1 | — |
| `formatCurrency` | 441 | 1 | `admin-common.js`, `admin-customers.js`, `customer-communications.js`, `customer-profile.js` |
| `formatDate` | 449 | 1 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-dashboard.js` |

### `js/page-control-center.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `UI` | 7 | 4 | `admin-foundation.js` |
| `$` | 8 | 0 | — |
| `load` | 11 | 2 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `admin-reviews.js` |
| `ok` | 19 | 12 | `admin-analytics.js`, `admin-data.js`, `admin-foundation.js`, `admin-modules.js` |
| `na` | 30 | 8 | `page-insights.js` |

### `js/page-crm.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `$` | 11 | 0 | — |
| `STATUS` | 12 | 1 | `admin-modules.js`, `customer-tasks.js`, `page-control-center.js`, `page-system.js` |
| `profileHTML` | 15 | 1 | — |
| `openProfile` | 48 | 1 | — |
| `closeProfile` | 55 | 3 | — |
| `load` | 63 | 1 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `admin-reviews.js` |
| `drawTable` | 84 | 2 | — |

### `js/page-insights.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `$` | 9 | 0 | — |
| `load` | 13 | 2 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `admin-reviews.js` |
| `ok` | 20 | 5 | `admin-analytics.js`, `admin-data.js`, `admin-foundation.js`, `admin-modules.js` |
| `na` | 21 | 10 | `page-control-center.js` |

### `js/page-system.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `$` | 7 | 0 | — |
| `toneOf` | 15 | 2 | — |
| `labelOf` | 16 | 2 | — |
| `status` | 18 | 10 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-dashboard.js` |
| `proposed` | 27 | 6 | `admin-data.js`, `admin-system.html` |
| `modules` | 37 | 4 | `admin-modules.js`, `page-control-center.js`, `admin-control-center.html`, `admin-crm.html` |
| `activated` | 39 | 2 | — |
| `quality` | 48 | 6 | `admin-metrics.js`, `admin-modules.js`, `page-control-center.js`, `page-insights.js` |
| `staticSections` | 61 | 3 | — |
| `has` | 63 | 2 | `admin-analytics.js`, `admin-dashboard.js`, `admin-data.js`, `admin-metrics.js` |

### `js/reviews-service.js`

| الدالة | السطر | مراجع داخل الملف | مستخدمة في |
|---|---|---|---|
| `getClient` | 69 | 10 | `admin-analytics.js`, `admin-common.js`, `admin-store.js`, `customers-service.js` |
| `configure` | 89 | 1 | `admin-analytics.js`, `admin-customers.js`, `admin-dashboard.js`, `customer-tasks.js` |
| `handleError` | 101 | 8 | `messages-service.js`, `orders-service.js` |
| `isValidUuid` | 120 | 4 | — |
| `validateUuid` | 128 | 8 | — |
| `toNumber` | 136 | 0 | `customer-communications.js`, `customer-profile.js`, `customer-reports.js`, `customers-service.js` |
| `normalizeText` | 148 | 6 | — |
| `normalizeArabicDigits` | 155 | 1 | `orders-service.js` |
| `normalizeSearchText` | 167 | 3 | `messages-service.js`, `orders-service.js` |
| `validateRating` | 176 | 4 | — |
| `getLimit` | 186 | 1 | `customers-service.js`, `orders-service.js` |
| `getPageSize` | 207 | 2 | — |
| `normalizeReview` | 220 | 3 | — |
| `normalizeImage` | 252 | 3 | — |
| `getCachedSignedUrl` | 271 | 1 | — |
| `saveSignedUrl` | 284 | 1 | — |
| `createSignedUrl` | 291 | 3 | `admin-customers.js`, `messages-service.js` |
| `createSignedUrls` | 329 | 2 | `messages-service.js` |
| `clearSignedUrlCache` | 361 | 2 | — |
| `fetchReviewImages` | 370 | 4 | — |
| `attachImagesToReviews` | 411 | 2 | — |
| `fetchProductReviews` | 439 | 1 | — |
| `getReviewIdsWithImages` | 562 | 2 | — |
| `fetchProductReviewsPage` | 610 | 1 | — |
| `getProductReviewStats` | 698 | 1 | — |
| `calculateStats` | 775 | 1 | `customer-profile.js` |
| `searchReviews` | 814 | 2 | — |
| `filterReviews` | 835 | 1 | — |
| `formatDate` | 870 | 1 | `admin-analytics.js`, `admin-common.js`, `admin-customers.js`, `admin-dashboard.js` |
| `formatRating` | 891 | 1 | — |
| `getRatingLabel` | 899 | 1 | — |
| `invokeAdminAction` | 920 | 5 | — |
| `fetchAdminReviews` | 952 | 1 | `admin-reviews.js` |
| `getAdminReview` | 976 | 1 | — |
| `updateReviewStatus` | 984 | 1 | `admin-reviews.js` |
| `updateAdminNote` | 1004 | 1 | `admin-customers.js`, `admin-reviews.js`, `messages-service.js`, `orders-service.js` |
| `deleteReview` | 1027 | 1 | `admin-reviews.js` |
| `destroy` | 1045 | 1 | — |
