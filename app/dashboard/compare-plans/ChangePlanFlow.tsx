"use client";

/**
 * Change or upgrade plan — 4 screens: Choose line, Compare plans, Confirm impact, Change status.
 * Built from FRONTEND_GUIDE_Change-or-Upgrade-Plan. The backend decides everything:
 * we never work out a price, date or eligibility here, and `null` is shown as "—" (never £0.00).
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Layers,
  Smartphone,
  Calendar,
  FileText,
  Radio,
  ShieldCheck,
  Tag,
  Headphones,
  Info,
  RefreshCw,
  Loader2,
  Pencil,
  AlertTriangle,
} from "lucide-react";

import { getLines, type Line } from "../add-new-number/addLineApi";
import {
  PlanChangeError,
  TERM_LABEL,
  REQUOTE_CODES,
  TERMINAL_STATUSES,
  cancelPlanChange,
  confirmPlanChange,
  getEligiblePlans,
  getPlanChange,
  gbp,
  gbpSigned,
  newIdempotencyKey,
  openDocument,
  postPlanQuote,
  setNickname,
  type EligiblePlan,
  type EligibleResponse,
  type PlanChangeQuote,
  type PlanChangeStatus,
  type PlanTerm,
} from "../../services/planChangeApi";

interface Props {
  userName: string;
  initialLineId?: string;
  initialPlanId?: string;
  initialStep?: 1 | 2 | 3;
  onClose: () => void;
  onContactSupport: () => void;
}

const STEPS = ["Choose line", "Compare plans", "Confirm impact", "Change status"];
const POLL_MS = 30_000;
const nowMs = () => Date.now();

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function termText(t: string | null | undefined): string {
  if (t === "30D") return "30-day plan";
  if (t === "12M") return "12-month contract";
  if (t === "24M") return "24-month contract";
  return "Contract not confirmed";
}

/** A charge: null means we don't know yet — never show £0.00 for it. */
function charge(v: string | null | undefined): string {
  return v == null ? "To be confirmed" : gbp(v);
}

function lineName(l: Line): string {
  return l.nickname || l.msisdn || "Number not confirmed";
}

function Hero({ title, sub, chips }: { title: string; sub: string; chips: { icon: React.ReactNode; text: string }[] }) {
  return (
    <section className="relative overflow-hidden bg-[#0A261E] text-white">
      <div className="absolute inset-y-0 right-0 w-full lg:w-[62%]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/customer-journey/image (11).png"
          alt="London skyline at night"
          className="h-full w-full object-cover object-right"
        />
      </div>
      <div className="absolute inset-0 bg-gradient-to-r from-[#08291F] to-[#0B3A2B] max-lg:opacity-85 lg:[clip-path:polygon(0_0,62%_0,44%_100%,0_100%)]" />
      <div className="relative max-w-5xl mx-auto px-5 sm:px-10 py-10 sm:py-12">
        <div className="max-w-xl">
          <h1 className="text-3xl sm:text-4xl font-bold leading-[1.1] tracking-tight">{title}</h1>
          <p className="mt-3 text-sm text-[#E1E8E5]">{sub}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {chips.map((c, i) => (
              <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 text-xs font-semibold">
                {c.icon}
                {c.text}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Stepper({ step }: { step: number }) {
  return (
    <div className="bg-white border-b border-slate-200">
      <ol className="max-w-5xl mx-auto px-5 sm:px-10 py-4 grid grid-cols-4 gap-2 text-xs">
        {STEPS.map((s, i) => {
          const n = i + 1;
          const done = step > n;
          const current = step === n;
          return (
            <li key={s} className="flex items-center gap-2 min-w-0" aria-current={current ? "step" : undefined}>
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                  done ? "bg-emerald-600 text-white" : current ? "bg-[#D6125A] text-white" : "border border-slate-300 text-slate-500"
                }`}
              >
                {done ? <Check className="w-3.5 h-3.5" /> : n}
              </span>
              <span className={`truncate font-semibold ${current ? "text-[#D6125A]" : "text-slate-600"}`}>{s}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function HelpCard({ onContactSupport }: { onContactSupport: () => void }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
      <div className="w-12 h-12 rounded-xl bg-[#FDE8F1] text-[#D6125A] flex items-center justify-center shrink-0">
        <Headphones className="w-6 h-6" />
      </div>
      <div className="min-w-0">
        <div className="text-sm font-bold text-[#0B3D2E]">Need help switching?</div>
        <div className="text-xs text-slate-500">Our UK team can help with your plan change.</div>
        <button
          type="button"
          onClick={onContactSupport}
          className="mt-2 px-3 py-1.5 rounded-full border border-[#D6125A] text-[#D6125A] text-xs font-semibold hover:bg-[#FDE8F1] cursor-pointer"
        >
          Contact support
        </button>
      </div>
    </div>
  );
}

function SummaryCard({ title, rows, children }: { title: string; rows: [string, string][]; children?: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="px-4 py-3 bg-gradient-to-r from-[#0B3D2E] to-[#B4144B] text-white text-sm font-bold">{title}</div>
      <dl className="p-4 space-y-2.5 text-xs">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3">
            <dt className="text-slate-500">{k}</dt>
            <dd className="font-semibold text-[#0B3D2E] text-right">{v}</dd>
          </div>
        ))}
        {children}
      </dl>
    </div>
  );
}

function DryRunBanner() {
  return (
    <div role="status" className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-900 flex items-center gap-2">
      <AlertTriangle className="w-4 h-4 shrink-0" />
      Dry run: this is a test. Nothing real will change.
    </div>
  );
}

function ErrorBox({ message, children }: { message: string; children?: React.ReactNode }) {
  return (
    <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs leading-5">
      {message}
      {children}
    </div>
  );
}

/** Inline nickname editor (PATCH /lines/<id>/nickname/). */
function NicknameEditor({ line, onSaved }: { line: Line; onSaved: (nickname: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(line.nickname || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const save = async () => {
    setBusy(true);
    setErr("");
    try {
      const r = await setNickname(line.id, value);
      onSaved(r.nickname || "");
      setEditing(false);
    } catch (e) {
      setErr(e instanceof PlanChangeError ? e.message : "We couldn't save that name. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setValue(line.nickname || "");
          setEditing(true);
        }}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D6125A] hover:underline cursor-pointer"
      >
        <Pencil className="w-3 h-3" /> {line.nickname ? "Rename" : "Add a nickname"}
      </button>
    );
  }
  return (
    <div className="mt-2">
      <div className="flex items-center gap-2">
        <input
          value={value}
          maxLength={30}
          onChange={(e) => setValue(e.target.value)}
          aria-label="Nickname"
          placeholder="e.g. Sam's phone"
          className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs w-48 focus:outline-none focus:border-[#D6125A]"
        />
        <button
          type="button"
          onClick={save}
          disabled={busy}
          className="px-3 py-1.5 rounded-full bg-[#D6125A] text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
        >
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={() => setEditing(false)} className="text-[11px] font-semibold text-slate-500 cursor-pointer">
          Cancel
        </button>
      </div>
      <div className="text-[10px] text-slate-400 mt-1">Leave empty to clear it. Up to 30 characters.</div>
      {err && <div role="alert" className="text-[11px] text-rose-700 mt-1">{err}</div>}
    </div>
  );
}

export default function ChangePlanFlow({
  userName,
  initialLineId,
  initialPlanId,
  initialStep = 1,
  onClose,
  onContactSupport,
}: Props) {
  const firstName = (userName || "").trim().split(/\s+/)[0] || "";
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Screen 1
  const [lines, setLines] = useState<Line[]>([]);
  const [linesLoading, setLinesLoading] = useState(true);
  const [linesError, setLinesError] = useState("");
  const [lineId, setLineId] = useState<string>("");

  // Screen 2
  const [eligible, setEligible] = useState<EligibleResponse | null>(null);
  const [eligibleLoading, setEligibleLoading] = useState(false);
  const [eligibleError, setEligibleError] = useState<PlanChangeError | null>(null);
  const [term, setTerm] = useState<PlanTerm | "">("");
  const [planKey, setPlanKey] = useState<string>(""); // `${id}:${term}`

  // Screen 3
  const [quote, setQuote] = useState<PlanChangeQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<PlanChangeError | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [opened, setOpened] = useState<string[]>([]);
  const [docError, setDocError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<PlanChangeError | null>(null);
  const idemKey = useRef<string>("");
  const [offsetMs, setOffsetMs] = useState(0);
  const [nowTick, setNowTick] = useState(() => nowMs());

  // Screen 4
  const [status, setStatus] = useState<PlanChangeStatus | null>(null);
  const [statusError, setStatusError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lastCheck, setLastCheck] = useState(0);

  const line = lines.find((l) => l.id === lineId) || null;
  const changeable = (l: Line) => l.can_change_plan === true;

  // ── Screen 2 ──
  const loadEligible = useCallback(async (l: Line, wantPlanId?: string) => {
    setEligibleLoading(true);
    setEligibleError(null);
    setEligible(null);
    setPlanKey("");
    setStep(2);
    try {
      const r = await getEligiblePlans(l.id);
      setEligible(r);
      const terms = r.terms_available || [];
      const own = l.contract?.term && terms.includes(l.contract.term) ? l.contract.term : null;
      const t = own || terms[0] || "";
      setTerm(t);
      if (wantPlanId) {
        const hit = r.plans.find((p) => String(p.id) === String(wantPlanId) && p.term === t && p.eligible);
        if (hit) setPlanKey(`${hit.id}:${hit.term}`);
      }
    } catch (e) {
      setEligibleError(e instanceof PlanChangeError ? e : new PlanChangeError(0, "ERROR", "Something went wrong. Please try again."));
    } finally {
      setEligibleLoading(false);
    }
  }, []);

  // ── load lines (Screen 1) ──
  // Also preselects the line/plan the customer came in with (after the load, not in an effect body).
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await getLines();
        if (!alive) return;
        const list = r.lines || [];
        setLines(list);
        const match = list.find((l) => l.id === initialLineId);
        if (match) {
          setLineId(match.id);
          if (initialStep >= 2 && match.can_change_plan === true) void loadEligible(match, initialPlanId);
        } else if (list.length === 1 && list[0].can_change_plan === true) {
          setLineId(list[0].id);
        }
      } catch (e) {
        if (alive) setLinesError(e instanceof Error ? e.message : "We couldn't load your lines.");
      } finally {
        if (alive) setLinesLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shownPlans: EligiblePlan[] = eligible && term ? eligible.plans.filter((p) => p.term === term) : [];
  const targetPlan = shownPlans.find((p) => `${p.id}:${p.term}` === planKey) || null;

  // ── Screen 3: quote ──
  const loadQuote = async () => {
    if (!line || !targetPlan) return;
    setStep(3);
    setQuote(null);
    setQuoteError(null);
    setSubmitError(null);
    setDocError("");
    setAgreed(false); // never pre-ticked
    setOpened([]);
    setQuoteLoading(true);
    try {
      const q = await postPlanQuote(line.id, targetPlan.id, targetPlan.term);
      idemKey.current = newIdempotencyKey(); // one key per confirm screen
      const server = Date.parse(q.server_time);
      setOffsetMs(Number.isNaN(server) ? 0 : server - nowMs());
      setNowTick(nowMs());
      setQuote(q);
    } catch (e) {
      setQuoteError(e instanceof PlanChangeError ? e : new PlanChangeError(0, "ERROR", "Something went wrong. Please try again."));
    } finally {
      setQuoteLoading(false);
    }
  };

  // Countdown (uses server time offset, not the device clock)
  useEffect(() => {
    if (step !== 3 || !quote) return;
    const id = setInterval(() => setNowTick(nowMs()), 1000);
    return () => clearInterval(id);
  }, [step, quote]);

  const secondsLeft = quote ? Math.max(0, Math.floor((Date.parse(quote.valid_until) - (nowTick + offsetMs)) / 1000)) : 0;
  const expired = !!quote && secondsLeft <= 0;

  const docsNeeded = quote?.documents || [];
  const docsOk = docsNeeded.every((d) => d.dry_run || opened.includes(d.type));
  const needsConsent = !!quote?.consent_statement;
  const canConfirm =
    !!quote && quote.self_service_allowed && !expired && docsOk && (!needsConsent || agreed) && !submitting;

  const handleOpenDoc = async (type: string, url: string | null | undefined) => {
    if (!url) return;
    setDocError("");
    const ok = await openDocument(url);
    if (ok) setOpened((o) => (o.includes(type) ? o : [...o, type]));
    else setDocError("We couldn't open that document. Please try again, or contact support.");
  };

  const submit = async () => {
    if (!line || !quote || !canConfirm) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const s = await confirmPlanChange(
        line.id,
        {
          quote_id: quote.quote_id,
          quote_token: quote.quote_token,
          consent_version: quote.consent_version,
          documents_opened: docsNeeded.filter((d) => d.dry_run || opened.includes(d.type)).map((d) => d.type),
        },
        idemKey.current
      );
      setStatus(s);
      setLastCheck(nowMs());
      setStep(4);
    } catch (e) {
      setSubmitError(e instanceof PlanChangeError ? e : new PlanChangeError(0, "ERROR", "Something went wrong. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  // ── Screen 4 ──
  const openStatus = useCallback(async (reference: string) => {
    setStatusError("");
    setStatus(null);
    setStep(4);
    try {
      setStatus(await getPlanChange(reference));
      setLastCheck(nowMs());
    } catch (e) {
      setStatusError(e instanceof PlanChangeError ? e.message : "We couldn't load this change.");
    }
  }, []);

  const statusRef = status?.reference;
  const refreshStatus = useCallback(async () => {
    if (!statusRef) return;
    setChecking(true);
    try {
      setStatus(await getPlanChange(statusRef));
      setLastCheck(nowMs());
      setStatusError("");
    } catch (e) {
      setStatusError(e instanceof PlanChangeError ? e.message : "We couldn't check for updates.");
    } finally {
      setChecking(false);
    }
  }, [statusRef]);

  // Poll at most every 30s, only while the page is visible and the change is still moving.
  const reference = status?.reference;
  const terminal = status ? TERMINAL_STATUSES.has(status.status) : true;
  useEffect(() => {
    if (step !== 4 || !reference || terminal) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refreshStatus();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [step, reference, terminal, refreshStatus]);

  const [canCheckNow, setCanCheckNow] = useState(true);
  useEffect(() => {
    if (step !== 4) return;
    const tick = () => setCanCheckNow(nowMs() - lastCheck >= POLL_MS);
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [step, lastCheck]);

  const cancel = async () => {
    if (!status || cancelling) return;
    if (!window.confirm("Cancel this plan change? Your plan stays as it is.")) return;
    setCancelling(true);
    setStatusError("");
    try {
      setStatus(await cancelPlanChange(status.reference));
      setLastCheck(nowMs());
    } catch (e) {
      setStatusError(e instanceof PlanChangeError ? e.message : "We couldn't cancel this change.");
    } finally {
      setCancelling(false);
    }
  };

  const unavailable = (e: PlanChangeError | null) => e?.code === "PLAN_CHANGE_UNAVAILABLE";

  const footerStrip = (
    <div className="max-w-5xl mx-auto px-5 sm:px-10 pb-10">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
        {[
          [<ShieldCheck key="a" className="w-4 h-4" />, "Clear impact", "Before and after, side by side"],
          [<Calendar key="b" className="w-4 h-4" />, "Dated change", "Start date confirmed by us"],
          [<Tag key="c" className="w-4 h-4" />, "No hidden fees", "Any charge shown first"],
          [<Headphones key="d" className="w-4 h-4" />, "UK-based support", "Here when you need us"],
        ].map(([icon, t, s], i) => (
          <div key={i} className="flex items-start gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[#FDE8F1] text-[#D6125A] flex items-center justify-center shrink-0">{icon as React.ReactNode}</span>
            <div>
              <div className="font-bold text-[#0B3D2E]">{t as string}</div>
              <div className="text-slate-500">{s as string}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const btnPrimary =
    "px-5 py-2.5 rounded-full bg-[#D6125A] disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer";
  const btnGhost =
    "px-4 py-2 rounded-full border border-[#D6125A] text-[#D6125A] text-xs font-bold flex items-center gap-1.5 cursor-pointer";

  const dryRun = !!(eligible?.dry_run || quote?.dry_run || status?.dry_run);
  const currentPlanName = line?.plan?.name || "";
  const currentPriceText = line?.plan?.price != null ? gbp(line.plan.price) : "—";

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-[#F6F4F8] text-[#0B3D2E]">
      {/* ─────────── STEP 1: choose line ─────────── */}
      {step === 1 && (
        <>
          <Hero
            title="Change or upgrade your plan"
            sub="Choose a line to see which plans it can move to. You'll see exactly what changes before you confirm."
            chips={[
              { icon: <Layers className="w-3.5 h-3.5" />, text: "Compare side by side" },
              { icon: <FileText className="w-3.5 h-3.5" />, text: "See the impact first" },
            ]}
          />
          <Stepper step={step} />
          <div className="max-w-5xl mx-auto px-5 sm:px-10 py-8 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="rounded-2xl bg-gradient-to-r from-[#0B3D2E] to-[#B4144B] text-white p-4">
                <div className="text-lg font-bold">{firstName ? `Hello, ${firstName}` : "Hello"}</div>
                <div className="text-xs text-white/85">
                  {lines.length} line{lines.length === 1 ? "" : "s"} on your account · {lines.filter(changeable).length} can change plan now
                </div>
              </div>
              <div className="flex items-start gap-2 p-3 rounded-xl bg-blue-50 text-xs text-slate-600">
                <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                <span>Changing plan can affect your contract. We&apos;ll show exactly what changes before you confirm.</span>
              </div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#D6125A]" />
                Which line would you like to change?
              </h2>

              {linesLoading && (
                <p role="status" className="text-sm text-slate-500 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading your lines…
                </p>
              )}
              {linesError && <ErrorBox message={linesError} />}

              {!linesLoading && !linesError && lines.length === 0 && (
                <div className="p-4 rounded-xl border border-dashed border-slate-300 text-sm text-slate-500">
                  We couldn&apos;t find a Zoiko line on your account yet, so there is nothing to change.
                </div>
              )}

              <div className="space-y-3">
                {lines.map((l) => {
                  const selected = l.id === lineId;
                  const ok = changeable(l);
                  const pc = l.pending_change;
                  return (
                    <div
                      key={l.id}
                      className={`rounded-2xl border p-4 ${selected ? "border-[#D6125A] ring-2 ring-[#D6125A]/20" : "border-slate-200"} ${ok ? "bg-white" : "bg-slate-50"}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-bold">{lineName(l)}</div>
                          {l.nickname && l.msisdn && <div className="text-[11px] text-slate-500">{l.msisdn}</div>}
                          <NicknameEditor
                            line={l}
                            onSaved={(n) => setLines((prev) => prev.map((x) => (x.id === l.id ? { ...x, nickname: n } : x)))}
                          />
                        </div>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                            ok ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {ok ? "Can change plan" : "Can't change now"}
                        </span>
                      </div>
                      <div className="mt-3 rounded-xl bg-[#FDF2F6] p-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-slate-500">Current plan</div>
                          <div className="text-sm font-bold">{l.plan?.name || "Plan not confirmed"}</div>
                          <div className="text-[11px] text-slate-500">{l.plan?.data_allowance ? `${l.plan.data_allowance} data` : "—"}</div>
                        </div>
                        <div className="text-right text-[#D6125A] font-extrabold text-lg">
                          {l.plan?.price != null ? gbp(l.plan.price) : "—"}
                        </div>
                      </div>
                      <div className="mt-3 text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                        <span>
                          Contract: <span className="font-semibold text-[#0B3D2E]">{termText(l.contract?.term)}</span>
                          {l.contract?.months_remaining != null ? ` · ${l.contract.months_remaining} months left` : ""}
                        </span>
                        <span>
                          Renews: <span className="font-semibold text-[#0B3D2E]">{fmtDate(l.renewal_date)}</span>
                        </span>
                      </div>

                      {pc && (
                        <div className="mt-3 p-3 rounded-xl border border-[#D6125A]/30 bg-[#FDF2F6] text-xs">
                          {pc.dry_run && <div className="font-bold text-amber-800 mb-1">Dry run</div>}
                          <div className="font-bold">Change already scheduled</div>
                          <div className="text-slate-600">
                            Moving to {pc.to_plan}
                            {pc.start_date ? ` from ${fmtDate(pc.start_date)}` : ""}.
                          </div>
                          <button
                            type="button"
                            onClick={() => openStatus(pc.reference)}
                            className="mt-2 font-semibold text-[#D6125A] underline cursor-pointer"
                          >
                            View change status
                          </button>
                        </div>
                      )}

                      {ok ? (
                        <button
                          type="button"
                          onClick={() => setLineId(l.id)}
                          className={`mt-3 px-4 py-2 rounded-full text-xs font-bold cursor-pointer ${
                            selected ? "bg-[#D6125A] text-white" : "border border-[#D6125A] text-[#D6125A] hover:bg-[#FDE8F1]"
                          }`}
                        >
                          {selected ? "✓ Selected" : "Change plan"}
                        </button>
                      ) : (
                        <div className="mt-3 p-3 rounded-xl border border-slate-200 text-xs text-slate-600">
                          {l.change_block_reason?.message || "This line can't change plan right now."}
                          <button
                            type="button"
                            onClick={onContactSupport}
                            className="ml-2 font-semibold text-[#D6125A] underline cursor-pointer"
                          >
                            Contact support
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button type="button" onClick={onClose} className={btnGhost}>
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
                <button type="button" disabled={!line || !changeable(line)} onClick={() => line && loadEligible(line)} className={btnPrimary}>
                  See eligible plans <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <SummaryCard
                title="Selected line"
                rows={
                  line
                    ? [
                        ["Line", lineName(line)],
                        ["Current plan", currentPlanName || "—"],
                        ["Current price", currentPriceText],
                        ["UK data", line.plan?.data_allowance || "—"],
                        ["UK calls", line.plan?.minutes || "—"],
                        ["Contract", termText(line.contract?.term)],
                      ]
                    : [["Line", "Choose a line"]]
                }
              />
              <HelpCard onContactSupport={onContactSupport} />
            </div>
          </div>
        </>
      )}

      {/* ─────────── STEP 2: compare plans ─────────── */}
      {step === 2 && line && (
        <>
          <Hero
            title="Compare your plan"
            sub={`${lineName(line)} is on ${currentPlanName || "its current plan"}. Here are the plans it can move to.`}
            chips={[
              { icon: <ShieldCheck className="w-3.5 h-3.5" />, text: "Every plan shown" },
              { icon: <Layers className="w-3.5 h-3.5" />, text: "Side by side" },
            ]}
          />
          <Stepper step={step} />
          <div className="max-w-5xl mx-auto px-5 sm:px-10 py-8 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              {dryRun && <DryRunBanner />}
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#D6125A]" /> Choose a new plan
              </h2>

              {eligibleLoading && (
                <p role="status" className="text-sm text-slate-500 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Checking which plans you can move to…
                </p>
              )}

              {eligibleError && unavailable(eligibleError) ? (
                <div role="alert" className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm leading-6">
                  <div className="font-bold mb-1">Plan changes aren&apos;t available yet</div>
                  {eligibleError.message}
                </div>
              ) : eligibleError ? (
                <ErrorBox message={eligibleError.message} />
              ) : null}

              {eligible && (
                <>
                  {!eligible.commercial_data.available && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-5">
                      {eligible.commercial_data.message || "Some of your plan details aren't confirmed yet."}
                    </div>
                  )}
                  {!eligible.can_change_plan && eligible.change_block_reason && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs leading-5">
                      {eligible.change_block_reason.message}
                      <button type="button" onClick={onContactSupport} className="ml-2 font-semibold text-[#D6125A] underline cursor-pointer">
                        Contact support
                      </button>
                    </div>
                  )}
                  {eligible.policy_text && <p className="text-xs text-slate-600 leading-5">{eligible.policy_text}</p>}

                  {eligible.terms_available.length > 1 && (
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-xs font-bold">Contract length</span>
                      <div className="inline-flex rounded-full border border-slate-200 overflow-hidden">
                        {eligible.terms_available.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => {
                              setTerm(t);
                              setPlanKey("");
                            }}
                            className={`px-4 py-2 text-xs font-bold cursor-pointer ${
                              term === t ? "bg-[#D6125A] text-white" : "bg-white text-slate-600"
                            }`}
                          >
                            {TERM_LABEL[t]}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="text-xs font-bold text-slate-500">Plans for this line</div>
                  {shownPlans.length === 0 ? (
                    <div className="p-4 rounded-xl border border-dashed border-slate-300 text-sm text-slate-500">
                      No plans are listed for this contract length right now.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {shownPlans.map((p) => {
                        const key = `${p.id}:${p.term}`;
                        const sel = planKey === key;
                        const disabled = !p.eligible || !eligible.can_change_plan;
                        return (
                          <div key={key} className="flex flex-col">
                            <button
                              type="button"
                              disabled={disabled}
                              aria-pressed={sel}
                              onClick={() => setPlanKey(key)}
                              className={`text-center rounded-2xl border p-4 transition ${
                                disabled
                                  ? "border-slate-200 bg-slate-50 opacity-70 cursor-not-allowed"
                                  : sel
                                  ? "border-[#D6125A] ring-2 ring-[#D6125A]/20 bg-[#FDF2F6] cursor-pointer"
                                  : "border-slate-200 hover:border-[#D6125A]/50 cursor-pointer"
                              }`}
                            >
                              <div className="flex items-start justify-between">
                                <span className="text-[11px] font-semibold text-slate-600 text-left">{p.name}</span>
                                <span
                                  className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                                    sel ? "bg-[#D6125A] border-[#D6125A] text-white" : "border-slate-300"
                                  }`}
                                >
                                  {sel && <Check className="w-3 h-3" />}
                                </span>
                              </div>
                              <div className="mt-2 text-2xl font-extrabold">{p.data_allowance || "—"}</div>
                              <div className="mt-1 text-sm font-bold text-[#D6125A]">
                                {gbp(p.price)}
                                <span className="text-[11px] text-slate-500 font-medium">/mo</span>
                              </div>
                              {p.price_difference != null && (
                                <div className="text-[10px] text-slate-500 mt-0.5">{gbpSigned(p.price_difference)} vs now</div>
                              )}
                            </button>
                            {!p.eligible && p.reason && (
                              <p className="mt-1.5 text-[11px] leading-4 text-slate-500">{p.reason.message}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {targetPlan && (
                    <div className="rounded-2xl border border-slate-200 overflow-hidden text-xs">
                      <div className="grid grid-cols-3 bg-slate-50 font-bold px-3 py-2">
                        <span />
                        <span>Now</span>
                        <span className="text-[#D6125A]">{targetPlan.name}</span>
                      </div>
                      {[
                        ["Plan", currentPlanName || "—", targetPlan.name],
                        ["UK data", line.plan?.data_allowance || "—", targetPlan.data_allowance || "—"],
                        ["UK calls", line.plan?.minutes || "—", targetPlan.calls || "—"],
                        ["UK texts", line.plan?.texts || "—", targetPlan.texts || "—"],
                        ["Roaming", "—", targetPlan.roaming || "—"],
                        [
                          "Price",
                          eligible.current_price != null ? `${gbp(eligible.current_price)} a month` : "—",
                          targetPlan.price != null ? `${gbp(targetPlan.price)} a month` : "—",
                        ],
                      ].map(([k, a, b]) => (
                        <div key={k} className="grid grid-cols-3 px-3 py-2 border-t border-slate-100">
                          <span className="text-slate-500">{k}</span>
                          <span>{a}</span>
                          <span className="font-semibold">{b}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setStep(1)} className={btnGhost}>
                  <ArrowLeft className="w-3.5 h-3.5" /> Choose another line
                </button>
                <button type="button" disabled={!targetPlan || eligibleLoading} onClick={loadQuote} className={btnPrimary}>
                  Review change <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <SummaryCard
                title="Your change"
                rows={[
                  ["Line", lineName(line)],
                  ["Current plan", currentPlanName || "—"],
                  ["Current price", eligible?.current_price != null ? gbp(eligible.current_price) : currentPriceText],
                ]}
              >
                <div className="pt-2 text-xs text-slate-500">
                  {targetPlan ? (
                    <span className="font-semibold text-[#0B3D2E]">
                      New plan: {targetPlan.name}
                      {targetPlan.price_difference != null ? ` (${gbpSigned(targetPlan.price_difference)} a month)` : ""}
                    </span>
                  ) : (
                    "Pick a plan to see the difference."
                  )}
                </div>
              </SummaryCard>
              <HelpCard onContactSupport={onContactSupport} />
            </div>
          </div>
        </>
      )}

      {/* ─────────── STEP 3: confirm impact ─────────── */}
      {step === 3 && line && (
        <>
          <Hero
            title="Confirm your plan change"
            sub={`Moving ${lineName(line)} from ${currentPlanName || "your current plan"} to ${targetPlan?.name || "your new plan"}.`}
            chips={[
              { icon: <Calendar className="w-3.5 h-3.5" />, text: quote?.start_date ? `Starts ${fmtDate(quote.start_date)}` : "Start date confirmed by us" },
              { icon: <FileText className="w-3.5 h-3.5" />, text: targetPlan ? TERM_LABEL[targetPlan.term] : "Contract" },
            ]}
          />
          <Stepper step={step} />
          <div className="max-w-5xl mx-auto px-5 sm:px-10 py-8 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
              {quote?.dry_run && <DryRunBanner />}

              {quoteLoading && (
                <p role="status" className="text-sm text-slate-500 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Getting your quote…
                </p>
              )}

              {quoteError && unavailable(quoteError) ? (
                <div role="alert" className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm leading-6">
                  <div className="font-bold mb-1">Plan changes aren&apos;t available yet</div>
                  {quoteError.message}
                </div>
              ) : quoteError ? (
                <ErrorBox message={quoteError.message}>
                  {["LINE_NOT_ELIGIBLE", "CONTACT_SUPPORT", "NOT_AVAILABLE"].includes(quoteError.code) && (
                    <button type="button" onClick={onContactSupport} className="ml-2 font-semibold underline cursor-pointer">
                      Contact support
                    </button>
                  )}
                </ErrorBox>
              ) : null}

              {quote && (
                <>
                  <div>
                    <h2 className="text-lg font-bold flex items-center gap-2">
                      <FileText className="w-5 h-5 text-[#D6125A]" /> What changes
                    </h2>
                    <p className="text-xs text-slate-500">Read the before and after carefully.</p>
                  </div>

                  <div
                    role="timer"
                    aria-live="off"
                    className={`text-xs font-semibold flex items-center gap-1.5 ${expired ? "text-rose-700" : "text-slate-600"}`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {expired
                      ? "This quote has expired."
                      : `Quote valid for ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`}
                    {expired && (
                      <button type="button" onClick={loadQuote} className="ml-1 underline text-[#D6125A] cursor-pointer">
                        Get a new quote
                      </button>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 p-4">
                    <h3 className="text-sm font-bold mb-3">1. Before and after</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-stretch">
                      <div className="rounded-xl border border-slate-200 p-3 text-xs space-y-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Now</div>
                        <div className="text-sm font-bold">{quote.from.plan}</div>
                        <div className="text-slate-500">Price</div>
                        <div className="font-semibold">{quote.from.price != null ? `${gbp(quote.from.price)} a month` : "—"}</div>
                        <div className="text-slate-500">Contract</div>
                        <div className="font-semibold">{termText(quote.from.term)}</div>
                        <div className="text-slate-500">Contract ends</div>
                        <div className="font-semibold">{fmtDate(quote.from.contract_end)}</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#D6125A] self-center hidden sm:block" />
                      <div className="rounded-xl border border-[#D6125A] p-3 text-xs space-y-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-[#D6125A] font-bold">New</div>
                        <div className="text-sm font-bold">{quote.to.plan}</div>
                        <div className="text-slate-500">Price</div>
                        <div className="font-semibold">{quote.to.price != null ? `${gbp(quote.to.price)} a month` : "—"}</div>
                        <div className="text-slate-500">Allowances</div>
                        <div className="font-semibold">
                          {[quote.to.data_allowance && `${quote.to.data_allowance} data`, quote.to.calls, quote.to.texts]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </div>
                        <div className="text-slate-500">Contract</div>
                        <div className="font-semibold">{termText(quote.to.term)}</div>
                        <div className="text-slate-500">Starts</div>
                        <div className="font-semibold">{fmtDate(quote.start_date)}</div>
                      </div>
                    </div>
                    {quote.new_contract && (
                      <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-slate-700 leading-5">
                        {quote.new_contract_message && <div className="font-bold">{quote.new_contract_message}</div>}
                        <div>
                          New minimum term: {fmtDate(quote.to.contract_start)} to {fmtDate(quote.to.contract_end)}.
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 p-4 text-xs">
                    <h3 className="text-sm font-bold mb-2 flex items-center gap-2">
                      <Tag className="w-4 h-4 text-[#D6125A]" /> 2. Charges
                    </h3>
                    {[
                      ["Change per month", quote.price_difference != null ? gbpSigned(quote.price_difference) : "To be confirmed"],
                      ["Early exit charge", charge(quote.charges.early_exit_charge)],
                      ["Part-month charge", charge(quote.charges.part_month_charge)],
                      ["To pay today", charge(quote.charges.due_today)],
                      ["Your next bill", quote.charges.next_bill_message || "To be confirmed"],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-4 py-2 border-t border-slate-100 first:border-t-0">
                        <span className="text-slate-500">{k}</span>
                        <span className="font-semibold text-right">{v}</span>
                      </div>
                    ))}
                    {quote.charges.early_exit_message && <p className="mt-1 text-slate-600 leading-5">{quote.charges.early_exit_message}</p>}
                    <p className="mt-1 text-[11px] text-slate-400">Prices in {quote.currency}, VAT {quote.vat_basis}.</p>
                  </div>

                  {docsNeeded.length > 0 && (
                    <div className="rounded-2xl border border-slate-200 p-4 text-xs">
                      <h3 className="text-sm font-bold mb-2 flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#D6125A]" /> 3. Contract documents
                      </h3>
                      <p className="text-slate-500 mb-2">Open both documents before you confirm.</p>
                      <ul className="space-y-2">
                        {docsNeeded.map((d) => {
                          const done = opened.includes(d.type);
                          const label =
                            d.type === "contract_summary"
                              ? "Contract summary"
                              : d.type === "contract_information"
                              ? "Contract information"
                              : d.type;
                          return (
                            <li key={d.type} className="flex items-center justify-between gap-3">
                              <span className="font-semibold">
                                {label}
                                {d.version ? <span className="text-slate-400 font-normal"> · v{d.version}</span> : null}
                              </span>
                              {d.dry_run || !d.download_url ? (
                                <span className="text-slate-400">Placeholder (dry run)</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenDoc(d.type, d.download_url)}
                                  className="px-3 py-1.5 rounded-full border border-[#D6125A] text-[#D6125A] font-semibold hover:bg-[#FDE8F1] cursor-pointer inline-flex items-center gap-1"
                                >
                                  {done && <Check className="w-3 h-3" />}
                                  {done ? "Opened" : "Open"}
                                </button>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                      {docError && <div role="alert" className="mt-2 text-rose-700">{docError}</div>}
                    </div>
                  )}

                  {quote.consent_statement && (
                    <div className="rounded-2xl border border-slate-200 p-4 text-xs">
                      <h3 className="text-sm font-bold mb-2 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#D6125A]" /> Agree
                      </h3>
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={agreed}
                          onChange={(e) => setAgreed(e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-[#D6125A]"
                        />
                        <span>{quote.consent_statement}</span>
                      </label>
                    </div>
                  )}

                  {!quote.self_service_allowed && (
                    <div role="alert" className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs leading-5">
                      {quote.blocked_reason?.message || "We can't complete this change online right now."}
                      <button type="button" onClick={onContactSupport} className="ml-2 font-semibold text-[#D6125A] underline cursor-pointer">
                        Contact support
                      </button>
                    </div>
                  )}

                  {submitError && (
                    <ErrorBox message={submitError.message}>
                      {REQUOTE_CODES.has(submitError.code) && (
                        <button type="button" onClick={loadQuote} className="ml-2 font-semibold underline cursor-pointer">
                          Get a new quote
                        </button>
                      )}
                      {["CHANGE_SCHEDULED", "LINE_OPERATION_IN_PROGRESS", "PORT_IN_PROGRESS"].includes(submitError.code) && (
                        <button type="button" onClick={onContactSupport} className="ml-2 font-semibold underline cursor-pointer">
                          Contact support
                        </button>
                      )}
                    </ErrorBox>
                  )}
                </>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setStep(2)} className={btnGhost}>
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to compare
                </button>
                <button type="button" disabled={!canConfirm} onClick={submit} className={btnPrimary}>
                  {submitting ? "Sending…" : "Confirm change"} <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <SummaryCard
                title="Your change"
                rows={[
                  ["Line", lineName(line)],
                  ["From", quote?.from.plan || currentPlanName || "—"],
                  ["To", quote?.to.plan || targetPlan?.name || "—"],
                  ["Contract", quote ? termText(quote.to.term) : "—"],
                  ["New price", quote ? gbp(quote.to.price) : "—"],
                ]}
              >
                <div className="flex justify-between pt-2 text-sm font-bold text-[#D6125A] bg-[#FDF2F6] -mx-4 px-4 py-2 mt-2">
                  <span>To pay today</span>
                  <span>{quote ? charge(quote.charges.due_today) : "—"}</span>
                </div>
                <button type="button" onClick={() => setStep(2)} className="text-[#D6125A] font-semibold underline cursor-pointer pt-1 text-left">
                  Choose a different plan
                </button>
              </SummaryCard>
              <HelpCard onContactSupport={onContactSupport} />
            </div>
          </div>
        </>
      )}

      {/* ─────────── STEP 4: change status ─────────── */}
      {step === 4 && (
        <>
          <Hero
            title="Your plan change"
            sub={
              status
                ? `Request ${status.reference} · ${status.line.msisdn_masked} · ${status.from_plan} → ${status.to_plan}`
                : "Loading your change…"
            }
            chips={[
              { icon: <Clock className="w-3.5 h-3.5" />, text: status?.start_date ? `Starts ${fmtDate(status.start_date)}` : "Start date confirmed by us" },
              { icon: <Radio className="w-3.5 h-3.5" />, text: "Network partner and billing checks" },
            ]}
          />
          <Stepper step={step} />
          <div className="max-w-5xl mx-auto px-5 sm:px-10 py-8 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
              {!status && !statusError && (
                <p role="status" className="text-sm text-slate-500 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading…
                </p>
              )}
              {statusError && <ErrorBox message={statusError} />}

              {status && (
                <>
                  {status.dry_run && <DryRunBanner />}

                  <div
                    aria-live="polite"
                    className={`rounded-2xl border p-4 flex items-center gap-4 ${
                      status.status === "failed"
                        ? "border-rose-200 bg-rose-50"
                        : status.status === "cancelled" || status.status === "under_review"
                        ? "border-amber-200 bg-amber-50"
                        : "border-emerald-200 bg-emerald-50"
                    }`}
                  >
                    <span
                      className={`w-12 h-12 rounded-full text-white flex items-center justify-center shrink-0 ${
                        status.status === "failed" ? "bg-rose-600" : status.status === "cancelled" || status.status === "under_review" ? "bg-amber-500" : "bg-emerald-600"
                      }`}
                    >
                      {status.status === "failed" || status.status === "under_review" ? (
                        <AlertTriangle className="w-6 h-6" />
                      ) : (
                        <CheckCircle2 className="w-6 h-6" />
                      )}
                    </span>
                    <div>
                      <div className="text-lg font-bold capitalize">{status.status.replace("_", " ")}</div>
                      <div className="text-xs text-slate-700">{status.message}</div>
                    </div>
                  </div>

                  {status.new_contract && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs">A new contract term starts with this change.</div>
                  )}

                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2 mb-3">
                      <Calendar className="w-4 h-4 text-[#D6125A]" /> Progress
                    </h3>
                    <ol className="space-y-3 text-xs">
                      {status.steps.map((s, i) => (
                        <li key={s.key} className="flex items-start gap-3">
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                              s.state === "done"
                                ? "bg-[#D6125A] text-white"
                                : s.state === "current"
                                ? "border-2 border-[#D6125A] text-[#D6125A]"
                                : s.state === "stopped"
                                ? "bg-slate-300 text-white"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {s.state === "done" ? <Check className="w-3.5 h-3.5" /> : i + 1}
                          </span>
                          <div>
                            <div className="font-bold">{s.label}</div>
                            <div className="text-slate-500">
                              {s.state === "done"
                                ? "Done"
                                : s.state === "current"
                                ? "In progress"
                                : s.state === "stopped"
                                ? "Stopped"
                                : "Not started"}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ol>
                    <div className="mt-3 text-[11px] text-slate-500">
                      Network partner: {status.confirmations.network_partner.replace("_", " ")} · Billing: {status.confirmations.billing.replace("_", " ")}
                    </div>
                  </div>

                  {status.can_cancel && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between gap-3 flex-wrap">
                      <span>
                        You can cancel until <span className="font-semibold">{fmtDateTime(status.cancel_until)}</span>.
                      </span>
                      <button
                        type="button"
                        onClick={cancel}
                        disabled={cancelling}
                        className="px-4 py-2 rounded-full border border-rose-300 text-rose-700 text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        {cancelling ? "Cancelling…" : "Cancel this change"}
                      </button>
                    </div>
                  )}

                  {status.downloads.length > 0 && (
                    <div className="text-xs">
                      <h3 className="text-sm font-bold mb-2">Documents</h3>
                      <ul className="space-y-1.5">
                        {status.downloads.map((d, i) => (
                          <li key={`${d.type || d.label}-${i}`}>
                            {d.download_url ? (
                              <button
                                type="button"
                                onClick={() => openDocument(d.download_url as string)}
                                className="text-[#D6125A] font-semibold underline cursor-pointer"
                              >
                                {d.label || d.type || "Download"}
                              </button>
                            ) : (
                              <span>{d.label || d.type}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Info className="w-3.5 h-3.5" /> Your current plan stays in place until the change takes effect.
                  </div>
                </>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2 flex-wrap">
                <button type="button" onClick={onContactSupport} className={btnGhost}>
                  <RefreshCw className="w-3.5 h-3.5" /> Ask about this change
                </button>
                <div className="flex items-center gap-2">
                  {status && !terminal && (
                    <button
                      type="button"
                      onClick={refreshStatus}
                      disabled={checking || !canCheckNow}
                      className={btnGhost + " disabled:opacity-40"}
                    >
                      {checking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      Check for updates
                    </button>
                  )}
                  <button type="button" onClick={onClose} className={btnPrimary}>
                    Back to MyZoiko <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {status?.bill && (
                <SummaryCard
                  title="Your bill"
                  rows={[
                    ["This bill", gbp(status.bill.this_bill)],
                    ["New price from", fmtDate(status.bill.from_date)],
                    ["New price", gbp(status.bill.new_price)],
                    ["Change per month", gbpSigned(status.bill.change_per_month)],
                  ]}
                />
              )}
              <HelpCard onContactSupport={onContactSupport} />
            </div>
          </div>
        </>
      )}

      {footerStrip}
    </div>
  );
}
