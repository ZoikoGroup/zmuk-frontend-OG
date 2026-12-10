"use client";

/**
 * Report lost or stolen — FRONTEND_GUIDE_Replace-SIM-and-Lost-Stolen §4 (CTO V1.2).
 *
 *  - Every word of status comes from the backend `message` (the CTO's approved copy).
 *  - "Barred" only when `bar_status === "BARRED"`. A click or a ticket is not a bar.
 *  - The contact route is ALWAYS visible, even if no line could be loaded (rule 8).
 *  - Nothing here is stored in localStorage / sessionStorage / URLs / console.
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Loader2, LogOut, Phone, ShieldAlert, X } from "lucide-react";

import { getLines, Line } from "../add-new-number/addLineApi";
import {
  ContactRoute,
  FALLBACK_CONTACT,
  HelpError,
  IncidentHelp,
  IncidentReason,
  SecurityIncident,
  getIncident,
  reportIncident,
  signOutEverywhere,
} from "../../services/simReplaceApi";
import { SimChangeError } from "../../services/simChangeApi";
import { LOST_SIM_COPY } from "../../config/lostSimContact";

const POLL_MS = 30_000;

function formatLineNumber(msisdn?: string | null): string {
  if (!msisdn) return "Number pending";
  let s = String(msisdn).replace(/\D/g, "");
  if (s.startsWith("44")) s = "0" + s.slice(2);
  if (s.length === 11 && s.startsWith("0")) return `${s.slice(0, 5)} ${s.slice(5)}`;
  return String(msisdn);
}

/** Contact Us page + phone line + hours. Always rendered on lost/stolen screens. */
export function ContactRouteBox({ contact }: { contact?: ContactRoute | null }) {
  const c = contact || FALLBACK_CONTACT;
  return (
    <div className="p-3 rounded-xl bg-white border border-amber-200 text-xs text-[#0D1935] leading-5">
      <p className="font-bold flex items-center gap-1.5">
        <Phone className="w-3.5 h-3.5 text-[#D92D20]" /> Contact our team
      </p>
      <p className="mt-1">
        <a href={`tel:${c.tel || c.phone.replace(/[^\d+]/g, "")}`} className="underline font-semibold text-sm">
          {c.phone}
        </a>
      </p>
      <p className="text-[#5E6E8C]">{c.hours}</p>
      {c.bank_holidays && <p className="text-[#5E6E8C]">{c.bank_holidays}</p>}
      <p className="text-[#5E6E8C]">{c.after_hours || c.after_hours_note || FALLBACK_CONTACT.after_hours_note}</p>
      <p className="mt-1 text-[#5E6E8C]">
        General enquiries (not urgent):{" "}
        <a href={c.url} className="underline font-semibold" target="_blank" rel="noopener noreferrer">
          Contact Us page
        </a>
      </p>
    </div>
  );
}

/** One open report on one line. */
export function IncidentCard({
  incident,
  compact = false,
}: {
  incident: SecurityIncident;
  compact?: boolean;
}) {
  const barred = incident.bar_status === "BARRED";
  const restored = incident.bar_status === "RESTORED";
  return (
    <div
      className={`p-4 rounded-2xl border space-y-3 ${
        restored ? "bg-[#E8F6EE] border-[#A6F4C5]" : "bg-[#FFF7ED] border-[#F5D3B8]"
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 bg-[#D92D20] rounded-[10px] flex items-center justify-center shrink-0">
          <ShieldAlert className="w-4 h-4 text-white" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-[#0D1935]">
            Lost or stolen report · {incident.msisdn_masked}
          </p>
          <p className="text-[11px] text-[#5E6E8C]">Reference {incident.reference}</p>
          {/* Backend wording, word for word. */}
          <p aria-live="polite" className="mt-2 text-sm text-[#0D1935] leading-5">
            {incident.message}
          </p>
          {(barred || restored) && incident.billing_message && (
            <p className="mt-2 text-xs text-[#3B4A68] leading-5">{incident.billing_message}</p>
          )}
        </div>
      </div>

      {/* Pending (or barred): the contact route stays on screen. Restored needs no urgent call. */}
      {!restored && <ContactRouteBox contact={incident.contact} />}

      {incident.replacement_case_id && !compact && (
        <Link
          href={`/dashboard/sim-and-esim/replace?case=${encodeURIComponent(incident.replacement_case_id)}`}
          className="inline-block text-xs font-bold underline text-[#B9154B]"
        >
          View your replacement request
        </Link>
      )}
    </div>
  );
}

/**
 * Status banners for every line with an open report. Renders nothing when there are none
 * (or when status can't be loaded: the "Report lost or stolen" entry is separate and always there).
 */
export function IncidentBanners({ refreshKey = 0 }: { refreshKey?: number }) {
  const [incidents, setIncidents] = useState<SecurityIncident[]>([]);
  const linesRef = useRef<Line[]>([]);

  const load = useCallback(async () => {
    try {
      if (linesRef.current.length === 0) {
        const data = await getLines();
        linesRef.current = Array.isArray(data?.lines) ? data.lines : [];
      }
      const found = await Promise.all(linesRef.current.map((l) => getIncident(l.id).catch(() => null)));
      setIncidents(found.map((r) => r?.incident ?? null).filter((i): i is SecurityIncident => !!i));
    } catch {
      /* status unavailable: the report entry still works */
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const t = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      load();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [load, refreshKey]);

  if (incidents.length === 0) return null;
  return (
    <div className="space-y-3">
      {incidents.map((i) => (
        <IncidentCard key={i.reference} incident={i} />
      ))}
    </div>
  );
}

const REASONS: { value: IncidentReason; label: string }[] = [
  { value: "lost", label: "My phone or SIM is lost" },
  { value: "stolen", label: "My phone or SIM was stolen" },
  { value: "suspected_fraud", label: "I suspect fraud on my SIM" },
];

/**
 * "Report lost or stolen" pop-up. Opens on every page that offers the entry.
 * No password and no SMS code: the SIM may be in someone else's hands (V1.2 §6).
 */
export function LostStolenModal({
  isOpen,
  onClose,
  onReported,
}: {
  isOpen: boolean;
  onClose: () => void;
  onReported?: () => void;
}) {
  const [lines, setLines] = useState<Line[]>([]);
  const [linesState, setLinesState] = useState<"loading" | "ok" | "failed">("loading");
  const [lineId, setLineId] = useState("");
  const [existing, setExisting] = useState<SecurityIncident | null>(null);
  const [checking, setChecking] = useState(false);
  // From the backend `help` block. Unknown / failed = treat as assisted only (self-reporting is off by default).
  const [help, setHelp] = useState<IncidentHelp | null>(null);

  const [reason, setReason] = useState<IncidentReason | "">("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SimChangeError | null>(null);
  const [done, setDone] = useState<SecurityIncident | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  // Load the customer's lines each time the pop-up opens.
  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    (async () => {
      setLinesState("loading");
      setDone(null);
      setError(null);
      setExisting(null);
      setHelp(null);
      setReason("");
      setConfirm(false);
      try {
        const data = await getLines();
        if (!alive) return;
        const l = Array.isArray(data?.lines) ? data.lines : [];
        setLines(l);
        setLineId((l.find((x) => x.status === "active") || l[0])?.id || "");
        setLinesState(l.length > 0 ? "ok" : "failed");
      } catch {
        if (alive) {
          setLines([]);
          setLinesState("failed");
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [isOpen]);

  // Is a report already open on the chosen line?
  useEffect(() => {
    if (!isOpen || !lineId) return;
    let alive = true;
    (async () => {
      setChecking(true);
      try {
        const r = await getIncident(lineId);
        if (alive) {
          setExisting(r?.incident ?? null);
          setHelp(r?.help ?? null);
        }
      } catch (err) {
        if (alive) {
          setExisting(null);
          setHelp((err as HelpError)?.help ?? null);
        }
      } finally {
        if (alive) setChecking(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [isOpen, lineId]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lineId || !reason || !confirm) return;
    setBusy(true);
    setError(null);
    try {
      // 201 = created, 200 = already open: both are shown the same way (not an error).
      const r = await reportIncident(lineId, reason);
      if (r.help) setHelp(r.help);
      setDone(r.incident);
      onReported?.();
    } catch (err) {
      // 403 ASSISTED_ONLY: self-reporting is switched off. Show the assisted route, not an error.
      if (err instanceof SimChangeError && err.status === 403 && err.code === "ASSISTED_ONLY") {
        const h = (err as HelpError).help;
        setHelp({
          self_report_available: false,
          assisted_message: err.message || h?.assisted_message || LOST_SIM_COPY.assistedOnly,
          not_recorded_message: h?.not_recorded_message || LOST_SIM_COPY.notRecorded,
          contact: h?.contact || FALLBACK_CONTACT,
        });
        setBusy(false);
        return;
      }
      // Not recorded (network failure or server error): the handoff's approved wording, not a guess.
      // 4xx (e.g. 429 report limit) keep the backend message, which carries the phone number.
      const notRecorded = !(err instanceof SimChangeError) || err.status === 0 || err.status >= 500;
      setError(
        notRecorded
          ? new SimChangeError(
              err instanceof SimChangeError ? err.status : 0,
              "NOT_RECORDED",
              (err as HelpError)?.help?.not_recorded_message || LOST_SIM_COPY.notRecorded,
              undefined,
              err instanceof SimChangeError ? err.correlationId : undefined
            )
          : (err as SimChangeError)
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSignOutAll = async () => {
    setSigningOut(true);
    setSignOutError(null);
    try {
      await signOutEverywhere();
      // This browser is signed out too.
      localStorage.removeItem("zoiko_token");
      localStorage.removeItem("zoiko_user");
      window.location.href = "/login";
    } catch (err) {
      setSignOutError(err instanceof SimChangeError ? err.message : "We couldn't sign you out. Please try again.");
      setSigningOut(false);
    }
  };

  const shown = done || existing;
  const canSelfReport = help?.self_report_available === true;
  const contact = help?.contact || null;
  const btnPrimary =
    "px-4 py-2.5 rounded-xl bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-bold transition cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D1935]";
  const btnGhost =
    "px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#0D1935] text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D1935]";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lost-stolen-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-slate-100 flex flex-col gap-4 relative"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 pr-8">
          <div className="w-11 h-11 rounded-2xl bg-red-100 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-red-600" />
          </div>
          <div>
            <h3 id="lost-stolen-title" className="text-lg font-bold text-[#0D1935]">
              Report lost or stolen
            </h3>
            <p className="text-xs text-slate-500">Contact our team from another phone if yours is lost or stolen.</p>
          </div>
        </div>

        {/* Loading */}
        {linesState === "loading" && (
          <p role="status" className="text-sm text-[#5E6E8C] flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading your lines…
          </p>
        )}

        {/* Lines couldn't be loaded: the contact route is always available (rule 8). */}
        {linesState === "failed" && (
          <div className="space-y-3">
            <p role="alert" className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-5">
              {LOST_SIM_COPY.assistedOnly}
            </p>
            <ContactRouteBox />
          </div>
        )}

        {/* An open report (just made, or already there) */}
        {linesState === "ok" && shown && (
          <div className="space-y-3">
            <IncidentCard incident={shown} compact />

            {done && (
              <div className="p-3.5 rounded-xl bg-[#F6F7FA] border border-[#ECEFF5] text-xs text-[#0D1935] leading-5 space-y-2">
                <p className="font-bold">Sign out of all devices</p>
                <p>
                  If someone has your phone, they may also be signed in to MyZoiko on it. Signing out everywhere
                  signs you out on every device, including this one, and you&apos;ll log in again.
                </p>
                {signOutError && (
                  <p role="alert" className="text-red-700">
                    {signOutError}
                  </p>
                )}
                <button type="button" className={btnGhost} onClick={handleSignOutAll} disabled={signingOut}>
                  {signingOut ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
                  Sign out of all devices
                </button>
              </div>
            )}

            <div className="flex justify-end">
              <button type="button" className={btnGhost} onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        )}

        {linesState === "ok" && !shown && checking && (
          <p role="status" className="text-sm text-[#5E6E8C] flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Checking…
          </p>
        )}

        {/* Self-reporting is off: no form. Assisted message + contact options (guide §4.0 / §4.1). */}
        {linesState === "ok" && !shown && !checking && !canSelfReport && (
          <div className="space-y-3">
            <p className="text-sm text-[#0D1935] leading-6">{help?.assisted_message || LOST_SIM_COPY.assistedOnly}</p>
            <ContactRouteBox contact={contact} />
            <div className="flex justify-end">
              <button type="button" className={btnGhost} onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        )}

        {/* The report form (only when the backend says self-reporting is available) */}
        {linesState === "ok" && !shown && canSelfReport && (
          <form onSubmit={submit} className="space-y-4">
            {lines.length > 1 && (
              <div>
                <label htmlFor="ls-line" className="block text-xs font-semibold text-[#0D1935] mb-1">
                  Which line?
                </label>
                <select
                  id="ls-line"
                  value={lineId}
                  onChange={(e) => setLineId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-[#0D1935] focus:outline-none focus:border-[#E01C5B]"
                >
                  {lines.map((l) => (
                    <option key={l.id} value={l.id}>
                      {formatLineNumber(l.msisdn)}
                      {l.plan?.name ? ` · ${l.plan.name}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {lines.length === 1 && (
              <p className="text-xs text-[#5E6E8C]">Line: {formatLineNumber(lines[0].msisdn)}</p>
            )}

            <fieldset className="space-y-2">
              <legend className="text-xs font-bold text-[#0D1935] uppercase tracking-wider mb-1">
                What happened?
              </legend>
              {REASONS.map((r) => (
                <label key={r.value} className="flex items-center gap-2.5 text-sm text-[#0D1935] cursor-pointer">
                  <input
                    type="radio"
                    name="ls-reason"
                    value={r.value}
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                    className="w-4 h-4 accent-[#D92D20]"
                  />
                  <span>{r.label}</span>
                </label>
              ))}
            </fieldset>

            <label className="flex items-start gap-2.5 text-xs text-[#0D1935] leading-5 cursor-pointer">
              <input
                type="checkbox"
                checked={confirm}
                onChange={(e) => setConfirm(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[#D92D20]"
              />
              <span>I want to report this SIM lost or stolen.</span>
            </label>

            {error && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 leading-5">
                <p className="font-semibold">{error.message}</p>
                {error.correlationId && <p className="mt-0.5 text-red-700/80">Reference: {error.correlationId}</p>}
              </div>
            )}

            {/* Always visible: a report on its own does not bar the SIM. */}
            <ContactRouteBox contact={contact} />

            <div className="flex gap-2 justify-end">
              <button type="button" className={btnGhost} onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className={btnPrimary} disabled={!lineId || !reason || !confirm || busy || checking}>
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Report lost or stolen
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
