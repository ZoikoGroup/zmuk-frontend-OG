"use client";

/**
 * Track your order (ZMUK-DEL-TRK-001, 11 Dec 2026). ONE tracking route for the whole site:
 * Delivery Information, the Support hub, Contact Us, the homepage, the footer and My Account all link here.
 *
 * Gate G0: no simulated tracker, no invented shipment, tracking reference or delivery date.
 * Live order lookup (signed-in orders and the guest email-link route) is added when the backend
 * order-tracking API exists. Until then this page says so plainly and gives real ways to get help.
 * Never promise 24/7 support: staffed hours are Mon–Fri 08:00–20:00, Sat 09:00–17:00 (UK time).
 */

import Link from "next/link";
import { useEffect, useState } from "react";
import { MessageCircle, Package, Phone, Truck } from "lucide-react";
import { isLoggedIn } from "../utils/auth";
import { openChat } from "../components/ChatbotWidget";

const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-[#E01C5B] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#c8164f]";
const btnOutline =
  "inline-flex items-center justify-center gap-2 rounded-full border border-[#E01C5B] px-6 py-3 text-sm font-bold text-[#E01C5B] transition hover:bg-[#E01C5B]/5";
const card = "rounded-2xl border border-gray-100 bg-white p-6 shadow-sm sm:p-8";

export default function TrackOrder() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    void Promise.resolve().then(() => setSignedIn(isLoggedIn()));
  }, []);

  return (
    <main className="min-h-screen bg-[#F6F7FB] px-4 pb-16 pt-10 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <header>
          <p className="text-sm font-bold text-[#E01C5B]">Delivery &amp; orders</p>
          <h1 className="mt-1 text-3xl font-extrabold text-[#0B3D2E] sm:text-4xl">Track your order</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-gray-700">
            See where your device or SIM order is. We only show updates we can confirm, so you will not see an estimated
            date or a tracking number until we have a real one.
          </p>
        </header>

        <section className={card} aria-labelledby="trk-status">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-[#E01C5B]">
              <Truck className="h-5 w-5" />
            </span>
            <div>
              <h2 id="trk-status" className="text-lg font-extrabold text-[#0B3D2E]">
                Online order tracking is coming soon
              </h2>
              <p className="mt-1 text-sm leading-6 text-gray-700">
                We’re finishing a secure way to check your order online. Until then, our team can tell you where your
                order is.
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <a href="tel:+442071646399" className={btnPrimary}>
              <Phone className="h-4 w-4" /> Call +44 207 164 6399
            </a>
            <button type="button" onClick={openChat} className={btnOutline}>
              <MessageCircle className="h-4 w-4" /> Chat with us
            </button>
            <Link href="/contact-us" className={btnOutline}>
              Contact us
            </Link>
          </div>
          <p className="mt-3 text-xs text-gray-500">Phone hours: Mon–Fri 08:00–20:00, Sat 09:00–17:00 (UK time).</p>
        </section>

        <section className={card} aria-labelledby="trk-how">
          <h2 id="trk-how" className="text-lg font-extrabold text-[#0B3D2E]">
            How tracking will work
          </h2>
          <ul className="mt-3 space-y-2 text-sm leading-6 text-gray-700">
            <li>
              <strong>With an account:</strong> sign in and see your own orders and each parcel’s progress.
            </li>
            <li>
              <strong>Without an account:</strong> enter your order reference and the email you bought with. We’ll email a
              secure link that works once.
            </li>
            <li>An order, its delivery and your SIM or eSIM set-up are shown separately, so one is never mistaken for another.</li>
          </ul>
          {!signedIn && (
            <Link href="/login?next=/track-order" className={`${btnOutline} mt-4`}>
              Sign in
            </Link>
          )}
        </section>

        <section className={card} aria-labelledby="trk-help">
          <div className="flex items-start gap-3">
            <Package className="mt-0.5 h-5 w-5 shrink-0 text-[#E01C5B]" />
            <div>
              <h2 id="trk-help" className="text-lg font-extrabold text-[#0B3D2E]">
                Need something else?
              </h2>
              <ul className="mt-2 space-y-1.5 text-sm text-gray-700">
                <li>
                  Delivery times and costs:{" "}
                  <Link href="/delivery-information" className="font-bold text-[#E01C5B] hover:underline">
                    Delivery information
                  </Link>
                </li>
                <li>
                  Return, refund or repair:{" "}
                  <Link href="/returns-refunds-repairs" className="font-bold text-[#E01C5B] hover:underline">
                    Returns, refunds &amp; repairs
                  </Link>
                </li>
                <li>
                  Lost or stolen SIM:{" "}
                  <Link href="/lost-or-stolen-sim" className="font-bold text-[#E01C5B] hover:underline">
                    Get urgent help
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
