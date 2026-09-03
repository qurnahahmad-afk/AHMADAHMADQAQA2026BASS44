import { useEffect, useRef, useState, useCallback } from "react";

/**
 * Like Promise.all, but never rejects — each promise that fails returns its fallback (default []).
 * This prevents one failed API call from blanking the entire page.
 */
export const resilientAll = async (promises, fallbacks = []) => {
  const results = await Promise.allSettled(promises);
  const values = results.map((r, i) => (r.status === "fulfilled" ? r.value : (fallbacks[i] ?? [])));
  // If every call failed (e.g. 429 rate limit), throw so usePolledData fast-retries
  // instead of waiting the full poll interval with empty data.
  if (results.length > 0 && results.every((r) => r.status === "rejected")) {
    throw results[0].reason || new Error("All requests failed");
  }
  return values;
};

/**
 * Resilient data-polling hook.
 * - Calls `loader` immediately on mount.
 * - On success: re-polls every `interval` ms (default 15s).
 * - On failure: retries every `retryInterval` ms (default 4s) so the page recovers fast
 *   without the user needing to refresh manually.
 * - Pauses polling when the document is hidden (tab not visible) to save API calls.
 * - Returns { loading, error, refresh } so pages can show a spinner and trigger manual refresh.
 *
 * The loader function should use `resilientAll` (or Promise.allSettled) internally so that
 * a single failed entity fetch doesn't throw — only a total failure triggers the fast retry.
 */
export function usePolledData(loader, { interval = 15000, retryInterval = 4000, enabled = true } = {}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let timer = null;

    const run = async () => {
      // Skip polling when the tab is hidden — data will refresh when it becomes visible again
      if (document.visibilityState === "hidden") {
        timer = setTimeout(run, 2000);
        return;
      }
      try {
        await loaderRef.current();
        if (!active) return;
        setError(null);
        setLoading(false);
        timer = setTimeout(run, interval);
      } catch (e) {
        if (!active) return;
        setError(e);
        setLoading(false);
        // Fast retry so the user doesn't need to refresh manually
        timer = setTimeout(run, retryInterval);
      }
    };

    run();

    // When the tab becomes visible again, poll immediately for fresh data
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [interval, retryInterval, enabled, tick]);

  return { loading, error, refresh };
}