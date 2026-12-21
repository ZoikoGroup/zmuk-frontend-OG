"use client";

// First layer of the consent experience (Standard §2 "First layer — master copy").
// Rendered as a non-obstructive card at the foot of the chat panel: the chat
// (an essential, requested service) stays usable above it and is never walled.

import { useEffect, useRef } from "react";
import { useChatConsent } from "./ConsentProvider";

const POLICY_HREF = "/privacy-policy";
const PINK = "#E5125A";

export default function ChatConsentBanner() {
  const { bannerOpen, gpc, acceptAll, rejectAll, openPreferences, dismissBanner } = useChatConsent();
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    if (bannerOpen) headingRef.current?.focus();
  }, [bannerOpen]);

  if (!bannerOpen) return null;

  // Equal prominence/effort for approval and refusal (Standard §2).
  const choiceBtn =
    "flex-1 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors focus:outline-none focus:ring-4 focus:ring-[#E5125A]/30";

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="zoiko-consent-title"
      aria-describedby="zoiko-consent-desc"
      className="absolute inset-x-0 bottom-0 z-[20] m-2 rounded-2xl border border-slate-200 bg-white p-4 text-slate-800 shadow-[0_-8px_30px_rgba(15,23,42,0.18)]"
    >
      <h2
        id="zoiko-consent-title"
        ref={headingRef}
        tabIndex={-1}
        className="text-base font-bold text-slate-900 outline-none"
      >
        Your privacy matters
      </h2>
      <p id="zoiko-consent-desc" className="mt-1.5 text-[13px] leading-relaxed text-slate-600">
        We use essential cookies and similar technologies to keep this chat secure and working
        correctly. With your permission, we also use optional technologies to remember your
        preferences, understand how the chat is used and, where applicable, personalise content.
        You can accept or reject optional cookies, or choose your preferences, at any time.
      </p>

      {gpc && (
        <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[12px] text-slate-500">
          A Global Privacy Control signal was detected — advertising and personalisation stay off.
        </p>
      )}

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={rejectAll}
          className={`${choiceBtn} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`}
        >
          Reject All Optional
        </button>
        <button
          type="button"
          onClick={acceptAll}
          className={`${choiceBtn} text-white hover:opacity-90`}
          style={{ backgroundColor: PINK }}
        >
          Accept All Optional
        </button>
      </div>

      <div className="mt-2 flex items-center justify-between">
        <button
          type="button"
          onClick={openPreferences}
          className="rounded text-[13px] font-semibold text-slate-700 underline underline-offset-2 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#E5125A]/40"
        >
          Manage Preferences
        </button>
        <button
          type="button"
          onClick={dismissBanner}
          aria-label="Dismiss — optional cookies stay off"
          className="rounded p-1 text-slate-400 hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#E5125A]/40"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <p className="mt-2 text-[11px] text-slate-400">
        <a href={POLICY_HREF} target="_blank" rel="noopener noreferrer" className="underline hover:text-slate-600">
          Cookie Policy
        </a>
        {" · "}
        <a href={POLICY_HREF} target="_blank" rel="noopener noreferrer" className="underline hover:text-slate-600">
          Privacy Policy
        </a>
      </p>
    </div>
  );
}
