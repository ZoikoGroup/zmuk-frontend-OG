// Types for the chatbot Consent Management Platform (CMP).
//
// Implements the Group "Global Cookie Consent & Tracking Technologies Standard"
// scoped to the Zovie chatbot widget. See ./README.md for the mapping from the
// standard to this code.

/** Optional-technology purpose categories (second layer of the banner). */
export type OptionalCategoryId =
  | "functional"
  | "analytics"
  | "personalisation"
  | "advertising";

/** All categories, including the always-on essential one. */
export type ConsentCategoryId = "necessary" | OptionalCategoryId;

/**
 * Consent state machine (Standard §3).
 *  - UNKNOWN  : no decision yet            -> all optional denied
 *  - REJECTED : decided, nothing optional  -> denied
 *  - PARTIAL  : decided, some optional on  -> only approved purposes allowed
 *  - ACCEPTED : decided, all optional on   -> all disclosed optional allowed
 *  - EXPIRED  : decision too old           -> deny pending fresh choice
 *  - INVALID  : corrupt / version mismatch -> deny pending fresh choice
 * Legal exemptions are never equated with consent.
 */
export type ConsentStatus =
  | "UNKNOWN"
  | "REJECTED"
  | "PARTIAL"
  | "ACCEPTED"
  | "EXPIRED"
  | "INVALID";

export interface ConsentVendor {
  /** Display name shown in the provider-level disclosures. */
  name: string;
  /** What this vendor/technology does under the category. */
  purpose: string;
}

export interface ConsentCategory {
  id: ConsentCategoryId;
  title: string;
  description: string;
  /** false only for "necessary", which is always active and non-toggleable. */
  optional: boolean;
  /**
   * When true, a Global Privacy Control / opt-out signal forces this category
   * OFF and an "Accept all" cannot re-enable it (Standard §4, US controls).
   */
  gpcSuppressed: boolean;
  vendors: ConsentVendor[];
}

/** Which optional categories the user turned on (necessary is always true). */
export type OptionalSelections = Record<OptionalCategoryId, boolean>;

/** Effective per-category enforcement decision after GPC/expiry are applied. */
export type AllowedCategories = Record<ConsentCategoryId, boolean>;

/**
 * The decision persisted in the browser. Deliberately minimal and
 * pseudonymous — no names, emails or free IPs (Standard §3, receipts).
 */
export interface StoredConsentDecision {
  /** localStorage schema version (not the policy version). */
  schema: number;
  receiptId: string;
  policyVersion: string;
  configVersion: string;
  interfaceVersion: string;
  /** User intent per optional category, as chosen in the UI. */
  selections: OptionalSelections;
  /** GPC/opt-out signal present at decision time. */
  gpc: boolean;
  locale: string;
  decidedAt: string; // ISO 8601
  expiresAt: string; // ISO 8601
  /** True when this record represents a withdrawal of a prior consent. */
  withdrawal: boolean;
}

/**
 * The pseudonymous consent receipt sent to the server for integrity-protected
 * logging (Standard §3). Contains no direct identifiers.
 */
export interface ConsentReceipt {
  receiptId: string;
  property: string;
  controller: string;
  source: "chatbot";
  state: ConsentStatus;
  /** Final effective decision per category (post-GPC). */
  purposes: AllowedCategories;
  vendors: string[];
  gpc: boolean;
  locale: string;
  policyVersion: string;
  configVersion: string;
  interfaceVersion: string;
  timestamp: string; // ISO 8601
  expiresAt: string | null; // ISO 8601
  withdrawal: boolean;
}
