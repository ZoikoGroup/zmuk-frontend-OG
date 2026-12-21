"use client";

// Composes the two consent layers, positioned inside the chat panel. Mount this
// as the last child of a `position: relative` panel container so the overlays
// cover the iframe. The persistent preference control (Standard §2) is the
// "Cookie settings" item in the chat's own "…" menu, which reopens this centre.

import { useChatConsent } from "./ConsentProvider";
import ChatConsentBanner from "./ChatConsentBanner";
import ChatConsentPreferences from "./ChatConsentPreferences";

export default function ChatConsentLayer() {
  const { ready, bannerOpen, prefsOpen } = useChatConsent();
  if (!ready) return null;

  return (
    <>
      {bannerOpen && <ChatConsentBanner />}
      {prefsOpen && <ChatConsentPreferences />}
    </>
  );
}
