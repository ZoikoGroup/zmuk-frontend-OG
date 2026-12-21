/**
 * URL architecture migration (Zoiko_Mobile_UK_URL_Architecture v2.0, 5 Dec 2026).
 *
 * Nothing here moves or renames an existing page; the old paths simply redirect to the new ones:
 *
 *  1. REWRITES (always on, purely additive):
 *     the new canonical path serves the SAME existing page. Old URLs keep working.
 *
 *  2. REDIRECTS (ON by default, permanent 308):
 *     legacy URL -> canonical URL, so the old URLs no longer serve a page.
 *        URL_REDIRECTS=temporary   307 (not cached by browsers/search engines)
 *        URL_REDIRECTS=off         no redirects (old URLs work again)
 *     Roll back by setting URL_REDIRECTS=off (or temporary) and redeploying. Browsers that already
 *     received a 308 may keep following it for a while, so use "temporary" first on a new environment.
 *
 * The legacy -> canonical table below is the document's section 09 register, limited to routes
 * that exist in this app. Rows the document marks "if live" / "verify" or whose target page
 * does not exist yet are listed in the "NOT implemented" note below so nobody assumes they were done.
 */

/** legacy path (existing page) -> canonical path (from the document) */
const MIGRATIONS = [
  { legacy: "/plans", canonical: "/sim-only-plans" },
  { legacy: "/30-day-plan", canonical: "/sim-only-plans/30-day" },
  { legacy: "/business-deals_sim-only-plans", canonical: "/business-sim-plans" },
  { legacy: "/roaming-and-coverage", canonical: "/roaming/rates" },
  { legacy: "/help-support", canonical: "/support" },
  { legacy: "/esim-setup-guidance", canonical: "/support/esim-setup" },
  { legacy: "/recharge", canonical: "/top-up" },
  { legacy: "/free-delivery", canonical: "/support/delivery" },
  { legacy: "/black-friday", canonical: "/deals/black-friday" },
];

/** Same-path families (legacy prefix -> canonical prefix), e.g. /blogs/my-post -> /blog/my-post */
const PREFIX_MIGRATIONS = [{ legacy: "/blogs", canonical: "/blog" }];

/** Canonical paths that are already real pages in this app (no rewrite needed, only the legacy redirect). */
const EXISTING_PAGES = new Set(["/top-up", "/support"]);

/**
 * Document rows NOT implemented (reason):
 *  - /plan?category=personal|business|data-only : there is no /plan route in this app (handled below
 *    behind the redirect flag so it works if the live host still receives that URL)
 *  - /plans/ -> trailing slash: Next.js already 308-redirects to the no-slash path
 *  - /roaming-and-overage/ : no such page in this app
 *  - /product/galaxy-s22-5g -> /phones-and-devices/...: target page does not exist ("if live")
 *  - /new-year-sim-only-deals-2026/ : no such page (retain archive or 410 — a Product decision)
 *  - /data-only-plans/ : already canonical
 *  - Section 04-07 account (/account/...), checkout steps (/checkout/plan ...), activation,
 *    /sign-in, /legal/... : new application structure, not a URL alias — needs its own plan
 */
/** Query-driven legacy entry point from the document: /plan?category=... */
const PLAN_CATEGORY_REDIRECTS = [
  { category: "personal", canonical: "/sim-only-plans" },
  { category: "business", canonical: "/business-sim-plans" },
  { category: "data-only", canonical: "/data-only-plans" },
];

function redirectMode() {
  const v = String(process.env.URL_REDIRECTS || "").toLowerCase();
  if (v === "off") return "off";
  if (v === "temporary") return "temporary";
  return "permanent"; // default: old URLs redirect to the canonical ones
}

/** Canonical path serves the existing page; old URL still works. Always on. */
function buildRewrites() {
  return [
    ...MIGRATIONS.filter((m) => !EXISTING_PAGES.has(m.canonical)).map((m) => ({
      source: m.canonical,
      destination: m.legacy,
    })),
    ...PREFIX_MIGRATIONS.flatMap((m) => [
      { source: m.canonical, destination: m.legacy },
      { source: `${m.canonical}/:slug`, destination: `${m.legacy}/:slug` },
    ]),
  ];
}

/** Legacy -> canonical. On by default; URL_REDIRECTS=off disables. */
function buildRedirects() {
  const mode = redirectMode();
  if (mode === "off") return [];
  const permanent = mode === "permanent";

  const rules = [];

  // /plan?category=... (query is matched, then dropped: the target is the category page)
  for (const r of PLAN_CATEGORY_REDIRECTS) {
    rules.push({
      source: "/plan",
      has: [{ type: "query", key: "category", value: r.category }],
      destination: r.canonical,
      permanent,
    });
  }

  for (const m of MIGRATIONS) {
    rules.push({ source: m.legacy, destination: m.canonical, permanent });
  }
  for (const m of PREFIX_MIGRATIONS) {
    rules.push({ source: m.legacy, destination: m.canonical, permanent });
    rules.push({ source: `${m.legacy}/:slug`, destination: `${m.canonical}/:slug`, permanent });
  }
  return rules;
}

/**
 * Private / transactional areas must not be indexed or cached (document sections 04, 06, 07).
 * "noindex is not an access control" — this only affects crawlers and caches; login checks are unchanged.
 */
function buildHeaders() {
  const noindex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
  const noStore = [{ key: "Cache-Control", value: "private, no-store" }];
  return [
    { source: "/dashboard/:path*", headers: [...noindex, ...noStore] },
    { source: "/checkout/:path*", headers: [...noindex, ...noStore] },
    { source: "/login", headers: noindex },
    { source: "/reset-password", headers: noindex },
    { source: "/sim-change/:path*", headers: [...noindex, ...noStore] },
  ];
}

/** Path to list in the sitemap: the canonical one once redirects are live, else the existing one. */
function publicPath(legacy) {
  const m = [...MIGRATIONS, ...PREFIX_MIGRATIONS].find((x) => x.legacy === legacy);
  return m && redirectMode() !== "off" ? m.canonical : legacy;
}

module.exports = {
  MIGRATIONS,
  PREFIX_MIGRATIONS,
  redirectMode,
  buildRewrites,
  buildRedirects,
  buildHeaders,
  publicPath,
};
