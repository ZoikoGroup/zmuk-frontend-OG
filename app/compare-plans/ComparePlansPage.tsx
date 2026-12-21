"use client";

/**
 * Public "Compare SIM plans" page (Plans & pricing menu).
 * Separate from the signed-in /dashboard/compare-plans page, which is unchanged.
 *
 * All plan data comes from the backend (same /api/plans/v1/ calls as /plans). Feature rows are read
 * from each plan's own features text; anything the backend doesn't list shows "Not listed" rather than a guess.
 */

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  Infinity as InfinityIcon,
  Phone,
  Radio,
  Smartphone,
  Truck,
  Headphones,
  Wifi,
  Signal,
  Globe2,
} from "lucide-react";

import { useCart } from "../context/CartContext";
import ChooseSimTypeModal from "../components/ChooseSimTypeModal";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
const MAX_COLUMNS = 3;
const BUSINESS_SLUG = "zoiko-sim-only-business-deals";
const DATA_SLUG = "data-only-plans";

type Duration = "30-days" | "12-months" | "24-months";
type TypeFilter = "all" | "personal" | "business" | "data-only";

interface Feature {
  id: number;
  title: string;
}
interface Plan {
  id: number;
  name: string;
  slug: string;
  short_description: string | null;
  description?: string | null;
  price: string;
  price_24: string | null;
  price_12: string | null;
  price_30: string | null;
  data_allowance: string | null;
  tier_label: string | null;
  is_popular: boolean;
  category: { id: number; name: string; slug: string } | null;
  features: Feature[];
}

const DURATIONS: { value: Duration; label: string }[] = [
  { value: "30-days", label: "30 Days" },
  { value: "12-months", label: "12 Months" },
  { value: "24-months", label: "24 Months" },
];

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "All SIM plans" },
  { value: "personal", label: "Personal plans" },
  { value: "business", label: "Business plans" },
  { value: "data-only", label: "Data-only plans" },
];

// ───────────── helpers ─────────────

function planKind(p: Plan): Exclude<TypeFilter, "all"> {
  const slug = (p.category?.slug ?? "").toLowerCase();
  const name = (p.category?.name ?? "").toLowerCase();
  if (slug === BUSINESS_SLUG || slug.includes("business") || name.includes("business")) return "business";
  if (slug === DATA_SLUG || slug.includes("data") || name.includes("data")) return "data-only";
  return "personal";
}

function priceFor(p: Plan, d: Duration): number {
  const raw = d === "30-days" ? p.price_30 : d === "12-months" ? p.price_12 : p.price_24;
  return Number(raw ?? p.price);
}

function featureTexts(p: Plan): string[] {
  const fromFeatures = (p.features || []).map((f) => f.title).filter(Boolean);
  if (fromFeatures.length) return fromFeatures;
  return (p.short_description || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Cell value: text, a tick, or "Not listed". */
type Cell = { kind: "text"; text: string } | { kind: "yes" } | { kind: "none" };

function callsAndTexts(p: Plan): Cell {
  const hit = featureTexts(p).find((t) => /call|minute|text|sms/i.test(t));
  if (!hit) return { kind: "none" };
  return { kind: "text", text: /unlimited/i.test(hit) ? "Unlimited" : hit };
}
function euRoaming(p: Plan): Cell {
  const hit = featureTexts(p).find((t) => /roaming/i.test(t));
  if (!hit) return { kind: "none" };
  const amount = hit.match(/(\d+(?:\.\d+)?\s?(?:GB|MB))/i);
  return { kind: "text", text: amount ? amount[1].replace(/\s/g, "").toUpperCase() : "Included" };
}
const has = (p: Plan, re: RegExp): Cell =>
  featureTexts(p).some((t) => re.test(t)) || re.test(p.tier_label ?? "") ? { kind: "yes" } : { kind: "none" };

const ROWS: { key: string; label: string; Icon: typeof Phone; get: (p: Plan) => Cell }[] = [
  { key: "calls", label: "UK calls & texts", Icon: Phone, get: callsAndTexts },
  { key: "eu", label: "EU roaming data", Icon: Globe2, get: euRoaming },
  { key: "5g", label: "5G access", Icon: Signal, get: (p) => has(p, /5g/i) },
  { key: "wifi", label: "Wi-Fi calling", Icon: Wifi, get: (p) => has(p, /wi-?fi/i) },
  { key: "esim", label: "eSIM", Icon: Smartphone, get: (p) => has(p, /esim/i) },
];

const cellKey = (c: Cell) => (c.kind === "text" ? `t:${c.text}` : c.kind);

function splitData(raw: string | null): { big: string; unit: string } | "unlimited" | null {
  if (!raw) return null;
  if (/unlimited/i.test(raw)) return "unlimited";
  const m = raw.replace(",", ".").match(/([\d.]+)\s*(tb|gb|mb)/i);
  return m ? { big: m[1], unit: m[2].toUpperCase() } : { big: raw, unit: "" };
}

function SimArt() {
  return (
    <svg viewBox="0 0 220 170" aria-hidden="true" className="h-36 w-auto drop-shadow-xl sm:h-44">
      <rect x="20" y="10" width="110" height="140" rx="16" transform="rotate(-8 75 80)" fill="#D4146F" />
      <rect x="48" y="60" width="52" height="42" rx="8" transform="rotate(-8 75 80)" fill="#F4C66B" />
      <text x="36" y="50" transform="rotate(-8 75 80)" fill="#fff" fontSize="18" fontWeight="800">
        Zoiko
      </text>
      <rect x="108" y="64" width="84" height="84" rx="16" transform="rotate(8 150 106)" fill="#7BC043" />
      <text x="124" y="112" transform="rotate(8 150 106)" fill="#fff" fontSize="16" fontWeight="800">
        eSIM
      </text>
    </svg>
  );
}

// ───────────── page ─────────────

export default function ComparePlansPage() {
  const { addPlanToCart } = useCart();
  const router = useRouter();

  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const [duration, setDuration] = useState<Duration>("30-days");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [hideSimilar, setHideSimilar] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [simTypePlan, setSimTypePlan] = useState<Plan | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      await null;
      try {
        const res = await fetch(`${API_BASE}/api/plans/v1/`);
        if (!res.ok) throw new Error("bad status");
        const data: Plan[] = await res.json();
        if (alive) setPlans(Array.isArray(data) ? data : []);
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

  const available = useMemo(
    () =>
      plans
        .filter((p) => typeFilter === "all" || planKind(p) === typeFilter)
        .sort((a, b) => priceFor(a, duration) - priceFor(b, duration)),
    [plans, typeFilter, duration]
  );

  // The columns: the customer's picks that are still in the list, topped up with defaults
  // (lowest prices, making sure the most popular plan is shown).
  const columns = useMemo(() => {
    const byId = new Map(available.map((p) => [p.id, p]));
    const chosen = picked.map((id) => byId.get(id)).filter((p): p is Plan => !!p);
    if (chosen.length >= Math.min(MAX_COLUMNS, available.length)) return chosen.slice(0, MAX_COLUMNS);
    const rest = available.filter((p) => !chosen.includes(p));
    const popular = rest.find((p) => p.is_popular);
    const fill = rest.slice(0, MAX_COLUMNS - chosen.length);
    if (popular && !fill.includes(popular) && !chosen.some((p) => p.is_popular) && fill.length > 0) {
      fill[Math.min(1, fill.length - 1)] = popular;
    }
    return [...chosen, ...fill]
      .sort((a, b) => priceFor(a, duration) - priceFor(b, duration))
      .slice(0, MAX_COLUMNS);
  }, [available, picked, duration]);

  const swap = (slot: number, newId: number) => {
    const ids = columns.map((p) => p.id);
    // If the plan is already shown elsewhere, swap places instead of duplicating it.
    const other = ids.indexOf(newId);
    if (other >= 0) ids[other] = ids[slot];
    ids[slot] = newId;
    setPicked(ids);
  };

  const rows = useMemo(() => {
    return ROWS.map((r) => ({ ...r, cells: columns.map((p) => r.get(p)) })).filter((r) => {
      if (!hideSimilar || r.cells.length < 2) return true;
      return new Set(r.cells.map(cellKey)).size > 1;
    });
  }, [columns, hideSimilar]);

  const confirmSimType = (simType: "esim" | "psim") => {
    if (!simTypePlan) return;
    addPlanToCart(
      simTypePlan as never,
      simType,
      duration === "30-days" ? "30D" : duration === "12-months" ? "12M" : "24M"
    );
    setSimTypePlan(null);
    router.push("/checkout");
  };

  const btnPink =
    "w-full rounded-xl bg-gradient-to-r from-[#D4146F] to-[#B50A58] px-4 py-3 text-base font-bold text-white shadow-md transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D1935]";

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FDF1F6] via-white to-white text-[#0D1935]">
      {simTypePlan && (
        <ChooseSimTypeModal planName={simTypePlan.name} onConfirm={confirmSimType} onClose={() => setSimTypePlan(null)} />
      )}

      {/* Hero */}
      <section className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-4 pb-4 pt-10 sm:px-6">
        <div>
          <h1 className="text-3xl font-extrabold leading-tight sm:text-5xl">
            Find your perfect <span className="text-[#D4146F]">SIM plan</span>
          </h1>
          <p className="mt-2 text-base text-[#3B4A68] sm:text-xl">Compare plans side by side. Switch with confidence.</p>
        </div>
        <div className="hidden shrink-0 md:block">
          <SimArt />
        </div>
      </section>

      {/* Duration tabs */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div
          role="tablist"
          aria-label="Plan length"
          className="mx-auto flex w-full max-w-xl items-center justify-between rounded-full border border-slate-200 bg-white p-1.5 shadow-sm"
        >
          {DURATIONS.map((d) => {
            const on = duration === d.value;
            return (
              <button
                key={d.value}
                role="tab"
                aria-selected={on}
                type="button"
                onClick={() => setDuration(d.value)}
                className={`flex-1 cursor-pointer rounded-full px-3 py-2.5 text-sm font-bold transition sm:text-lg ${
                  on ? "bg-gradient-to-r from-[#D4146F] to-[#B50A58] text-white shadow" : "text-[#0D1935] hover:bg-slate-50"
                }`}
              >
                {d.label}
              </button>
            );
          })}
        </div>

        {/* Filters */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <label htmlFor="cmp-type" className="text-sm font-bold sm:text-base">
              Plan type:
            </label>
            <div className="relative">
              <select
                id="cmp-type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value as TypeFilter);
                  setPicked([]);
                }}
                className="appearance-none rounded-full border border-slate-300 bg-white py-2 pl-4 pr-10 text-sm font-medium focus:border-[#D4146F] focus:outline-none"
              >
                {TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-3 text-sm text-[#3B4A68]">
            <span className="relative inline-flex">
              <input
                type="checkbox"
                role="switch"
                checked={hideSimilar}
                onChange={(e) => setHideSimilar(e.target.checked)}
                className="peer sr-only"
              />
              <span className="h-6 w-11 rounded-full bg-slate-200 transition peer-checked:bg-[#D4146F] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0D1935]" />
              <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
            </span>
            Hide similarities
          </label>
        </div>
      </div>

      {/* Table */}
      <section className="mx-auto mt-6 max-w-6xl px-4 sm:px-6" aria-live="polite">
        {loading && <p role="status" className="py-16 text-center text-[#5E6E8C]">Loading plans…</p>}

        {!loading && (failed || columns.length === 0) && (
          <p role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-900">
            {failed
              ? "We couldn't load our plans just now. Please try again in a moment."
              : "No plans to show for this plan type yet."}{" "}
            <Link href="/plans" className="font-semibold underline">
              View all plans
            </Link>
          </p>
        )}

        {!loading && !failed && columns.length > 0 && (
          <div className="overflow-x-auto pb-2">
            <div
              className="grid min-w-[640px] gap-0 overflow-visible rounded-2xl"
              style={{ gridTemplateColumns: `minmax(170px,1.1fr) repeat(${columns.length}, minmax(170px,1fr))` }}
              role="table"
              aria-label="Plan comparison"
            >
              {/* Header row */}
              <div role="row" className="contents">
                <div role="columnheader" className="rounded-tl-2xl border border-[#F6D3E2] bg-[#FDEAF2] p-5">
                  <h2 className="text-xl font-extrabold sm:text-2xl">Plan features</h2>
                  <p className="mt-2 text-sm text-[#3B4A68]">Compare what&apos;s included in each plan.</p>
                </div>
                {columns.map((p, slot) => {
                  const data = splitData(p.data_allowance);
                  const price = priceFor(p, duration);
                  return (
                    <div
                      key={p.id}
                      role="columnheader"
                      className={`relative border bg-white p-4 text-center ${
                        p.is_popular ? "z-10 border-2 border-[#D4146F] shadow-lg" : "border-slate-200"
                      }`}
                    >
                      {p.is_popular && (
                        <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#D4146F] px-4 py-1 text-xs font-bold text-white">
                          Most popular
                        </span>
                      )}
                      <h3 className="text-lg font-bold">{p.name}</h3>
                      <div className="mt-2 flex min-h-[3.5rem] items-end justify-center gap-1 text-[#D4146F]">
                        {data === "unlimited" ? (
                          <>
                            <InfinityIcon className="h-9 w-9" aria-hidden="true" />
                            <span className="text-3xl font-extrabold text-[#0D1935] sm:text-4xl">Unlimited</span>
                          </>
                        ) : data ? (
                          <>
                            <span className="text-5xl font-extrabold leading-none">{data.big}</span>
                            <span className="pb-1 text-2xl font-extrabold text-[#0D1935]">{data.unit}</span>
                          </>
                        ) : (
                          <span className="text-lg font-semibold text-[#5E6E8C]">Data not listed</span>
                        )}
                      </div>
                      <p className="mt-2 text-xl">
                        <span className="font-extrabold">£{price.toFixed(2)}</span>
                        <span className="text-[#3B4A68]">/month</span>
                      </p>
                      <button type="button" className={`${btnPink} mt-3`} onClick={() => setSimTypePlan(p)}>
                        Choose plan
                      </button>
                      <div className="relative mt-2">
                        <label htmlFor={`cmp-swap-${slot}`} className="sr-only">
                          Change plan for column {slot + 1}
                        </label>
                        <select
                          id={`cmp-swap-${slot}`}
                          value=""
                          onChange={(e) => e.target.value && swap(slot, Number(e.target.value))}
                          className="w-full appearance-none rounded-xl border border-slate-300 bg-white px-3 py-2 text-center text-sm focus:border-[#D4146F] focus:outline-none"
                        >
                          <option value="">Change plan</option>
                          {available.map((o) => (
                            <option key={o.id} value={o.id} disabled={o.id === p.id}>
                              {o.name} · £{priceFor(o, duration).toFixed(2)}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Feature rows */}
              {rows.map((r) => (
                <div key={r.key} role="row" className="contents">
                  <div role="rowheader" className="flex items-center gap-3 border border-slate-200 bg-[#FDF6F9] px-5 py-3.5 font-semibold">
                    <r.Icon className="h-5 w-5 shrink-0 text-[#D4146F]" aria-hidden="true" />
                    {r.label}
                  </div>
                  {r.cells.map((c, i) => (
                    <div
                      key={columns[i].id}
                      role="cell"
                      className={`flex items-center justify-center border bg-white px-3 py-3.5 text-center ${
                        columns[i].is_popular ? "z-10 border-x-2 border-y border-x-[#D4146F] border-y-slate-200 font-bold" : "border-slate-200"
                      }`}
                    >
                      {c.kind === "yes" ? (
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#DDF5DD] text-[#1E8E3E]">
                          <Check className="h-4 w-4" aria-label="Included" />
                        </span>
                      ) : c.kind === "text" ? (
                        <span className="text-base">{c.text}</span>
                      ) : (
                        <span className="text-sm text-[#8B99B5]">
                          <span aria-hidden="true">—</span>
                          <span className="sr-only">Not listed</span>
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {!loading && !failed && columns.length > 0 && (
          <p className="mt-3 text-center text-xs text-[#5E6E8C]">
            Prices shown for the {DURATIONS.find((d) => d.value === duration)?.label.toLowerCase()} option. A dash means
            the plan doesn&apos;t list that feature. Full terms are shown at checkout.
          </p>
        )}
      </section>

      {/* Trust strip */}
      <section className="mx-auto my-8 max-w-6xl px-4 sm:px-6">
        <ul className="grid gap-4 rounded-3xl bg-[#FDEAF2] p-5 sm:grid-cols-3 sm:p-6">
          {[
            { Icon: ArrowLeftRight, title: "Keep your number", text: "Switch to Zoiko and keep your existing number." },
            { Icon: Truck, title: "Free UK delivery", text: "Get your SIM quickly, at no extra cost." },
            {
              Icon: Headphones,
              title: "UK-based support",
              text: "Our team is here to help: Mon–Fri 8am–8pm, Sat 9am–5pm (UK time).",
            },
          ].map(({ Icon, title, text }) => (
            <li key={title} className="flex items-start gap-3">
              <Icon className="mt-0.5 h-8 w-8 shrink-0 text-[#D4146F]" aria-hidden="true" />
              <div>
                <p className="text-base font-bold">{title}</p>
                <p className="text-sm text-[#3B4A68]">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
