"use client";

/**
 * Returns portal (FRONTEND_GUIDE_Returns-refunds-repairs, sections 2–8).
 * Replaces the old mocked "Start a return" / "Track a return" pop-ups with the real /api/v1/returns/ API.
 *
 *  - Guest: order reference + order email -> single-use emailed link -> /returns-refunds-repairs?return_link=…
 *    -> session cookie (set by the API) -> order screen. Never accepts a reference on its own.
 *  - Signed in: the customer's own orders (placed while signed in). Guest route stays available for guest orders.
 *  - Show `status_label` / `refund_label` exactly as the API gives them. Never infer a refund from `status`.
 *  - No "rejected"/"declined" wording: a claim not upheld is `closed_not_upheld` and can always be reviewed.
 *  - Prices, card details, refund amounts and staff notes are not available by design, so none are shown.
 */

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CheckCircle2, Clock, Mail, Package, X } from "lucide-react";
import { isLoggedIn } from "../utils/auth";
import {
  ReturnsError,
  accountRoute,
  endSession,
  guestRoute,
  listAccountOrders,
  openSession,
  requestLink,
  type NewReturnBody,
  type ReturnCase,
  type ReturnOrder,
  type ReturnReason,
  type ReturnRemedy,
  type ReturnsRoute,
} from "../services/returnsApi";

type Screen = "loading" | "failed" | "unavailable" | "request" | "sent" | "orders" | "order" | "form" | "detail";

export interface PortalPreset {
  reason?: ReturnReason;
  remedy?: ReturnRemedy;
  /** open straight on the "start a return" form when an order is available */
  startForm?: boolean;
}

const REASONS: { value: ReturnReason; label: string }[] = [
  { value: "change_of_mind", label: "I changed my mind" },
  { value: "faulty", label: "It’s faulty" },
  { value: "not_as_described", label: "Not as described" },
  { value: "damaged_in_transit", label: "Damaged in transit" },
  { value: "wrong_item", label: "Wrong item received" },
  { value: "other", label: "Something else" },
];

const REMEDIES: { value: ReturnRemedy; label: string }[] = [
  { value: "undecided", label: "Not sure yet (we’ll advise)" },
  { value: "refund", label: "Refund" },
  { value: "repair", label: "Repair" },
  { value: "replacement", label: "Replacement" },
];

// Customer wording from the guide (section 6). Used only to label timeline entries; the case's own labels win.
const STATUS_LABELS: Record<string, string> = {
  requested: "We’ve received your request",
  review: "We’re reviewing your request",
  return_in_transit: "Your return is on its way to us",
  received: "We’ve received your item",
  assessed: "We’ve checked your item",
  refund: "Your refund is being arranged",
  repair: "Your repair is in progress",
  replacement: "Your replacement is in progress",
  closed: "Completed",
  closed_not_upheld: "Not upheld. You can ask us to review this decision",
};
const REFUND_LABELS: Record<string, string> = {
  approved: "Refund approved",
  pending: "Refund being processed",
  partially_refunded: "Part of your refund has been paid",
  succeeded: "Refunded",
  failed: "There was a problem with your refund. We’ll be in touch",
};
const PARCEL_LABELS: Record<string, string> = {
  none: "",
  label_sent: "Return label sent",
  in_transit: "Parcel in transit",
  received: "Parcel received",
  quarantined: "Received, being checked", // guide: treat `quarantined` as "received, being checked"
  with_repairer: "With our repairer",
  dispatched_back: "Sent back to you",
  delivered: "Delivered back to you",
};
const KIND_LABELS: Record<string, string> = {
  created: "Request received",
  status: "Status updated",
  logistics: "Parcel update",
  financial: "Refund update",
  review_requested: "Review requested",
};

const PROGRESS = ["requested", "review", "return_in_transit", "received", "assessed", "outcome", "closed"];
function progressIndex(status: string): number {
  if (status === "refund" || status === "repair" || status === "replacement") return 5;
  if (status === "closed" || status === "closed_not_upheld") return 6;
  const i = PROGRESS.indexOf(status);
  return i < 0 ? 0 : i;
}

const input =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0b1f2a] placeholder:text-slate-400 focus:border-[#c8104e] focus:outline-none focus:ring-2 focus:ring-[#c8104e]/25";
const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-[#c8104e] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#a90d41] disabled:cursor-not-allowed disabled:opacity-60";
const btnOutline =
  "inline-flex items-center justify-center gap-2 rounded-full border border-[#c8104e] px-5 py-2.5 text-sm font-bold text-[#c8104e] transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fmtDate(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
function fmtDateTime(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

// One redemption per link token for the whole page load (React dev mode runs effects twice, and a link works once).
let redeemedToken: string | null = null;

export default function ReturnsPortal({
  open,
  onClose,
  linkToken,
  preset,
}: {
  open: boolean;
  onClose: () => void;
  /** Token read from ?return_link=… and already removed from the address bar by the page. */
  linkToken?: string | null;
  preset?: PortalPreset;
}) {
  const [screen, setScreen] = useState<Screen>("loading");
  const [route, setRoute] = useState<ReturnsRoute>(guestRoute);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0); // bumped by "Try again"

  const [orders, setOrders] = useState<ReturnOrder[]>([]);
  const [order, setOrder] = useState<ReturnOrder | null>(null);
  const [returns, setReturns] = useState<ReturnCase[]>([]);
  const [active, setActive] = useState<ReturnCase | null>(null);

  // request-link form (kept when a session ends so the reference doesn't have to be typed again)
  const [refInput, setRefInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});

  // new-return form
  const [qty, setQty] = useState<Record<number, number>>({});
  const [reason, setReason] = useState<ReturnReason | "">("");
  const [remedy, setRemedy] = useState<ReturnRemedy>("undecided");
  const [description, setDescription] = useState("");
  const idemKey = useRef<string>("");

  // withdraw / review
  const [actionText, setActionText] = useState("");
  const [actionMode, setActionMode] = useState<"withdraw" | "review" | null>(null);

  // idle warning (guest session ends after idle_minutes without a call)
  const [idleMinutes, setIdleMinutes] = useState(15);
  const lastCall = useRef(0); // set by touch() on every successful call
  const [idleWarn, setIdleWarn] = useState(false);

  const closeRef = useRef<HTMLButtonElement>(null);
  const initFor = useRef<string | null>(null);

  const touch = () => {
    lastCall.current = Date.now();
    setIdleWarn(false);
  };

  const toRequest = useCallback((msg = "") => {
    setRoute(guestRoute);
    setOrder(null);
    setReturns([]);
    setActive(null);
    setError(msg);
    setScreen("request");
  }, []);

  /** Map an API error to the right screen/message (guide section 7). */
  const fail = useCallback(
    (e: unknown, ctx?: { reloadOrder?: () => void; reloadCase?: () => void }) => {
      if (!(e instanceof ReturnsError)) {
        setError("Something went wrong. Please try again.");
        return;
      }
      switch (e.code) {
        case "NETWORK":
          // Could not reach the API. If we were still loading, show a retry screen instead of "Loading…".
          setError(e.message);
          setScreen((prev) => (prev === "loading" ? "failed" : prev));
          return;
        case "NOT_AVAILABLE":
          setScreen("unavailable");
          return;
        case "SESSION_REQUIRED":
          toRequest(e.message);
          return;
        case "INVALID_LINK":
        case "LINK_EXPIRED":
        case "LINK_USED":
          toRequest(e.message);
          return;
        case "NOT_FOUND":
          setError("Return not found.");
          return;
        case "OVER_RETURN":
          setError(e.message);
          ctx?.reloadOrder?.();
          return;
        case "TOO_LATE":
        case "NOT_REVIEWABLE":
          setError(e.message);
          ctx?.reloadCase?.();
          return;
        case "FORBIDDEN":
        case "NOT_A_DEVICE":
          setError("Something went wrong. Please try again.");
          setScreen((prev) => (prev === "loading" ? "failed" : prev));
          return;
        default:
          if (e.status === 404 && e.code === "ERROR") {
            // 404 with no code: the returns service isn't there at all, so show the contact-us version.
            setScreen("unavailable");
            return;
          }
          setError(e.message);
          setScreen((prev) => (prev === "loading" ? "failed" : prev));
      }
    },
    [toRequest]
  );

  const loadOrder = useCallback(
    async (r: ReturnsRoute, ref: string): Promise<ReturnOrder> => {
      const [o, list] = await Promise.all([r.getOrder(ref), r.listReturns()]);
      touch();
      setOrder(o);
      setReturns((list.results || []).filter((c) => !o.order_ref || c.order_ref === o.order_ref));
      return o;
    },
    []
  );

  const openFormFor = useCallback(
    (o: ReturnOrder) => {
      idemKey.current = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random();
      setQty({});
      setReason(preset?.reason ?? "");
      setRemedy(preset?.remedy ?? "undecided");
      setDescription("");
      setError("");
      setScreen(o.items.some((i) => i.returnable_quantity > 0) ? "form" : "order");
    },
    [preset]
  );

  /* ───────── first load of the portal ───────── */
  useEffect(() => {
    if (!open) {
      initFor.current = null;
      return;
    }
    const key = `${linkToken || "no-link"}-${attempt}`;
    if (initFor.current === key) return;
    initFor.current = key;

    let alive = true;
    (async () => {
      await null;
      if (!alive) return;
      setScreen("loading");
      setError("");
      setMessage("");

      const showGuestOrder = async () => {
        const o = await loadOrder(guestRoute, "");
        setRoute(guestRoute);
        setScreen("order");
        if (preset?.startForm) openFormFor(o);
      };

      try {
        // 1. Emailed link: swap the token for the session cookie (once per token).
        if (linkToken && redeemedToken !== linkToken) {
          redeemedToken = linkToken;
          try {
            const r = await openSession(linkToken);
            if (!alive) return;
            setIdleMinutes(r.idle_minutes || 15);
            await showGuestOrder();
            return;
          } catch (e) {
            if (!alive) return;
            if (e instanceof ReturnsError && e.code === "LINK_USED") {
              // Already opened: if we have a session, carry on with it instead of redeeming again.
              try {
                await showGuestOrder();
                return;
              } catch {
                /* fall through to the message below */
              }
            }
            fail(e);
            return;
          }
        }

        // 2. Signed in: the account's own orders. Falls back to the guest route if that isn't switched on.
        if (isLoggedIn()) {
          try {
            const r = await listAccountOrders();
            if (!alive) return;
            setOrders(r.results || []);
            setRoute(accountRoute);
            setScreen("orders");
            return;
          } catch {
            /* account route off or not available: use the guest route */
          }
        }

        // 3. Guest: an existing session is restored; otherwise ask for a link. NOT_AVAILABLE = feature off.
        try {
          await showGuestOrder();
        } catch (e) {
          if (!alive) return;
          if (e instanceof ReturnsError && e.code === "SESSION_REQUIRED") toRequest("");
          else fail(e);
        }
      } catch (e) {
        if (alive) fail(e);
      }
    })();
    return () => {
      alive = false;
    };
  }, [open, linkToken, attempt, preset, loadOrder, openFormFor, fail, toRequest]);

  /* ───────── dialog behaviour ───────── */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  // Warn a couple of minutes before the guest session ends from inactivity.
  useEffect(() => {
    if (!open || route.mode !== "guest") return;
    const id = setInterval(() => {
      const inSession = screen === "order" || screen === "form" || screen === "detail";
      const idleMs = Date.now() - lastCall.current;
      setIdleWarn(inSession && idleMs > Math.max(1, idleMinutes - 2) * 60_000);
    }, 20_000);
    return () => clearInterval(id);
  }, [open, route.mode, screen, idleMinutes]);

  if (!open) return null;

  /* ───────── actions ───────── */
  const submitLink = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!refInput.trim()) errs.ref = "Enter your order reference, for example CHK-E6A4A969BA.";
    if (!EMAIL_RE.test(emailInput.trim())) errs.email = "Enter the email address used for the order.";
    setFieldErr(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setError("");
    try {
      const r = await requestLink(refInput.trim().toUpperCase(), emailInput.trim());
      setMessage(r.message); // always the same reply: never say whether the order was found
      setScreen("sent");
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const pickAccountOrder = async (o: ReturnOrder) => {
    setBusy(true);
    setError("");
    try {
      setRoute(accountRoute);
      const full = await loadOrder(accountRoute, o.order_ref);
      setScreen("order");
      if (preset?.startForm) openFormFor(full);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const reloadOrder = async () => {
    if (!order) return;
    try {
      await loadOrder(route, order.order_ref);
    } catch (err) {
      fail(err);
    }
  };

  const reloadCase = async (ref: string) => {
    try {
      const c = await route.getReturn(ref);
      touch();
      setActive(c);
      setReturns((prev) => prev.map((p) => (p.reference === c.reference ? c : p)));
    } catch (err) {
      fail(err);
    }
  };

  const showCase = async (c: ReturnCase) => {
    setActive(c);
    setActionMode(null);
    setActionText("");
    setError("");
    setScreen("detail");
    reloadCase(c.reference);
  };

  const submitReturn = async (e: FormEvent) => {
    e.preventDefault();
    if (!order) return;
    const items = Object.entries(qty)
      .filter(([, n]) => n > 0)
      .map(([id, n]) => ({ order_item_id: Number(id), quantity: n }));
    const errs: Record<string, string> = {};
    if (items.length === 0) errs.items = "Choose at least one item to return.";
    if (!reason) errs.reason = "Tell us why you’re returning it.";
    setFieldErr(errs);
    if (Object.keys(errs).length) return;
    const body: NewReturnBody = {
      items,
      reason: reason as ReturnReason,
      requested_remedy: remedy,
      description: description.trim().slice(0, 2000),
    };
    setBusy(true);
    setError("");
    try {
      // Same Idempotency-Key on every retry of this submission: a double click gives the same return.
      const created = await route.createReturn(order.order_ref, body, idemKey.current);
      touch();
      setReturns((p) => [created, ...p.filter((x) => x.reference !== created.reference)]);
      setActive(created);
      setActionMode(null);
      setScreen("detail");
      loadOrder(route, order.order_ref).catch(() => {});
    } catch (err) {
      fail(err, { reloadOrder });
    } finally {
      setBusy(false);
    }
  };

  const doWithdraw = async () => {
    if (!active) return;
    setBusy(true);
    setError("");
    try {
      const c = await route.withdraw(active.reference, actionText.trim() || undefined);
      touch();
      setActive(c);
      setReturns((p) => p.map((x) => (x.reference === c.reference ? c : x)));
      setActionMode(null);
      setActionText("");
    } catch (err) {
      fail(err, { reloadCase: () => reloadCase(active.reference) });
    } finally {
      setBusy(false);
    }
  };

  const doReview = async () => {
    if (!active) return;
    if (!actionText.trim()) {
      setFieldErr({ review: "Tell us why you’d like us to look again." });
      return;
    }
    setFieldErr({});
    setBusy(true);
    setError("");
    try {
      const c = await route.review(active.reference, actionText.trim());
      touch();
      setActive(c);
      setReturns((p) => p.map((x) => (x.reference === c.reference ? c : x)));
      setActionMode(null);
      setActionText("");
    } catch (err) {
      if (err instanceof ReturnsError && err.code === "REASON_REQUIRED") setFieldErr({ review: err.message });
      else fail(err, { reloadCase: () => reloadCase(active.reference) });
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    if (route.mode === "guest") {
      try {
        await endSession();
      } catch {
        /* the session ends by itself */
      }
    }
    setOrder(null);
    setReturns([]);
    setActive(null);
    setScreen("request");
  };

  /* ───────── render ───────── */
  const hasReturnable = !!order?.items.some((i) => i.returnable_quantity > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="returns-title">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-[#c8104e]">
              <Package className="h-5 w-5" />
            </span>
            <div>
              <h3 id="returns-title" className="text-lg font-extrabold text-[#111827]">
                Returns, refunds &amp; repairs
              </h3>
              <p className="text-xs text-slate-600">Start a return or check one you’ve already asked for.</p>
            </div>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-slate-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="pt-5" aria-live="polite">
          {error && (
            <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{error}</span>
            </div>
          )}
          {idleWarn && (
            <div role="status" className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>You’ve been inactive for a while. For your security this session will end soon. Press any button to keep going.</span>
            </div>
          )}

          {screen === "loading" && <p className="text-sm text-slate-600">Loading…</p>}

          {screen === "failed" && (
            <div>
              <p className="text-sm text-slate-700">We couldn’t load this page. Please try again in a moment.</p>
              <button type="button" onClick={() => setAttempt((a) => a + 1)} className={`${btnPrimary} mt-4`}>
                Try again
              </button>
            </div>
          )}

          {/* Feature off: contact-us version, forms hidden */}
          {screen === "unavailable" && (
            <div>
              <h4 className="text-base font-extrabold text-[#111827]">Online returns aren’t available yet</h4>
              <p className="mt-2 text-sm text-slate-600">
                Please contact our team and we’ll help you with a return, refund or repair.
              </p>
              <Link href="/contact-us" className={`${btnPrimary} mt-4`}>
                Contact us
              </Link>
            </div>
          )}

          {/* Guest: request a link */}
          {screen === "request" && (
            <form onSubmit={submitLink} noValidate>
              <h4 className="text-base font-extrabold text-[#111827]">Find your order</h4>
              <p className="mt-1 text-sm text-slate-600">
                Enter your order reference and the email used for the order. We’ll email you a secure link that works once and expires in 30 minutes.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="rr-ref" className="mb-1.5 block text-sm font-semibold text-[#0b1f2a]">
                    Order reference
                  </label>
                  <input
                    id="rr-ref"
                    value={refInput}
                    onChange={(e) => setRefInput(e.target.value)}
                    autoComplete="off"
                    aria-invalid={fieldErr.ref ? true : undefined}
                    aria-describedby={fieldErr.ref ? "rr-ref-err" : "rr-ref-hint"}
                    className={input}
                  />
                  {fieldErr.ref ? (
                    <p id="rr-ref-err" role="alert" className="mt-1 text-xs text-red-600">
                      {fieldErr.ref}
                    </p>
                  ) : (
                    <p id="rr-ref-hint" className="mt-1 text-xs text-slate-500">
                      From your receipt, e.g. CHK-E6A4A969BA
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="rr-email" className="mb-1.5 block text-sm font-semibold text-[#0b1f2a]">
                    Email used for the order
                  </label>
                  <input
                    id="rr-email"
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    autoComplete="email"
                    aria-invalid={fieldErr.email ? true : undefined}
                    aria-describedby={fieldErr.email ? "rr-email-err" : undefined}
                    className={input}
                  />
                  {fieldErr.email && (
                    <p id="rr-email-err" role="alert" className="mt-1 text-xs text-red-600">
                      {fieldErr.email}
                    </p>
                  )}
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button type="submit" disabled={busy} className={btnPrimary}>
                  <Mail className="h-4 w-4" /> {busy ? "Sending…" : "Email me a secure link"}
                </button>
                {isLoggedIn() && (
                  <button type="button" onClick={() => window.location.reload()} className="text-sm font-semibold text-[#c8104e] hover:underline">
                    Use my account orders instead
                  </button>
                )}
              </div>
            </form>
          )}

          {screen === "sent" && (
            <div>
              <h4 className="flex items-center gap-2 text-base font-extrabold text-[#111827]">
                <Mail className="h-5 w-5 text-[#c8104e]" /> Check your email
              </h4>
              <p className="mt-2 text-sm text-slate-700">{message}</p>
              <p className="mt-2 text-xs text-slate-500">If nothing arrives after a few minutes, check your spam folder or ask for another link.</p>
              <button type="button" onClick={() => setScreen("request")} className={`${btnOutline} mt-4`}>
                Ask for another link
              </button>
            </div>
          )}

          {/* Signed in: pick an order */}
          {screen === "orders" && (
            <div>
              <h4 className="text-base font-extrabold text-[#111827]">Your orders</h4>
              {orders.length === 0 ? (
                <p className="mt-2 text-sm text-slate-600">We can’t see any orders with a device on this account.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {orders.map((o) => (
                    <li key={o.order_ref}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => pickAccountOrder(o)}
                        className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left hover:border-[#c8104e]/50"
                      >
                        <span>
                          <span className="block text-sm font-bold text-[#0b1f2a]">{o.order_ref}</span>
                          <span className="block text-xs text-slate-500">
                            Ordered {fmtDate(o.ordered_on)} · {o.items.map((i) => i.name).join(", ") || "Order"}
                          </span>
                        </span>
                        <span aria-hidden="true" className="text-slate-400">
                          ›
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
                Bought as a guest?{" "}
                <button type="button" onClick={() => toRequest("")} className="font-bold text-[#c8104e] hover:underline">
                  Use your order email instead
                </button>
              </div>
            </div>
          )}

          {/* Order + its returns */}
          {screen === "order" && order && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Order</p>
                  <h4 className="text-lg font-extrabold text-[#111827]">{order.order_ref}</h4>
                  <p className="text-xs text-slate-500">
                    Ordered {fmtDate(order.ordered_on)}
                    {order.email ? ` · ${order.email}` : ""}
                  </p>
                </div>
              </div>

              {order.items_pending ? (
                <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  We can’t show this order online yet. Please contact us and we’ll help.{" "}
                  <Link href="/contact-us" className="font-bold text-[#c8104e] hover:underline">
                    Contact us
                  </Link>
                </p>
              ) : (
                <>
                  <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {order.items.map((i) => (
                      <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-3">
                        <span className="text-sm font-semibold text-[#0b1f2a]">{i.name}</span>
                        <span className="text-xs text-slate-500">
                          Bought {i.quantity} · {i.returnable_quantity > 0 ? `${i.returnable_quantity} can be returned` : "none left to return"}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4">
                    <button type="button" disabled={!hasReturnable} onClick={() => openFormFor(order)} className={btnPrimary}>
                      Start a return
                    </button>
                    {!hasReturnable && <p className="mt-2 text-xs text-slate-500">Nothing on this order can be returned right now.</p>}
                  </div>
                </>
              )}

              <h5 className="mt-6 text-sm font-extrabold text-[#111827]">Returns for this order</h5>
              {returns.length === 0 ? (
                <p className="mt-2 text-sm text-slate-600">No returns yet.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {returns.map((c) => (
                    <li key={c.reference}>
                      <button
                        type="button"
                        onClick={() => showCase(c)}
                        className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left hover:border-[#c8104e]/50"
                      >
                        <span>
                          <span className="block text-sm font-bold text-[#0b1f2a]">{c.reference}</span>
                          <span className="block text-xs text-slate-600">{c.status_label}</span>
                          {c.refund_label && <span className="block text-xs font-semibold text-[#0b4c59]">{c.refund_label}</span>}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">
                          ›
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                {route.mode === "account" ? (
                  <button type="button" onClick={() => setScreen("orders")} className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:underline">
                    <ArrowLeft className="h-4 w-4" /> All my orders
                  </button>
                ) : (
                  <span />
                )}
                <button type="button" onClick={finish} className="text-sm font-semibold text-slate-600 hover:underline">
                  {route.mode === "guest" ? "Finish and sign out of this session" : "Close"}
                </button>
              </div>
            </div>
          )}

          {/* New return */}
          {screen === "form" && order && (
            <form onSubmit={submitReturn} noValidate>
              <button type="button" onClick={() => setScreen("order")} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:underline">
                <ArrowLeft className="h-4 w-4" /> Back to order {order.order_ref}
              </button>
              <h4 className="text-base font-extrabold text-[#111827]">Start a return</h4>

              <fieldset className="mt-3">
                <legend className="text-sm font-semibold text-[#0b1f2a]">What do you want to return?</legend>
                <ul className="mt-2 space-y-2">
                  {order.items
                    .filter((i) => i.returnable_quantity > 0)
                    .map((i) => {
                      const n = qty[i.id] || 0;
                      return (
                        <li key={i.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
                          <label className="flex min-w-0 flex-1 items-center gap-3 text-sm font-semibold text-[#0b1f2a]">
                            <input
                              type="checkbox"
                              checked={n > 0}
                              onChange={(e) => setQty((p) => ({ ...p, [i.id]: e.target.checked ? 1 : 0 }))}
                              className="h-4 w-4 accent-[#c8104e]"
                            />
                            <span className="truncate">{i.name}</span>
                          </label>
                          {i.returnable_quantity > 1 && (
                            <select
                              aria-label={`Quantity of ${i.name}`}
                              disabled={n === 0}
                              value={n || 1}
                              onChange={(e) => setQty((p) => ({ ...p, [i.id]: Number(e.target.value) }))}
                              className="rounded-lg border border-slate-300 px-2 py-1 text-sm"
                            >
                              {Array.from({ length: i.returnable_quantity }, (_, k) => k + 1).map((v) => (
                                <option key={v} value={v}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          )}
                        </li>
                      );
                    })}
                </ul>
                {fieldErr.items && (
                  <p role="alert" className="mt-1 text-xs text-red-600">
                    {fieldErr.items}
                  </p>
                )}
              </fieldset>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="rr-reason" className="mb-1.5 block text-sm font-semibold text-[#0b1f2a]">
                    Why are you returning it?
                  </label>
                  <select
                    id="rr-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value as ReturnReason)}
                    aria-invalid={fieldErr.reason ? true : undefined}
                    aria-describedby={fieldErr.reason ? "rr-reason-err" : undefined}
                    className={input}
                  >
                    <option value="">Choose a reason</option>
                    {REASONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  {fieldErr.reason && (
                    <p id="rr-reason-err" role="alert" className="mt-1 text-xs text-red-600">
                      {fieldErr.reason}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="rr-remedy" className="mb-1.5 block text-sm font-semibold text-[#0b1f2a]">
                    What would you like? (optional)
                  </label>
                  <select id="rr-remedy" value={remedy} onChange={(e) => setRemedy(e.target.value as ReturnRemedy)} className={input}>
                    {REMEDIES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-4">
                <label htmlFor="rr-desc" className="mb-1.5 block text-sm font-semibold text-[#0b1f2a]">
                  Tell us more (optional)
                </label>
                <textarea id="rr-desc" rows={4} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} className={input} />
              </div>

              <p className="mt-3 text-xs text-slate-500">
                What you ask for is a preference. Our team looks at every request and decides the outcome, so we can’t promise a particular result yet.
              </p>
              <div className="mt-4 flex gap-3">
                <button type="submit" disabled={busy} className={btnPrimary}>
                  {busy ? "Sending…" : "Send my return request"}
                </button>
                <button type="button" onClick={() => setScreen("order")} className={btnOutline}>
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* One return */}
          {screen === "detail" && active && (
            <div>
              <button type="button" onClick={() => setScreen("order")} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:underline">
                <ArrowLeft className="h-4 w-4" /> Back to order
              </button>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Return</p>
              <h4 className="text-lg font-extrabold text-[#111827]">{active.reference}</h4>
              <p className="text-xs text-slate-500">
                For order {active.order_ref} · asked {fmtDate(active.created_at)}
              </p>

              {/* status_label as given by the API; `status` only drives the progress bar */}
              <p className="mt-4 flex items-center gap-2 text-base font-bold text-[#0b1f2a]">
                {active.status === "closed" && <CheckCircle2 className="h-5 w-5 text-green-600" />}
                {active.status_label}
              </p>
              <div className="mt-3 flex gap-1" role="img" aria-label={`Progress: ${active.status_label}`}>
                {PROGRESS.map((_, i) => (
                  <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= progressIndex(active.status) ? "bg-[#c8104e]" : "bg-slate-200"}`} />
                ))}
              </div>

              {active.refund_label && <p className="mt-3 text-sm font-semibold text-[#0b4c59]">{active.refund_label}</p>}
              {PARCEL_LABELS[active.return_parcel] && <p className="mt-1 text-sm text-slate-600">{PARCEL_LABELS[active.return_parcel]}</p>}

              {active.decision && active.decision_explanation && (
                <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-800">
                  <p className="font-bold">
                    {active.decision === "upheld" ? "Your claim was upheld" : active.decision === "partially_upheld" ? "Your claim was partly upheld" : "Your claim was not upheld"}
                  </p>
                  <p className="mt-1 whitespace-pre-line">{active.decision_explanation}</p>
                </div>
              )}

              <h5 className="mt-5 text-sm font-extrabold text-[#111827]">Items</h5>
              <ul className="mt-1 text-sm text-slate-700">
                {active.items.map((i, k) => (
                  <li key={k}>
                    {i.name} × {i.quantity}
                  </li>
                ))}
              </ul>

              {active.timeline.length > 0 && (
                <>
                  <h5 className="mt-5 text-sm font-extrabold text-[#111827]">History</h5>
                  <ol className="mt-1 space-y-1 text-sm text-slate-700">
                    {active.timeline.map((t, k) => {
                      const detail = t.kind === "status" ? STATUS_LABELS[t.to || ""] : t.kind === "logistics" ? PARCEL_LABELS[t.to || ""] : t.kind === "financial" ? REFUND_LABELS[t.to || ""] : "";
                      return (
                        <li key={k}>
                          <span className="text-xs text-slate-500">{fmtDateTime(t.at)}</span> · {KIND_LABELS[t.kind] || "Update"}
                          {detail ? `: ${detail}` : ""}
                        </li>
                      );
                    })}
                  </ol>
                </>
              )}

              {/* Actions: only when the case allows them */}
              {(active.can_withdraw || active.can_request_review) && (
                <div className="mt-6 border-t border-slate-100 pt-4">
                  {actionMode === null && (
                    <div className="flex flex-wrap gap-3">
                      {active.can_withdraw && (
                        <button type="button" onClick={() => { setActionMode("withdraw"); setActionText(""); setFieldErr({}); }} className={btnOutline}>
                          Withdraw this request
                        </button>
                      )}
                      {active.can_request_review && (
                        <button type="button" onClick={() => { setActionMode("review"); setActionText(""); setFieldErr({}); }} className={btnPrimary}>
                          Ask us to review this decision
                        </button>
                      )}
                    </div>
                  )}
                  {actionMode === "withdraw" && (
                    <div>
                      <label htmlFor="rr-wd" className="mb-1.5 block text-sm font-semibold text-[#0b1f2a]">
                        Why are you withdrawing? (optional)
                      </label>
                      <textarea id="rr-wd" rows={2} value={actionText} onChange={(e) => setActionText(e.target.value)} className={input} />
                      <div className="mt-3 flex gap-3">
                        <button type="button" disabled={busy} onClick={doWithdraw} className={btnPrimary}>
                          {busy ? "Working…" : "Confirm withdraw"}
                        </button>
                        <button type="button" onClick={() => setActionMode(null)} className={btnOutline}>
                          Keep my request
                        </button>
                      </div>
                    </div>
                  )}
                  {actionMode === "review" && (
                    <div>
                      <label htmlFor="rr-rv" className="mb-1.5 block text-sm font-semibold text-[#0b1f2a]">
                        Why would you like us to look again?
                      </label>
                      <textarea
                        id="rr-rv"
                        rows={3}
                        value={actionText}
                        onChange={(e) => setActionText(e.target.value)}
                        aria-invalid={fieldErr.review ? true : undefined}
                        aria-describedby={fieldErr.review ? "rr-rv-err" : undefined}
                        className={input}
                      />
                      {fieldErr.review && (
                        <p id="rr-rv-err" role="alert" className="mt-1 text-xs text-red-600">
                          {fieldErr.review}
                        </p>
                      )}
                      <div className="mt-3 flex gap-3">
                        <button type="button" disabled={busy} onClick={doReview} className={btnPrimary}>
                          {busy ? "Sending…" : "Send for review"}
                        </button>
                        <button type="button" onClick={() => setActionMode(null)} className={btnOutline}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
