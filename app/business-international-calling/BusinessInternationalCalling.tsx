"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronRight,
  FileText,
  Globe,
  HelpCircle,
  Headphones,
  Layers,
  MapPin,
  Phone,
  Plane,
  Search,
  Smartphone,
  User,
  UserCheck,
} from "lucide-react";
import { isLoggedIn } from "../utils/auth";

type NumberType = "mobile" | "landline" | "special";

const NUMBER_TYPES: { id: NumberType; label: string; icon: typeof Phone }[] = [
  { id: "mobile", label: "Mobile", icon: Smartphone },
  { id: "landline", label: "Landline", icon: Phone },
  { id: "special", label: "Special", icon: AlertTriangle },
];

const RATE_ROWS = [
  {
    term: "Rate per minute",
    desc: "Shown excluding VAT, with the VAT-inclusive price alongside.",
  },
  {
    term: "Connection charge",
    desc: "Any fixed charge per call, taken from the tariff record.",
  },
  { term: "Minimum charge", desc: "The least a connected call can cost." },
  {
    term: "Billing increment",
    desc: "How call time is rounded — for example per second after the first minute.",
  },
  {
    term: "Included minutes",
    desc: "Some plans include international minutes for listed destinations. After they’re used, the rate applies.",
  },
  {
    term: "Exclusions",
    desc: "Premium, non-geographic, satellite and special numbers are priced separately.",
  },
];

const FAQS = [
  {
    q: "Is this the same as roaming?",
    a: "No. This page covers calls made from the UK to overseas numbers. When your team uses their mobiles abroad, roaming rates apply instead — see Roaming & Travel.",
  },
  {
    q: "Do your business plans include free international calls?",
    a: "Some business plans include international minutes for listed destinations. Check a destination above or sign in to MyZoiko to see what your company lines include.",
  },
  {
    q: "Are prices shown with or without VAT?",
    a: "Business rates are shown excluding VAT, with the VAT-inclusive price shown alongside.",
  },
  {
    q: "Can I see rates for my company’s own lines?",
    a: "Yes — sign in to MyZoiko to check the rate for a line your role can view. We never show company discounts or line details publicly.",
  },
  {
    q: "Can we get a tailored rate for a country we call often?",
    a: "Possibly. Talk to our team about a tailored business quote, for example for teams calling the same countries every day.",
  },
  {
    q: "Does checking a rate commit us to anything?",
    a: "No. Checking a rate is free and doesn’t commit you to a plan or contract.",
  },
];

const primaryBtn =
  "inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#e2105c] to-[#c80f57] font-extrabold text-white shadow-[0_10px_20px_-12px_rgba(200,15,87,0.7)] transition hover:brightness-110 cursor-pointer";

const card =
  "rounded-[22px] border border-[#fde6ee] bg-white shadow-[0_14px_30px_-26px_rgba(20,26,69,0.4)]";

function SectionHeader({
  icon,
  title,
  subtitle,
  solid = false,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  solid?: boolean;
}) {
  return (
    <div className="flex items-center gap-3.5">
      <div
        className={`flex h-[52px] w-[52px] shrink-0 items-center justify-center ${
          solid
            ? "rounded-full bg-gradient-to-b from-[#e2105c] to-[#c80f57] text-white"
            : "rounded-2xl bg-[#fff4f7] text-[#c80f57]"
        }`}
      >
        {icon}
      </div>
      <div>
        <h2 className="text-xl font-extrabold tracking-[-0.3px] text-[#141a45]">{title}</h2>
        <p className="text-sm leading-[21px] text-[#2d3361]">{subtitle}</p>
      </div>
    </div>
  );
}

export default function BusinessInternationalCalling() {
  const router = useRouter();
  const [loggedIn, setLoggedIn] = useState(false);
  const [query, setQuery] = useState("");
  const [numberType, setNumberType] = useState<NumberType>("mobile");
  const [planId, setPlanId] = useState("");
  const [checked, setChecked] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  useEffect(() => {
    setLoggedIn(isLoggedIn());
  }, []);

  const goToMyZoiko = () => {
    router.push(loggedIn ? "/dashboard" : "/login?next=/dashboard");
  };

  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault();
    const dest = query.trim();
    if (!dest) {
      setChecked("Enter a country, territory or dialling code to check its rate.");
      return;
    }
    setChecked(
      `We can’t confirm a ${numberType} rate for “${dest}” yet. We never show a price until it’s confirmed — sign in to MyZoiko or talk to our team for your company’s rate.`
    );
  };

  return (
    <main className="min-h-screen bg-[#f7f7fb] text-[#141a45]">
      {/* HERO */}
      <section
        className="relative overflow-hidden"
        style={{
          backgroundImage:
            "linear-gradient(100deg, #0f4733 0%, #12452f 30%, #4a1a4a 62%, #a30d52 100%)",
        }}
      >
        <div className="mx-auto grid max-w-[1280px] items-center gap-6 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:px-10 lg:py-12">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[1.68px] text-white">
              Business · International connectivity
            </p>
            <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] tracking-[-1.2px] text-white sm:text-5xl lg:text-[52px]">
              International Calling for Business
            </h1>
            <p className="mt-4 max-w-[560px] text-base leading-[1.5] text-white sm:text-lg">
              See how your business can call overseas numbers from the UK, with clear rates and
              options for your team.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href="#rate-checker"
                className={`${primaryBtn} min-h-[48px] border-2 border-white/90 px-6 text-[15px]`}
              >
                <span>Check a destination’s rate</span>
                <ChevronRight className="h-[18px] w-[18px]" />
              </a>
              <Link
                href="/talk-to-our-team"
                className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full border-2 border-white/85 bg-white/5 px-6 text-[15px] font-extrabold text-white backdrop-blur-sm transition hover:bg-white/15 cursor-pointer"
              >
                <Headphones className="h-[18px] w-[18px]" />
                <span>Talk to our team</span>
              </Link>
            </div>
          </div>

          <div className="relative mx-auto h-[220px] w-full max-w-[420px] sm:h-[280px]">
            <Image
              src="/images/international-calling.png"
              alt="Globe, mobile phone, briefcase and headset illustrating business international calling"
              fill
              priority
              sizes="(min-width: 1024px) 420px, 90vw"
              className="object-contain"
            />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-8 sm:px-6 lg:px-10">
        {/* RATE CHECKER + SIDE PANELS */}
        <section className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)]">
          <div id="rate-checker" className={`${card} scroll-mt-24 px-6 py-5`}>
            <SectionHeader
              solid
              icon={<Globe className="h-6 w-6" />}
              title="Destination rate checker"
              subtitle="Calls from the UK to overseas numbers on Zoiko business mobile plans."
            />

            <form onSubmit={handleCheck} className="mt-5">
              <label htmlFor="biz-dest" className="text-base font-extrabold text-[#141a45]">
                Where are you calling?
              </label>
              <div className="mt-2 flex min-h-[50px] items-center gap-2 rounded-[14px] border border-[#d3d6e4] bg-white px-3 focus-within:border-[#c80f57]">
                <Search className="h-5 w-5 shrink-0 text-[#565c7e]" />
                <input
                  id="biz-dest"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Country, territory or code"
                  className="w-full bg-transparent py-2.5 text-base font-semibold text-[#141a45] placeholder:text-[#757575] focus:outline-none"
                />
              </div>
              <p className="mt-1.5 text-sm text-[#565c7e]">
                Type a country, territory or dialling code (for example India, UAE or +91). We never
                ask for the number you’re calling.
              </p>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <fieldset>
                  <legend className="text-base font-extrabold text-[#141a45]">
                    Are you calling a mobile or landline?
                  </legend>
                  <div className="mt-2 grid grid-cols-3 rounded-[14px] bg-[#f1f2f7] p-1">
                    {NUMBER_TYPES.map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={numberType === id}
                        onClick={() => setNumberType(id)}
                        className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-[10px] px-2 text-sm font-extrabold transition cursor-pointer ${
                          numberType === id
                            ? "bg-gradient-to-b from-[#e2105c] to-[#c80f57] text-white"
                            : "text-[#2d3361] hover:bg-white/60"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>

                <div>
                  <label htmlFor="biz-plan" className="text-base font-extrabold text-[#141a45]">
                    Business plan (optional)
                  </label>
                  <div className="mt-2 flex min-h-[54px] items-center gap-2.5 rounded-[14px] border border-[#d3d6e4] bg-white px-3 focus-within:border-[#c80f57]">
                    <Building2 className="h-5 w-5 shrink-0 text-[#565c7e]" />
                    <select
                      id="biz-plan"
                      value={planId}
                      onChange={(e) => setPlanId(e.target.value)}
                      className="w-full cursor-pointer bg-transparent py-2 text-base font-bold text-[#141a45] focus:outline-none"
                    >
                      <option value="">No plan yet — show standard business rates</option>
                    </select>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className={`${primaryBtn} mt-4 min-h-[54px] w-full px-6 text-[17px]`}
              >
                <span>Check rates</span>
                <ChevronRight className="h-5 w-5" />
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#bfe3cb] bg-[#f0f9f3] px-3 py-1 text-xs text-[#2d3361]">
                <MapPin className="h-3.5 w-3.5 text-[#1f8c44]" />
                Calling from: <strong className="font-bold text-[#1f8c44]">United Kingdom</strong>
              </span>
              <Link
                href="/roaming-and-coverage"
                className="text-xs font-extrabold text-[#c80f57] underline"
              >
                Travelling abroad instead?
              </Link>
            </div>

            <div
              aria-live="polite"
              className="mt-4 flex items-center gap-3.5 rounded-2xl border border-dashed border-[#fde6ee] bg-[#fcfcfe] p-3.5"
            >
              <div className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-[#fff4f7] text-[#c80f57]">
                <Globe className="h-6 w-6" />
              </div>
              <p className="text-sm leading-[21px] text-[#2d3361]">
                {checked ?? (
                  <>
                    Choose where you’re calling and the number type, then select{" "}
                    <strong className="font-extrabold">Check rates</strong>. We don’t show a price
                    until it’s confirmed.
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Side column */}
          <aside className="space-y-4">
            <div className="rounded-[22px] border border-[#fde6ee] bg-[#fff4f7] px-5 py-4">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0f4733]">
                <Plane className="h-5 w-5 text-[#c80f57]" />
                Calling, not roaming
              </h3>
              <p className="mt-2 text-sm leading-[21px] text-[#2d3361]">
                This checker covers calls made from the UK to overseas numbers. When your team is
                using their mobiles abroad, roaming rates apply instead.
              </p>
              <Link
                href="/roaming-and-coverage"
                className="mt-3 inline-flex items-center gap-1 text-sm font-extrabold text-[#c80f57] underline"
              >
                See Roaming &amp; Travel
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>

            <div className={`${card} px-5 py-4`}>
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0f4733]">
                <UserCheck className="h-5 w-5 text-[#c80f57]" />
                Your company lines
              </h3>
              <p className="mt-2 text-sm leading-[21px] text-[#2d3361]">
                Sign in to MyZoiko to check the rate for a line your role can view. We never show
                company discounts or line details publicly.
              </p>
              <button
                type="button"
                onClick={goToMyZoiko}
                className={`${primaryBtn} mt-3 min-h-[44px] px-5 text-sm`}
              >
                <User className="h-4 w-4" />
                <span>{loggedIn ? "Open MyZoiko" : "Sign in to MyZoiko"}</span>
              </button>
            </div>

            <div className={`${card} px-5 py-4`}>
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0f4733]">
                <Headphones className="h-5 w-5 text-[#c80f57]" />
                Business advice
              </h3>
              <p className="mt-2 text-sm leading-[21px] text-[#2d3361]">
                Compare plans and ask for a tailored business quote — for example for teams calling
                the same countries every day.
              </p>
              <div className="mt-3 flex flex-col items-start gap-2">
                <Link
                  href="/business-deals_sim-only-plans"
                  className="inline-flex min-h-[44px] items-center rounded-full border-2 border-[#ec156c] bg-white px-5 text-sm font-extrabold text-[#c80f57] transition hover:bg-[#fff4f7]"
                >
                  Compare business plans
                </Link>
                <Link
                  href="/talk-to-our-team"
                  className={`${primaryBtn} min-h-[44px] px-5 text-sm`}
                >
                  Talk to our team
                </Link>
              </div>
            </div>
          </aside>
        </section>

        {/* AVAILABLE OPTIONS */}
        <section className={`${card} px-6 py-5`}>
          <SectionHeader
            icon={<Layers className="h-6 w-6" />}
            title="Available business options"
            subtitle="Check a destination to see which business plans include it."
          />
          <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-[#565c7e]">
            <span>
              International add-ons for business plans: none available at present. [Add-on catalogue
              — Commercial]
            </span>
            <span className="rounded-md bg-[#eef0f6] px-1.5 py-0.5 text-[11px] font-bold">
              Sample
            </span>
            <span>Inclusions from the sample tariff.</span>
          </p>
        </section>

        {/* HOW IT WORKS + FAQ */}
        <section className="grid items-start gap-[18px] lg:grid-cols-2">
          <div className={`${card} px-6 py-5`}>
            <SectionHeader
              icon={<FileText className="h-6 w-6" />}
              title="How business call rates work"
              subtitle="Everything that affects the price of a call is shown with the rate."
            />
            <dl className="mt-4 divide-y divide-[#e5e7f0] border-t border-[#e5e7f0]">
              {RATE_ROWS.map((r) => (
                <div
                  key={r.term}
                  className="grid gap-1 py-3 sm:grid-cols-[170px_minmax(0,1fr)] sm:gap-4"
                >
                  <dt className="text-sm font-extrabold text-[#141a45]">{r.term}</dt>
                  <dd className="text-sm leading-[21px] text-[#2d3361]">{r.desc}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs leading-[18px] text-[#565c7e]">
              Business mobile calls are separate from Zoiko Telecom international landlines and VoIP
              services. Business purchases follow our quotation, Contract Information and Contract
              Summary process. Businesses with ten or fewer employees have extra contract-summary
              protections under Ofcom rules.
            </p>
          </div>

          <div className={`${card} px-6 py-5`}>
            <SectionHeader
              icon={<HelpCircle className="h-6 w-6" />}
              title="Business questions"
              subtitle="Common questions from business customers."
            />
            <div className="mt-4 space-y-2.5">
              {FAQS.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={faq.q} className="rounded-xl border border-[#d3d6e4] bg-white">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left"
                    >
                      <span className="text-sm font-extrabold text-[#141a45]">{faq.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#c80f57] transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="border-t border-[#e5e7f0] px-4 py-3 text-sm leading-[21px] text-[#2d3361]">
                        {faq.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-[#565c7e]">
              Calling for yourself? See{" "}
              <Link href="/international-calling" className="text-[#c80f57] underline">
                International Calling
              </Link>{" "}
              for personal plans.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
