/** Staff-browser signal shared by PostHog and Neon analytics exclusion. */

export const INTERNAL_QUERY_PARAM = "up_internal";
export const INTERNAL_QUERY_VALUE = "1";
export const INTERNAL_COOKIE_NAME = "up_internal";
export const INTERNAL_STORAGE_KEY = "up_ph_internal";

export function isInternalAnalyticsSignal(input: {
  queryValue?: string | null;
  cookieValue?: string | null;
}): boolean {
  return (
    input.queryValue === INTERNAL_QUERY_VALUE || input.cookieValue === INTERNAL_QUERY_VALUE
  );
}

/** True when this browser was marked internal via localStorage or the cookie. */
export function browserIsInternal(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.localStorage.getItem(INTERNAL_STORAGE_KEY) === INTERNAL_QUERY_VALUE) return true;
  } catch {
    // Private mode can block localStorage.
  }
  const needle = `${INTERNAL_COOKIE_NAME}=${INTERNAL_QUERY_VALUE}`;
  return document.cookie.split(";").some((part) => part.trim() === needle);
}

function rememberInternalBrowser(): void {
  try {
    window.localStorage.setItem(INTERNAL_STORAGE_KEY, INTERNAL_QUERY_VALUE);
  } catch {
    // Private mode can block localStorage. The cookie still marks the browser.
  }
  document.cookie = `${INTERNAL_COOKIE_NAME}=${INTERNAL_QUERY_VALUE}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

/**
 * Persist `?up_internal=1` and mirror the cookie with localStorage.
 * Safe to call on the first load and on later client navigations.
 * Returns true when this browser should be stamped internal.
 */
export function syncInternalBrowser(hint?: { pathname?: string; search?: string }): boolean {
  if (typeof window === "undefined") return false;
  const search = hint?.search ?? window.location.search;
  const pathname = hint?.pathname || window.location.pathname;
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (params.get(INTERNAL_QUERY_PARAM) === INTERNAL_QUERY_VALUE) {
    rememberInternalBrowser();
    params.delete(INTERNAL_QUERY_PARAM);
    const qs = params.toString();
    const next = pathname + (qs ? `?${qs}` : "") + window.location.hash;
    try {
      window.history.replaceState(null, "", next);
    } catch {
      // history unavailable
    }
  } else if (browserIsInternal()) {
    rememberInternalBrowser();
  }
  return browserIsInternal();
}

/** Event property for `pos_scan` when this browser is already marked internal. */
export function posScanInternalProps(): { is_internal: true } | Record<string, never> {
  return browserIsInternal() ? { is_internal: true } : {};
}
