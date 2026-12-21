import React from "react";
import Link from "next/link";
import { Phone, ShieldAlert } from "lucide-react";

import { LOST_SIM_CONTACT, LOST_SIM_COPY } from "../config/lostSimContact";

/**
 * Shared public loss/theft help panel (guide §4.0, CTO handoff §02).
 * Works signed out and needs no backend call. Number, hours and the after-hours line are shown
 * BEFORE any sign-in prompt. No chatbot, form or email is offered as urgent help.
 */
export default function LostSimHelpPanel() {
  const c = LOST_SIM_CONTACT;
  return (
    <section
      aria-labelledby="lost-sim-help-title"
      className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-[#0D1935]"
    >
      <h2 id="lost-sim-help-title" className="flex items-center gap-2 text-lg font-extrabold text-[#C8104E]">
        <ShieldAlert className="h-5 w-5" aria-hidden="true" /> Phone or SIM lost or stolen?
      </h2>

      <p className="mt-2 text-sm leading-6">{LOST_SIM_COPY.assistedOnly}</p>

      <div className="mt-3 rounded-xl border border-rose-200 bg-white p-4">
        <a
          href={`tel:${c.phoneTel}`}
          className="inline-flex items-center gap-2 text-xl font-extrabold text-[#C8104E] underline"
        >
          <Phone className="h-5 w-5" aria-hidden="true" /> {c.phoneDisplay}
        </a>
        <p className="mt-1 text-sm">{c.hours}</p>
        {c.holidayNote && <p className="text-sm">{c.holidayNote}</p>}
        <p className="mt-1 text-sm">{c.afterHours ?? c.afterHoursNote}</p>
      </div>

      <p className="mt-3 text-xs text-[#3B4A68]">
        General enquiries (not urgent):{" "}
        <Link href={c.contactUrl} className="font-semibold underline">
          Contact Us page
        </Link>
      </p>
    </section>
  );
}
