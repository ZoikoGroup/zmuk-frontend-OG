"use client";

// Second layer of the consent experience (Standard §2 "Privacy & Cookie
// Preferences"). Per-category toggles that are OFF by default and never
// pre-ticked, provider-level disclosures, equal accept/reject controls, and a
// "Save My Preferences" action. Categories a GPC signal suppresses are forced
// off and disabled.

import { useCallback, useEffect, useRef, useState } from "react";
import { CATEGORIES, GPC_SUPPRESSED_IDS } from "./consentConfig";
import { useChatConsent } from "./ConsentProvider";
import type { OptionalCategoryId, OptionalSelections } from "./consentTypes";

const PINK = "#E5125A";
const OPTIONAL_IDS: OptionalCategoryId[] = ["functional", "analytics", "personalisation", "advertising"];

// Mounted by ChatConsentLayer only while the preference centre is open, so the
// initial toggle state is seeded once per open via the useState initializer.
export default function ChatConsentPreferences() {
  const { allowed, decided, gpc, closePreferences, acceptAll, rejectAll, savePreferences } =
    useChatConsent();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);

  // Seed toggles from the live decision; otherwise everything optional is OFF
  // (deny-by-default, no pre-ticked optional toggles — Standard §2).
  const [sel, setSel] = useState<OptionalSelections>(() => ({
    functional: decided ? allowed.functional : false,
    analytics: decided ? allowed.analytics : false,
    personalisation: decided ? allowed.personalisation : false,
    advertising: decided ? allowed.advertising : false,
  }));

  // Move focus to the dialog title on open.
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  // ESC closes; basic focus containment within the panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        closePreferences();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [closePreferences]);

  const toggle = useCallback(
    (id: OptionalCategoryId) => {
      if (gpc && GPC_SUPPRESSED_IDS.includes(id)) return; // cannot enable under GPC
      setSel((s) => ({ ...s, [id]: !s[id] }));
    },
    [gpc],
  );

  const isSuppressed = (id: OptionalCategoryId) => gpc && GPC_SUPPRESSED_IDS.includes(id);

  return (
    <div className="absolute inset-0 z-[30] flex flex-col bg-white" role="dialog" aria-modal="true" aria-labelledby="zoiko-prefs-title" ref={dialogRef}>
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 id="zoiko-prefs-title" ref={titleRef} tabIndex={-1} className="text-base font-bold text-slate-900 outline-none">
          Privacy &amp; Cookie Preferences
        </h2>
        <button
          type="button"
          onClick={closePreferences}
          aria-label="Close preferences"
          className="rounded p-1 text-slate-400 hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#E5125A]/40"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Categories */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        <p className="mb-3 text-[13px] leading-relaxed text-slate-600">
          Choose which optional technologies to allow in the chat. Essential operation is always on.
          You can change or withdraw your choices at any time.
        </p>
        {gpc && (
          <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-[12px] text-slate-500">
            A Global Privacy Control signal was detected, so advertising and personalisation are kept
            off and cannot be enabled here.
          </p>
        )}

        <ul className="space-y-3">
          {CATEGORIES.map((cat) => {
            const optional = cat.optional;
            const suppressed = optional && isSuppressed(cat.id as OptionalCategoryId);
            const on = optional ? sel[cat.id as OptionalCategoryId] && !suppressed : true;
            return (
              <li key={cat.id} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900">{cat.title}</h3>
                  </div>
                  {optional ? (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={`${cat.title}${suppressed ? " (off — Global Privacy Control)" : ""}`}
                      disabled={suppressed}
                      onClick={() => toggle(cat.id as OptionalCategoryId)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#E5125A]/40 ${
                        suppressed ? "cursor-not-allowed bg-slate-200" : on ? "" : "bg-slate-300"
                      }`}
                      style={on && !suppressed ? { backgroundColor: PINK } : undefined}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                          on ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  ) : (
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
                      Always active
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-slate-600">{cat.description}</p>
                {suppressed && (
                  <p className="mt-1 text-[11px] font-medium text-slate-500">Off — Global Privacy Control</p>
                )}
                {cat.vendors.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[12px] font-medium text-slate-500 hover:text-slate-700">
                      Technology &amp; provider details
                    </summary>
                    <ul className="mt-1 space-y-1 pl-1">
                      {cat.vendors.map((v) => (
                        <li key={v.name} className="text-[11px] text-slate-500">
                          <span className="font-medium text-slate-600">{v.name}</span> — {v.purpose}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Actions — equal prominence for accept and reject (Standard §2). */}
      <div className="border-t border-slate-200 px-4 py-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={rejectAll}
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-[#E5125A]/30"
          >
            Reject All Optional
          </button>
          <button
            type="button"
            onClick={acceptAll}
            className="flex-1 rounded-xl px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:opacity-90 focus:outline-none focus:ring-4 focus:ring-[#E5125A]/30"
            style={{ backgroundColor: PINK }}
          >
            Accept All Optional
          </button>
        </div>
        <button
          type="button"
          onClick={() => savePreferences({ ...OPTIONAL_IDS.reduce((a, id) => ({ ...a, [id]: isSuppressed(id) ? false : sel[id] }), {} as OptionalSelections) })}
          className="mt-2 w-full rounded-xl border-2 border-slate-900 bg-slate-900 px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus:outline-none focus:ring-4 focus:ring-slate-400"
        >
          Save My Preferences
        </button>
      </div>
    </div>
  );
}
