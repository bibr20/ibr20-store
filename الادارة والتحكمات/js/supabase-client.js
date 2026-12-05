
/* =====================================================
   IBR20 Admin - Supabase Client
   تهيئة اتصال Supabase المستقل للوحة الإدارة
===================================================== */

(function () {
    "use strict";

    const SUPABASE_URL =
        "https://edttlagqjrcqccxnbcej.supabase.co";

    const SUPABASE_KEY =
        "sb_publishable_ZFylCAWI8yKbPG-sbOJg8g_Sviml6bh";

    if (!window.supabase) {
        console.error(
            "IBR Admin: Supabase library is not loaded."
        );
        return;
    }

    if (window.supabaseClient) {
        return;
    }

    window.supabaseClient = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY
    );

    console.info(
        "IBR Admin: Supabase client initialized."
    );
})();
