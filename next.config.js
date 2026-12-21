const { buildRewrites, buildRedirects, buildHeaders } = require("./lib/urlMigration");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // URL architecture (Zoiko_Mobile_UK_URL_Architecture v2.0). See lib/urlMigration.js.
  // Rewrites: new canonical paths serve the existing pages (additive, always on).
  // Redirects: legacy -> canonical, ON by default (308). URL_REDIRECTS=temporary|off to change.
  async rewrites() {
    return buildRewrites();
  },
  async redirects() {
    return buildRedirects();
  },
  async headers() {
    return buildHeaders();
  },
};

module.exports = nextConfig;
