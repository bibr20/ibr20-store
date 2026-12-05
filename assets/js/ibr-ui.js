/* =========================================================
   IBR20 — SHARED UI HELPERS
   File: assets/js/ibr-ui.js   (Phase B)
   Standalone, no dependencies. Exposes window.IBRUI.

   - notify(message, {type, action, duration}) : accessible toast that
     replaces window.alert() for store feedback (aria-live).
   - stateHTML({type, title, text, actions}) : one markup for loading,
     empty, error and success states.
   - fieldError(input, message) / clearFieldError(input)
   - setBusy(button, busy, busyText)
   - footer: collapsible groups on phones, current year, hides the privacy
     link on pages that do not load the analytics consent module.
   ========================================================= */

(function () {
    "use strict";

    if (window.IBRUI) return;

    let region = null;

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, (c) => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        })[c]);
    }

    function ensureRegion() {
        if (region && document.body.contains(region)) return region;

        region = document.createElement("div");
        region.className = "ibr-toast-region";
        region.setAttribute("role", "status");
        region.setAttribute("aria-live", "polite");
        region.setAttribute("aria-atomic", "false");
        document.body.appendChild(region);

        return region;
    }

    /**
     * @param {string} message
     * @param {{type?: "info"|"success"|"error", duration?: number,
     *          action?: {label: string, href?: string, onClick?: Function}}} options
     */
    function notify(message, options = {}) {
        if (!document.body) {
            window.addEventListener("DOMContentLoaded", () => notify(message, options), { once: true });
            return null;
        }

        const host = ensureRegion();
        const toast = document.createElement("div");
        const type = ["success", "error"].includes(options.type) ? options.type : "info";

        toast.className = "ibr-toast ibr-toast--" + type;
        if (type === "error") toast.setAttribute("role", "alert");

        const text = document.createElement("p");
        text.textContent = String(message ?? "");
        toast.appendChild(text);

        if (options.action && options.action.label) {
            const action = document.createElement(options.action.href ? "a" : "button");
            action.className = "ibr-toast__action";
            action.textContent = options.action.label;

            if (options.action.href) {
                action.href = options.action.href;
            } else {
                action.type = "button";
                action.addEventListener("click", () => {
                    options.action.onClick?.();
                    dismiss();
                });
            }

            toast.appendChild(action);
        }

        const close = document.createElement("button");
        close.type = "button";
        close.className = "ibr-toast__close";
        close.setAttribute("aria-label", "إغلاق الرسالة");
        close.textContent = "×";
        close.addEventListener("click", () => dismiss());
        toast.appendChild(close);

        // keep the region short
        while (host.children.length >= 3) host.firstElementChild.remove();
        host.appendChild(toast);

        let timer = null;

        function dismiss() {
            clearTimeout(timer);
            toast.remove();
        }

        const duration = Number.isFinite(options.duration) ? options.duration : (type === "error" ? 9000 : 4500);
        if (duration > 0) timer = setTimeout(dismiss, duration);

        return { dismiss, element: toast };
    }

    function stateHTML(options = {}) {
        const type = ["loading", "empty", "error", "success"].includes(options.type) ? options.type : "empty";
        const actions = (options.actions || []).map((action) => action.href
            ? `<a class="ibr-btn ${action.primary ? "ibr-btn--primary" : "ibr-btn--secondary"}" href="${escapeHTML(action.href)}">${escapeHTML(action.label)}</a>`
            : `<button type="button" class="ibr-btn ${action.primary ? "ibr-btn--primary" : "ibr-btn--secondary"}" data-ibr-action="${escapeHTML(action.id || "")}">${escapeHTML(action.label)}</button>`
        ).join("");

        return `
            <div class="ibr-state ibr-state--${type}" role="${type === "error" ? "alert" : "status"}">
                ${options.title ? `<strong>${escapeHTML(options.title)}</strong>` : ""}
                ${options.text ? `<p>${escapeHTML(options.text)}</p>` : ""}
                ${actions ? `<div class="ibr-state__actions">${actions}</div>` : ""}
            </div>`;
    }

    function fieldError(input, message) {
        if (!input) return;

        const id = (input.id || input.name || "field") + "-error";
        let error = document.getElementById(id);

        if (!error) {
            error = document.createElement("span");
            error.id = id;
            error.className = "ibr-field-error";
            input.insertAdjacentElement("afterend", error);
        }

        error.textContent = message;
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", id);
    }

    function clearFieldError(input) {
        if (!input) return;

        const id = (input.id || input.name || "field") + "-error";
        document.getElementById(id)?.remove();
        input.removeAttribute("aria-invalid");

        if (input.getAttribute("aria-describedby") === id) {
            input.removeAttribute("aria-describedby");
        }
    }

    function setBusy(button, busy, busyText) {
        if (!button) return;

        if (busy) {
            button.dataset.ibrLabel = button.dataset.ibrLabel || button.textContent;
            if (busyText) button.textContent = busyText;
            button.disabled = true;
            button.setAttribute("aria-busy", "true");
        } else {
            if (button.dataset.ibrLabel) button.textContent = button.dataset.ibrLabel;
            button.disabled = false;
            button.removeAttribute("aria-busy");
        }
    }

    /* ---------------- footer ---------------- */
    function setupFooter() {
        document.querySelectorAll("[data-ibr-year]").forEach((el) => {
            el.textContent = String(new Date().getFullYear());
        });

        const groups = document.querySelectorAll(".ibr-footer-group");
        if (!groups.length) return;

        const phone = window.matchMedia ? window.matchMedia("(max-width: 640px)") : null;

        const sync = () => {
            groups.forEach((group) => {
                if (!phone || !phone.matches) group.open = true;
                else group.open = false;
            });
        };

        sync();
        phone?.addEventListener?.("change", sync);

        // on wide screens the groups are plain lists (no collapsing)
        groups.forEach((group) => {
            group.querySelector("summary")?.addEventListener("click", (event) => {
                if (!phone || !phone.matches) event.preventDefault();
            });
        });

        // the privacy link only works where the consent module is loaded
        window.setTimeout(() => {
            if (!window.IBRAnalyticsConsent) {
                document.querySelectorAll(".ibr-footer [data-ibr-open-privacy]").forEach((link) => {
                    link.closest("li")?.setAttribute("hidden", "");
                });
            }
        }, 0);
    }

    window.IBRUI = Object.freeze({
        version: "1.0.0",
        notify,
        stateHTML,
        fieldError,
        clearFieldError,
        setBusy,
        escapeHTML
    });

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", setupFooter, { once: true });
    } else {
        setupFooter();
    }
})();
