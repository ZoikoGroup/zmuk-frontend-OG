"use client";

/**
 * "Set up your replacement eSIM" — FRONTEND_GUIDE_Change-SIM-type §7.
 *
 * SECURITY (CT-005): the activation details are a one-time installable credential.
 *  - held in component state ONLY (never storage, URL, logs, analytics, error text)
 *  - cleared on unmount / leaving the page; browser warns before leaving while shown
 *  - this page never logs response bodies
 */

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Copy, Check, Loader2, Wifi, AlertTriangle, ShieldCheck } from "lucide-react";

import {
  ActivationAccess,
  SimChangeCase,
  SimChangeError,
  getActivationAccess,
  getRequest,
  reportInstalled,
} from "../../../../../services/simChangeApi";
import {
  getReplacement,
  getReplacementActivationAccess,
  reportReplacementInstalled,
} from "../../../../../services/simReplaceApi";

const SUPPORT_HREF = "/dashboard/support";

// `?kind=replacement` serves a "Replace this SIM" eSIM (guide Replace-SIM §7); otherwise a SIM type change.
function EsimSetupInner() {
  const params = useParams<{ caseId: string }>();
  const isReplacement = useSearchParams()?.get("kind") === "replacement";
  const backHref = isReplacement ? "/dashboard/sim-and-esim/replace" : "/dashboard/sim-and-esim/change-type";
  const caseId = Array.isArray(params?.caseId) ? params.caseId[0] : params?.caseId;

  const [caseData, setCaseData] = useState<SimChangeCase | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<SimChangeError | null>(null);

  // Credential lives ONLY in this state; cleared on unmount.
  const [access, setAccess] = useState<ActivationAccess | null>(null);
  const [revealed, setRevealed] = useState(false); // true once opened (even after clearing)
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<SimChangeError | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);
  const [installed, setInstalled] = useState(false);
  const accessRef = useRef<ActivationAccess | null>(null);
  accessRef.current = access;

  useEffect(() => {
    if (!caseId) return;
    (async () => {
      try {
        setCaseData(await (isReplacement ? getReplacement(caseId) : getRequest(caseId)));
      } catch (e) {
        setLoadError(e instanceof SimChangeError ? e : null);
      } finally {
        setLoading(false);
      }
    })();
  }, [caseId, isReplacement]);

  // Warn before leaving while the one-time details are on screen.
  useEffect(() => {
    if (!access) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "You won't be able to see these details again.";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [access]);

  // Clear on unmount (client-side navigation away).
  useEffect(() => {
    return () => {
      accessRef.current = null;
    };
  }, []);

  const handleOpen = useCallback(async () => {
    if (!caseId) return;
    setOpening(true);
    setOpenError(null);
    try {
      setAccess(
        await (isReplacement
          ? getReplacementActivationAccess<ActivationAccess>(caseId)
          : getActivationAccess(caseId))
      );
      setRevealed(true);
    } catch (e) {
      setOpenError(e instanceof SimChangeError ? e : new SimChangeError(0, "ERROR", "Something went wrong. Please try again."));
    } finally {
      setOpening(false);
    }
  }, [caseId, isReplacement]);

  const handleLeave = (e: React.MouseEvent) => {
    if (access && !window.confirm("You won't be able to see these details again. Leave this page?")) {
      e.preventDefault();
      return;
    }
    setAccess(null);
  };

  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    } catch {}
  };

  const handleInstalled = async () => {
    if (!caseId) return;
    setInstalling(true);
    try {
      setCaseData(await (isReplacement ? reportReplacementInstalled(caseId) : reportInstalled(caseId)));
      setInstalled(true);
      setAccess(null); // done — drop the credential
    } catch (e) {
      setOpenError(e instanceof SimChangeError ? e : null);
    } finally {
      setInstalling(false);
    }
  };

  const canSetUp = caseData?.allowed_actions?.includes("esim_setup");
  const canReportInstalled = caseData?.allowed_actions?.includes("report_installed");

  const btn =
    "px-4 py-2.5 rounded-xl bg-[#E01C5B] hover:bg-[#c8164f] text-white text-sm font-bold transition cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D1935]";

  // Per-error guidance (guide §7)
  const errorHelp = (e: SimChangeError) => {
    switch (e.code) {
      case "FEATURE_DISABLED":
        return "eSIM setup is handled by our support team for now.";
      case "ACCESS_NOT_AVAILABLE":
        return "These details were already opened or aren't ready yet. Please contact support.";
      case "ACCESS_EXPIRED":
        return "The 15 minutes have passed. Please contact support for new access.";
      case "SUPPLIER_UNAVAILABLE":
        return "Please try again shortly — your access hasn't been used up.";
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#F0F2F6] font-sans text-[#0D1935] p-4 sm:p-6">
      <div className="max-w-xl mx-auto flex flex-col gap-4">
        <Link
          href={backHref}
          onClick={handleLeave}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E01C5B] hover:underline w-fit"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to your request
        </Link>

        <div className="p-5 sm:p-6 bg-white rounded-[20px] border border-[#E5E8EF] shadow-[0px_2px_8px_0px_rgba(18,27,52,0.03)] space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[#FAF1F4] rounded-xl flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#E01C5B]" />
            </div>
            <div>
              <h1 className="text-lg font-bold">Set up your replacement eSIM</h1>
              {caseData && <p className="text-xs text-[#5E6E8C]">{caseData.msisdn_masked}</p>}
            </div>
          </div>

          {loading && (
            <p className="text-sm text-[#5E6E8C] flex items-center gap-2" role="status">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading…
            </p>
          )}

          {!loading && loadError && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
              {loadError.message}
            </div>
          )}

          {!loading && caseData && !canSetUp && !access && !installed && !canReportInstalled && (
            <div className="p-3.5 rounded-xl bg-[#F6F7FA] border border-[#ECEFF5] text-sm leading-5" aria-live="polite">
              {caseData.message}
              <div className="mt-2">
                <Link href={backHref} className="underline font-semibold text-xs">
                  Back to your request
                </Link>
              </div>
            </div>
          )}

          {/* Before the call */}
          {!loading && caseData && canSetUp && !access && !revealed && (
            <>
              <p className="p-3.5 rounded-xl bg-[#FAF1F4]/70 border border-[#E01C5B]/20 text-sm leading-5 flex items-start gap-2">
                <Wifi className="w-4 h-4 shrink-0 mt-1 text-[#E01C5B]" />
                <span>
                  Connect your phone to Wi-Fi. Open your secure eSIM setup details in MyZoiko. Do not
                  share your activation code.
                </span>
              </p>
              <p className="text-xs text-[#5E6E8C]">
                Your details can be shown <strong>once</strong>, for up to 15 minutes.
              </p>
              <button type="button" className={btn} onClick={handleOpen} disabled={opening}>
                {opening && <Loader2 className="w-4 h-4 animate-spin" />}
                Show my eSIM details
              </button>
            </>
          )}

          {openError && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 leading-5">
              <p className="font-semibold">{openError.message}</p>
              {errorHelp(openError) && <p className="mt-0.5">{errorHelp(openError)}</p>}
              {openError.correlationId && <p className="mt-0.5">Reference: {openError.correlationId}</p>}
              {["ACCESS_NOT_AVAILABLE", "ACCESS_EXPIRED", "FEATURE_DISABLED"].includes(openError.code) && (
                <Link href={SUPPORT_HREF} className="underline font-semibold">
                  Contact support
                </Link>
              )}
            </div>
          )}

          {/* The one-time details */}
          {access && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2 leading-5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  You won&apos;t be able to see these details again. A phone can&apos;t scan its own screen:
                  scan this code from another device, or use the manual details below on this phone.
                </span>
              </div>

              <div className="flex justify-center p-4 bg-slate-50 rounded-2xl border border-slate-200/80">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={access.qr_image}
                  alt="eSIM QR code"
                  className="w-52 h-52 object-contain bg-white p-2 rounded-xl border border-slate-200"
                />
              </div>

              <div className="space-y-2">
                {(
                  [
                    ["SM-DP+ address", access.smdp_address, "smdp"],
                    ["Matching ID", access.matching_id, "match"],
                  ] as const
                ).map(([label, val, key]) =>
                  val ? (
                    <div key={key}>
                      <div className="text-[11px] font-semibold text-[#5E6E8C] uppercase tracking-wider mb-1">
                        {label}
                      </div>
                      <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                        <span className="font-mono text-xs flex-1 break-all">{val}</span>
                        <button
                          type="button"
                          onClick={() => copy(val, key)}
                          className="text-xs font-semibold text-[#E01C5B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          aria-label={`Copy ${label}`}
                        >
                          {copied === key ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" /> Copy
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ) : null
                )}
              </div>

              {access.instructions?.length > 0 && (
                <ol className="list-decimal list-inside text-xs text-[#3B4A68] space-y-1 leading-5">
                  {access.instructions.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              )}

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="text-xs text-[#5E6E8C]">
                  After installing, restart your phone and test a call and mobile data.
                </p>
                <button type="button" className={btn} onClick={handleInstalled} disabled={installing}>
                  {installing && <Loader2 className="w-4 h-4 animate-spin" />}
                  I&apos;ve installed my eSIM
                </button>
              </div>
            </div>
          )}

          {/* After the details are gone */}
          {!access && revealed && !installed && (
            <div className="space-y-3">
              <p className="p-3.5 rounded-xl bg-[#F6F7FA] border border-[#ECEFF5] text-sm leading-5">
                Your setup details are no longer shown. If you haven&apos;t finished installing, please
                contact support for new access.
              </p>
              {canReportInstalled && (
                <button type="button" className={btn} onClick={handleInstalled} disabled={installing}>
                  {installing && <Loader2 className="w-4 h-4 animate-spin" />}
                  I&apos;ve installed my eSIM
                </button>
              )}
              <Link href={SUPPORT_HREF} className="block text-xs underline font-semibold text-[#B9154B]">
                Contact support
              </Link>
            </div>
          )}

          {installed && caseData && (
            <p aria-live="polite" className="p-3.5 rounded-xl bg-[#E8F6EE] border border-[#A6F4C5] text-sm leading-5">
              {caseData.message}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function EsimSetupPage() {
  return (
    <Suspense fallback={null}>
      <EsimSetupInner />
    </Suspense>
  );
}
