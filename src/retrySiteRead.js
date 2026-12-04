const siteReadPaths = new Set([
  "/rest/v1/projects",
  "/rest/v1/transactions",
  "/rest/v1/site_settings",
  "/rest/v1/monthly_fund_reports",
]);
const transientResponses = new Set([408, 502, 503, 504]);

export function createSiteReadFetch(supabaseUrl, fetcher = globalThis.fetch.bind(globalThis)) {
  const origin = new URL(supabaseUrl).origin;
  return async (input, init = {}) => {
    const method = (init.method || input.method || "GET").toUpperCase();
    const url = new URL(input.url || input, supabaseUrl);
    if (method !== "GET" || url.origin !== origin || !siteReadPaths.has(url.pathname)) {
      return fetcher(input, init);
    }

    const selectedFields = url.searchParams.get("select")?.split(",").map((field) => field.trim()) || [];
    const includesMedia = selectedFields.some((field) =>
      ["receipt_url", "donor_photo_url", "image_url", "*"].includes(field)
    );
    const timeoutMs = includesMedia ? 25000 : 12000;
    const callerSignal = init.signal || input.signal;
    for (const attempt of [0, 1]) {
      if (callerSignal?.aborted) throw callerSignal.reason || new DOMException("Aborted", "AbortError");
      const controller = new AbortController();
      const abort = () => controller.abort(callerSignal.reason);
      callerSignal?.addEventListener("abort", abort, { once: true });
      const timeout = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetcher(input, { ...init, signal: controller.signal });
        if (attempt === 1 || !transientResponses.has(response.status)) return response;
        if (response.body) void response.body.cancel().catch(() => {});
      } catch (error) {
        if (attempt === 1 || callerSignal?.aborted) throw error;
      } finally {
        clearTimeout(timeout);
        callerSignal?.removeEventListener("abort", abort);
      }

      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  };
}
