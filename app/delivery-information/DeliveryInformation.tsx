"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Headphones,
  HelpCircle,
  Info,
  Layers,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  QrCode,
  ShieldCheck,
  Smartphone,
  Truck,
  Undo2,
  UserCheck,
  XCircle,
}from "lucide-react";
import { openChat } from "../components/ChatbotWidget";

type TabId = "sim" | "devices" | "accessories" | "esim";

const TABS: { id: TabId; label: string; icon: typeof Package }[] = [
  { id: "sim", label: "Physical SIM", icon: Layers },
  { id: "devices", label: "Phones & devices", icon: Smartphone },
  { id: "accessories", label: "Accessories", icon: Headphones },
  { id: "esim", label: "eSIM", icon: QrCode },
];

interface Row {
  icon: typeof Package;
  label: string;
  body: React.ReactNode;
  badge?: string;
}

const activateLink = (
  <Link href="/activate-your-sim" className="text-[#c80f57] underline">
    activate your SIM
  </Link>
);

const ORDER_TABS: Record<TabId, Row[]> = {
  sim: [
    {
      icon: Package,
      label: "How it’s sent",
      body: "Posted to your address in a small envelope that fits through most letterboxes. [Packaging — Operations]",
    },
    {
      icon: Layers,
      label: "Cost",
      body: "Free UK delivery on SIMs, as currently published. Your checkout confirms the charge for your order.",
      badge: "Currently published · being confirmed by Operations",
    },
    {
      icon: Clock,
      label: "How long it takes",
      body: "3–5 working days to mainland UK, 5–7 working days to remote and non-mainland areas, after around 24 hours’ processing.",
      badge: "Currently published · being confirmed by Operations",
    },
    {
      icon: Truck,
      label: "Tracking",
      body: "Some SIM deliveries aren’t tracked. If yours isn’t, MyZoiko shows an expected delivery window instead of a courier reference.",
    },
    {
      icon: MapPin,
      label: "Where we deliver",
      body: "UK addresses. We can’t deliver to the Channel Islands, the Isle of Man or BFPO addresses at the moment.",
    },
    {
      icon: UserCheck,
      label: "Signature or ID",
      body: "No signature needed. [Verify — Operations]",
    },
    {
      icon: CheckCircle2,
      label: "What happens next",
      body: <>When it arrives, {activateLink}. Delivery doesn’t activate your line.</>,
    },
  ],
  devices: [
    {
      icon: Package,
      label: "How it’s sent",
      body: "Sent by courier in protective packaging. [Packaging — Operations]",
    },
    {
      icon: Layers,
      label: "Cost",
      body: "Delivery charges for phones and devices are shown at checkout before you pay.",
    },
    {
      icon: Clock,
      label: "How long it takes",
      body: "Delivery times are shown at checkout for your address. [Timings — Operations]",
    },
    {
      icon: Truck,
      label: "Tracking",
      body: "Device orders are tracked. You’ll see the courier reference in MyZoiko once the carrier gives us one.",
    },
    {
      icon: MapPin,
      label: "Where we deliver",
      body: "UK addresses. We can’t deliver to the Channel Islands, the Isle of Man or BFPO addresses at the moment.",
    },
    {
      icon: UserCheck,
      label: "Signature or ID",
      body: "A signature may be required on delivery. [Verify — Operations]",
    },
    {
      icon: CheckCircle2,
      label: "What happens next",
      body: <>When it arrives, {activateLink} if it came with a SIM. Delivery doesn’t activate your line.</>,
    },
  ],
  accessories: [
    {
      icon: Package,
      label: "How it’s sent",
      body: "Sent in standard packaging, on its own or with the rest of your order. [Packaging — Operations]",
    },
    {
      icon: Layers,
      label: "Cost",
      body: "Delivery charges for accessories are shown at checkout before you pay.",
    },
    {
      icon: Clock,
      label: "How long it takes",
      body: "Delivery times are shown at checkout for your address. [Timings — Operations]",
    },
    {
      icon: Truck,
      label: "Tracking",
      body: "Tracking is shown in MyZoiko where the carrier provides it.",
    },
    {
      icon: MapPin,
      label: "Where we deliver",
      body: "UK addresses. We can’t deliver to the Channel Islands, the Isle of Man or BFPO addresses at the moment.",
    },
    {
      icon: UserCheck,
      label: "Signature or ID",
      body: "No signature needed. [Verify — Operations]",
    },
    {
      icon: CheckCircle2,
      label: "What happens next",
      body: "Parts of an order may arrive separately. MyZoiko shows the status of each item.",
    },
  ],
  esim: [
    {
      icon: Package,
      label: "How it’s sent",
      body: "Nothing is posted. Your eSIM is delivered digitally, so there’s no parcel to wait for.",
    },
    {
      icon: Layers,
      label: "Cost",
      body: "There’s no delivery charge for an eSIM.",
    },
    {
      icon: Clock,
      label: "How long it takes",
      body: "Your eSIM details are made available once your order is processed. [Timings — Operations]",
    },
    {
      icon: Truck,
      label: "Tracking",
      body: "There’s nothing to track. Check MyZoiko for your order and eSIM status.",
    },
    {
      icon: MapPin,
      label: "Where we deliver",
      body: "You’ll need a compatible device and a data connection to install it.",
    },
    {
      icon: UserCheck,
      label: "Signature or ID",
      body: "No signature needed.",
    },
    {
      icon: CheckCircle2,
      label: "What happens next",
      body: (
        <>
          Follow the{" "}
          <Link href="/support/esim-setup" className="text-[#c80f57] underline">
            eSIM setup guidance
          </Link>{" "}
          to install it, then {activateLink}.
        </>
      ),
    },
  ],
};

const STAGES = [
  { n: 1, title: "Order accepted", desc: "We’ve got your order and payment." },
  {
    n: 2,
    title: "Processing",
    desc: "We’re picking and packing your items. Published: around 24 hours. [Operations]",
  },
  {
    n: 3,
    title: "Despatched",
    desc: "It’s left us. A courier reference appears here if the carrier provides one.",
  },
  {
    n: 4,
    title: "In transit",
    desc: "The carrier has it. Updates come from the carrier where available.",
  },
  { n: 5, title: "Delivered", desc: "The carrier has confirmed delivery." },
];

const STATUSES = [
  {
    icon: Clock,
    title: "Not despatched yet",
    body: "We’re still preparing your order. There’s no courier reference yet, so we won’t show one — it isn’t “on its way” until it’s despatched.",
    action: "Wait for the despatch email, or check MyZoiko.",
  },
  {
    icon: Package,
    title: "Tracking not available",
    body: "Your order has not been despatched yet, or tracking is not available for this delivery type. Some SIM deliveries are sent untracked.",
    action: "We’ll show an expected delivery window. If it’s passed, report it below.",
  },
  {
    icon: Layers,
    title: "Partly despatched",
    body: "Some items have left us and others will follow. MyZoiko shows the status of each item.",
    action: "Check each item. You don’t need to do anything else.",
  },
  {
    icon: AlertTriangle,
    title: "Delayed",
    body: "Your delivery is taking longer than expected. We won’t mark it delivered until the carrier confirms it.",
    action: "If it’s past your delivery window, report it and we’ll investigate.",
  },
  {
    icon: XCircle,
    title: "Delivery attempt failed",
    body: "The carrier couldn’t deliver — for example nobody was in or the address couldn’t be found.",
    action: "Follow the carrier’s card or message, or report it below.",
  },
  {
    icon: Undo2,
    title: "Returned to us",
    body: "The parcel came back to us — for example after failed attempts or an address problem.",
    action: "Report it and we’ll arrange redelivery or a refund.",
  },
];

const HELP_ITEMS = [
  {
    q: "My order hasn’t arrived",
    a: "Check MyZoiko for your order status and expected delivery window. If the window has passed, contact us and we’ll investigate with the carrier.",
  },
  {
    q: "There’s no tracking information",
    a: "Some SIM deliveries aren’t tracked. Until your order is despatched there’s no courier reference. MyZoiko shows an expected delivery window instead.",
  },
  {
    q: "I missed my delivery",
    a: "Follow the carrier’s card or message to rearrange. If it’s returned to us, tell us and we’ll arrange redelivery or a refund.",
  },
  {
    q: "My order arrived damaged",
    a: "Contact us as soon as you can. Faulty or damaged items are covered by your consumer rights — see Returns, Refunds & Repairs.",
  },
  {
    q: "I received the wrong item",
    a: "Contact us and we’ll arrange the right item. Wrong items are covered by your consumer rights.",
  },
  {
    q: "I need to change my delivery address",
    a: "Contact us as soon as possible. If your order hasn’t been despatched we may be able to update it; once it’s with the carrier we can’t promise a change.",
  },
  {
    q: "I want to return or exchange something",
    a: "See Returns, Refunds & Repairs for how to return or exchange an item.",
  },
];

const QUESTIONS = [
  {
    q: "Is delivery free?",
    a: "UK delivery on SIMs is currently published as free. Your checkout confirms the charge for your order.",
  },
  {
    q: "How long does delivery take?",
    a: "Currently published: 3–5 working days to mainland UK and 5–7 working days to remote and non-mainland areas, after around 24 hours’ processing.",
  },
  {
    q: "Do you deliver outside the UK?",
    a: "No. We deliver to UK addresses only, and can’t currently deliver to the Channel Islands, the Isle of Man or BFPO addresses.",
  },
  {
    q: "Will I get a tracking number?",
    a: "Not always. Some SIM deliveries aren’t tracked. If yours isn’t, MyZoiko shows an expected delivery window instead.",
  },
  {
    q: "Can I change my delivery address?",
    a: "Contact us as soon as possible. If your order hasn’t been despatched we may be able to update it.",
  },
  {
    q: "Is an eSIM posted to me?",
    a: "No. An eSIM is delivered digitally — nothing is posted.",
  },
];

// One order-tracking entry for the whole site (ZMUK-DEL-TRK-001). Returns have their own page and portal.
const TRACK_HREF = "/track-order";

const card =
  "rounded-[22px] border border-[#fde6ee] bg-white shadow-[0_14px_30px_-26px_rgba(20,26,69,0.4)]";
const primaryBtn =
  "inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#e2105c] to-[#c80f57] font-extrabold text-white shadow-[0_10px_20px_-12px_rgba(200,15,87,0.7)] transition hover:brightness-110 cursor-pointer";
const outlineBtn =
  "inline-flex items-center justify-center gap-2 rounded-full border-2 border-[#ec156c] bg-white font-extrabold text-[#c80f57] transition hover:bg-[#fff4f7] cursor-pointer";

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

function Accordion({
  items,
  open,
  setOpen,
  rounded = "rounded-xl",
  big = false,
}: {
  items: { q: string; a: string }[];
  open: number | null;
  setOpen: (v: number | null) => void;
  rounded?: string;
  big?: boolean;
}) {
  return (
    <>
      {items.map((it, idx) => {
        const isOpen = open === idx;
        return (
          <div key={it.q} className={`self-start border border-[#d3d6e4] bg-white ${rounded}`}>
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : idx)}
              aria-expanded={isOpen}
              className={`flex w-full cursor-pointer items-center justify-between gap-3 px-4 text-left ${
                big ? "min-h-[52px] py-3" : "min-h-[46px] py-2.5"
              }`}
            >
              <span className={`font-extrabold text-[#141a45] ${big ? "text-[15px]" : "text-sm"}`}>
                {it.q}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[#c80f57] transition-transform ${
                  isOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            {isOpen && (
              <p className="border-t border-[#e5e7f0] px-4 py-3 text-sm leading-[21px] text-[#2d3361]">
                {it.a}
              </p>
            )}
          </div>
        );
      })}
    </>
  );
}

export default function DeliveryInformation() {
  const [tab, setTab] = useState<TabId>("sim");
  const [postcode, setPostcode] = useState("");
  const [postcodeMsg, setPostcodeMsg] = useState<string | null>(null);
  const [openHelp, setOpenHelp] = useState<number | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const checkPostcode = (e: React.FormEvent) => {
    e.preventDefault();
    const pc = postcode.trim().toUpperCase();
    if (!/^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/.test(pc)) {
      setPostcodeMsg("Enter a valid UK postcode, for example SW1A 1AA.");
      return;
    }
    if (/^(GY|JE|IM|BF)/.test(pc)) {
      setPostcodeMsg(
        "We can’t deliver to the Channel Islands, the Isle of Man or BFPO addresses at the moment."
      );
      return;
    }
    setPostcodeMsg(
      "We deliver to UK addresses. Exact delivery options and charges are shown at checkout."
    );
  };

  const rows = ORDER_TABS[tab];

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
              Help &amp; Support · Delivery
            </p>
            <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] tracking-[-1.2px] text-white sm:text-5xl">
              Delivery Information
            </h1>
            <p className="mt-4 max-w-[520px] text-base leading-[1.5] text-white sm:text-lg">
              Find out how we deliver SIMs and devices, what happens after you order and where to
              get help.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href={TRACK_HREF}
                className={`${primaryBtn} min-h-[48px] border-2 border-white/90 px-6 text-[15px]`}
              >
                <Truck className="h-[18px] w-[18px]" />
                <span>Track your order</span>
                <ChevronRight className="h-[18px] w-[18px]" />
              </Link>
              <a
                href="#help"
                className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full border-2 border-white/85 bg-white/5 px-6 text-[15px] font-extrabold text-white backdrop-blur-sm transition hover:bg-white/15"
              >
                <HelpCircle className="h-[18px] w-[18px]" />
                <span>Need help with a delivery?</span>
              </a>
            </div>
          </div>

          <div className="relative mx-auto h-[190px] w-full max-w-[420px] sm:h-[230px]">
            <Image
              src="/images/delivery-information.png"
              alt="Delivery van with a parcel location pin"
              fill
              priority
              sizes="(min-width: 1024px) 420px, 90vw"
              className="object-contain"
            />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-8 sm:px-6 lg:px-10">
        {/* WHAT DID YOU ORDER + SIDE */}
        <section className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className={`${card} px-6 py-5`}>
            <SectionHeader
              solid
              icon={<Box className="h-6 w-6" />}
              title="What did you order?"
              subtitle="Each type of order is delivered differently. Choose one to see how it works."
            />

            <div
              role="tablist"
              className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-[#f1f2f7] p-1.5 sm:grid-cols-4"
            >
              {TABS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-extrabold transition cursor-pointer ${
                    tab === id
                      ? "bg-white text-[#c80f57] shadow-sm"
                      : "text-[#141a45] hover:bg-white/60"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <dl className="mt-3 divide-y divide-[#e5e7f0]">
              {rows.map(({ icon: Icon, label, body, badge }) => (
                <div
                  key={label}
                  className="grid gap-1 py-3.5 sm:grid-cols-[190px_minmax(0,1fr)] sm:gap-4"
                >
                  <dt className="flex items-center gap-2.5 text-sm font-extrabold text-[#141a45]">
                    <Icon className="h-4 w-4 shrink-0 text-[#c80f57]" />
                    {label}
                  </dt>
                  <dd className="text-sm leading-[21px] text-[#2d3361]">
                    {body}
                    {badge && (
                      <span className="mt-1 inline-block rounded-md border border-[#f0d98a] bg-[#fff8dc] px-2 py-0.5 text-[11px] font-bold text-[#7a5b00] sm:ml-2 sm:mt-0">
                        {badge}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <aside className="space-y-4">
            <form onSubmit={checkPostcode} className={`${card} px-5 py-4`}>
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0f4733]">
                <MapPin className="h-5 w-5 text-[#c80f57]" />
                Do we deliver to you?
              </h3>
              <p className="mt-2 text-sm leading-[21px] text-[#2d3361]">
                Check your postcode area. Exact delivery options and charges are shown at checkout.
              </p>
              <label htmlFor="postcode" className="mt-3 block text-sm font-extrabold text-[#141a45]">
                Postcode
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="postcode"
                  type="text"
                  value={postcode}
                  onChange={(e) => setPostcode(e.target.value)}
                  placeholder="e.g. SW1A 1AA"
                  autoComplete="postal-code"
                  className="min-h-[46px] w-full min-w-0 rounded-xl border border-[#d3d6e4] bg-white px-3 text-sm font-semibold text-[#141a45] placeholder:text-[#757575] focus:border-[#c80f57] focus:outline-none"
                />
                <button type="submit" className={`${primaryBtn} min-h-[46px] px-5 text-sm`}>
                  Check
                </button>
              </div>
              {postcodeMsg && (
                <p aria-live="polite" className="mt-2 text-xs leading-[18px] text-[#2d3361]">
                  {postcodeMsg}
                </p>
              )}
            </form>

            <div className="rounded-[22px] border border-[#fde6ee] bg-[#fff4f7] px-5 py-4">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0f4733]">
                <Truck className="h-5 w-5 text-[#c80f57]" />
                Track your order
              </h3>
              <p className="mt-2 text-sm leading-[21px] text-[#2d3361]">
                Your order goes through a few stages: we <strong>accept</strong> it,{" "}
                <strong>prepare</strong> it, <strong>despatch</strong> it, then the carrier delivers
                it. You’ll only see a courier reference once the carrier gives us one.
              </p>
              <div className="mt-3 flex flex-col items-start gap-2">
                <Link
                  href={TRACK_HREF}
                  className={`${primaryBtn} min-h-[44px] px-5 text-sm`}
                >
                  Track a device order
                </Link>
              </div>
              <p className="mt-3 text-xs text-[#2d3361]">
                Tracking is in MyZoiko — sign in to see your orders.
              </p>
            </div>
          </aside>
        </section>

        {/* STAGES */}
        <section className={`${card} px-6 py-5`}>
          <SectionHeader
            icon={<Clock className="h-6 w-6" />}
            title="What happens after you order"
            subtitle="The stages you’ll see in MyZoiko. Not every delivery type has carrier tracking."
          />

          <ol className="relative mt-6 grid gap-6 sm:grid-cols-5 sm:gap-3">
            <div
              aria-hidden="true"
              className="absolute left-[10%] right-[10%] top-[18px] hidden h-0.5 bg-gradient-to-r from-[#c80f57] via-[#c80f57] to-[#1f8c44] sm:block"
            />
            {STAGES.map((s) => (
              <li key={s.n} className="relative flex flex-col items-center text-center">
                <span
                  className={`relative z-10 flex h-9 w-9 items-center justify-center rounded-full border-2 bg-white text-sm font-extrabold ${
                    s.n === 5
                      ? "border-[#1f8c44] text-[#1f8c44]"
                      : "border-[#c80f57] text-[#c80f57]"
                  }`}
                >
                  {s.n}
                </span>
                <p className="mt-2 text-sm font-extrabold text-[#141a45]">{s.title}</p>
                <p className="mt-1 max-w-[200px] text-xs leading-[18px] text-[#565c7e]">{s.desc}</p>
              </li>
            ))}
          </ol>

          <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#dfe4f5] bg-[#f1f4fc] p-4">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#3a4db0]" />
            <div className="text-sm leading-[21px] text-[#2d3361]">
              <p className="font-extrabold text-[#141a45]">Delivered isn’t the same as active</p>
              <p>
                A SIM or phone arriving doesn’t mean your line is active or your number has moved.
                You’ll activate separately —{" "}
                <Link href="/activate-your-sim" className="text-[#c80f57] underline">
                  activate your SIM
                </Link>{" "}
                — and we’ll show activation and number transfer status on their own.
              </p>
            </div>
          </div>
        </section>

        {/* STATUS MEANINGS */}
        <section className={`${card} px-6 py-5`}>
          <SectionHeader
            icon={<Info className="h-6 w-6" />}
            title="What your delivery status means"
            subtitle="If things don’t go to plan, here’s what you’ll see and what to do."
          />
          <div className="mt-4 grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {STATUSES.map(({ icon: Icon, title, body, action }) => (
              <div
                key={title}
                className="flex flex-col justify-between rounded-2xl border border-[#e5e7f0] bg-white p-4"
              >
                <div>
                  <Icon className="h-5 w-5 text-[#c80f57]" />
                  <h3 className="mt-2 text-[15px] font-extrabold text-[#141a45]">{title}</h3>
                  <p className="mt-1 text-xs leading-[18px] text-[#565c7e]">{body}</p>
                </div>
                <p className="mt-3 flex items-start gap-1 text-xs font-extrabold leading-[18px] text-[#0f4733]">
                  <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{action}</span>
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* HELP + RIGHTS */}
        <section
          id="help"
          className="grid scroll-mt-24 items-start gap-[18px] lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
        >
          <div className={`${card} px-6 py-5`}>
            <SectionHeader
              solid
              icon={<HelpCircle className="h-6 w-6" />}
              title="Need help with a delivery?"
              subtitle="Choose what’s happened and we’ll show you the next step."
            />
            <div className="mt-4 space-y-2.5">
              <Accordion items={HELP_ITEMS} open={openHelp} setOpen={setOpenHelp} big />
            </div>
          </div>

          <aside className="space-y-4">
            <div className={`${card} px-5 py-4`}>
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0f4733]">
                <ShieldCheck className="h-5 w-5 text-[#c80f57]" />
                Your rights
              </h3>
              <ul className="mt-3 space-y-2.5 text-sm leading-[21px] text-[#2d3361]">
                {[
                  "Unless we agree another time, goods should arrive within 30 days of your order.",
                  "For most items bought online you can cancel within 14 days of receiving them.",
                  "Faulty, damaged or wrong items are covered by your consumer rights.",
                ].map((t) => (
                  <li key={t} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1f8c44]" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs leading-[18px] text-[#565c7e]">
                Business purchases may have different terms. [Consumer and business wording — Legal]
              </p>
              <Link
                href="/returns-refunds-repairs"
                className="mt-1 inline-flex items-center gap-1 text-sm font-extrabold text-[#c80f57] underline"
              >
                Returns, Refunds &amp; Repairs
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>

            <div className={`${card} px-5 py-4`}>
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0f4733]">
                <Headphones className="h-5 w-5 text-[#c80f57]" />
                Talk to us
              </h3>
              <p className="mt-2 text-sm leading-[21px] text-[#2d3361]">
                Our UK team can help with any delivery question.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={openChat}
                  className={`${outlineBtn} min-h-[44px] px-4 text-sm`}
                >
                  <MessageCircle className="h-4 w-4" />
                  Chat with Zovie
                </button>
                <Link href="/contact-us" className={`${outlineBtn} min-h-[44px] px-4 text-sm`}>
                  <Phone className="h-4 w-4" />
                  Call us
                </Link>
              </div>
              <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs leading-[18px] text-[#565c7e]">
                <span>
                  Zovie is a virtual assistant. Phone number and hours to be confirmed by
                  Operations.
                </span>
                <span className="rounded-md bg-[#eef0f6] px-1.5 py-0.5 text-[11px] font-bold">
                  Sample
                </span>
              </p>
            </div>
          </aside>
        </section>

        {/* QUESTIONS */}
        <section className={`${card} px-6 py-5`}>
          <SectionHeader
            icon={<HelpCircle className="h-6 w-6" />}
            title="Delivery questions"
            subtitle="Also searched for as “free delivery”."
          />
          <div className="mt-4 grid gap-2.5 md:grid-cols-2">
            <Accordion items={QUESTIONS} open={openFaq} setOpen={setOpenFaq} />
          </div>
        </section>
      </div>
    </main>
  );
}
