"use client";

/**
 * "This wasn't me" landing page — opened from alert emails.
 * FRONTEND_GUIDE_Change-SIM-type §8.2
 *  - NO login; POST without an Authorization header
 *  - token is used for this one POST only, then removed from the address bar
 *  - the response reveals nothing about the request (deliberate)
 */

import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, ShieldAlert, CheckCircle2 } from "lucide-react";

import { SimChangeError, reportUnauthorisedLink } from "../../services/simChangeApi";

const SECURITY_HREF = "/contact-us";

function ReportInner() {
  const searchParams = useSearchParams();
  // Capture once so removing it from the URL later doesn't lose it mid-flow.
  const [token] = useState<string>(() => searchParams?.get("token") || "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await reportUnauthorisedLink(token, note.trim() || undefined);
      setDone(res.message);
      try {
        window.history.replaceState(null, "", window.location.pathname);
      } catch {}
    } catch (e) {
      if (e instanceof SimChangeError) {
        if (e.code === "INVALID_LINK") {
          setError({
            code: e.code,
            message: "This link isn't valid. Please contact our security support team.",
          });
        } else if (e.code === "LINK_EXPIRED") {
          setError({ code: e.code, message: e.message });
        } else {
          setError({ code: e.code, message: e.message });
        }
      } else {
        setError({ code: "ERROR", message: "Something went wrong. Please try again." });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F0F2F6] font-sans text-[#0D1935] p-4 sm:p-6 flex items-start justify-center">
      <div className="w-full max-w-md mt-6 sm:mt-14 p-6 bg-white rounded-[20px] border border-[#E5E8EF] shadow-[0px_2px_8px_0px_rgba(18,27,52,0.03)] space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#FAF1F4] rounded-xl flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5 text-[#E01C5B]" />
          </div>
          <h1 className="text-lg font-bold">Report an unrequested SIM change</h1>
        </div>

        {done ? (
          <div aria-live="polite" className="space-y-3">
            <p className="p-3.5 rounded-xl bg-[#E8F6EE] border border-[#A6F4C5] text-sm leading-5 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#15803D]" />
              <span>{done}</span>
            </p>
            <p className="text-xs text-[#3B4A68]">
              For more help, contact our{" "}
              <Link href={SECURITY_HREF} className="underline font-semibold">
                security support team
              </Link>
              .
            </p>
          </div>
        ) : !token ? (
          <p role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 leading-5">
            This link isn&apos;t valid. Please contact our{" "}
            <Link href={SECURITY_HREF} className="underline font-semibold">
              security support team
            </Link>
            .
          </p>
        ) : (
          <>
            <p className="text-sm leading-5 text-[#3B4A68]">
              Didn&apos;t ask to change your SIM? Tell us and we&apos;ll pause it to protect your number.
            </p>
            <div>
              <label htmlFor="note" className="block text-xs font-semibold mb-1">
                Anything we should know? (optional)
              </label>
              <textarea
                id="note"
                rows={3}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#E01C5B]"
              />
            </div>

            {error && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 leading-5">
                {error.message}{" "}
                <Link href={SECURITY_HREF} className="underline font-semibold">
                  Security support
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={submit}
              disabled={busy}
              className="w-full px-4 py-3 rounded-xl bg-[#E01C5B] hover:bg-[#c8164f] text-white text-sm font-bold transition cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D1935]"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Report this
            </button>
          </>
        )}
      </div>
    </main>
  );
}

export default function SimChangeReportPage() {
  return (
    <Suspense fallback={null}>
      <ReportInner />
    </Suspense>
  );
}
