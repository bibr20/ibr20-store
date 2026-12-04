/* =========================================================
   IBR20 — SITE NAVIGATION
   File: assets/js/ibr-navigation.js
      Version: 1.1.0 (Phase 0 + Fix A2: collapsible mobile groups,
   iOS-safe scroll lock, outside-tap close, current section expanded)

   The single navigation controller for every page that uses the shared
   header (.site-header / #ibrMainNav / [data-nav-toggle] / [data-nav-backdrop]).
   Moved out of store.js setup() so pages that do not load store.js
   (review.html) use the same behaviour. Standalone: no dependencies.

   Behaviour
   - Mobile (<= 800px): right-side drawer, background scroll locked,
     closes on toggle, backdrop, Escape, link selection, or switching to
     desktop width. Focus moves into the drawer, is kept inside it while
     open, and returns to the toggle on close.
   - Desktop: dropdowns open on click/focus (not hover only), close on
     Escape or outside click.
   - Marks the current page link (active + aria-current="page").
   - Header wishlist counter from "ibr20_wishlist_v2" (read only).
   ========================================================= */

(function () {
    "use strict";

    if (window.IBRNavigation) return;

    const MOBILE_QUERY = "(max-width: 800px)";
    const WISHLIST_KEY = "ibr20_wishlist_v2";

    const state = {
        nav: null,
        toggle: null,
        backdrop: null,
        mobile: null,
                initialized: false,
        lockedScrollY: 0,
       locked: false,
       lastScrollY: 0
    };

        /* [Fix A2] قفل تمرير الخلفية: overflow على <html> أيضاً (لا يكفي body وحده
       في Safari/iOS)، ومنع سحب الخلفية باللمس خارج الدرج. لا نستخدم
       position:fixed على body لأن الرأس sticky وسيختفي عند الفتح. */
    function blockBackgroundTouch(event) {
        if (!isOpen()) return;
        if (state.nav && state.nav.contains(event.target)) return;
        event.preventDefault();
    }

    function lockScroll() {
        if (state.locked || !isMobile()) return;
        state.lockedScrollY = window.scrollY || window.pageYOffset || 0;
        document.documentElement.style.overflow = "hidden";
        document.addEventListener("touchmove", blockBackgroundTouch, { passive: false });
        state.locked = true;
    }

    function unlockScroll() {
        if (!state.locked) return;
        document.documentElement.style.overflow = "";
        document.removeEventListener("touchmove", blockBackgroundTouch, { passive: false });
        state.locked = false;
    }

    function isMobile() {
        return Boolean(state.mobile && state.mobile.matches);
    }

    function isOpen() {
        return Boolean(state.nav && state.nav.classList.contains("open"));
    }

function handleHeaderScroll() {
    if (!isMobile()) return;

    const currentY = window.scrollY;
    const difference = currentY - state.lastScrollY;

    if (isOpen() || currentY <= 20) {
        document.body.classList.remove("ibr-header-hidden");
    } else if (difference > 5) {
        document.body.classList.add("ibr-header-hidden");
    } else if (difference < -5) {
        document.body.classList.remove("ibr-header-hidden");
    }

    state.lastScrollY = currentY;
}
   
function handleHeaderScroll() {
    if (!isMobile()) return;

    const currentY = window.scrollY;
    const difference = currentY - state.lastScrollY;

    if (isOpen()) {
        document.body.classList.remove("ibr-header-hidden");
    } else if (currentY <= 20 || difference < -5) {
        document.body.classList.remove("ibr-header-hidden");
    } else if (difference > 5) {
        document.body.classList.add("ibr-header-hidden");
    }

    state.lastScrollY = currentY;
}
   
    function focusableIn(container) {
        if (!container) return [];

        return Array.from(
            container.querySelectorAll(
                'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
        ).filter((element) => element.getClientRects().length > 0);
    }

    function closeGroups(except) {
        document.querySelectorAll(".site-header .nav-group.is-open").forEach((group) => {
            if (group === except) return;

            group.classList.remove("is-open");
            group.querySelector(".nav-group-toggle")?.setAttribute("aria-expanded", "false");
        });
    }

    function open() {
        if (!state.nav || isOpen()) return;

        state.nav.classList.add("open");
       document.body.classList.remove("ibr-header-hidden");
       document.body.classList.add("ibr-nav-open");
        state.toggle?.setAttribute("aria-expanded", "true");
        state.toggle?.setAttribute("aria-label", "إغلاق القائمة");
                state.backdrop?.classList.add("is-visible");
        lockScroll();

        // افتح القسم الذي يحتوي الصفحة الحالية ليظهر رابطها مباشرة
        if (isMobile()) {
            const current = state.nav.querySelector(".nav-group.has-active");
            if (current) setGroup(current, true);
        }

        // move focus into the drawer once it is visible (visibility is
        // transitioned, so the first frame may still be hidden)
        const focusFirst = () => {
            if (!isOpen() || state.nav.contains(document.activeElement)) return;
            const first = focusableIn(state.nav)[0];
            first?.focus({ preventScroll: true });
        };

        window.requestAnimationFrame(focusFirst);
        window.setTimeout(focusFirst, 60);
        window.setTimeout(focusFirst, 300);
    }

    function close(options = {}) {
        if (!state.nav) return;

        const wasOpen = isOpen();

        state.nav.classList.remove("open");
        document.body.classList.remove("ibr-nav-open");
        state.toggle?.setAttribute("aria-expanded", "false");
        state.toggle?.setAttribute("aria-label", "فتح القائمة");
                state.backdrop?.classList.remove("is-visible");
        closeGroups();
        unlockScroll();


        if (wasOpen && options.returnFocus !== false && isMobile()) {
            state.toggle?.focus({ preventScroll: true });
        }
    }

    function trapFocus(event) {
        if (event.key !== "Tab" || !isOpen() || !isMobile()) return;

        const items = [state.toggle, ...focusableIn(state.nav)].filter(Boolean);
        if (!items.length) return;

        const first = items[0];
        const last = items[items.length - 1];

        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        } else if (!items.includes(document.activeElement)) {
            event.preventDefault();
            first.focus();
        }
    }

    function markCurrentPage() {
        const currentPage = (
            window.location.pathname.split("/").pop() || "index.html"
        ).toLowerCase();

        state.nav?.querySelectorAll("a[href]").forEach((link) => {
            const linkPage = (link.getAttribute("href") || "")
                .split("?")[0]
                .split("#")[0]
                .split("/")
                .pop()
                .toLowerCase();

            const active = linkPage === currentPage;

            link.classList.toggle("active", active);

            if (active) {
                link.setAttribute("aria-current", "page");
                link.closest(".nav-group")?.classList.add("has-active");
            } else {
                link.removeAttribute("aria-current");
            }
        });

        document.querySelectorAll(".site-header .header-action[href]").forEach((link) => {
            const linkPage = (link.getAttribute("href") || "").split("?")[0].toLowerCase();

            if (linkPage === currentPage) {
                link.setAttribute("aria-current", "page");
            }
        });
    }

    function readWishlistCount() {
        try {
            const data = JSON.parse(localStorage.getItem(WISHLIST_KEY) || "null");
            if (!data || !Array.isArray(data.lists)) return 0;

            const ids = new Set();

            data.lists.forEach((list) => {
                (Array.isArray(list.items) ? list.items : []).forEach((item) => {
                    if (item && item.id) ids.add(String(item.id));
                });
            });

            return ids.size;
        } catch (error) {
            return 0;
        }
    }

    function updateWishlistCount() {
        const total = readWishlistCount();

        document.querySelectorAll(".site-header .wishlist-count").forEach((element) => {
            element.textContent = String(total);
            element.hidden = total === 0;
        });
    }

        function setGroup(group, willOpen) {
        const toggle = group.querySelector(".nav-group-toggle");
        if (willOpen) closeGroups(group);
        group.classList.toggle("is-open", willOpen);
        toggle?.setAttribute("aria-expanded", String(willOpen));
    }

    function bindGroups() {
        document.querySelectorAll(".site-header .nav-group").forEach((group, index) => {
            const toggle = group.querySelector(".nav-group-toggle");
            if (!toggle) return;

            const submenu = group.querySelector(".nav-submenu");
            if (submenu) {
                if (!submenu.id) submenu.id = `ibrNavGroup${index + 1}`;
                toggle.setAttribute("aria-controls", submenu.id);
            }

            toggle.addEventListener("click", (event) => {
                event.stopPropagation();
                setGroup(group, !group.classList.contains("is-open"));
            });
        });
    }

    function init() {
        if (state.initialized) return;

        state.nav = document.getElementById("ibrMainNav");
        state.toggle = document.querySelector("[data-nav-toggle]");
        state.backdrop = document.querySelector("[data-nav-backdrop]");
        state.mobile = window.matchMedia ? window.matchMedia(MOBILE_QUERY) : null;
      state.lastScrollY = window.scrollY || 0;

        window.addEventListener("scroll", handleHeaderScroll, {
        passive: true
       });
       window.addEventListener("scroll", handleHeaderScroll, {
       passive: true
      });
     
        if (!state.nav) return;

        state.initialized = true;

        state.toggle?.addEventListener("click", () => {
            if (isOpen()) {
                close();
            } else {
                open();
            }
        });

        state.backdrop?.addEventListener("click", () => close());

        state.nav.querySelectorAll("a[href]").forEach((link) => {
            link.addEventListener("click", () => close({ returnFocus: false }));
        });

        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                if (isOpen()) {
                    close();
                } else {
                    closeGroups();
                }
                return;
            }

            trapFocus(event);
        });

        // outside click closes desktop dropdowns
                document.addEventListener("click", (event) => {
            const target = event.target;
            if (!(target instanceof Element)) return;

            // [Fix A2] على الجوال: أي نقرة خارج الدرج وزر القائمة تغلق الدرج
            if (isOpen() && isMobile() &&
                !state.nav.contains(target) &&
                !(state.toggle && state.toggle.contains(target))) {
                close({ returnFocus: false });
                return;
            }

                        // إغلاق القوائم المنسدلة بالنقر خارجها (سطح المكتب فقط؛ على الجوال
            // تُغلق مع الدرج نفسه)
            if (!isMobile() && !target.closest(".site-header .nav-group")) {
                closeGroups();
            }
        });

        // leaving mobile width must never leave the page locked
        const onBreakpoint = () => {
            if (!isMobile()) close({ returnFocus: false });
        };

        if (state.mobile?.addEventListener) {
            state.mobile.addEventListener("change", onBreakpoint);
        } else if (state.mobile?.addListener) {
            state.mobile.addListener(onBreakpoint);
        }

        bindGroups();
        markCurrentPage();
        updateWishlistCount();

        window.addEventListener("ibr:wishlist-updated", updateWishlistCount);
        window.addEventListener("storage", (event) => {
            if (event.key === WISHLIST_KEY) updateWishlistCount();
        });
    }

    window.IBRNavigation = Object.freeze({
                version: "1.1.0",
        open,
        close,
        isOpen,
        refreshCounts: updateWishlistCount
    });

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init, { once: true });
    } else {
        init();
    }
})();
