// Pure (non-React) logic for the chatbot CMP: GPC detection, persistence,
// the consent state machine and receipt construction. Deny-by-default is the
// rule everywhere a decision is missing, expired or invalid (Standard §3).

import {
  CATEGORIES,
  CONFIG_VERSION,
  CONSENT_MAX_AGE_DAYS,
  CONSENT_SCHEMA_VERSION,
  CONTROLLER,
  GPC_SUPPRESSED_IDS,
  INTERFACE_VERSION,
  OPTIONAL_CATEGORY_IDS,
  POLICY_VERSION,
  STORAGE_KEY,
} from "./consentConfig";
import type {
  AllowedCategories,
  ConsentReceipt,
  ConsentStatus,
  OptionalCategoryId,
  OptionalSelections,
  StoredConsentDecision,
} from "./consentTypes";

const DAY_MS = 24 * 60 * 60 * 1000;

/** All optional categories off — the deny-by-default selection. */
export function emptySelections(): OptionalSelections {
  return { functional: false, analytics: false, personalisation: false, advertising: false };
}

/** All optional categories on (an "accept all" intent, before GPC is applied). */
export function fullSelections(): OptionalSelections {
  return { functional: true, analytics: true, personalisation: true, advertising: true };
}

/**
 * Detect a Global Privacy Control / browser opt-out signal. Standard §4 requires
 * honouring Sec-GPC and supported browser signals for US sale/share/targeted ads.
 * The HTTP Sec-GPC header is read server-side; here we read the DOM property.
 */
export function detectGpc(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.globalPrivacyControl === true;
}

export function currentLocale(): string {
  if (typeof navigator !== "undefined" && navigator.language) return navigator.language;
  return "en-GB";
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadDecision(): StoredConsentDecision | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredConsentDecision;
    return parsed;
  } catch {
    return null;
  }
}

export function saveDecision(decision: StoredConsentDecision): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(decision));
  } catch {
    /* storage may be unavailable (private mode / blocked) — fail closed. */
  }
}

export function clearDecision(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Remove any controllable optional storage written under consent. Called on
 * withdrawal and whenever optional categories are not allowed (Standard §3:
 * "clear controllable optional storage"). Essential keys are left untouched.
 */
export function clearOptionalStorage(): void {
  if (!isBrowser()) return;
  const prefixes = ["zoiko.opt.", "zoiko.analytics.", "zoiko.ads.", "zoiko.personalisation."];
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const key = window.localStorage.key(i);
      if (key && prefixes.some((p) => key.startsWith(p))) {
        window.localStorage.removeItem(key);
      }
    }
    if (typeof window.sessionStorage !== "undefined") {
      for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
        const key = window.sessionStorage.key(i);
        if (key && prefixes.some((p) => key.startsWith(p))) {
          window.sessionStorage.removeItem(key);
        }
      }
    }
  } catch {
    /* ignore */
  }
}

/** A decision is valid only if it matches the current schema and policy/config versions. */
export function isValidDecision(d: StoredConsentDecision | null): d is StoredConsentDecision {
  if (!d || typeof d !== "object") return false;
  if (d.schema !== CONSENT_SCHEMA_VERSION) return false;
  if (d.policyVersion !== POLICY_VERSION) return false;
  if (d.configVersion !== CONFIG_VERSION) return false;
  if (!d.selections || typeof d.selections !== "object") return false;
  if (!d.expiresAt) return false;
  return true;
}

export function isExpired(d: StoredConsentDecision): boolean {
  const expires = Date.parse(d.expiresAt);
  if (Number.isNaN(expires)) return true;
  return Date.now() >= expires;
}

/**
 * Effective per-category enforcement. necessary is always allowed; an optional
 * category is allowed only with a valid, unexpired decision that selected it,
 * and never when a GPC signal suppresses it.
 */
export function allowedCategories(
  d: StoredConsentDecision | null,
  gpc: boolean,
): AllowedCategories {
  const allowed: AllowedCategories = {
    necessary: true,
    functional: false,
    analytics: false,
    personalisation: false,
    advertising: false,
  };
  if (!isValidDecision(d) || isExpired(d)) return allowed; // deny-by-default
  for (const id of OPTIONAL_CATEGORY_IDS) {
    const chosen = d.selections[id] === true;
    const suppressed = gpc && GPC_SUPPRESSED_IDS.includes(id);
    allowed[id] = chosen && !suppressed;
  }
  return allowed;
}

/** Derive the state-machine label from a decision and the live GPC signal. */
export function computeStatus(d: StoredConsentDecision | null, gpc: boolean): ConsentStatus {
  if (!d) return "UNKNOWN";
  if (!isValidDecision(d)) return "INVALID";
  if (isExpired(d)) return "EXPIRED";
  const allowed = allowedCategories(d, gpc);
  const optionalOn = OPTIONAL_CATEGORY_IDS.filter((id) => allowed[id]);
  if (optionalOn.length === 0) return "REJECTED";
  if (optionalOn.length === OPTIONAL_CATEGORY_IDS.length) return "ACCEPTED";
  return "PARTIAL";
}

/** True when a fresh, enforceable decision exists (no banner needed). */
export function hasLiveDecision(d: StoredConsentDecision | null): boolean {
  return isValidDecision(d) && !isExpired(d);
}

/** Apply GPC suppression to a raw selection (so stored intent already honours it). */
export function applyGpc(selections: OptionalSelections, gpc: boolean): OptionalSelections {
  if (!gpc) return selections;
  const next = { ...selections };
  for (const id of GPC_SUPPRESSED_IDS) next[id] = false;
  return next;
}

export function createDecision(
  selections: OptionalSelections,
  gpc: boolean,
  opts: { withdrawal?: boolean; receiptId?: string; locale?: string } = {},
): StoredConsentDecision {
  const now = new Date();
  const expires = new Date(now.getTime() + CONSENT_MAX_AGE_DAYS * DAY_MS);
  return {
    schema: CONSENT_SCHEMA_VERSION,
    receiptId: opts.receiptId ?? generateId(),
    policyVersion: POLICY_VERSION,
    configVersion: CONFIG_VERSION,
    interfaceVersion: INTERFACE_VERSION,
    selections: applyGpc(selections, gpc),
    gpc,
    locale: opts.locale ?? currentLocale(),
    decidedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    withdrawal: opts.withdrawal ?? false,
  };
}

/** Build the pseudonymous receipt for server logging. No direct identifiers. */
export function buildReceipt(d: StoredConsentDecision, gpc: boolean): ConsentReceipt {
  const allowed = allowedCategories(d, gpc);
  const vendors = CATEGORIES.filter((c) => allowed[c.id])
    .flatMap((c) => c.vendors.map((v) => v.name));
  return {
    receiptId: d.receiptId,
    property: CONTROLLER.property,
    controller: CONTROLLER.name,
    source: "chatbot",
    state: computeStatus(d, gpc),
    purposes: allowed,
    vendors: Array.from(new Set(vendors)),
    gpc,
    locale: d.locale,
    policyVersion: d.policyVersion,
    configVersion: d.configVersion,
    interfaceVersion: d.interfaceVersion,
    timestamp: d.decidedAt,
    expiresAt: d.expiresAt,
    withdrawal: d.withdrawal,
  };
}

export function generateId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    /* fall through */
  }
  return "r-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** Optional categories that a GPC signal is actively suppressing right now. */
export function gpcSuppressedActive(gpc: boolean): OptionalCategoryId[] {
  return gpc ? [...GPC_SUPPRESSED_IDS] : [];
}
