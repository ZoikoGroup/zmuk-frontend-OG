// External store for the chatbot consent decision, read through
// useSyncExternalStore. Keeping the decision in a module singleton (rather than
// component state hydrated inside an effect) makes SSR deterministic and the
// hydration read a plain external-system sync.

import {
  clearOptionalStorage,
  detectGpc,
  hasLiveDecision,
  loadDecision,
} from "./consentStore";
import type { StoredConsentDecision } from "./consentTypes";

export interface ConsentSnapshot {
  decision: StoredConsentDecision | null;
  gpc: boolean;
  hydrated: boolean;
}

// Stable server snapshot: nothing is known until the client hydrates.
const SERVER_SNAPSHOT: ConsentSnapshot = Object.freeze({
  decision: null,
  gpc: false,
  hydrated: false,
});

let snapshot: ConsentSnapshot = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot(): ConsentSnapshot {
  return snapshot;
}

export function getServerSnapshot(): ConsentSnapshot {
  return SERVER_SNAPSHOT;
}

/** Read the browser decision + GPC signal exactly once. Safe to call repeatedly. */
export function hydrateConsent(): void {
  if (snapshot.hydrated) return;
  const gpc = detectGpc();
  const decision = loadDecision();
  snapshot = { decision, gpc, hydrated: true };
  // Deny-by-default housekeeping: if there is no enforceable decision, make sure
  // no controllable optional storage lingers.
  if (!hasLiveDecision(decision)) clearOptionalStorage();
  emit();
}

/** Replace the in-memory decision (after the caller has persisted it). */
export function setDecisionSnapshot(decision: StoredConsentDecision | null): void {
  snapshot = { ...snapshot, decision, hydrated: true };
  emit();
}
