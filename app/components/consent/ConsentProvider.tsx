"use client";

// React state layer for the chatbot CMP. Reads the decision from an external
// store (SSR-safe), runs the state machine, drives the banner/preference UI,
// and posts the pseudonymous receipt to the server. All enforcement logic lives
// in ./consentStore; the banner's visibility is derived, never set in an effect.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { CONSENT_RECEIPT_ENDPOINT } from "./consentConfig";
import {
  getServerSnapshot,
  getSnapshot,
  hydrateConsent,
  setDecisionSnapshot,
  subscribe,
} from "./consentState";
import {
  allowedCategories,
  buildReceipt,
  clearOptionalStorage,
  computeStatus,
  createDecision,
  emptySelections,
  fullSelections,
  hasLiveDecision,
  saveDecision,
} from "./consentStore";
import type {
  AllowedCategories,
  ConsentStatus,
  OptionalSelections,
  StoredConsentDecision,
} from "./consentTypes";

export interface ChatConsentContextValue {
  /** True once the browser decision has been hydrated (avoids SSR flashes). */
  ready: boolean;
  status: ConsentStatus;
  /** A fresh, enforceable decision exists — no banner required. */
  decided: boolean;
  /** Effective per-category enforcement (necessary always true). */
  allowed: AllowedCategories;
  /** Live GPC / opt-out signal. */
  gpc: boolean;

  bannerOpen: boolean;
  prefsOpen: boolean;

  openPreferences: () => void;
  closePreferences: () => void;
  /** Dismiss the first-layer banner without deciding — optional stays OFF. */
  dismissBanner: () => void;

  acceptAll: () => void;
  rejectAll: () => void;
  savePreferences: (selections: OptionalSelections) => void;
  withdraw: () => void;
}

const ChatConsentContext = createContext<ChatConsentContextValue | null>(null);

export function useChatConsent(): ChatConsentContextValue {
  const ctx = useContext(ChatConsentContext);
  if (!ctx) throw new Error("useChatConsent must be used within <ChatConsentProvider>");
  return ctx;
}

async function postReceipt(decision: StoredConsentDecision, gpc: boolean): Promise<void> {
  try {
    const receipt = buildReceipt(decision, gpc);
    await fetch(CONSENT_RECEIPT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(receipt),
      keepalive: true,
    });
  } catch {
    // Never block the UI on receipt delivery; the local decision still holds.
  }
}

export function ChatConsentProvider({ children }: { children: React.ReactNode }) {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const { decision, gpc, hydrated: ready } = snap;

  const [prefsOpen, setPrefsOpen] = useState(false);
  // Dismissed-for-this-session: keeps the banner closed without recording a choice.
  const [dismissed, setDismissed] = useState(false);

  // One-time hydration from the browser (localStorage + GPC). Updating the
  // external store here is a plain external-system sync, not a setState.
  useEffect(() => {
    hydrateConsent();
  }, []);

  const commit = useCallback(
    (selections: OptionalSelections, opts: { withdrawal?: boolean } = {}) => {
      const next = createDecision(selections, gpc, opts);
      saveDecision(next);
      setDecisionSnapshot(next);
      setPrefsOpen(false);
      setDismissed(false);
      // Enforce immediately: drop controllable optional storage for anything off.
      const allowed = allowedCategories(next, gpc);
      if (!allowed.functional && !allowed.analytics && !allowed.personalisation && !allowed.advertising) {
        clearOptionalStorage();
      }
      void postReceipt(next, gpc);
    },
    [gpc],
  );

  const acceptAll = useCallback(() => commit(fullSelections()), [commit]);
  const rejectAll = useCallback(() => commit(emptySelections()), [commit]);
  const savePreferences = useCallback(
    (selections: OptionalSelections) => commit(selections),
    [commit],
  );
  const withdraw = useCallback(() => {
    clearOptionalStorage();
    commit(emptySelections(), { withdrawal: true });
  }, [commit]);

  const openPreferences = useCallback(() => setPrefsOpen(true), []);
  const closePreferences = useCallback(() => setPrefsOpen(false), []);
  const dismissBanner = useCallback(() => {
    setDismissed(true);
    clearOptionalStorage(); // dismiss leaves optional OFF (Standard §2)
  }, []);

  const status = useMemo(() => computeStatus(decision, gpc), [decision, gpc]);
  const allowed = useMemo(() => allowedCategories(decision, gpc), [decision, gpc]);
  const decided = useMemo(() => hasLiveDecision(decision), [decision]);

  // Banner is derived, not stored: show it once hydrated when no enforceable
  // decision exists, it has not been dismissed, and preferences aren't open.
  const bannerOpen = ready && !decided && !dismissed && !prefsOpen;

  const value: ChatConsentContextValue = useMemo(
    () => ({
      ready,
      status,
      decided,
      allowed,
      gpc,
      bannerOpen,
      prefsOpen: ready && prefsOpen,
      openPreferences,
      closePreferences,
      dismissBanner,
      acceptAll,
      rejectAll,
      savePreferences,
      withdraw,
    }),
    [
      ready,
      status,
      decided,
      allowed,
      gpc,
      bannerOpen,
      prefsOpen,
      openPreferences,
      closePreferences,
      dismissBanner,
      acceptAll,
      rejectAll,
      savePreferences,
      withdraw,
    ],
  );

  return <ChatConsentContext.Provider value={value}>{children}</ChatConsentContext.Provider>;
}
