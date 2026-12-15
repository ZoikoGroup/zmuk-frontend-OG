"use client";

/**
 * Activate your SIM (FRONTEND_GUIDE_Activate-your-SIM, ZMUK-ACT-001 v1.0, 11 Dec 2026).
 *
 * The page no longer activates anything: it shows WHERE the customer's SIM is and what to do next.
 *  - Signed in: asks for nothing, reads GET /api/v1/activation/status/.
 *  - Guest: order reference + purchase email -> 6-digit emailed code -> 15-minute pass cookie.
 * Status wording always comes from the backend `message`; "active" is shown only when `state` says so.
 * Never shown here: eSIM QR/codes, full ICCID/IMSI/phone numbers. The ICCID is sent only in a POST body.
 * The old form is kept (unused) in ./Activateform.tsx for reference.
 */

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Lock, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import {
  ActivationError,
  endGuest,
  getStatus,
  hasSignedInToken,
  requestAssistance,
  simMatch,
  startGuest,
  verifyGuest,
  type ActivationOrder,
  type AssistanceKind,
  type HelpCase,
  type StatusResponse,
} from "../services/activationApi";

type Screen = "loading" | "start" | "code" | "status" | "disabled" | "error";

const ORDER_REF_RE = /^[A-Za-z0-9-]{6,40}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const inputCls = (err?: boolean) =>
  `w-full rounded-xl border px-3.5 py-2.5 text-sm text-[#0D1935] bg-white placeholder:text-gray-400 focus:outline-none focus:ring-2 dark:bg-gray-800 dark:text-gray-100 ${
    err ? "border-red-500 focus:ring-red-500" : "border-gray-200 focus:ring-[#E01C5B]/40 dark:border-gray-600"
  }`;
const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-[#E01C5B] hover:bg-[#c8164f] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-bold px-6 py-3 transition cursor-pointer";
const btnOutline =
  "inline-flex items-center justify-center gap-2 rounded-full border border-[#E01C5B] text-[#E01C5B] hover:bg-[#E01C5B]/5 disabled:opacity-60 disabled:cursor-not-allowed text-sm font-bold px-6 py-3 transition cursor-pointer";
const card = "rounded-2xl border border-gray-100 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800 sm:p-8";

function fmtTime(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function Field({
  label,
  id,
  error,
  hint,
  children,
}: {
  label: string;
  id: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-[#0D1935] dark:text-gray-200">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
      {error && (
        <p id={`${id}-err`} role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

export default function ActivateStatus() {
  const [screen, setScreen] = useState<Screen>("loading");
  const [signedIn, setSignedIn] = useState(false);
  const [data, setData] = useState<StatusResponse | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Guest form
  const [orderRef, setOrderRef] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [codeMsg, setCodeMsg] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  // Status screen
  const [lastRefresh, setLastRefresh] = useState(0);
  const [helpByOrder, setHelpByOrder] = useState<Record<string, HelpCase>>({});

  const errorRef = useRef<HTMLDivElement | null>(null);

  /** Turn an API error into the right screen or banner. */
  const handleError = useCallback((e: unknown) => {
    if (e instanceof ActivationError) {
      if (e.code === "FEATURE_DISABLED" || e.status === 404) return setScreen("disabled");
      if (e.code === "NOT_VERIFIED") {
        setData(null);
        setScreen("start");
        setBanner(null);
        return;
      }
      if (e.code === "ORIGIN_NOT_ALLOWED") return setBanner("Something went wrong. Please try again.");
      if (e.code === "RATE_LIMITED") {
        const wait = e.retryAfter ? ` Please try again in ${Math.ceil(e.retryAfter / 60)} minute(s).` : "";
        return setBanner(`Please wait a while and try again.${wait}`);
      }
      return setBanner(e.message);
    }
    setBanner("Something went wrong. Please try again.");
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const res = await getStatus();
      setData(res);
      setLastRefresh(Date.now());
      setScreen("status");
      setBanner(null);
    } catch (e) {
      handleError(e);
    }
  }, [handleError]);

  // First load: signed in or a still-valid pass shows the status straight away; otherwise the guest start screen.
  useEffect(() => {
    let alive = true;
    (async () => {
      await null;
      if (!alive) return;
      setSignedIn(hasSignedInToken());
      try {
        const res = await getStatus();
        if (!alive) return;
        setData(res);
        setLastRefresh(Date.now());
        setScreen("status");
      } catch (e) {
        if (!alive) return;
        if (e instanceof ActivationError && (e.code === "FEATURE_DISABLED" || e.status === 404)) setScreen("disabled");
        else if (e instanceof ActivationError && e.code === "NOT_VERIFIED") setScreen("start");
        else if (hasSignedInToken()) {
          // Signed in but the status call failed: don't ask for a guest code, show the error with a retry.
          setScreen("error");
          handleError(e);
        } else {
          setScreen("start");
          handleError(e);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [handleError]);

  // Tick for the "send a new code" cooldown and the refresh cooldown.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (banner) errorRef.current?.focus();
  }, [banner]);

  /* ───────── Guest: start ───────── */
  const sendCode = async (e?: FormEvent) => {
    e?.preventDefault();
    const errs: Record<string, string> = {};
    if (!ORDER_REF_RE.test(orderRef.trim())) errs.orderRef = "Enter your order reference, for example CHK-E6A4A969BA.";
    if (!EMAIL_RE.test(email.trim())) errs.email = "Enter the email address you used to buy the SIM.";
    setFieldErr(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await startGuest(orderRef.trim().toUpperCase(), email.trim());
      setCodeMsg(res.message);
      setResendAt(Date.now() + 60_000);
      setOtp("");
      setScreen("code");
    } catch (err) {
      if (err instanceof ActivationError && err.code === "VALIDATION_ERROR" && err.errors) {
        const m: Record<string, string> = {};
        for (const [k, v] of Object.entries(err.errors)) m[k === "order_ref" ? "orderRef" : k] = Array.isArray(v) ? v[0] : String(v);
        setFieldErr(m);
      } else handleError(err);
    } finally {
      setBusy(false);
    }
  };

  /* ───────── Guest: verify ───────── */
  const verifyCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setFieldErr({ otp: "Enter the 6-digit code from your email." });
      return;
    }
    setFieldErr({});
    setBusy(true);
    setBanner(null);
    try {
      await verifyGuest(orderRef.trim().toUpperCase(), email.trim(), otp.trim());
      const res = await getStatus().catch((ex) => ex);
      if (res instanceof ActivationError && res.code === "NOT_VERIFIED") {
        setBanner("We couldn’t keep your verification in this browser. Please make sure cookies are allowed and try again.");
        setScreen("start");
      } else if (res instanceof Error) handleError(res);
      else {
        setData(res);
        setLastRefresh(Date.now());
        setScreen("status");
      }
    } catch (err) {
      if (err instanceof ActivationError && err.code === "OTP_INVALID") setFieldErr({ otp: err.message });
      else handleError(err);
    } finally {
      setBusy(false);
    }
  };

  /* ───────── Status actions ───────── */
  const refresh = async () => {
    if (Date.now() - lastRefresh < 60_000) return; // never more than once a minute
    setBusy(true);
    await loadStatus();
    setBusy(false);
  };

  const ask = async (kind: AssistanceKind, ref?: string) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await requestAssistance(kind, signedIn ? ref : undefined);
      setHelpByOrder((p) => ({ ...p, [ref || "_"]: res }));
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    try {
      if (!signedIn) await endGuest();
    } catch {
      /* the pass expires by itself */
    }
    setData(null);
    setOrderRef("");
    setEmail("");
    setOtp("");
    setScreen("start");
  };

  const refreshWait = Math.max(0, Math.ceil((lastRefresh + 60_000 - now) / 1000));
  const resendWait = Math.max(0, Math.ceil((resendAt - now) / 1000));

  /* ───────── Render ───────── */
  return (
    <div className="bg-[#F6F7FB] dark:bg-gray-900 dark:text-white">
      <section className="relative flex min-h-[320px] items-center overflow-hidden bg-[#5A002B]">
        <Image src="/images/D · Hero.png" alt="" fill priority sizes="100vw" className="object-cover object-[70%_center]" />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-[#6B0F52]/95 via-[#6B0F52]/60 to-transparent to-65%" />
        <div className="pointer-events-none absolute right-[5%] top-6 z-10 hidden w-[250px] md:block lg:right-[9%] lg:w-[320px]">
          <Image src="/images/div.as-phone_margin.png" alt="" width={450} height={430} priority className="h-auto w-full" />
        </div>
        <div className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-16 pt-10 sm:px-7">
          <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl">Activate Your SIM</h1>
          <p className="mt-2 text-lg font-semibold text-white">See where your SIM is and what to do next.</p>
          <p className="mt-3 max-w-[520px] text-sm leading-6 text-white/90">
            We check your order and show the real status of your SIM. Nothing is activated from this page.
          </p>
          <div className="mt-4 h-[3px] w-14 rounded bg-[#E01C5B]" />
        </div>
      </section>

      <div className="px-4 pb-16 sm:px-6">
        <div className="mx-auto -mt-8 max-w-3xl space-y-5">
          {banner && (
            <div
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 focus:outline-none dark:border-red-900 dark:bg-red-950 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{banner}</span>
            </div>
          )}

          {screen === "loading" && (
            <div className={card} aria-live="polite">
              <p className="text-sm text-gray-600 dark:text-gray-300">Checking your SIM status…</p>
            </div>
          )}

          {screen === "disabled" && (
            <div className={card}>
              <h2 className="text-xl font-extrabold text-[#0B3D2E] dark:text-white">This service isn’t available right now</h2>
              <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                Please contact our support team and we’ll help you with your SIM.
              </p>
              <Link href="/contact-us" className={`${btnPrimary} mt-5`}>
                Contact support
              </Link>
            </div>
          )}

          {screen === "error" && (
            <div className={card}>
              <h2 className="text-xl font-extrabold text-[#0B3D2E] dark:text-white">We couldn’t load your SIM status</h2>
              <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">Please try again in a moment.</p>
              <button
                type="button"
                className={`${btnPrimary} mt-5`}
                onClick={() => {
                  setBanner(null);
                  void loadStatus();
                }}
              >
                Try again
              </button>
            </div>
          )}

          {/* ── Guest: start ── */}
          {screen === "start" && (
            <form onSubmit={sendCode} noValidate className={card}>
              <h2 className="text-2xl font-extrabold leading-tight text-[#0B3D2E] dark:text-white">Find your SIM order</h2>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                Enter your order reference and the email you bought the SIM with. We’ll email you a 6-digit code.
              </p>
              {!signedIn && (
              <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                Have an account?{" "}
                <Link href="/login?next=/activate-your-sim" className="font-bold text-[#E01C5B] hover:underline">
                  Sign in
                </Link>{" "}
                and we’ll show your orders without a code.
              </p>
              )}
              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Field label="Order reference" id="orderRef" error={fieldErr.orderRef} hint="From your receipt, e.g. CHK-E6A4A969BA">
                  <input
                    id="orderRef"
                    value={orderRef}
                    onChange={(e) => setOrderRef(e.target.value)}
                    autoComplete="off"
                    aria-invalid={fieldErr.orderRef ? true : undefined}
                    aria-describedby={fieldErr.orderRef ? "orderRef-err" : undefined}
                    className={inputCls(!!fieldErr.orderRef)}
                  />
                </Field>
                <Field label="Purchase email address" id="email" error={fieldErr.email}>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    aria-invalid={fieldErr.email ? true : undefined}
                    aria-describedby={fieldErr.email ? "email-err" : undefined}
                    className={inputCls(!!fieldErr.email)}
                  />
                </Field>
              </div>
              <SecureNote />
              <div className="mt-6 flex justify-end">
                <button type="submit" disabled={busy} className={btnPrimary}>
                  <Mail className="h-4 w-4" /> {busy ? "Sending…" : "Email me a code"}
                </button>
              </div>
            </form>
          )}

          {/* ── Guest: code ── */}
          {screen === "code" && (
            <form onSubmit={verifyCode} noValidate className={card}>
              <h2 className="text-2xl font-extrabold leading-tight text-[#0B3D2E] dark:text-white">Enter your code</h2>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-300" aria-live="polite">
                {codeMsg}
              </p>
              <div className="mt-5 max-w-xs">
                <Field label="6-digit code" id="otp" error={fieldErr.otp}>
                  <input
                    id="otp"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    aria-invalid={fieldErr.otp ? true : undefined}
                    aria-describedby={fieldErr.otp ? "otp-err" : undefined}
                    className={inputCls(!!fieldErr.otp)}
                  />
                </Field>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button type="submit" disabled={busy} className={btnPrimary}>
                  {busy ? "Checking…" : "Check my SIM"}
                </button>
                <button type="button" disabled={busy || resendWait > 0} onClick={() => sendCode()} className={btnOutline}>
                  {resendWait > 0 ? `Send a new code (${resendWait}s)` : "Send a new code"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFieldErr({});
                    setScreen("start");
                  }}
                  className="text-sm font-semibold text-gray-600 hover:underline dark:text-gray-300"
                >
                  Change details
                </button>
              </div>
              <p className="mt-3 text-xs text-gray-500">The code is emailed to the purchase email address and works once.</p>
            </form>
          )}

          {/* ── Status ── */}
          {screen === "status" && data && (
            <>
              {data.orders.length === 0 && (
                <div className={card}>
                  <h2 className="text-xl font-extrabold text-[#0B3D2E] dark:text-white">You have no SIM orders to check right now.</h2>
                  {signedIn ? (
                    <div className="mt-4 flex flex-wrap gap-3">
                      <Link href="/dashboard/sim-and-esim" className={btnPrimary}>
                        See your SIMs in your dashboard
                      </Link>
                      {/* Existing claim flow (POST /api/v1/lines/claims/) */}
                      <Link href="/dashboard/roaming-and-travel" className={btnOutline}>
                        Got a SIM from somewhere else? Add it to your account
                      </Link>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">Please check your order reference and try again.</p>
                  )}
                </div>
              )}

              {/* Account-level help case (signed in): shown once, not on every order */}
              {signedIn && data.help_case && !data.orders.some((o) => o.help_case?.reference === data.help_case?.reference) && (
                <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                  <strong>Help request {data.help_case.reference}</strong>
                  {data.help_case.message ? <span>: {data.help_case.message}</span> : <span>: our team has your request.</span>}
                </div>
              )}

              {data.orders.map((o) => (
                <OrderCard
                  key={o.order_ref}
                  order={o}
                  signedIn={signedIn}
                  busy={busy}
                  help={helpByOrder[o.order_ref] || o.help_case || null}
                  onAsk={(k) => ask(k, o.order_ref)}
                  onError={handleError}
                />
              ))}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button type="button" onClick={refresh} disabled={busy || refreshWait > 0} className={btnOutline}>
                  <RefreshCw className="h-4 w-4" /> {refreshWait > 0 ? `Refresh in ${refreshWait}s` : "Refresh status"}
                </button>
                {!signedIn && (
                  <button type="button" onClick={leave} className="text-sm font-semibold text-gray-600 hover:underline dark:text-gray-300">
                    Done, end this session
                  </button>
                )}
              </div>

              <OtherJourneys signedIn={signedIn} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function SecureNote() {
  return (
    <div className="mt-5 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
      <ShieldCheck className="h-6 w-6 shrink-0 text-[#0B3D2E]" />
      <div className="flex-1 text-xs text-gray-700">
        <div className="text-sm font-bold text-[#0B3D2E]">Your details are secure</div>
        We only use these details to find your order and confirm it’s you. They’re never shown in links or shared with analytics.
      </div>
      <Lock className="h-5 w-5 shrink-0 text-[#0B3D2E]" />
    </div>
  );
}

function OrderCard({
  order,
  signedIn,
  busy,
  help,
  onAsk,
  onError,
}: {
  order: ActivationOrder;
  signedIn: boolean;
  busy: boolean;
  help: HelpCase | null;
  onAsk: (k: AssistanceKind) => void;
  onError: (e: unknown) => void;
}) {
  const active = order.state === "SIM_ACTIVE";
  const na = order.next_action;
  const hasPhysical = order.sims.some((s) => s.sim_type === "psim");
  const showSimNumber = hasPhysical && !active && order.state !== "PAYMENT_IN_PROGRESS" &&
    order.state !== "PAYMENT_NOT_CONFIRMED" &&
    order.state !== "NO_SIM_IN_ORDER";

  return (
    <article className={card} aria-label={`Order ${order.order_ref}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Order</p>
          <h2 className="text-xl font-extrabold text-[#0B3D2E] dark:text-white">{order.order_ref}</h2>
        </div>
        {active && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-800">
            <CheckCircle2 className="h-3.5 w-3.5" /> SIM active
          </span>
        )}
      </div>

      {/* Message exactly as the backend sends it. */}
      <p className="mt-4 text-base font-semibold text-[#0D1935] dark:text-gray-100" aria-live="polite">
        {order.message}
      </p>
      <p className="mt-1 text-xs text-gray-500">Last checked {fmtTime(order.updated_at)}</p>

      {order.sims.length > 0 && (
        <ul className="mt-4 space-y-3">
          {order.sims.map((s, i) => (
            <li key={i} className="rounded-xl border border-gray-100 p-4 dark:border-gray-700">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#0D1935] dark:text-gray-100">
                  {s.sim_type === "esim" ? "eSIM" : "Physical SIM"}
                </span>
                <span className="text-xs text-gray-500">
                  {[s.iccid_masked, s.number_masked].filter(Boolean).join(" · ")}
                </span>
              </div>
              <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">{s.message}</p>
              {/* Number transfer is shown separately from the SIM state. */}
              {s.number_transfer && (
                <p className="mt-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                  <strong>Number transfer ({s.number_transfer.type}):</strong>{" "}
                  {s.number_transfer.state === "IN_PROGRESS"
                    ? "in progress"
                    : s.number_transfer.state === "COMPLETED"
                      ? "completed"
                      : "needs attention. Please contact our team."}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Next action */}
      <div className="mt-5 space-y-3">
        {na === "WAIT" && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-gray-600 dark:text-gray-300">There’s nothing you need to do. We’ll keep checking.</p>
            <button type="button" disabled={busy || !!help} onClick={() => onAsk("still_pending")} className="text-sm font-bold text-[#E01C5B] hover:underline disabled:opacity-60">
              Still not working? Ask for help
            </button>
          </div>
        )}
        {na === "REQUEST_HELP" && (
          <button type="button" disabled={busy || !!help} onClick={() => onAsk("something_else")} className={btnPrimary}>
            Get help
          </button>
        )}
        {na === "CONTACT_SUPPORT" && (
          <Link href="/contact-us" className={btnPrimary}>
            Contact support
          </Link>
        )}
        {na === "SET_UP_ESIM_IN_MYZOIKO" && (
          <Link href={signedIn ? "/dashboard/sim-and-esim" : "/login?next=/dashboard/sim-and-esim"} className={btnPrimary}>
            Set up your eSIM in MyZoiko
          </Link>
        )}
      </div>

      {help && (
        <div role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <strong>Help request {help.reference}</strong>
          {help.message ? <span>: {help.message}</span> : <span>: our team has your request.</span>}
        </div>
      )}

      {/* Optional SIM-number check (physical SIMs) */}
      {showSimNumber && (
        <SimNumberCheck orderRef={order.order_ref} signedIn={signedIn} help={help} busy={busy} onAsk={onAsk} onError={onError} />
      )}

      {/* Account actions */}
      {signedIn && order.can_claim && (
        <div className="mt-5 rounded-xl bg-gray-50 p-4 dark:bg-gray-700">
          <p className="text-sm text-gray-700 dark:text-gray-200">This SIM isn’t on your account yet.</p>
          <Link href="/dashboard/roaming-and-travel" className={`${btnOutline} mt-3`}>
            Add this SIM to my account
          </Link>
        </div>
      )}
      {!signedIn && order.create_account_to_manage && (
        <div className="mt-5 rounded-xl bg-gray-50 p-4 dark:bg-gray-700">
          <p className="text-sm text-gray-700 dark:text-gray-200">Want to manage your SIM, plan and number in one place?</p>
          <Link href="/login" className={`${btnOutline} mt-3`}>
            Create an account to manage your SIM
          </Link>
        </div>
      )}
    </article>
  );
}

/** Optional SIM-number check. State is per order; the ICCID lives only in this input and the POST body. */
function SimNumberCheck({
  orderRef,
  signedIn,
  help,
  busy,
  onAsk,
  onError,
}: {
  orderRef: string;
  signedIn: boolean;
  help: HelpCase | null;
  busy: boolean;
  onAsk: (k: AssistanceKind) => void;
  onError: (e: unknown) => void;
}) {
  const [iccid, setIccid] = useState("");
  const [err, setErr] = useState("");
  const [result, setResult] = useState<"matched" | "notmatched" | "limit" | null>(null);
  const [working, setWorking] = useState(false);
  const id = `iccid-${orderRef}`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    setResult(null);
    const digits = iccid.replace(/\s+/g, "");
    if (!/^\d{18,22}$/.test(digits)) {
      setErr("Enter the SIM number printed on your SIM card (18 to 22 digits).");
      return;
    }
    setWorking(true);
    try {
      const res = await simMatch(digits, signedIn ? orderRef : undefined);
      setResult(res.matched ? "matched" : "notmatched");
      setIccid(""); // don't keep the number on screen
    } catch (ex) {
      if (ex instanceof ActivationError && ex.code === "VALIDATION_ERROR") {
        const m = ex.errors?.iccid;
        setErr(Array.isArray(m) ? m[0] : m || ex.message);
      } else if (ex instanceof ActivationError && ex.code === "SIM_MATCH_LIMIT") {
        setErr(ex.message);
        setResult("limit");
      } else onError(ex);
    } finally {
      setWorking(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="mt-6 border-t border-gray-100 pt-5 dark:border-gray-700">
      <Field
        label="Check your SIM number (optional)"
        id={id}
        error={err}
        hint="The long number printed on your SIM card. It isn’t kept on screen or in the web address."
      >
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id={id}
            value={iccid}
            onChange={(e) => setIccid(e.target.value)}
            inputMode="numeric"
            autoComplete="off"
            aria-invalid={err ? true : undefined}
            aria-describedby={err ? `${id}-err` : undefined}
            className={`${inputCls(!!err)} flex-1`}
          />
          <button type="submit" disabled={busy || working} className={btnOutline}>
            {working ? "Checking…" : "Check"}
          </button>
        </div>
      </Field>
      {result === "matched" && (
        <p role="status" className="mt-2 text-sm font-semibold text-green-700">
          That SIM belongs to this order.
        </p>
      )}
      {result === "notmatched" && (
        <p role="status" className="mt-2 text-sm text-gray-700 dark:text-gray-300">
          We couldn’t match that number to this order. Check it and try again, or ask for help.
        </p>
      )}
      {(result === "notmatched" || result === "limit") && !help && (
        <button type="button" disabled={busy} onClick={() => onAsk("sim_not_matched")} className="mt-2 text-sm font-bold text-[#E01C5B] hover:underline">
          Ask for help with my SIM
        </button>
      )}
    </form>
  );
}

function OtherJourneys({ signedIn }: { signedIn: boolean }) {
  const go = (p: string) => (signedIn ? p : `/login?next=${p}`);
  return (
    <div className={card}>
      <h2 className="text-lg font-extrabold text-[#0B3D2E] dark:text-white">Need something else?</h2>
      <ul className="mt-3 space-y-2 text-sm">
        <li>
          Damaged or faulty SIM:{" "}
          <Link href={go("/dashboard/sim-and-esim/replace")} className="font-bold text-[#E01C5B] hover:underline">
            Replace my SIM
          </Link>
        </li>
        <li>
          Switch between physical SIM and eSIM:{" "}
          <Link href={go("/dashboard/sim-and-esim/change-type")} className="font-bold text-[#E01C5B] hover:underline">
            Change SIM type
          </Link>
        </li>
        <li>
          SIM or phone lost or stolen:{" "}
          <Link href="/lost-or-stolen-sim" className="font-bold text-[#E01C5B] hover:underline">
            Report it now
          </Link>
        </li>
      </ul>
    </div>
  );
}
