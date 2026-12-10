"use client";

/**
 * Replace this SIM — FRONTEND_GUIDE_Replace-SIM-and-Lost-Stolen (CT-004).
 *
 * This replaces the old fake flow (invented case numbers, tracking numbers, prices, a verification
 * code that was never checked, and dummy customer data). Rules followed here:
 *  - status text = the backend `message`; buttons only from `allowed_actions`
 *  - reasons shown from the options call: `available` -> form, `requires_assistance` -> contact route,
 *    otherwise the first `blocked_reasons[].message`
 *  - nothing about these cases goes in storage / URLs / logs; no ICCID is ever asked for
 *  - Idempotency-Key on create (reused on retry); polling at most every 30 s while the page is visible
 *  - the "Report lost or stolen" entry and the contact route are always on screen
 */

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Headphones,
  Info,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Truck,
} from "lucide-react";

import DashboardSidebar from "../../components/DashboardSidebar";
import DashboardTopNav from "../../components/DashboardTopNav";
import { BoosterModal, ComparePlansModal } from "../../components/DashboardModals";
import { ContactRouteBox, IncidentBanners, LostStolenModal } from "../../components/LostStolen";
import { getLines, Line } from "../../add-new-number/addLineApi";
import {
  OFF_TRACK_STATUSES,
  PHYSICAL_SUBSTEP,
  ESIM_SUBSTEP,
  CONSENT_TEXT,
  SimChangeError,
  TRACKER_STEPS,
  trackerStep,
} from "../../../services/simChangeApi";
import {
  REASON_LABEL,
  ReplacementAddress,
  ReplacementCase,
  ReplacementDevice,
  ReplacementOptions,
  ReplacementQuote,
  ReplacementReasonKey,
  ReplacementReasonOption,
  cancelReplacement,
  confirmReplacement,
  confirmReplacementReceipt,
  createReplacement,
  getReplacement,
  getReplacementOptions,
  listReplacements,
  newReplacementKey,
  postReplacementQuote,
  reportReplacementInstalled,
  reportReplacementUnauthorised,
} from "../../../services/simReplaceApi";

const POLL_MS = 30_000;
const SUPPORT_HREF = "/dashboard/support";

type Panel = "confirm" | "cancel" | "receipt" | "report" | null;

const card =
  "p-5 sm:p-6 bg-white rounded-[20px] border border-[#E5E8EF] shadow-[0px_2px_8px_0px_rgba(18,27,52,0.03)]";
const btnPrimary =
  "px-4 py-2.5 rounded-xl bg-[#E01C5B] hover:bg-[#c8164f] text-white text-xs font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D1935]";
const btnGhost =
  "px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#0D1935] text-xs font-semibold transition cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D1935]";
const inputCls =
  "w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-[#0D1935] focus:outline-none focus:border-[#E01C5B]";

const EMPTY_ADDRESS: ReplacementAddress = { line1: "", line2: "", town: "", county: "", postcode: "" };

function formatLineNumber(msisdn?: string | null): string {
  if (!msisdn) return "Number pending";
  let s = String(msisdn).replace(/\D/g, "");
  if (s.startsWith("44")) s = "0" + s.slice(2);
  if (s.length === 11 && s.startsWith("0")) return `${s.slice(0, 5)} ${s.slice(5)}`;
  return String(msisdn);
}

function toError(e: unknown): SimChangeError {
  return e instanceof SimChangeError
    ? e
    : new SimChangeError(0, "ERROR", "Something went wrong. Please try again.");
}

function ErrorBox({ err }: { err: SimChangeError | null }) {
  if (!err) return null;
  return (
    <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 leading-5">
      <p className="font-semibold">{err.message}</p>
      {err.correlationId && <p className="mt-0.5 text-red-700/80">Reference: {err.correlationId}</p>}
      {err.status === 503 && <p className="mt-0.5">Please try again later.</p>}
    </div>
  );
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2.5 text-sm text-[#0D1935] cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 accent-[#E01C5B]"
      />
      <span>{label}</span>
    </label>
  );
}

function ReplaceSimInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // ── Layout & nav ──
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarTab, setSidebarTab] = useState("sim-esim");
  const [navSearch, setNavSearch] = useState("");
  const [userName, setUserName] = useState("Account Holder");
  const [boosterOpen, setBoosterOpen] = useState(false);
  const [comparePlansOpen, setComparePlansOpen] = useState(false);
  const [lostOpen, setLostOpen] = useState(false);
  const [incidentRefresh, setIncidentRefresh] = useState(0);

  // ── Lines ──
  const [lines, setLines] = useState<Line[]>([]);
  const [lineId, setLineId] = useState("");
  const [linesLoading, setLinesLoading] = useState(true);
  const [linesFailed, setLinesFailed] = useState(false);

  // ── Options / case ──
  const [options, setOptions] = useState<ReplacementOptions | null>(null);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [optionsError, setOptionsError] = useState<SimChangeError | null>(null);
  const [activeCase, setActiveCase] = useState<ReplacementCase | null>(null);
  const [pastCases, setPastCases] = useState<ReplacementCase[]>([]);

  // ── Request form ──
  const [selectedReason, setSelectedReason] = useState<ReplacementReasonKey | "">("");
  const [device, setDevice] = useState<ReplacementDevice>({});
  const [address, setAddress] = useState<ReplacementAddress>(EMPTY_ADDRESS);
  const [quote, setQuote] = useState<ReplacementQuote | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [formError, setFormError] = useState<SimChangeError | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const idemRef = useRef<{ key: string; sig: string } | null>(null);

  // ── Case action panels ──
  const [panel, setPanel] = useState<Panel>(null);
  const [reportNote, setReportNote] = useState("");
  const [actionError, setActionError] = useState<SimChangeError | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleLogout = () => {
    localStorage.removeItem("zoiko_token");
    localStorage.removeItem("zoiko_user");
    router.push("/login");
  };

  // ── Load user name + lines (+ a case opened from a lost/stolen banner) ──
  useEffect(() => {
    (async () => {
      await null; // state is set after this point, not synchronously in the effect body
      try {
        const raw = localStorage.getItem("zoiko_user");
        if (raw) {
          const u = JSON.parse(raw);
          if (u.first_name || u.username) {
            setUserName(`${u.first_name || u.username} ${u.last_name || ""}`.trim());
          }
        }
      } catch {}

      try {
        const data = await getLines();
        const l = Array.isArray(data?.lines) ? data.lines : [];
        setLines(l);
        const param = searchParams?.get("line") || "";
        const pick = l.find((x) => x.id === param) || l.find((x) => x.status === "active") || l[0];
        setLineId(pick?.id || "");
        setLinesFailed(l.length === 0);
      } catch {
        setLines([]);
        setLinesFailed(true);
      } finally {
        setLinesLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetForm = () => {
    setSelectedReason("");
    setDevice({});
    setAddress(EMPTY_ADDRESS);
    setQuote(null);
    setConsent(false);
    setFormError(null);
    setFieldErrors({});
    setPanel(null);
    setActionError(null);
    idemRef.current = null;
  };

  const loadOptions = useCallback(
    async (id: string, caseParam?: string) => {
      if (!id) return;
      await null; // keeps the state resets below out of the calling effect's synchronous body
      setOptionsLoading(true);
      setOptionsError(null);
      setActiveCase(null);
      resetForm();
      try {
        const opts = await getReplacementOptions(id);
        setOptions(opts);
        const wanted = caseParam || opts.open_case_id;
        if (wanted) {
          try {
            setActiveCase(await getReplacement(wanted));
          } catch {}
        }
      } catch (e) {
        setOptions(null);
        setOptionsError(toError(e));
      } finally {
        setOptionsLoading(false);
      }
      listReplacements()
        .then((r) => setPastCases(r.slice(0, 20)))
        .catch(() => setPastCases([]));
    },
    []
  );

  useEffect(() => {
    if (lineId) void Promise.resolve().then(() => loadOptions(lineId, searchParams?.get("case") || undefined));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineId, loadOptions]);

  // ── Poll the open case (≤ every 30 s, only while visible) ──
  const caseId = activeCase?.case_id;
  const caseIsTerminal = activeCase && ["CLOSED", "CANCELLED", "FAILED"].includes(activeCase.status);
  useEffect(() => {
    if (!caseId || caseIsTerminal) return;
    const t = setInterval(async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      try {
        setActiveCase(await getReplacement(caseId));
      } catch {}
    }, POLL_MS);
    return () => clearInterval(t);
  }, [caseId, caseIsTerminal]);

  // ── Form helpers ──
  const currentType = options?.current_type;
  const deviceReady =
    currentType === "esim"
      ? Boolean(device.device_esim_compatible && device.device_unlocked && device.wifi_available)
      : currentType === "psim"
      ? Boolean(device.device_takes_physical_sim)
      : false;
  const deviceBody = (): ReplacementDevice =>
    currentType === "esim"
      ? { device_esim_compatible: true, device_unlocked: true, wifi_available: true }
      : { device_takes_physical_sim: true };

  const onDeviceChange = (patch: ReplacementDevice) => {
    setDevice((d) => ({ ...d, ...patch }));
    setQuote(null);
    setConsent(false);
  };
  const onAddressChange = (patch: Partial<ReplacementAddress>) => {
    setAddress((a) => ({ ...a, ...patch }));
    setFieldErrors({});
  };

  const handleGetQuote = async () => {
    if (!options || !selectedReason || !deviceReady) return;
    setBusy("quote");
    setFormError(null);
    try {
      setQuote(await postReplacementQuote(options.line_id, selectedReason, deviceBody()));
    } catch (e) {
      setFormError(toError(e));
    } finally {
      setBusy(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!options || !selectedReason || !quote || !consent) return;

    const body = {
      reason: selectedReason,
      device: deviceBody(),
      quote, // the signed quote, unchanged
      consent: { accepted: true as const, wording_version: quote.consent_wording_version },
      ...(currentType === "psim" ? { delivery_address: address } : {}),
    };

    // One key per form session; a changed form gets a new key (retries reuse it).
    const sig = JSON.stringify(body);
    if (!idemRef.current || idemRef.current.sig !== sig) {
      idemRef.current = { key: newReplacementKey(), sig };
    }

    setBusy("create");
    setFormError(null);
    setFieldErrors({});
    try {
      const created = await createReplacement(options.line_id, body, idemRef.current.key);
      setActiveCase(created);
      listReplacements()
        .then((r) => setPastCases(r.slice(0, 20)))
        .catch(() => {});
    } catch (err) {
      const se = toError(err);
      if (se.code === "INVALID_ADDRESS" && se.errors) setFieldErrors(se.errors);
      if (se.code === "QUOTE_EXPIRED" || se.code === "QUOTE_CHANGED" || se.code === "CONSENT_OUTDATED") {
        setQuote(null);
        setConsent(false);
      }
      if (se.code === "IDEMPOTENCY_KEY_REUSED") idemRef.current = null;
      setFormError(se);
    } finally {
      setBusy(null);
    }
  };

  // ── Case actions ──
  const runAction = async (name: string, fn: () => Promise<ReplacementCase>, okMsg?: string) => {
    setBusy(name);
    setActionError(null);
    try {
      const updated = await fn();
      setActiveCase(updated);
      setPanel(null);
      setReportNote("");
      if (okMsg) showToast(okMsg);
    } catch (e) {
      const se = toError(e);
      if (se.code === "CASE_CHANGED" && activeCase) {
        try {
          setActiveCase(await getReplacement(activeCase.case_id));
        } catch {}
      }
      setActionError(se);
    } finally {
      setBusy(null);
    }
  };

  const refreshCase = async () => {
    if (!activeCase) return;
    setBusy("refresh");
    try {
      setActiveCase(await getReplacement(activeCase.case_id));
    } catch (e) {
      setActionError(toError(e));
    } finally {
      setBusy(null);
    }
  };

  const allowed = (a: string) => Boolean(activeCase?.allowed_actions?.includes(a as never));
  const currentLine = lines.find((l) => l.id === lineId) || null;
  const contact = options?.contact;

  // ───────────────────────── Reasons (no open case) ─────────────────────────
  const renderReasons = () => {
    if (!options) return null;
    const reasons = options.reasons || [];
    const anyAvailable = reasons.some((r) => r.available);
    const reasonHelp = (r: ReplacementReasonOption) => {
      if (r.available) return null;
      const first = r.blocked_reasons?.[0]?.message;
      return (
        <>
          {r.requires_assistance && (
            <p className="font-semibold text-[#0D1935]">Contact us to arrange a replacement.</p>
          )}
          {first && <p>{first}</p>}
        </>
      );
    };

    return (
      <div className={`${card} space-y-4`}>
        <div>
          <h2 className="text-lg font-bold text-[#0D1935]">Replace this SIM</h2>
          <p className="mt-1 text-xs text-[#5E6E8C] leading-5">
            You&apos;ll get a new SIM of the same type ({options.current_type === "esim" ? "eSIM" : "physical SIM"}).
            You keep your number and plan.
          </p>
          <p className="mt-1 text-xs text-[#5E6E8C]">{options.msisdn_masked}</p>
        </div>

        {options.mode === "off" && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2 leading-5">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            Replacement SIMs can&apos;t be requested online right now. Please contact us.
          </div>
        )}

        {!options.replacement_stock_available && anyAvailable && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2 leading-5">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            Replacement SIMs are limited right now; our team will contact you.
          </div>
        )}

        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {reasons.map((r) => {
            const label = REASON_LABEL[r.reason] || { title: r.reason, desc: "" };
            const selected = selectedReason === r.reason;
            return (
              <li
                key={r.reason}
                className={`p-4 rounded-xl border-2 flex flex-col gap-2 ${
                  selected ? "border-[#E01C5B] bg-pink-50/20" : "border-slate-200 bg-white"
                }`}
              >
                <p className="text-sm font-bold text-[#0D1935]">{label.title}</p>
                <p className="text-xs text-slate-500 leading-4">{label.desc}</p>
                {r.available ? (
                  <button
                    type="button"
                    className={`${btnPrimary} w-fit mt-1`}
                    aria-pressed={selected}
                    onClick={() => {
                      setSelectedReason(r.reason);
                      setQuote(null);
                      setConsent(false);
                      setFormError(null);
                    }}
                  >
                    {selected ? "Selected" : "Request a replacement"}
                  </button>
                ) : (
                  <div className="text-xs text-[#3B4A68] leading-5 space-y-1 mt-1">{reasonHelp(r)}</div>
                )}
              </li>
            );
          })}
        </ul>

        {options.open_case_id && !activeCase && (
          <button
            type="button"
            className={btnPrimary}
            onClick={async () => {
              try {
                setActiveCase(await getReplacement(options.open_case_id!));
              } catch (e) {
                setFormError(toError(e));
              }
            }}
          >
            View your open request
          </button>
        )}

        {/* Lost / stolen / other are arranged by our team: the contact route stays on screen. */}
        {(!anyAvailable || reasons.some((r) => !r.available && r.requires_assistance)) && (
          <ContactRouteBox contact={contact} />
        )}
      </div>
    );
  };

  // ───────────────────────── Request form (reason chosen) ─────────────────────────
  const renderForm = () => {
    if (!options || !selectedReason) return null;
    const isEsim = options.current_type === "esim";
    return (
      <form onSubmit={handleCreate} className={`${card} space-y-5`}>
        <div>
          <h2 className="text-lg font-bold text-[#0D1935]">Request a replacement</h2>
          <p className="mt-1 text-xs text-[#5E6E8C]">{REASON_LABEL[selectedReason]?.title}</p>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs font-bold text-[#0D1935] uppercase tracking-wider mb-1">About your phone</legend>
          {isEsim ? (
            <>
              <Check label="My phone supports eSIM" checked={!!device.device_esim_compatible} onChange={(v) => onDeviceChange({ device_esim_compatible: v })} />
              <Check label="My phone is unlocked" checked={!!device.device_unlocked} onChange={(v) => onDeviceChange({ device_unlocked: v })} />
              <Check label="I have Wi-Fi available" checked={!!device.wifi_available} onChange={(v) => onDeviceChange({ wifi_available: v })} />
            </>
          ) : (
            <Check label="My phone takes a physical SIM" checked={!!device.device_takes_physical_sim} onChange={(v) => onDeviceChange({ device_takes_physical_sim: v })} />
          )}
        </fieldset>

        {!isEsim && (
          <fieldset className="space-y-3">
            <legend className="text-xs font-bold text-[#0D1935] uppercase tracking-wider mb-1">UK delivery address</legend>
            <p className="text-[11px] text-[#5E6E8C]">
              We only deliver to UK addresses. A new address gets an extra security check, so it may take longer.
            </p>
            {(
              [
                ["line1", "Address line 1"],
                ["line2", "Address line 2 (optional)"],
                ["town", "Town / city"],
                ["county", "County (optional)"],
                ["postcode", "Postcode"],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <label htmlFor={`addr-${k}`} className="block text-xs font-semibold text-[#0D1935] mb-1">
                  {label}
                </label>
                <input
                  id={`addr-${k}`}
                  value={address[k]}
                  autoComplete="off"
                  onChange={(e) => onAddressChange({ [k]: e.target.value })}
                  aria-invalid={fieldErrors[k] ? true : undefined}
                  className={inputCls}
                />
                {fieldErrors[k] && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {fieldErrors[k]}
                  </p>
                )}
              </div>
            ))}
          </fieldset>
        )}

        {!quote ? (
          <div>
            <button type="button" className={btnPrimary} disabled={!deviceReady || busy === "quote"} onClick={handleGetQuote}>
              {busy === "quote" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Continue
            </button>
            {!deviceReady && (
              <p className="mt-2 text-[11px] text-[#5E6E8C]">Please answer the questions above to continue.</p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#F6F7FA] border border-[#ECEFF5] space-y-2">
              <p className="text-xs font-semibold text-[#0D1935]">{quote.charge.message}</p>
              {quote.requirements.length > 0 && (
                <ul className="list-disc list-inside text-xs text-[#3B4A68] space-y-0.5">
                  {quote.requirements.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#0D1935] leading-5 cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[#E01C5B]"
              />
              <span>{CONSENT_TEXT}</span>
            </label>

            <button type="submit" className={btnPrimary} disabled={!consent || busy === "create"}>
              {busy === "create" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Request a replacement
            </button>
          </div>
        )}

        <ErrorBox err={formError} />
        {formError?.code === "REQUEST_IN_PROGRESS" && (
          <button type="button" className={btnGhost} onClick={() => lineId && loadOptions(lineId)}>
            Check my requests
          </button>
        )}
      </form>
    );
  };

  // ───────────────────────── Tracker ─────────────────────────
  const renderTracker = (c: ReplacementCase) => {
    const step = trackerStep(c.status);
    const offTrack = OFF_TRACK_STATUSES.has(c.status);
    const reasonTitle = c.replacement_reason
      ? REASON_LABEL[c.replacement_reason as ReplacementReasonKey]?.title
      : null;
    return (
      <div className={card}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-lg font-bold text-[#0D1935]">Replace this SIM</h2>
            <p className="text-xs text-[#5E6E8C]">
              {c.msisdn_masked}
              {reasonTitle ? ` · ${reasonTitle}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800 border border-slate-200">
              {c.status_label}
            </span>
            <button
              type="button"
              onClick={refreshCase}
              disabled={busy === "refresh"}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              title="Refresh status"
              aria-label="Refresh status"
            >
              <RefreshCw className={`w-4 h-4 ${busy === "refresh" ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Backend message = status text. Polite live region for screen readers. */}
        <p aria-live="polite" className="mt-3 p-3.5 rounded-xl bg-[#F6F7FA] border border-[#ECEFF5] text-sm text-[#0D1935] leading-5">
          {c.message}
        </p>
        <p className="mt-2 text-xs text-[#5E6E8C]">
          {c.action_owner === "customer" ? "Waiting for you" : "We're working on it"}
        </p>

        {!offTrack && (
          <ol className="mt-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
            {TRACKER_STEPS.map((label, i) => {
              const done = step !== null && i < step;
              const current = step === i;
              return (
                <li
                  key={label}
                  aria-current={current ? "step" : undefined}
                  className={`p-2.5 rounded-xl border text-[11px] font-semibold leading-4 ${
                    current
                      ? "border-[#E01C5B] bg-[#FAF1F4] text-[#B9154B]"
                      : done
                      ? "border-[#A6F4C5] bg-[#E8F6EE] text-[#15803D]"
                      : "border-slate-200 text-slate-500"
                  }`}
                >
                  <span className="block">
                    {i + 1}. {label}
                  </span>
                  <span className="block font-normal">{current ? "In progress" : done ? "Completed" : "Not started"}</span>
                </li>
              );
            })}
          </ol>
        )}

        {offTrack && (
          <div className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2 leading-5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">{c.status_label}</p>
              {c.status === "RECONCILIATION_REQUIRED" && <p>Please don&apos;t submit another request.</p>}
              <Link href={SUPPORT_HREF} className="underline font-semibold">
                Contact support
              </Link>
            </div>
          </div>
        )}

        {c.to_type === "psim" && (
          <div className="mt-4 p-3.5 rounded-xl border border-slate-200 text-xs text-[#3B4A68] leading-5">
            <div className="flex items-center gap-2 font-bold text-[#0D1935]">
              <Truck className="w-4 h-4 text-[#E01C5B]" /> Your new SIM
            </div>
            <p className="mt-1">
              {c.physical_fulfilment ? PHYSICAL_SUBSTEP[c.physical_fulfilment] || c.physical_fulfilment : "Preparing"}
            </p>
            {c.delivery && (c.delivery.carrier || c.delivery.tracking_reference) && (
              <p className="mt-0.5">
                {c.delivery.carrier && <>Carrier: {c.delivery.carrier}. </>}
                {c.delivery.tracking_reference && <>Tracking: {c.delivery.tracking_reference}</>}
              </p>
            )}
            {c.new_sim_last4 && <p className="mt-0.5">New SIM ends in {c.new_sim_last4}</p>}
          </div>
        )}

        {c.to_type === "esim" && c.esim_fulfilment && (
          <div className="mt-4 p-3.5 rounded-xl border border-slate-200 text-xs text-[#3B4A68] leading-5">
            <div className="flex items-center gap-2 font-bold text-[#0D1935]">
              <Smartphone className="w-4 h-4 text-[#E01C5B]" /> Your eSIM
            </div>
            <p className="mt-1">{ESIM_SUBSTEP[c.esim_fulfilment] || c.esim_fulfilment}</p>
          </div>
        )}

        {c.charge?.message && <p className="mt-3 text-xs text-[#5E6E8C]">{c.charge.message}</p>}

        {/* Buttons straight from allowed_actions */}
        <div className="mt-4 flex flex-wrap gap-2">
          {allowed("confirm") && (
            <button type="button" className={btnPrimary} onClick={() => { setPanel("confirm"); setActionError(null); }}>
              Confirm replacement
            </button>
          )}
          {allowed("confirm_receipt") && (
            <button type="button" className={btnPrimary} onClick={() => { setPanel("receipt"); setActionError(null); }}>
              Yes, my new SIM has arrived
            </button>
          )}
          {allowed("esim_setup") && (
            <Link
              href={`/dashboard/sim-and-esim/change-type/${encodeURIComponent(c.case_id)}/esim-setup?kind=replacement`}
              className={btnPrimary}
            >
              Set up your eSIM
            </Link>
          )}
          {allowed("report_installed") && (
            <button
              type="button"
              className={btnPrimary}
              disabled={busy === "installed"}
              onClick={() => runAction("installed", () => reportReplacementInstalled(c.case_id))}
            >
              {busy === "installed" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              I&apos;ve installed my eSIM
            </button>
          )}
          {allowed("cancel") && (
            <button type="button" className={btnGhost} onClick={() => { setPanel("cancel"); setActionError(null); }}>
              Cancel request
            </button>
          )}
          {allowed("report_unauthorised") && (
            <button type="button" className={btnGhost} onClick={() => { setPanel("report"); setActionError(null); }}>
              This wasn&apos;t me
            </button>
          )}
        </div>

        {panel === "confirm" && (
          <div className="mt-4 p-4 rounded-2xl bg-[#F6F7FA] border border-[#ECEFF5] space-y-3">
            <p className="text-xs text-[#0D1935] font-semibold">{c.charge?.message}</p>
            {c.quote?.requirements?.length ? (
              <ul className="list-disc list-inside text-xs text-[#3B4A68] space-y-0.5">
                {c.quote.requirements.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            ) : null}
            <ErrorBox err={actionError} />
            {actionError?.code === "QUOTE_EXPIRED" && (
              <Link href={SUPPORT_HREF} className="text-xs underline font-semibold">
                Contact support to refresh your quote
              </Link>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                className={btnPrimary}
                disabled={!c.quote || busy === "confirm"}
                onClick={() => c.quote && runAction("confirm", () => confirmReplacement(c.case_id, c.quote!.quote_hash))}
              >
                {busy === "confirm" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm replacement
              </button>
              <button type="button" className={btnGhost} onClick={() => setPanel(null)}>
                Back
              </button>
            </div>
          </div>
        )}

        {panel === "cancel" && (
          <div className="mt-4 p-4 rounded-2xl bg-[#F6F7FA] border border-[#ECEFF5] space-y-3">
            <p className="text-xs text-[#0D1935]">Cancel this request? Your current SIM stays as it is.</p>
            <ErrorBox err={actionError} />
            <div className="flex gap-2">
              <button
                type="button"
                className={btnPrimary}
                disabled={busy === "cancel"}
                onClick={() => runAction("cancel", () => cancelReplacement(c.case_id, c.version))}
              >
                {busy === "cancel" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Yes, cancel request
              </button>
              <button type="button" className={btnGhost} onClick={() => setPanel(null)}>
                Keep request
              </button>
            </div>
          </div>
        )}

        {panel === "receipt" && (
          <div className="mt-4 p-4 rounded-2xl bg-[#F6F7FA] border border-[#ECEFF5] space-y-3">
            {/* No ICCID entry: the customer just confirms (CTO CT-004 V1.2 §5). */}
            <p className="text-xs text-[#0D1935] font-semibold">Has your new SIM arrived?</p>
            <p className="text-xs text-[#3B4A68] leading-5">
              Confirming isn&apos;t enough on its own to start the swap. Our team also checks the courier&apos;s
              tracking record before it goes ahead.
            </p>
            {c.new_sim_last4 && <p className="text-xs text-[#3B4A68]">The card we sent ends in {c.new_sim_last4}.</p>}
            <ErrorBox err={actionError} />
            {actionError?.status === 429 && (
              <Link href={SUPPORT_HREF} className="text-xs underline font-semibold">
                Please contact support
              </Link>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                className={btnPrimary}
                disabled={busy === "receipt"}
                onClick={() => runAction("receipt", () => confirmReplacementReceipt(c.case_id))}
              >
                {busy === "receipt" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Yes, my new SIM has arrived
              </button>
              <button type="button" className={btnGhost} onClick={() => setPanel(null)}>
                Back
              </button>
            </div>
          </div>
        )}

        {panel === "report" && (
          <div className="mt-4 p-4 rounded-2xl bg-[#F6F7FA] border border-[#ECEFF5] space-y-3">
            <label htmlFor="rnote" className="block text-xs font-semibold text-[#0D1935]">
              Didn&apos;t ask for this? Tell us and we&apos;ll pause it to protect your number.
            </label>
            <textarea
              id="rnote"
              rows={3}
              maxLength={1000}
              value={reportNote}
              onChange={(e) => setReportNote(e.target.value)}
              placeholder="Optional details"
              className={inputCls}
            />
            <ErrorBox err={actionError} />
            <div className="flex gap-2">
              <button
                type="button"
                className={btnPrimary}
                disabled={busy === "report"}
                onClick={() => runAction("report", () => reportReplacementUnauthorised(c.case_id, reportNote.trim() || undefined))}
              >
                {busy === "report" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Report this
              </button>
              <button type="button" className={btnGhost} onClick={() => setPanel(null)}>
                Back
              </button>
            </div>
          </div>
        )}

        {/* Held request: security support contact on the same screen */}
        {(c.status === "HOLD_FRAUD" || c.status === "HOLD_REVIEW") && <div className="mt-4"><ContactRouteBox contact={contact} /></div>}

        <p className="mt-3 text-[11px] text-[#5E6E8C] flex items-start gap-1.5">
          <Headphones className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Phone or SIM lost or stolen?{" "}
            <button type="button" onClick={() => setLostOpen(true)} className="underline font-semibold cursor-pointer">
              Report it here
            </button>
            .
          </span>
        </p>

        {caseIsTerminal && (
          <div className="mt-4">
            <button type="button" className={btnGhost} onClick={() => lineId && loadOptions(lineId)}>
              Back to options
            </button>
          </div>
        )}
      </div>
    );
  };

  // ───────────────────────── Page ─────────────────────────
  return (
    <div className="min-h-screen bg-[#F0F2F6] font-sans text-[#0D1935] p-2.5 sm:p-4 lg:p-5 w-full">
      {toast && (
        <div role="status" className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-[#0D1935] text-white px-5 py-3.5 rounded-2xl shadow-xl border border-slate-700">
          <CheckCircle2 className="w-4 h-4 text-[#1E8E5A] shrink-0" />
          <span className="text-sm font-medium">{toast}</span>
        </div>
      )}

      <div className="w-full flex flex-col lg:flex-row gap-5 items-start">
        <div className="w-full lg:w-auto lg:sticky lg:top-5 shrink-0 z-30">
          <DashboardSidebar
            activeTab={sidebarTab}
            setActiveTab={setSidebarTab}
            numbersCount={lines.length}
            collapsed={sidebarCollapsed}
            setCollapsed={setSidebarCollapsed}
            onOpenComparePlans={() => setComparePlansOpen(true)}
            onOpenBoosterModal={() => setBoosterOpen(true)}
            onOpenAddNumber={() => router.push("/dashboard/my-mobile-numbers")}
            planName={currentLine?.plan?.name}
          />
        </div>

        <div className="flex-1 w-full min-w-0 flex flex-col gap-4">
          <DashboardTopNav
            userName={userName}
            userRole="Primary subscriber"
            searchQuery={navSearch}
            setSearchQuery={setNavSearch}
            unreadNotifications={0}
            onClearNotifications={() => {}}
            onLogout={handleLogout}
            isDemo={false}
            hideDemoBadgeInHeader={true}
            customTitle="Replace your SIM"
            customSubtitle="Get a new SIM of the same type. You keep your number and plan."
          />

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <nav className="flex items-center gap-2 text-xs font-medium text-slate-500" aria-label="Breadcrumb">
              <Link href="/dashboard" className="hover:text-[#0D1935] transition">Dashboard</Link>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <Link href="/dashboard/sim-and-esim" className="hover:text-[#0D1935] transition">SIM &amp; eSIM</Link>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-[#0D1935] font-semibold">Replace your SIM</span>
            </nav>
            <Link href="/dashboard/sim-and-esim" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E01C5B] hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to SIM &amp; eSIM</span>
            </Link>
          </div>

          {/* Always reachable, even when line data fails to load (guide rule 8). */}
          <div className="w-full px-4 py-3 bg-[#FBF6F3] rounded-2xl border border-[#F5D3B8] flex items-center justify-between gap-3.5 flex-wrap">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <div className="w-10 h-10 bg-[#D92D20] rounded-xl flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#0D1935] leading-5">Phone or SIM lost or stolen?</div>
                <div className="text-xs text-[#3B4A68] leading-4 mt-0.5">
                  Report it now. You can do this even if you don&apos;t have your phone.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLostOpen(true)}
              className="h-9 px-3.5 py-2 bg-[#E01C5B] hover:bg-[#c8164f] text-white text-xs font-semibold rounded-[10px] transition cursor-pointer shrink-0"
            >
              Report lost or stolen
            </button>
          </div>

          <IncidentBanners refreshKey={incidentRefresh} />

          {lines.length > 1 && (
            <div className="max-w-md">
              <label htmlFor="line-pick" className="block text-xs font-semibold text-[#5E6E8C] mb-1">
                Line
              </label>
              <select id="line-pick" value={lineId} onChange={(e) => setLineId(e.target.value)} className={inputCls}>
                {lines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {formatLineNumber(l.msisdn)} · {l.plan?.name || "Plan"}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(linesLoading || optionsLoading) && (
            <div className={`${card} flex items-center gap-2 text-sm text-[#5E6E8C]`} role="status">
              <Loader2 className="w-4 h-4 animate-spin" /> Checking your line…
            </div>
          )}

          {/* Never dummy data: if we can't load the real line, say so and show the phone route. */}
          {!linesLoading && linesFailed && (
            <div className={`${card} space-y-3`}>
              <p className="text-sm font-semibold text-[#0D1935]">
                We couldn&apos;t load your SIM details. Please try again or contact support.
              </p>
              <ContactRouteBox />
              <button type="button" className={btnGhost} onClick={() => window.location.reload()}>
                Try again
              </button>
            </div>
          )}

          {!optionsLoading && optionsError && (
            <div className={`${card} space-y-3`}>
              <ErrorBox err={optionsError} />
              <ContactRouteBox contact={options?.contact} />
              <div className="flex gap-2">
                <button type="button" className={btnGhost} onClick={() => lineId && loadOptions(lineId)}>
                  Try again later
                </button>
                <Link href={SUPPORT_HREF} className={btnGhost}>
                  Contact support
                </Link>
              </div>
            </div>
          )}

          {!optionsLoading && options && (
            activeCase ? (
              renderTracker(activeCase)
            ) : (
              <>
                {renderReasons()}
                {selectedReason && renderForm()}
              </>
            )
          )}

          {/* Past requests (latest 20) */}
          {pastCases.length > 0 && (
            <div className={card}>
              <h3 className="text-sm font-bold text-[#0D1935] mb-2">Your replacement requests</h3>
              <ul className="divide-y divide-[#ECEFF5]">
                {pastCases.map((p) => (
                  <li key={p.case_id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0D1935] truncate">
                        {p.msisdn_masked}
                        {p.replacement_reason
                          ? ` · ${REASON_LABEL[p.replacement_reason as ReplacementReasonKey]?.title || p.replacement_reason}`
                          : ""}
                      </p>
                      <p className="text-[#5E6E8C]">
                        {p.status_label} · {new Date(p.created_at).toLocaleDateString("en-GB")}
                      </p>
                    </div>
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() => {
                        setPanel(null);
                        setActionError(null);
                        setActiveCase(p);
                      }}
                    >
                      View
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <BoosterModal isOpen={boosterOpen} onClose={() => setBoosterOpen(false)} currentRemainingGb={0} onApplyBooster={() => setBoosterOpen(false)} />
      <ComparePlansModal
        isOpen={comparePlansOpen}
        onClose={() => setComparePlansOpen(false)}
        currentPlanName={currentLine?.plan?.name || ""}
        onSelectPlan={() => setComparePlansOpen(false)}
      />
      <LostStolenModal
        isOpen={lostOpen}
        onClose={() => setLostOpen(false)}
        onReported={() => setIncidentRefresh((n) => n + 1)}
      />
    </div>
  );
}

export default function ReplaceSimPage() {
  return (
    <Suspense fallback={null}>
      <ReplaceSimInner />
    </Suspense>
  );
}
