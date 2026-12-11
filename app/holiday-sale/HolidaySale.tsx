"use client";

/**
 * Christmas offer landing page (Figma "holiday sale").
 *  - Only PERSONAL SIM-only plans are shown (never business or data-only plans).
 *  - Plans, names, data and prices come from the backend. The offer price is derived from the plan's price for the chosen term
 *    (40% off for the first 3 billing months); no price is typed in here.
 *  - HOLIDAY-OFFER is applied automatically at checkout for SIM-only baskets (see Checkout.tsx).
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Inter } from "next/font/google";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Gift,
  Minus,
  Phone,
  Plus,
  Smartphone,
  Sparkles,
  Wifi,
} from "lucide-react";

import { useCart } from "../context/CartContext";
import ChooseSimTypeModal from "../components/ChooseSimTypeModal";
import { HOLIDAY_OFFER, holidayPrice, isHolidayEligiblePlan } from "../config/holidayOffer";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800", "900"] });

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
const IMG = "/images/holiday-sale/";
const img = (name: string) => encodeURI(`${IMG}${name}`);

const BUSINESS_SLUG = "zoiko-sim-only-business-deals";
const DATA_SLUG = "data-only-plans";
const MAX_LINES = 5;

type Term = "30-days" | "12-months" | "24-months";

interface Plan {
  id: number;
  name: string;
  slug: string;
  short_description: string | null;
  price: string;
  price_24: string | null;
  price_12: string | null;
  price_30: string | null;
  data_allowance: string | null;
  tier_label: string | null;
  is_popular: boolean;
  category: { id: number; name: string; slug: string } | null;
  features: { id: number; title: string }[];
}

const TERMS: { value: Term; label: string; cart: "30D" | "12M" | "24M" }[] = [
  { value: "30-days", label: "30-Day SIM Only", cart: "30D" },
  { value: "12-months", label: "12-Month SIM Only", cart: "12M" },
  { value: "24-months", label: "24-Month SIM Only", cart: "24M" },
];

const termPrice = (p: Plan, t: Term) =>
  Number((t === "30-days" ? p.price_30 : t === "12-months" ? p.price_12 : p.price_24) ?? p.price);

/** Personal SIM-only only: never business or data-only. */
function isPersonalSimOnly(p: Plan): boolean {
  const slug = (p.category?.slug ?? "").toLowerCase();
  const name = (p.category?.name ?? "").toLowerCase();
  if (slug === BUSINESS_SLUG || slug.includes("business") || name.includes("business")) return false;
  if (slug === DATA_SLUG || slug.includes("data") || name.includes("data")) return false;
  return true;
}

function bullets(p: Plan): string[] {
  const f = (p.features || []).map((x) => x.title).filter(Boolean);
  if (f.length) return f;
  return (p.short_description || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}

const money = (n: number) => `£${n.toFixed(2)}`;

// ───────────── countdown ─────────────

function useCountdown(endIso: string) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  if (now === null) return null;
  const left = Math.max(0, new Date(endIso).getTime() - now);
  return {
    ended: left === 0,
    d: Math.floor(left / 86_400_000),
    h: Math.floor((left % 86_400_000) / 3_600_000),
    m: Math.floor((left % 3_600_000) / 60_000),
    now,
  };
}

// ───────────── small pieces ─────────────

function Accordion({
  title,
  tag,
  children,
  defaultOpen = false,
}: {
  title: string;
  tag?: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-2xl border border-[#E6C7D6] bg-white shadow-[0_6px_18px_-14px_rgba(13,25,53,0.18)] transition hover:border-[#C2185B]/60">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-left min-h-[56px]"
      >
        <span className="flex items-center gap-3">
          {tag && (
            <span className="min-w-[80px] rounded-md bg-[#E7F4EC] px-2.5 py-1 text-center text-[11px] font-black uppercase tracking-wider text-[#15803D]">
              {tag}
            </span>
          )}
          <span className="text-sm font-bold text-[#0D1935] sm:text-base">{title}</span>
        </span>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FDEAF1] text-[#C2185B] transition">
          {open ? (
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </span>
      </button>
      {open && (
        <div className="border-t border-slate-100 px-5 pb-5 pt-3 text-sm leading-6 text-[#3B4A68]">
          {children}
        </div>
      )}
    </div>
  );
}

const FAQS: { tag: string; q: string; a: string }[] = [
  {
    tag: "New lines",
    q: "Who can get the holiday offer?",
    a: "New lines on selected personal SIM-only plans, on any term. The offer is applied automatically at checkout when your basket only contains an eligible SIM-only plan and you're logged in.",
  },
  {
    tag: "3 months",
    q: "How long does the discount last?",
    a: `${HOLIDAY_OFFER.percent}% off the monthly charge for your first ${HOLIDAY_OFFER.discountedMonths} billing months. From month ${HOLIDAY_OFFER.discountedMonths + 1} you pay the standard price shown for your plan.`,
  },
  {
    tag: "30 days",
    q: "When do I need to activate?",
    a: "Activate within 30 days of your order. Your order confirmation explains how to activate your SIM or eSIM.",
  },
  {
    tag: "One each",
    q: "Can I get it on more than one line?",
    a: "The offer is one promotion per new line. It can't be stacked with other promotions, exchanged for cash or claimed after you've ordered.",
  },
  {
    tag: "PAC",
    q: "Can I keep my number?",
    a: "Yes. It's free. Text PAC to 65075 from your current provider to get your code, then enter it during checkout or later in your account.",
  },
  {
    tag: "Checks",
    q: "Is there a credit check?",
    a: "Any checks that apply to your order are set out in the full offer terms and your contract summary, which you can read before you confirm.",
  },
  {
    tag: "VAT",
    q: "Do prices include VAT and price rises?",
    a: "Prices include VAT. Any annual price change that applies is set out in your contract summary before you order.",
  },
  {
    tag: "10 Jan",
    q: "When does the offer end?",
    a: `Order by ${HOLIDAY_OFFER.endsLabel}. No extensions.`,
  },
];

// ───────────── page ─────────────

export default function HolidaySale() {
  const { addPlanToCart } = useCart();
  const router = useRouter();

  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [term, setTerm] = useState<Term>("30-days");
  const [simTypePlan, setSimTypePlan] = useState<Plan | null>(null);

  // calculator
  const [calcPlanId, setCalcPlanId] = useState<number | null>(null);
  const [calcLines, setCalcLines] = useState(1);
  const [calcMonths, setCalcMonths] = useState(6);

  const stayRef = useRef<HTMLDivElement>(null);
  const countdown = useCountdown(HOLIDAY_OFFER.endsAt);

  useEffect(() => {
    let alive = true;
    (async () => {
      await null;
      try {
        const res = await fetch(`${API_BASE}/api/plans/v1/`);
        if (!res.ok) throw new Error("bad status");
        const data: Plan[] = await res.json();
        if (alive) setPlans((Array.isArray(data) ? data : []).filter((p) => isPersonalSimOnly(p) && isHolidayEligiblePlan(p.name)));
      } catch {
        if (alive) setFailed(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const sorted = useMemo(
    () => [...plans].sort((a, b) => termPrice(a, "30-days") - termPrice(b, "30-days")),
    [plans]
  );

  // Three cards: lowest, a popular plan, and a larger one, always including the popular plan.
  const featured = useMemo(() => {
    if (sorted.length <= 3) return sorted;
    const pop = sorted.find((p) => p.is_popular);
    const base = [sorted[0], sorted[Math.floor(sorted.length / 2)], sorted[sorted.length - 1]];
    if (pop && !base.includes(pop)) base[1] = pop;
    return Array.from(new Set(base)).sort(
      (a, b) => termPrice(a, "30-days") - termPrice(b, "30-days")
    );
  }, [sorted]);

  const calcPlan = useMemo(
    () =>
      sorted.find((p) => p.id === calcPlanId) ??
      featured.find((p) => p.is_popular) ??
      sorted[0] ??
      null,
    [sorted, featured, calcPlanId]
  );

  const calc = useMemo(() => {
    if (!calcPlan) return null;
    const std = termPrice(calcPlan, "30-days");
    const offer = holidayPrice(std);
    const months = Math.min(calcMonths, HOLIDAY_OFFER.discountedMonths);
    const first = months * (std - offer) * calcLines;
    const yearWith =
      (offer * HOLIDAY_OFFER.discountedMonths + std * (12 - HOLIDAY_OFFER.discountedMonths)) *
      calcLines;
    const yearWithout = std * 12 * calcLines;
    return { std, offer, saved: first, savedMonths: months, yearWith, yearWithout };
  }, [calcPlan, calcLines, calcMonths]);

  const termInfo = TERMS.find((t) => t.value === term)!;
  const offerLive = !(countdown?.ended ?? false);

  const confirmSimType = (simType: "esim" | "psim") => {
    if (!simTypePlan) return;
    addPlanToCart(simTypePlan as never, simType, termInfo.cart);
    setSimTypePlan(null);
    router.push("/checkout");
  };

  const scrollStay = (dir: 1 | -1) =>
    stayRef.current?.scrollBy({ left: dir * 320, behavior: "smooth" });

  const phase = (() => {
    if (!countdown) return null;
    const n = countdown.now;
    if (n > new Date(HOLIDAY_OFFER.endsAt).getTime()) return "ended";
    if (n >= Date.UTC(2026, 11, 26)) return "boxing";
    if (n >= new Date(HOLIDAY_OFFER.startsAt).getTime()) return "christmas";
    return "before";
  })();

  const barPct = Math.max(25, Math.min(100, 100 - HOLIDAY_OFFER.percent));

  return (
    <div className={`${inter.className} bg-[#FAFAFC] text-[#0D1935]`}>
      {simTypePlan && (
        <ChooseSimTypeModal
          planName={simTypePlan.name}
          onConfirm={confirmSimType}
          onClose={() => setSimTypePlan(null)}
        />
      )}

      {/* ───────── Hero ───────── */}
      <section className="relative overflow-hidden bg-[#4A0F55] text-white">
        {/* Top Christmas garland with golden bells */}
        <div className="pointer-events-none relative z-20 -mb-px w-full overflow-hidden bg-[#260A30]">
          {/* Full width at every screen size (height follows the artwork's 1440x83 ratio) */}
          <Image
            src={img("image (1).png")}
            alt=""
            width={1440}
            height={83}
            priority
            sizes="100vw"
            className="block h-auto min-h-[48px] w-full object-cover object-center"
          />
        </div>

        {/* Purple hero with the Santa-hat photo on the right (the photo already fades into the purple) */}
        <div className="relative min-h-[560px] overflow-hidden bg-[linear-gradient(90deg,#3E0C4B_0%,#5A1262_42%,#6E1A68_100%)]">
          <div className="absolute inset-y-0 right-0 w-full lg:w-[68%]">
            <Image
              src={img(
                "A smiling woman in a Santa hat and red jumper looking at her phone beside a Christmas tree and presents.png"
              )}
              alt="Customer smiling with festive gifts while browsing Zoiko Mobile"
              fill
              priority
              sizes="(min-width: 1024px) 68vw, 100vw"
              className="object-cover object-[center_12%]"
            />
            <div className="absolute inset-y-0 left-0 hidden w-1/4 bg-gradient-to-r from-[#5A1262] to-transparent lg:block" aria-hidden="true" />
          </div>
          {/* Keep the text readable on small screens */}
          <div className="absolute inset-0 bg-[#3E0C4B]/70 lg:hidden" aria-hidden="true" />

          {/* Twinkling festive sparks */}
          <span
            aria-hidden="true"
            className="animate-holiday-twinkle pointer-events-none absolute left-[46%] top-12 hidden h-2.5 w-2.5 rounded-full bg-[#FFD60A] shadow-[0_0_12px_#FFD60A] lg:block"
          />
          <span
            aria-hidden="true"
            className="animate-holiday-twinkle pointer-events-none absolute right-[12%] top-10 hidden h-2 w-2 rounded-full bg-white shadow-[0_0_10px_#fff] lg:block"
            style={{ animationDelay: "1.1s" }}
          />

          <div className="relative z-10 mx-auto max-w-[1240px] px-4 pb-14 pt-9 sm:px-8 lg:px-10 min-[1320px]:px-0">
            <div className="max-w-[600px]">
              {/* Christmas Special Offer badge with festive Santa hat accent */}
              <div className="relative inline-flex items-center rounded-full bg-gradient-to-r from-[#C2185B] to-[#8E1E78] py-2.5 pl-8 pr-5 text-[15px] font-extrabold text-white shadow-[0_8px_20px_rgba(194,24,91,0.40)]">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 40 32"
                  className="pointer-events-none absolute -left-3 -top-3.5 h-8 w-10"
                  fill="none"
                >
                  <path d="M6 23C8 11 20 3 31 7L26 23H6Z" fill="#EF4444" />
                  <rect x="2" y="21" width="26" height="6" rx="3" fill="#FFFFFF" />
                  <circle cx="32" cy="7" r="4" fill="#FFFFFF" />
                </svg>
                <span>Christmas Special Offer</span>
              </div>

              <h1 className="mt-6 text-[40px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-5xl lg:text-[60px]">
                Unwrap <span className="text-[#FF6FB1]">{HOLIDAY_OFFER.percent}% OFF</span>
                <br />
                your first {HOLIDAY_OFFER.discountedMonths} months
              </h1>

              <p className="mt-5 max-w-[490px] text-base leading-[1.65] text-white/85 sm:text-lg">
                Stay connected this Christmas with a rolling 30-day SIM-only plan. International calls, Wi-Fi Calling,
                eSIM and an EU roaming allowance on every plan.
              </p>

              <ul className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                {[
                  { Icon: CalendarDays, t: "30-day plans" },
                  { Icon: Wifi, t: "Wi-Fi Calling & eSIM" },
                  { Icon: Phone, t: "Keep your number" },
                ].map(({ Icon, t }) => (
                  <li key={t} className="inline-flex items-center gap-3">
                    <span className="flex size-[38px] items-center justify-center rounded-[10px] border border-white/20 bg-white/10 text-[#FF8CC3]">
                      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    </span>
                    <span className="text-[15px] font-semibold text-white">{t}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8 flex flex-wrap gap-4">
                <a
                  href="#plans"
                  className="inline-flex h-[58px] min-w-[262px] items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#C2185B] to-[#8E1E78] px-8 text-base font-extrabold text-white shadow-[0_10px_26px_rgba(194,24,91,0.40)] transition hover:-translate-y-0.5 hover:brightness-110"
                >
                  <span>View Plans</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <Link
                  href="/coverage-checker"
                  className="inline-flex h-[58px] min-w-[226px] items-center justify-center rounded-full border-2 border-white px-8 text-base font-bold text-white transition hover:bg-white/10"
                >
                  Check my signal
                </Link>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2 text-sm text-white/85" aria-live="polite">
                {countdown && !countdown.ended ? (
                  <>
                    <div className="flex items-center gap-1.5">
                      {[
                        [countdown.d, "d"],
                        [countdown.h, "h"],
                        [countdown.m, "m"],
                      ].map(([n, u]) => (
                        <span
                          key={u as string}
                          className="rounded-lg bg-white/15 px-2.5 py-1.5 text-sm font-extrabold tabular-nums text-white"
                        >
                          {n}
                          {u}
                        </span>
                      ))}
                    </div>
                    <span>left · ends {HOLIDAY_OFFER.endsShort}. No extensions.</span>
                  </>
                ) : countdown?.ended ? (
                  <span>This offer has ended.</span>
                ) : (
                  <span>Offer ends {HOLIDAY_OFFER.endsShort}. No extensions.</span>
                )}
              </div>
            </div>
          </div>

          {/* Tilted floating Christmas Deal card */}
          <div className="absolute bottom-7 right-[14%] z-10 hidden lg:block">
            <div className="animate-holiday-float-tilt flex w-[364px] items-center gap-5 rounded-[22px] bg-white px-8 py-6 text-[#212121] shadow-[0_18px_40px_rgba(0,0,0,0.35)]">
              <Gift className="h-16 w-16 shrink-0 text-[#C2185B]" strokeWidth={1.5} aria-hidden="true" />
              <div className="text-left">
                <p className="text-[15px] font-extrabold text-[#212121]">Christmas Deal</p>
                <p className="text-[44px] font-black leading-none tracking-tight text-[#C2185B]">
                  {HOLIDAY_OFFER.percent}% OFF
                </p>
                <p className="mt-1 text-sm font-semibold text-[#4D4D4D]">
                  First {HOLIDAY_OFFER.discountedMonths} months · ends 10 Jan
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── Choose your plan ───────── */}
      <section
        id="plans"
        className="relative mx-auto max-w-6xl scroll-mt-20 overflow-hidden px-4 py-12 sm:px-6 lg:py-14"
      >
        {/* Decorative floating snowflakes */}
        <div
          aria-hidden="true"
          className="animate-holiday-drift pointer-events-none absolute -right-4 top-6 hidden opacity-85 md:block"
        >
          <Image src={img("SVG.svg")} alt="" width={190} height={190} className="h-[190px] w-[190px]" />
        </div>
        <div
          aria-hidden="true"
          className="animate-holiday-drift-slow pointer-events-none absolute right-2 top-52 hidden opacity-80 md:block"
        >
          <Image src={img("SVG (1).svg")} alt="" width={90} height={90} className="h-[90px] w-[90px]" />
        </div>

        <div className="relative z-10">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#D81B4F]">
            Choose your plan
          </p>
          <h2 className="mt-1 text-2xl font-extrabold sm:text-4xl">
            Find the plan that fits you,
            <br className="hidden sm:block" /> then unwrap {HOLIDAY_OFFER.percent}% off.
          </h2>
          <p className="mt-2 text-sm text-[#3B4A68]">
            Flexible SIM-only plans, great value, and a Christmas gift from Zoiko Mobile.
          </p>

          {/* Mint Term Switcher Pill Bar */}
          <div
            role="tablist"
            aria-label="Plan length"
            className="mt-6 grid gap-2 rounded-2xl border border-[#D4EFE0] bg-[#ECF8F1] p-2 sm:grid-cols-3"
          >
            {TERMS.map((t) => {
              const on = term === t.value;
              return (
                <button
                  key={t.value}
                  role="tab"
                  aria-selected={on}
                  type="button"
                  onClick={() => setTerm(t.value)}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-3 text-left transition ${
                    on
                      ? "border-[#D81B4F] bg-white shadow-[0_8px_20px_-10px_rgba(216,27,79,0.35)]"
                      : "border-transparent hover:bg-white/60"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      on ? "bg-[#D81B4F] text-white" : "bg-white text-[#0D382D] border border-slate-200"
                    }`}
                  >
                    <Gift className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-sm font-extrabold text-[#0D1935]">{t.label}</span>
                    <span className="block text-xs text-[#5E6E8C]">
                      {`Holiday offer · ${HOLIDAY_OFFER.percent}% off ${HOLIDAY_OFFER.discountedMonths} months`}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {loading && (
            <p role="status" className="py-12 text-center text-[#5E6E8C]">
              Loading plans…
            </p>
          )}
          {!loading && (failed || featured.length === 0) && (
            <p
              role="alert"
              className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-900"
            >
              {failed
                ? "We couldn't load our plans just now. Please try again in a moment."
                : "No plans to show yet."}{" "}
              <Link href="/plans" className="font-semibold underline">
                View all plans
              </Link>
            </p>
          )}

          {!loading && featured.length > 0 && (
            <div className="mt-7 grid items-stretch gap-5 md:grid-cols-3">
              {featured.map((p, i) => {
                const std = termPrice(p, term);
                const offer = offerLive ? holidayPrice(std) : std;
                const termMonths = term === "24-months" ? 24 : 12;
                const year = offerLive
                  ? offer * HOLIDAY_OFFER.discountedMonths +
                    std * (termMonths - HOLIDAY_OFFER.discountedMonths)
                  : std * termMonths;
                const photos = [
                  "A woman in a woolly hat smiling at her phone in the snow.png",
                  "A family in Santa hats smiling together at Christmas.png",
                  "A young man with headphones round his neck smiling at his phone.png",
                ];
                const list = bullets(p).slice(0, 4);
                return (
                  <article
                    key={p.id}
                    className={`group flex flex-col overflow-hidden rounded-3xl bg-white transition duration-300 hover:-translate-y-1 ${
                      p.is_popular
                        ? "border-2 border-[#D81B4F] shadow-[0_18px_36px_-18px_rgba(216,27,79,0.4)]"
                        : "border border-slate-200 shadow-sm hover:shadow-md"
                    }`}
                  >
                    <div className="relative h-36 overflow-hidden">
                      <Image
                        src={img(photos[i % photos.length])}
                        alt={p.name}
                        fill
                        sizes="(min-width:768px) 33vw, 100vw"
                        className="object-cover transition duration-500 group-hover:scale-105"
                      />
                      {p.is_popular && (
                        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#D81B4F] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white shadow">
                          <Sparkles className="h-3 w-3" aria-hidden="true" /> Christmas pick
                        </span>
                      )}
                      {offerLive && (
                        <span className="absolute right-3 top-3 rounded-full bg-[#FFD60A] px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-[#0D1935] shadow">
                          {HOLIDAY_OFFER.percent}% OFF · {HOLIDAY_OFFER.discountedMonths} MONTHS
                        </span>
                      )}
                    </div>

                    {/* Floating white plan header box overlapping image */}
                    <div className="relative z-10 mx-4 -mt-6 flex items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3 shadow-md">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFEAF1] text-[#D81B4F]">
                        <Gift className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-extrabold text-[#0D1935]">{p.name}</h3>
                        {p.tier_label && (
                          <p className="truncate text-[11px] font-medium text-[#5E6E8C]">
                            {p.tier_label}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5 pt-4">
                      <div>
                        <p className="text-sm font-semibold text-[#3B4A68]">
                          <span className="text-3xl font-black text-[#0D1935]">
                            {p.data_allowance || "—"}
                          </span>{" "}
                          {p.data_allowance && !/unlimited/i.test(p.data_allowance) ? "UK data" : ""}
                        </p>

                        <p className="mt-2 flex items-baseline gap-2">
                          {offerLive && (
                            <span className="text-sm font-semibold text-[#8B99B5] line-through">
                              {money(std)}
                            </span>
                          )}
                          <span className="text-3xl font-black text-[#D81B4F]">{money(offer)}</span>
                          <span className="text-sm text-[#5E6E8C]">/month</span>
                        </p>

                        {offerLive ? (
                          <p className="mt-1.5 text-xs leading-relaxed text-[#5E6E8C]">
                            For months 1–{HOLIDAY_OFFER.discountedMonths}, then {money(std)}/month from
                            month {HOLIDAY_OFFER.discountedMonths + 1}. Incl. VAT ·{" "}
                            {termInfo.label.replace(" SIM Only", "")} plan.
                          </p>
                        ) : (
                          <p className="mt-1.5 text-xs leading-relaxed text-[#5E6E8C]">
                            Standard price, incl. VAT. The holiday offer has ended.
                          </p>
                        )}

                        {list.length > 0 && (
                          <ul className="mt-3.5 space-y-1.5 text-xs text-[#3B4A68]">
                            {list.map((b) => (
                              <li key={b} className="flex items-start gap-2">
                                <Check
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E8E3E]"
                                  aria-hidden="true"
                                />
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="mt-4">
                        <p className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-[#5E6E8C]">
                          <span>{termMonths}-month cost</span>
                          <strong className="text-sm font-extrabold text-[#0D1935]">
                            {money(year)}
                          </strong>
                        </p>

                        <button
                          type="button"
                          onClick={() => setSimTypePlan(p)}
                          className={`mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-extrabold transition ${
                            p.is_popular
                              ? "bg-[#D81B4F] text-white shadow-[0_10px_22px_-10px_rgba(216,27,79,0.85)] hover:bg-[#B8153F]"
                              : "border border-slate-300 bg-white text-[#0D1935] hover:border-[#D81B4F] hover:text-[#D81B4F]"
                          }`}
                        >
                          <span>Choose {p.name}</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <p className="mt-6 text-center">
            <Link
              href="/plans"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#CBEAD9] bg-[#F2FBF6] px-5 py-2 text-sm font-extrabold text-[#0D382D] transition hover:bg-[#E4F6EC]"
            >
              See all plans <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </p>
          <p className="mt-4 text-[11px] leading-5 text-[#5E6E8C]">
            Holiday offer: {HOLIDAY_OFFER.percent}% off the monthly charge on selected personal
            SIM-only plans (any term) for eligible new lines, for the first{" "}
            {HOLIDAY_OFFER.discountedMonths} billing months; standard prices apply from month{" "}
            {HOLIDAY_OFFER.discountedMonths + 1}. Activate within 30 days. Prices include VAT. One
            promotion per new line. Order by {HOLIDAY_OFFER.endsLabel}.
          </p>
        </div>
      </section>

      {/* ───────── Switching banner ───────── */}
      <section className="mx-auto max-w-[1232px] px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#0F4C4F] via-[#135C44] to-[#17684A] px-6 py-4 text-white shadow-[0_16px_36px_rgba(17,96,92,0.25)]">
          <div className="flex flex-1 flex-wrap items-center gap-4 sm:gap-6">
            <Image
              src={img("SVG (2).svg")}
              alt=""
              width={44}
              height={44}
              className="animate-holiday-float h-11 w-11 shrink-0"
            />
            <span className="text-lg font-black sm:text-xl">Switching for Christmas?</span>
            <span className="hidden h-7 w-px bg-white/40 sm:block" aria-hidden="true" />
            <p className="text-sm sm:text-base text-white">
              Keep your number: text <strong className="font-bold">PAC</strong> to{" "}
              <strong className="font-bold">65075</strong>. It’s free.
            </p>
          </div>
          <Link
            href="/switch-and-save"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-extrabold text-[#212121] transition hover:bg-[#F2FBF6]"
          >
            <span>Get your SIM</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* ───────── Calculator ───────── */}
      <section className="mx-auto mt-10 max-w-[1180px] px-4 sm:px-6">
        <div className="grid items-center gap-10 rounded-3xl bg-gradient-to-br from-[#F3FAF6] to-[#E6F4EC] p-6 sm:p-10 md:grid-cols-2">
          <div>
            <h2 className="text-4xl font-black leading-[1.08] text-neutral-800 sm:text-5xl">
              How much
              <br />
              can you <span className="text-[#C2185B]">save?</span>
            </h2>
            <p className="mt-3 text-base leading-6 text-[#4D4D4D]">
              See your estimated savings with our Christmas offer. Prices include VAT.
            </p>
            <div className="mt-6 space-y-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-[1.55fr_1fr]">
                <div>
                  <label htmlFor="hs-plan" className="mb-1.5 block text-xs font-bold text-[#212121]">
                    Plan price
                  </label>
                  <select
                    id="hs-plan"
                    value={calcPlan?.id ?? ""}
                    onChange={(e) => setCalcPlanId(Number(e.target.value))}
                    className="min-h-12 w-full rounded-[10px] border border-[#E5B8CC] bg-white px-4 py-2.5 text-base font-medium text-[#212121] focus:border-[#C2185B] focus:outline-none"
                  >
                    {sorted.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {money(termPrice(p, "30-days"))}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="hs-lines" className="mb-1.5 block text-xs font-bold text-[#212121]">
                    New lines
                  </label>
                  <select
                    id="hs-lines"
                    value={calcLines}
                    onChange={(e) => setCalcLines(Number(e.target.value))}
                    className="min-h-12 w-full rounded-[10px] border border-[#E5B8CC] bg-white px-4 py-2.5 text-base font-medium text-[#212121] focus:border-[#C2185B] focus:outline-none"
                  >
                    {Array.from({ length: MAX_LINES }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? "line" : "lines"}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="hs-months" className="mb-1.5 block text-xs font-bold text-[#212121]">
                  Duration
                </label>
                <select
                  id="hs-months"
                  value={calcMonths}
                  onChange={(e) => setCalcMonths(Number(e.target.value))}
                  className="min-h-12 w-full rounded-[10px] border border-[#E5B8CC] bg-white px-4 py-2.5 text-base font-medium text-[#212121] focus:border-[#C2185B] focus:outline-none"
                >
                  {[3, 6, 12].map((n) => (
                    <option key={n} value={n}>
                      {n} months
                    </option>
                  ))}
                </select>
              </div>
              <p className="pt-1 text-xs leading-5 text-[#5E6E8C]">
                Standard prices from our live 30-day plans, incl. VAT. A guide, not a quote: your
                exact amounts are in your contract summary.
              </p>
            </div>
          </div>

          <div
            className="rounded-[20px] bg-white p-6 shadow-[0_18px_40px_rgba(42,10,60,0.10)]"
            aria-live="polite"
          >
            {calc && calcPlan ? (
              <div className="space-y-4">
                <div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-bold text-[#212121]">Standard price</span>
                    <span className="text-base font-black text-[#212121]">
                      {money(calc.std * calcLines)}
                      <span className="text-xs font-semibold">/mo</span>
                    </span>
                  </div>
                  <div className="mt-2 h-4 rounded-lg bg-[#80C9A4]" />
                </div>

                <div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-bold text-[#212121]">
                      Christmas price · months 1–{HOLIDAY_OFFER.discountedMonths}
                    </span>
                    <span className="text-base font-black text-[#C2185B]">
                      {money(calc.offer * calcLines)}
                      <span className="text-xs font-semibold">/mo</span>
                    </span>
                  </div>
                  <div className="mt-2 h-4 w-full overflow-hidden rounded-lg bg-[#EBEDF2]">
                    <div
                      className="h-full rounded-lg bg-gradient-to-r from-[#C2185B] to-[#9C1449] transition-all duration-500"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-r from-[#FFF3EA] to-[#FFF0B3] px-4 py-3.5">
                  <Image
                    src={img("SVG (2).svg")}
                    alt=""
                    width={40}
                    height={40}
                    className="h-10 w-10 shrink-0"
                  />
                  <div className="flex-1">
                    <p className="text-xs font-extrabold text-[#C2185B]">You save</p>
                    <p className="text-2xl font-black text-[#0D382D]">
                      {money(calc.saved)}{" "}
                      <span className="text-sm font-bold sm:text-base">
                        in your first {calc.savedMonths} months
                      </span>
                    </p>
                  </div>
                  <span className="rounded-xl bg-gradient-to-br from-[#C2185B] to-[#9C1449] px-3 py-2 text-center text-lg font-black leading-5 text-white">
                    {HOLIDAY_OFFER.percent}%
                    <br />
                    OFF
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#F4FAF7] px-3.5 py-3">
                    <p className="text-[11px] font-extrabold tracking-wide text-[#5E6E8C]">
                      12 MONTHS WITH OFFER
                    </p>
                    <p className="mt-1 text-xl font-black text-[#212121]">{money(calc.yearWith)}</p>
                  </div>
                  <div className="rounded-xl bg-[#F4FAF7] px-3.5 py-3">
                    <p className="text-[11px] font-extrabold tracking-wide text-[#5E6E8C]">
                      12 MONTHS WITHOUT
                    </p>
                    <p className="mt-1 text-xl font-black text-[#212121]">
                      {money(calc.yearWithout)}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[#5E6E8C]">Choose a plan to see your savings.</p>
            )}
          </div>
        </div>
      </section>

      {/* ───────── Stay closer ───────── */}
      <section className="mx-auto max-w-[1180px] px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-extrabold tracking-widest text-[#C2185B] uppercase">
              Gift a connection
            </p>
            <h2 className="text-3xl font-black text-[#212121] sm:text-5xl">
              Stay closer this Christmas.
            </h2>
            <p className="text-base text-[#4D4D4D]">
              Get a SIM for your loved ones and keep everyone connected.
            </p>
          </div>
          <div className="flex gap-2.5">
            <button
              type="button"
              aria-label="Previous"
              onClick={() => scrollStay(-1)}
              className="flex size-11 cursor-pointer items-center justify-center rounded-full border border-[#E6CAD6] bg-white text-[#212121] transition hover:border-[#C2185B] hover:text-[#C2185B]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Next"
              onClick={() => scrollStay(1)}
              className="flex size-11 cursor-pointer items-center justify-center rounded-full border border-[#E6CAD6] bg-white text-[#212121] transition hover:border-[#C2185B] hover:text-[#C2185B]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div ref={stayRef} className="mt-6 flex snap-x gap-5 overflow-x-auto pb-2">
          {[
            {
              t: "For your family",
              d: "Add a line for everyone at home. Each eligible new line gets its own 3 months at 40% off.",
              p: "A family opening presents together in a cosy living room.png",
            },
            {
              t: "For students",
              d: "A 30-day plan with no long-term commitment: simple for term time and the trip home for Christmas.",
              p: "A student smiling at her laptop among Christmas lights.png",
            },
            {
              t: "For travellers",
              d: "Off somewhere for New Year? Every plan includes an EU roaming allowance, from 500MB up to 5GB.",
              p: "A traveller with a backpack in front of snowy mountains.png",
            },
            {
              t: "For business",
              d: "Need lines for the team? Our Business Deals cover multi-line SIMs for UK businesses.",
              p: "A businesswoman smiling at her laptop.png",
              href: "/business-deals_sim-only-plans",
            },
            {
              t: "For pet & music lovers",
              d: "The pet cam, the Christmas playlist, the video call home: stay connected to what you love.",
              p: "A happy dog looking up.png",
              href: "/animals-and-music",
            },
          ].map((c) => (
            <Link
              key={c.t}
              href={c.href ?? "#plans"}
              className="group w-[272px] shrink-0 snap-start overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:-translate-y-1 hover:shadow-md"
            >
              <div className="relative h-36 overflow-hidden">
                <Image
                  src={img(c.p)}
                  alt={c.t}
                  fill
                  sizes="272px"
                  className="object-cover transition duration-500 group-hover:scale-105"
                />
                <span className="absolute bottom-2.5 left-2.5 right-2.5 flex min-h-11 items-center justify-between rounded-[10px] bg-white px-3.5 py-2.5 text-sm font-extrabold text-[#212121] shadow-[0_6px_16px_rgba(0,0,0,0.18)]">
                  <span>{c.t}</span>
                  <ArrowRight
                    className="h-4 w-4 text-[#C2185B] transition group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </div>
              <p className="px-4 pb-4 pt-3.5 text-sm leading-5 text-[#4D4D4D]">{c.d}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* ───────── Four steps ───────── */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#0D382D] to-[#124B3C] py-20 text-white">
        {/* Subtle twinkling snow particles */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {[
            "left-[12%] top-[14%] opacity-70",
            "left-[28%] top-[68%] opacity-40",
            "left-[45%] top-[22%] opacity-60",
            "left-[62%] top-[78%] opacity-50",
            "left-[79%] top-[18%] opacity-80",
            "left-[91%] top-[62%] opacity-45",
          ].map((cls, idx) => (
            <span
              key={cls}
              className={`animate-holiday-twinkle absolute h-1.5 w-1.5 rounded-full bg-white ${cls}`}
              style={{ animationDelay: `${idx * 0.5}s` }}
            />
          ))}
        </div>

        <div className="relative z-10 mx-auto max-w-[1180px] px-4 sm:px-6">
          <div className="max-w-[720px] space-y-2.5">
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#FFD60A]">
              HOW TO CLAIM
            </p>
            <h2 className="text-3xl font-extrabold sm:text-4xl">
              Four steps to your holiday price.
            </h2>
          </div>

          <ol className="mt-8 grid gap-4 md:grid-cols-4">
            {[
              {
                t: "Pick your plan",
                d: "Answer one question, see your best fit and its 6- and 12-month cost.",
              },
              {
                t: "Order your SIM or eSIM",
                d: "Order between 12 Dec and 10 Jan. Your contract summary is shown before you pay.",
              },
              {
                t: "Activate within 30 days",
                d: "Pop in your SIM or scan your eSIM within 30 days of ordering to get the offer.",
              },
              {
                t: "Keep your number",
                d: "Text PAC to 65075 with your old provider, then give us the code. Free, and usually the next working day.",
              },
            ].map((s, i) => (
              <li
                key={s.t}
                className="rounded-[20px] border border-white/15 bg-white/7 p-6 transition hover:-translate-y-1 hover:bg-white/12"
              >
                <span className="flex size-12 items-center justify-center rounded-full border-[3px] border-[#FFD60A] bg-gradient-to-br from-[#F472B6] via-[#C2185B] to-[#880E4F] text-lg font-black text-white">
                  {i + 1}
                </span>
                <p className="mt-4 text-lg font-bold">{s.t}</p>
                <p className="mt-1.5 text-sm leading-6 text-[#D6E8DF]">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ───────── Animals & music ───────── */}
      <section className="mx-auto grid max-w-[1180px] items-center gap-10 px-4 py-16 sm:px-6 md:grid-cols-2">
        <div className="grid grid-cols-2 gap-3.5">
          {[
            { file: "A happy dog looking up.png", label: "Happy dog" },
            { file: "An acoustic guitar in a garden.png", label: "Acoustic guitar outdoors" },
            { file: "A pair of headphones.png", label: "Music headphones" },
            { file: "A cat relaxing in a cosy wall bed.png", label: "Cat relaxing at home" },
          ].map((item) => (
            <div
              key={item.file}
              className="group relative aspect-[279/190] overflow-hidden rounded-[20px] shadow-sm"
            >
              <Image
                src={img(item.file)}
                alt={item.label}
                fill
                sizes="(min-width:768px) 25vw, 50vw"
                className="object-cover transition duration-500 group-hover:scale-105"
              />
            </div>
          ))}
        </div>

        <div className="space-y-3.5">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#15803D]">
            ANIMALS &amp; MUSIC
          </p>
          <h2 className="text-3xl font-extrabold leading-tight text-[#212121] sm:text-4xl">
            Home for Christmas, with the pets and playlists you love.
          </h2>
          <p className="text-base leading-7 text-[#4D4D4D]">
            Video calls with the family, the pet cam while you&apos;re at the in-laws, the Christmas
            playlist for the drive home. Stay connected to what you love, for {HOLIDAY_OFFER.percent}
            % less in your first {HOLIDAY_OFFER.discountedMonths} months.
          </p>
          <Link
            href="/animals-and-music"
            className="inline-flex items-center gap-1.5 pt-1 text-base font-extrabold text-[#C2185B] underline"
          >
            <span>Explore Animals &amp; Music →</span>
          </Link>
        </div>
      </section>

      {/* ───────── When the offer runs ───────── */}
      <section className="bg-[#F2FAF6] py-16">
        <div className="mx-auto max-w-[1180px] px-4 sm:px-6">
          <h2 className="text-3xl font-extrabold text-[#212121] sm:text-4xl">
            When the holiday offer runs
          </h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {[
              {
                when: "12–24 DEC",
                t: "Christmas",
                d: "The holiday offer launches on selected personal SIM-only plans.",
                on: phase === "christmas",
              },
              {
                when: "26 DEC – 10 JAN",
                t: "Boxing Day & New Year",
                d: "The same offer continues. Nothing new, nothing reset.",
                on: phase === "boxing",
              },
              {
                when: "10 JAN, 23:59 UK TIME",
                t: "Offer ends",
                d: "Order by then, and activate within 30 days of your order.",
                on: phase === "ended",
              },
            ].map((c) => (
              <div
                key={c.t}
                className={`rounded-[20px] border-2 p-6 transition ${
                  c.on
                    ? "border-[#0D382D] bg-[#0D382D] text-white shadow-lg"
                    : "border-[#CDE8DA] bg-white"
                }`}
              >
                <p
                  className={`text-xs font-extrabold tracking-wider ${
                    c.on ? "text-[#FFD60A]" : "text-[#C2185B]"
                  }`}
                >
                  {c.when}
                </p>
                <p className="mt-1.5 text-xl font-black">{c.t}</p>
                <p className={`mt-2 text-base leading-6 ${c.on ? "text-[#D6E8DF]" : "text-[#4D4D4D]"}`}>
                  {c.d}
                </p>
                {c.on && (
                  <span className="mt-4 inline-block rounded-full bg-[#FFD60A] px-3 py-1 text-xs font-black text-[#1A1400]">
                    Happening now
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── Small print ───────── */}
      <section
        id="small-print"
        className="mx-auto grid max-w-[1180px] scroll-mt-20 items-start gap-10 px-4 py-16 sm:px-6 md:grid-cols-2"
      >
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#C2185B]">
            BEFORE YOU BUY
          </p>
          <h2 className="mt-2 text-3xl font-extrabold leading-tight text-[#212121] sm:text-4xl">
            The small print, in plain English.
          </h2>
          <ul className="mt-6 space-y-2.5 text-base leading-6 text-[#212121]">
            {[
              "For eligible new lines on selected personal SIM-only plans, on any term.",
              `${HOLIDAY_OFFER.percent}% off the monthly charge for your first ${HOLIDAY_OFFER.discountedMonths} billing months.`,
              `Your plan's standard monthly price applies from month ${HOLIDAY_OFFER.discountedMonths + 1}.`,
              "One promotion per new line. No stacking, cash value or retroactive claims.",
              "Activate within 30 days of ordering.",
              "Prices include VAT.",
              `Order by ${HOLIDAY_OFFER.endsLabel}.`,
            ].map((t) => (
              <li key={t} className="flex items-start gap-3">
                <Check className="mt-1 h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3">
          <Accordion title="Full offer terms">
            The holiday offer applies to eligible new lines on selected personal SIM-only plans, on
            any term. You&apos;ll see the exact terms for your order, including the standard monthly
            price that applies after your discounted months, in your contract summary before you
            confirm. The offer is applied automatically at checkout with code {HOLIDAY_OFFER.code}{" "}
            when you&apos;re logged in and your basket contains only an eligible SIM-only plan.
          </Accordion>
          <Accordion title="Contract summary & price changes">
            Your contract summary sets out the monthly price, any price change and the notice period
            for your plan. Read it before you order.
          </Accordion>

          <div className="flex items-stretch overflow-hidden rounded-[20px] bg-[#0D382D] text-white shadow-md">
            <div className="relative min-h-[144px] w-32 shrink-0">
              <Image
                src={img("A smiling Zoiko support adviser wearing a headset.png")}
                alt="Zoiko Mobile UK support adviser"
                fill
                sizes="128px"
                className="object-cover"
              />
            </div>
            <div className="flex flex-1 flex-col justify-center px-5 py-4">
              <p className="text-base font-bold">Questions about the offer?</p>
              <p className="mt-1 text-sm leading-5 text-[#D6E8DF]">
                Our UK team can help you pick a plan or move your number.
              </p>
              <a
                href="tel:+442071646399"
                className="mt-3 inline-block text-base font-extrabold text-[#FFD60A] underline"
              >
                Call +44 (0)2071 646 399
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── FAQs ───────── */}
      <section className="bg-[#F3F0F8] py-20">
        <div className="mx-auto max-w-[880px] px-4 sm:px-6">
          <h2 className="text-center text-3xl font-extrabold text-[#212121] sm:text-4xl">
            Holiday offer FAQs
          </h2>
          <div className="mt-6 space-y-2.5">
            {FAQS.map((f, i) => (
              <Accordion key={f.q} title={f.q} tag={f.tag} defaultOpen={i === 0}>
                {f.a}
              </Accordion>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── Final CTA ───────── */}
      <section className="mx-auto max-w-[1240px] px-4 py-12 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl bg-[#0D382D] p-8 text-white shadow-xl sm:p-12">
          <Image
            src={img("bgk.png")}
            alt=""
            fill
            sizes="(min-width: 1240px) 1240px, 100vw"
            className="object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0A261E]/70 via-[#0A261E]/35 to-transparent"
          />
          <div className="relative z-10 max-w-[650px]">
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#FFD60A]">
              MERRY CHRISTMAS FROM ZOIKO
            </p>
            <h2 className="mt-2.5 text-4xl font-black leading-[1.08] sm:text-5xl">
              This Christmas, crack open
              <br />
              {HOLIDAY_OFFER.percent}% off.
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-200">
              Selected personal SIM-only plans, with international calls, Wi-Fi Calling, eSIM and EU
              roaming included. Order by {HOLIDAY_OFFER.endsLabel}.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a
                href="#plans"
                className="inline-flex min-h-12 items-center rounded-[10px] bg-gradient-to-r from-[#C2185B] to-[#9C1449] px-6 text-base font-extrabold text-white transition hover:brightness-110"
              >
                View Plans
              </a>
              <a
                href="#small-print"
                className="inline-flex min-h-14 items-center rounded-[10px] border-2 border-white px-6 text-base font-bold text-white transition hover:bg-white/10"
              >
                Read the small print
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
