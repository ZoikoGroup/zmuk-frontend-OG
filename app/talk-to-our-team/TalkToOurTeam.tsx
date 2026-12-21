"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Cpu,
  Globe,
  Headphones,
  HelpCircle,
  Mail,
  MessageCircle,
  Phone,
  Smartphone,
  Wifi,
} from "lucide-react";

type TopicId = "plans" | "international" | "broadband" | "iot" | "other" | "existing";
type ContactMethod = "email" | "callback";

const TOPICS: {
  id: TopicId;
  title: string;
  sub: string;
  icon: typeof Phone;
  existing?: boolean;
}[] = [
  { id: "plans", title: "New business plans", sub: "Mobile lines and SIMs for your team", icon: Smartphone },
  { id: "international", title: "Talk about international calling", sub: "Calling overseas from the UK", icon: Globe },
  { id: "broadband", title: "Business broadband", sub: "Connectivity for your premises", icon: Wifi },
  { id: "iot", title: "IoT connectivity", sub: "SIMs for devices, trackers and sensors", icon: Cpu },
  { id: "other", title: "Other business solution", sub: "Something else we can help with", icon: Briefcase },
  {
    id: "existing",
    title: "I’m an existing customer needing help",
    sub: "Faults, billing, activation or account help",
    icon: Headphones,
    existing: true,
  },
];

const STEPS = ["What to discuss", "Your details", "Review"];

const NEXT_STEPS = [
  { title: "We review your enquiry", body: "and pass it to the right specialist." },
  { title: "A specialist gets in touch", body: "using the contact method you choose." },
  {
    title: "You get a tailored quote",
    body: "with contract documents before you agree to anything.",
  },
];

const FAQS = [
  {
    q: "Is this Microsoft Teams?",
    a: "No. This is a Zoiko business enquiry form. A specialist will contact you by email or phone — there’s nothing to install.",
  },
  {
    q: "Does sending an enquiry commit my business?",
    a: "No. Sending an enquiry is free. We won’t take payment or activate a service from this form, and you’ll see contract documents before you agree to anything.",
  },
  {
    q: "I’m a sole trader — can I use my personal email?",
    a: "Yes. Sole traders can use any email address they check regularly.",
  },
  {
    q: "Will you send me marketing?",
    a: "We’ll only use your details to respond to this enquiry. We won’t add you to marketing lists from this form.",
  },
];

const card =
  "rounded-[22px] border border-[#fde6ee] bg-white shadow-[0_14px_30px_-26px_rgba(20,26,69,0.4)]";
const primaryBtn =
  "inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#e2105c] to-[#c80f57] font-extrabold text-white shadow-[0_10px_20px_-12px_rgba(200,15,87,0.7)] transition hover:brightness-110 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60";
const outlineBtn =
  "inline-flex items-center justify-center gap-2 rounded-full border-2 border-[#ec156c] bg-white font-extrabold text-[#c80f57] transition hover:bg-[#fff4f7] cursor-pointer";
const inputCls =
  "mt-1.5 min-h-[46px] w-full rounded-xl border border-[#d3d6e4] bg-white px-3 text-sm font-semibold text-[#141a45] placeholder:font-normal placeholder:text-[#757575] focus:border-[#c80f57] focus:outline-none";

interface Details {
  name: string;
  company: string;
  email: string;
  phone: string;
  message: string;
}

export default function TalkToOurTeam() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [topic, setTopic] = useState<TopicId | null>(null);
  const [method, setMethod] = useState<ContactMethod>("email");
  const [details, setDetails] = useState<Details>({
    name: "",
    company: "",
    email: "",
    phone: "",
    message: "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof Details | "topic", string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const selectedTopic = TOPICS.find((t) => t.id === topic);

  const scrollToForm = (m: ContactMethod) => {
    setMethod(m);
    document.getElementById("enquiry")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const pickTopic = (t: (typeof TOPICS)[number]) => {
    if (t.existing) {
      router.push("/support");
      return;
    }
    setTopic(t.id);
    setErrors({});
  };

  const goDetails = () => {
    if (!topic) {
      setErrors({ topic: "Choose what you’d like to discuss." });
      return;
    }
    setErrors({});
    setStep(1);
  };

  const validateDetails = () => {
    const e: Partial<Record<keyof Details, string>> = {};
    if (!details.name.trim()) e.name = "Enter your name.";
    if (!details.company.trim()) e.company = "Enter your business name (or “Sole trader”).";
    if (!/^\S+@\S+\.\S+$/.test(details.email.trim())) e.email = "Enter a valid email address.";
    if (method === "callback" && !/^[+\d][\d\s()-]{6,}$/.test(details.phone.trim()))
      e.phone = "Enter a phone number so we can call you back.";
    if (!details.message.trim()) e.message = "Tell us briefly what you need.";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const goReview = () => {
    if (validateDetails()) setStep(2);
  };

  const submit = async () => {
    if (!selectedTopic) return;
    setSubmitting(true);
    setServerError(null);
    // The backend has fixed columns (name/email/phone/subject/message), so the
    // business fields are folded into the message body.
    const message = [
      `Business enquiry: ${selectedTopic.title}`,
      `Company: ${details.company.trim()}`,
      `Preferred contact: ${method === "callback" ? "Callback" : "Email"}`,
      "",
      details.message.trim(),
    ].join("\n");
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/contact-us/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: details.name.trim(),
          email: details.email.trim(),
          phone: details.phone.trim() || "Not provided", // backend requires a value
          subject: `Business enquiry — ${selectedTopic.title}`,
          message,
          savePref: false,
          newsletter: false,
        }),
      });
      if (res.ok) {
        setDone(true);
      } else {
        setServerError("We couldn’t send your enquiry. Please check your details and try again.");
      }
    } catch {
      setServerError("We couldn’t reach our servers. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const setField = (k: keyof Details) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setDetails((d) => ({ ...d, [k]: e.target.value }));

  const reset = () => {
    setDone(false);
    setStep(0);
    setTopic(null);
    setDetails({ name: "", company: "", email: "", phone: "", message: "" });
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
        <div className="mx-auto grid max-w-[1280px] items-center gap-6 px-4 pt-10 sm:px-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:px-10 lg:py-0">
          <div className="lg:py-12">
            <p className="text-[11px] font-extrabold uppercase tracking-[1.68px] text-white">
              Business · Sales &amp; advice
            </p>
            <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] tracking-[-1.2px] text-white sm:text-5xl">
              Talk to Our Team
            </h1>
            <p className="mt-4 max-w-[560px] text-base leading-[1.5] text-white sm:text-lg">
              Tell us what your business needs. We’ll connect you with the right Zoiko specialist.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => scrollToForm("callback")}
                className={`${primaryBtn} min-h-[48px] border-2 border-white/90 px-6 text-[15px]`}
              >
                <Phone className="h-[18px] w-[18px]" />
                <span>Request a callback</span>
                <ChevronRight className="h-[18px] w-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => scrollToForm("email")}
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-full border-2 border-white/85 bg-white/5 px-6 text-[15px] font-extrabold text-white backdrop-blur-sm transition hover:bg-white/15"
              >
                <Mail className="h-[18px] w-[18px]" />
                <span>Send an enquiry</span>
              </button>
            </div>
          </div>

          <div className="relative mx-auto h-[260px] w-full max-w-[460px] self-end sm:h-[300px]">
            <Image
              src="/images/talk-to-your-team.png"
              alt="Zoiko business specialist wearing a headset at a laptop"
              fill
              priority
              sizes="(min-width: 1024px) 460px, 90vw"
              className="object-contain object-bottom"
            />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-8 sm:px-6 lg:px-10">
        <section className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)]">
          {/* ENQUIRY FORM */}
          <div id="enquiry" className={`${card} scroll-mt-24 px-6 py-5`}>
            <div className="flex items-center gap-3.5">
              <div className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#e2105c] to-[#c80f57] text-white">
                <MessageCircle className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold tracking-[-0.3px] text-[#141a45]">
                  Business enquiry
                </h2>
                <p className="text-sm leading-[21px] text-[#2d3361]">
                  It takes about two minutes. We only ask for what we need to help.
                </p>
              </div>
            </div>

            {done ? (
              <div className="mt-6 rounded-2xl border border-[#bfe3cb] bg-[#f0f9f3] p-5" role="status">
                <p className="flex items-center gap-2 text-base font-extrabold text-[#0f4733]">
                  <Check className="h-5 w-5 text-[#1f8c44]" />
                  Enquiry sent
                </p>
                <p className="mt-2 text-sm leading-[21px] text-[#2d3361]">
                  Thanks — we’ve passed your enquiry to the right specialist. They’ll get in touch
                  {method === "callback" ? " by phone" : " by email"}. We haven’t taken payment or
                  activated anything.
                </p>
                <button type="button" onClick={reset} className={`${outlineBtn} mt-4 min-h-[44px] px-5 text-sm`}>
                  Send another enquiry
                </button>
              </div>
            ) : (
              <>
                {/* Stepper */}
                <ol className="mt-4 flex flex-wrap gap-2" aria-label="Enquiry steps">
                  {STEPS.map((label, i) => {
                    const active = i === step;
                    return (
                      <li
                        key={label}
                        aria-current={active ? "step" : undefined}
                        className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-extrabold ${
                          active ? "bg-[#fff0f5] text-[#c80f57]" : "bg-[#eef0f6] text-[#565c7e]"
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                            active ? "bg-[#c80f57] text-white" : "bg-white text-[#565c7e]"
                          }`}
                        >
                          {i < step ? <Check className="h-3 w-3" /> : i + 1}
                        </span>
                        {label}
                      </li>
                    );
                  })}
                </ol>

                {step === 0 && (
                  <div className="mt-5">
                    <h3 className="text-base font-extrabold text-[#141a45]">
                      What would you like to discuss?
                    </h3>
                    <div className="mt-3 grid gap-3 md:grid-cols-2" role="radiogroup" aria-label="Topic">
                      {TOPICS.map((t) => {
                        const Icon = t.icon;
                        const selected = topic === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => pickTopic(t)}
                            className={`flex min-h-[72px] cursor-pointer items-center gap-3.5 rounded-2xl border p-3.5 text-left transition ${
                              selected
                                ? "border-[#c80f57] bg-[#fff4f7]"
                                : t.existing
                                  ? "border-dashed border-[#d3d6e4] bg-[#fafafc] hover:border-[#c80f57]/60"
                                  : "border-[#d3d6e4] bg-white hover:border-[#c80f57]/60"
                            }`}
                          >
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fff4f7] text-[#c80f57]">
                              <Icon className="h-5 w-5" />
                            </span>
                            <span>
                              <span className="block text-sm font-extrabold text-[#141a45]">
                                {t.title}
                              </span>
                              <span className="block text-xs text-[#565c7e]">{t.sub}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {errors.topic && (
                      <p role="alert" className="mt-2 text-xs font-bold text-[#c8104e]">
                        {errors.topic}
                      </p>
                    )}
                    <div className="mt-5 flex justify-end border-t border-[#e5e7f0] pt-4">
                      <button type="button" onClick={goDetails} className={`${primaryBtn} min-h-[50px] px-8 text-base`}>
                        <span>Continue</span>
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                )}

                {step === 1 && (
                  <div className="mt-5 space-y-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      <Field label="Your name" error={errors.name}>
                        <input value={details.name} onChange={setField("name")} autoComplete="name" className={inputCls} />
                      </Field>
                      <Field label="Business name" error={errors.company}>
                        <input value={details.company} onChange={setField("company")} autoComplete="organization" placeholder="Or “Sole trader”" className={inputCls} />
                      </Field>
                      <Field label="Email" error={errors.email}>
                        <input type="email" value={details.email} onChange={setField("email")} autoComplete="email" className={inputCls} />
                      </Field>
                      <Field label={method === "callback" ? "Phone" : "Phone (optional)"} error={errors.phone}>
                        <input type="tel" value={details.phone} onChange={setField("phone")} autoComplete="tel" className={inputCls} />
                      </Field>
                    </div>

                    <fieldset>
                      <legend className="text-sm font-extrabold text-[#141a45]">
                        How should we get in touch?
                      </legend>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(["email", "callback"] as ContactMethod[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            aria-pressed={method === m}
                            onClick={() => setMethod(m)}
                            className={`min-h-[42px] cursor-pointer rounded-full border px-4 text-sm font-bold transition ${
                              method === m
                                ? "border-[#ec156c] bg-[#fff4f7] text-[#c80f57]"
                                : "border-[#d3d6e4] bg-white text-[#2d3361] hover:bg-slate-50"
                            }`}
                          >
                            {m === "email" ? "Email me" : "Call me back"}
                          </button>
                        ))}
                      </div>
                    </fieldset>

                    <Field label="What do you need?" error={errors.message}>
                      <textarea
                        rows={4}
                        value={details.message}
                        onChange={setField("message")}
                        placeholder="For example, how many lines, which countries you call, or what you want to connect."
                        className={`${inputCls} py-2.5`}
                      />
                    </Field>
                    <p className="text-xs text-[#565c7e]">
                      Please don’t include passwords, card numbers or security codes.
                    </p>

                    <div className="flex items-center justify-between border-t border-[#e5e7f0] pt-4">
                      <button type="button" onClick={() => setStep(0)} className={`${outlineBtn} min-h-[46px] px-6 text-sm`}>
                        Back
                      </button>
                      <button type="button" onClick={goReview} className={`${primaryBtn} min-h-[50px] px-8 text-base`}>
                        <span>Continue</span>
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                )}

                {step === 2 && selectedTopic && (
                  <div className="mt-5">
                    <h3 className="text-base font-extrabold text-[#141a45]">Check your enquiry</h3>
                    <dl className="mt-3 divide-y divide-[#e5e7f0] rounded-2xl border border-[#e5e7f0]">
                      {[
                        ["Topic", selectedTopic.title],
                        ["Name", details.name],
                        ["Business", details.company],
                        ["Email", details.email],
                        ["Phone", details.phone || "Not provided"],
                        ["Contact by", method === "callback" ? "Callback" : "Email"],
                        ["Message", details.message],
                      ].map(([k, v]) => (
                        <div key={k} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[120px_minmax(0,1fr)]">
                          <dt className="text-xs font-extrabold uppercase tracking-wide text-[#565c7e]">{k}</dt>
                          <dd className="whitespace-pre-wrap break-words text-sm text-[#141a45]">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-3 text-xs leading-[18px] text-[#565c7e]">
                      We will not take payment or activate a service from this form.
                    </p>
                    {serverError && (
                      <p role="alert" className="mt-2 text-sm font-bold text-[#c8104e]">
                        {serverError}
                      </p>
                    )}
                    <div className="mt-4 flex items-center justify-between border-t border-[#e5e7f0] pt-4">
                      <button type="button" onClick={() => setStep(1)} className={`${outlineBtn} min-h-[46px] px-6 text-sm`}>
                        Back
                      </button>
                      <button type="button" onClick={submit} disabled={submitting} className={`${primaryBtn} min-h-[50px] px-8 text-base`}>
                        <span>{submitting ? "Sending…" : "Send enquiry"}</span>
                        {!submitting && <ChevronRight className="h-5 w-5" />}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* SIDE */}
          <aside className="space-y-4">
            <div className={`${card} px-5 py-4`}>
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0f4733]">
                <Clock className="h-5 w-5 text-[#c80f57]" />
                What happens next
              </h3>
              <ol className="mt-3 space-y-3">
                {NEXT_STEPS.map((s, i) => (
                  <li key={s.title} className="flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#fff0f5] text-xs font-extrabold text-[#c80f57]">
                      {i + 1}
                    </span>
                    <p className="text-sm leading-[21px] text-[#2d3361]">
                      <strong className="font-extrabold text-[#141a45]">{s.title}</strong>
                      <br />
                      {s.body}
                    </p>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-sm leading-[21px] text-[#2d3361]">
                We will not take payment or activate a service from this form.
              </p>
            </div>

            <div className="rounded-[22px] border border-[#fde6ee] bg-[#fff4f7] px-5 py-4">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0f4733]">
                <Headphones className="h-5 w-5 text-[#c80f57]" />
                Already a customer?
              </h3>
              <p className="mt-2 text-sm leading-[21px] text-[#2d3361]">
                For faults, billing, activation or account help, our support team can help you
                faster.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/support" className={`${primaryBtn} min-h-[44px] px-5 text-sm`}>
                  Visit Support
                </Link>
                <Link href="/login?next=/dashboard" className={`${outlineBtn} min-h-[44px] px-5 text-sm`}>
                  Business account
                </Link>
              </div>
            </div>

            <div className={`${card} px-5 py-4`}>
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0f4733]">
                <Building2 className="h-5 w-5 text-[#c80f57]" />
                Our business team
              </h3>
              <p className="mt-2 text-sm leading-[21px] text-[#2d3361]">
                We respond during our business team’s working hours. [Staffed hours and callback
                standards — Business Sales]
              </p>
              <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm leading-[21px] text-[#2d3361]">
                <span>
                  Enquiries sent outside working hours are picked up when the team is next
                  available.
                </span>
                <span className="rounded-md bg-[#eef0f6] px-1.5 py-0.5 text-[11px] font-bold text-[#565c7e]">
                  Sample
                </span>
              </p>
            </div>
          </aside>
        </section>

        {/* FAQ */}
        <section className={`${card} px-6 py-5`}>
          <div className="flex items-center gap-3.5">
            <div className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-[#fff4f7] text-[#c80f57]">
              <HelpCircle className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-extrabold tracking-[-0.3px] text-[#141a45]">
              Questions about contacting us
            </h2>
          </div>
          <div className="mt-4 grid gap-2.5 md:grid-cols-2">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={faq.q} className="self-start rounded-xl border border-[#d3d6e4] bg-white">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left"
                  >
                    <span className="text-sm font-extrabold text-[#141a45]">{faq.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#c80f57] transition-transform ${isOpen ? "rotate-180" : ""}`}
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
        </section>
      </div>
    </main>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm font-extrabold text-[#141a45]">
      {label}
      {children}
      {error && (
        <span role="alert" className="mt-1 block text-xs font-bold text-[#c8104e]">
          {error}
        </span>
      )}
    </label>
  );
}
