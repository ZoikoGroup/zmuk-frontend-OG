import type { MetadataRoute } from "next";

// Document section 08: /robots.txt. Keeps private and transactional areas out of search.
// (Crawl control only: access to these areas is still enforced by login, not by robots.txt.)
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/dashboard", "/checkout", "/login", "/reset-password", "/sim-change", "/api/"],
      },
    ],
    sitemap: "https://zoikomobile.co.uk/sitemap.xml",
  };
}
