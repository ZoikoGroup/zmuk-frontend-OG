"use client";

// Christmas offer pop-up (same behaviour as the Black Friday pop-up):
//  - opens on every fresh visit/refresh while the offer is running,
//  - stays closed while the customer browses after closing it (memory only, nothing stored),
//  - not shown on checkout, dashboard, login or the holiday page itself.
// Dates and wording come from app/config/holidayOffer.ts so the page, checkout and pop-up always agree.

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Gift, X } from "lucide-react";
import { HOLIDAY_OFFER } from "../config/holidayOffer";

const SALE_START = new Date(HOLIDAY_OFFER.startsAt).getTime();
const SALE_END = new Date(HOLIDAY_OFFER.endsAt).getTime();

let dismissedThisLoad = false;

const HIDDEN_PREFIXES = ["/holiday-sale", "/returns-refunds-repairs", "/checkout", "/dashboard", "/login", "/reset-password"];

function getTimeLeft(target: number, now: number) {
  const diff = Math.max(0, target - now);
  return {
    days: Math.floor(diff / 86_400_000),
    hours: Math.floor((diff / 3_600_000) % 24),
    minutes: Math.floor((diff / 60_000) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
}

const FLAKES = [
  { cls: "left-[8%] top-[10%]", delay: "0s" },
  { cls: "left-[28%] top-[5%]", delay: "0.6s" },
  { cls: "left-[52%] top-[9%]", delay: "1.2s" },
  { cls: "right-[24%] top-[14%]", delay: "0.3s" },
  { cls: "right-[7%] top-[42%]", delay: "0.9s" },
  { cls: "left-[5%] bottom-[22%]", delay: "1.5s" },
];

export default function HolidayPopup() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const hiddenRoute = HIDDEN_PREFIXES.some((p) => pathname.startsWith(p));
  const t = getTimeLeft(SALE_END, now);

  useEffect(() => {
    const n = Date.now();
    if (hiddenRoute || n < SALE_START || n > SALE_END || dismissedThisLoad) return;
    const id = window.setTimeout(() => setOpen(true), 0);
    return () => window.clearTimeout(id);
  }, [hiddenRoute]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  const close = useCallback(() => {
    dismissedThisLoad = true;
    setClosing(true);
    window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, 250);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    closeBtnRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, close]);

  if (!open || hiddenRoute || now > SALE_END) return null;

  const units: [string, number][] = [
    ["Days", t.days],
    ["Hrs", t.hours],
    ["Min", t.minutes],
    ["Sec", t.seconds],
  ];

  return (
    <div
      className={`fixed inset-0 z-[1000] flex items-center justify-center p-4 ${closing ? "hp-fade-out" : "hp-fade-in"}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="hp-title"
      aria-describedby="hp-desc"
    >
      <style jsx global>{`
        @keyframes hp-fade-in { from { opacity: 0 } to { opacity: 1 } }
        @keyframes hp-fade-out { from { opacity: 1 } to { opacity: 0 } }
        @keyframes hp-pop {
          0% { opacity: 0; transform: translateY(24px) scale(0.92) }
          60% { opacity: 1; transform: translateY(-4px) scale(1.01) }
          100% { opacity: 1; transform: translateY(0) scale(1) }
        }
        @keyframes hp-fall {
          0%, 100% { transform: translateY(0) rotate(0deg); opacity: 0.8 }
          50% { transform: translateY(12px) rotate(25deg); opacity: 1 }
        }
        @keyframes hp-shine {
          0% { transform: translateX(-120%) skewX(-20deg) }
          60%, 100% { transform: translateX(220%) skewX(-20deg) }
        }
        @keyframes hp-pulse-ring {
          0% { box-shadow: 0 0 0 0 rgba(255, 214, 10, 0.55) }
          100% { box-shadow: 0 0 0 14px rgba(255, 214, 10, 0) }
        }
        .hp-fade-in { animation: hp-fade-in 0.3s ease-out both }
        .hp-fade-out { animation: hp-fade-out 0.25s ease-in both }
        .hp-pop { animation: hp-pop 0.55s cubic-bezier(0.2, 0.9, 0.3, 1.2) both }
        .hp-fall { animation: hp-fall 4s ease-in-out infinite }
        .hp-shine::after {
          content: "";
          position: absolute;
          inset: 0;
          width: 40%;
          background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.45), transparent);
          animation: hp-shine 2.8s ease-in-out infinite;
        }
        .hp-pulse { animation: hp-pulse-ring 1.6s ease-out infinite }
        @media (prefers-reduced-motion: reduce) {
          .hp-pop, .hp-fall, .hp-shine::after, .hp-pulse { animation: none }
        }
      `}</style>

      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close Christmas offer"
        tabIndex={-1}
        onClick={close}
        className="absolute inset-0 cursor-default bg-[#0B0210]/75 backdrop-blur-sm"
      />

      {/* Card */}
      <div
        className="hp-pop relative max-h-[92vh] w-full max-w-[860px] overflow-y-auto rounded-[28px] text-white shadow-[0_40px_120px_rgba(20,0,30,0.7)]"
        style={{ background: "linear-gradient(135deg, #3E0C4B 0%, #5A1262 55%, #7A1B6E 100%)" }}
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
          {FLAKES.map((f, i) => (
            <span
              key={i}
              className={`hp-fall absolute text-lg text-white/70 ${f.cls}`}
              style={{ animationDelay: f.delay }}
            >
              ❄
            </span>
          ))}
        </div>

        <button
          ref={closeBtnRef}
          type="button"
          onClick={close}
          aria-label="Close"
          className="absolute right-3 top-3 z-30 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white transition hover:rotate-90 hover:bg-white/20 focus:outline-none"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Background photo: the woman sits in the right half, a purple fade keeps the text readable */}
        <div
          className="absolute inset-y-0 right-0 w-full md:w-[58%] md:[mask-image:linear-gradient(90deg,transparent_0%,#000_38%)]"
        >
          <Image
            src="/images/holiday-sale/A smiling woman in a Santa hat and red jumper looking at her phone beside a Christmas tree and presents.png"
            alt=""
            fill
            priority
            sizes="(min-width: 768px) 500px, 100vw"
            className="object-cover object-[60%_center]"
          />
          {/* Fades the bottom of the photo into the purple (hides the soft patch baked into the image) */}
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-[#6A1768] via-[#6A1768]/90 to-transparent" />
        </div>
        <div aria-hidden className="absolute inset-0 bg-[#3E0C4B]/85 md:hidden" />

        <div className="relative grid grid-cols-1">
          {/* Content */}
          <div className="relative z-10 flex max-w-[470px] flex-col gap-5 p-6 pt-12 sm:p-8 md:pt-10">
            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-[#FFD60A] px-3.5 py-1 text-[11px] font-black tracking-widest text-[#2A1E00] shadow-md">
              <Gift className="h-3.5 w-3.5 text-[#A3157A]" />
              CHRISTMAS SPECIAL OFFER
            </span>

            <h2 id="hp-title" className="text-3xl font-black leading-[1.05] tracking-tight sm:text-4xl">
              Unwrap{" "}
              <span className="text-[#FF6FB1]">{HOLIDAY_OFFER.percent}% OFF</span> your first{" "}
              {HOLIDAY_OFFER.discountedMonths} months
            </h2>

            <div className="flex items-center gap-4 rounded-2xl bg-white p-4 text-[#1E1E24] shadow-lg">
              <div className="hp-shine relative flex shrink-0 items-baseline gap-1 overflow-hidden rounded-xl bg-gradient-to-br from-[#C2185B] to-[#8E1E78] px-4 py-3 text-white shadow-md">
                <span className="text-4xl font-black leading-none">{HOLIDAY_OFFER.percent}%</span>
                <span className="text-sm font-black">OFF</span>
              </div>
              <p id="hp-desc" className="text-sm font-bold leading-snug text-gray-800">
                selected personal SIM-only plans for your{" "}
                <span className="font-extrabold text-[#C2185B]">first {HOLIDAY_OFFER.discountedMonths} months</span>
                <span className="mt-1 block text-xs font-medium text-gray-500">
                  Code <b className="text-[#C2185B]">{HOLIDAY_OFFER.code}</b> is added for you at checkout.
                </span>
              </p>
            </div>

            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-widest text-[#FFD60A]">Hurry, offer ends in</p>
              <div className="flex gap-2" aria-live="off">
                {units.map(([label, value]) => (
                  <div
                    key={label}
                    className="flex min-w-[58px] flex-col items-center rounded-xl bg-white/10 px-2 py-2 ring-1 ring-white/15 backdrop-blur"
                  >
                    <span className="font-mono text-2xl font-black tabular-nums leading-none">
                      {String(value).padStart(2, "0")}
                    </span>
                    <span className="mt-1 text-[10px] font-bold uppercase tracking-wider text-pink-200">{label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/holiday-sale"
                onClick={close}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C2185B] to-[#8E1E78] px-6 py-3.5 text-base font-extrabold text-white shadow-[0_12px_30px_rgba(194,24,91,0.5)] transition hover:scale-[1.03] active:scale-[0.98]"
              >
                See Christmas deals
                <ArrowRight className="h-5 w-5" />
              </Link>
            </div>

            <p className="text-[10px] leading-normal text-[#E6D3EA]/80">
              Selected personal SIM-only plans. Offer ends {HOLIDAY_OFFER.endsLabel}. The standard monthly price applies after
              the first {HOLIDAY_OFFER.discountedMonths} months. Prices include VAT.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
