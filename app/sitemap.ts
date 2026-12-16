import type { MetadataRoute } from "next";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { publicPath } = require("../lib/urlMigration") as { publicPath: (legacy: string) => string };

// Document section 08/09: /sitemap.xml lists indexable public pages only.
// No private, transactional, redirect or noindex URLs. Migrated pages are listed at their
// canonical path once URL_REDIRECTS is on, otherwise at the path that exists today.
const ORIGIN = "https://zoikomobile.co.uk";

const PATHS = [
  "/",
  publicPath("/plans"),
  "/compare-plans",
  "/track-order",
  "/holiday-sale",
  publicPath("/30-day-plan"),
  publicPath("/business-deals_sim-only-plans"),
  "/data-only-plans",
  publicPath("/roaming-and-coverage"),
  "/support",
  publicPath("/esim-setup-guidance"),
  "/top-up",
  publicPath("/free-delivery"),
  publicPath("/blogs"),
  "/switch-and-save",
  "/bundled-offers",
  "/devices",
  "/refurbished",
  "/international-calling",
  "/contact-us",
  "/faqs",
  "/about-us",
  "/terms-and-conditions",
  "/privacy-policy",
  "/return-policy",
  "/vulnerability-policy",
  "/esg-policy",
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((p) => ({ url: `${ORIGIN}${p === "/" ? "" : p}` }));
}
