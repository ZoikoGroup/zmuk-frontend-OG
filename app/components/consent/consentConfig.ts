// Central, versioned configuration for the chatbot CMP.
//
// Changing POLICY_VERSION or CONFIG_VERSION in a way that adds materially new
// purposes/vendors invalidates existing consent and forces a fresh choice
// (Standard §4: "Obtain fresh consent before materially new purposes or scope").

import type {
  ConsentCategory,
  ConsentCategoryId,
  OptionalCategoryId,
} from "./consentTypes";

/** Bump when the stored-decision shape changes (not for copy tweaks). */
export const CONSENT_SCHEMA_VERSION = 1;

/** Version of the cookie policy the user is consenting against. */
export const POLICY_VERSION = "2026-12-19";

/** Version of the CMP configuration (inventory of purposes/vendors). */
export const CONFIG_VERSION = "chatbot-cmp-1.0.0";

/** Version of the consent UI the choice was made through. */
export const INTERFACE_VERSION = "chatbot-consent-ui-1.0.0";

/**
 * Review / renewal interval. The Standard proposes a six-month maximum and
 * requires remembering a refusal for an equivalent period (no re-prompting).
 */
export const CONSENT_MAX_AGE_DAYS = 183;

/** Legal controller and property scope for the receipt and storage isolation. */
export const CONTROLLER = {
  name: "Zoiko Mobile UK",
  property: "zoikomobile.co.uk",
} as const;

/**
 * Per-controller/domain storage key (Standard §3: keep consent isolated by
 * controller/domain; do not silently sync across unrelated products).
 */
export const STORAGE_KEY = "zoiko.consent.chatbot.v1";

/** Endpoint that records the integrity-protected server-side receipt. */
export const CONSENT_RECEIPT_ENDPOINT = "/api/consent";

/** Optional categories, in display order. */
export const OPTIONAL_CATEGORY_IDS: OptionalCategoryId[] = [
  "functional",
  "analytics",
  "personalisation",
  "advertising",
];

/**
 * Categories a Global Privacy Control / legal opt-out signal must suppress:
 * sale/sharing and targeted advertising, plus activity-based personalisation
 * (Standard §4, US controls).
 */
export const GPC_SUPPRESSED_IDS: OptionalCategoryId[] = [
  "advertising",
  "personalisation",
];

/**
 * The disclosed categories shown in the preference center (second layer).
 * Vendors list the technologies governed by each purpose. The chatbot ships
 * with NO optional trackers today; these are the purposes that would be gated
 * if any are ever added, so the gate stays deny-by-default by construction.
 */
export const CATEGORIES: ConsentCategory[] = [
  {
    id: "necessary",
    title: "Strictly Necessary",
    description:
      "Always active, only for essential operation of the chat: keeping the session secure (CSRF/anti-fraud protection), load balancing and delivering the messages you send. These cannot be switched off.",
    optional: false,
    gpcSuppressed: false,
    vendors: [
      { name: "Zoiko Mobile (first party)", purpose: "Session security, CSRF protection, message delivery" },
    ],
  },
  {
    id: "functional",
    title: "Functional & Preferences",
    description:
      "Optional features and preference storage that remember how you like the chat to behave (for example mute, language or a persisted conversation). Not used for measurement or advertising.",
    optional: true,
    gpcSuppressed: false,
    vendors: [
      { name: "Zoiko Mobile (first party)", purpose: "Remember chat preferences and conversation state" },
    ],
  },
  {
    id: "analytics",
    title: "Analytics & Performance",
    description:
      "Optional measurement of how the chat is used so we can improve it. Aggregate and performance metrics only. Any exempt analytics would require Legal approval and an objection control.",
    optional: true,
    gpcSuppressed: false,
    vendors: [
      { name: "Zoiko Mobile (first party)", purpose: "Aggregate usage and performance measurement" },
    ],
  },
  {
    id: "personalisation",
    title: "Personalisation",
    description:
      "Optional tailoring of answers or recommendations based on your activity in the chat.",
    optional: true,
    gpcSuppressed: true,
    vendors: [
      { name: "Zoiko Mobile (first party)", purpose: "Activity-based recommendations and content tailoring" },
    ],
  },
  {
    id: "advertising",
    title: "Advertising & Marketing",
    description:
      "Optional advertising, attribution, remarketing and related identifiers. Switched off whenever a Global Privacy Control or equivalent opt-out signal is detected.",
    optional: true,
    gpcSuppressed: true,
    vendors: [
      { name: "Zoiko Mobile (first party)", purpose: "Ad attribution and marketing measurement" },
    ],
  },
];

export const CATEGORY_BY_ID: Record<ConsentCategoryId, ConsentCategory> =
  CATEGORIES.reduce((acc, c) => {
    acc[c.id] = c;
    return acc;
  }, {} as Record<ConsentCategoryId, ConsentCategory>);
