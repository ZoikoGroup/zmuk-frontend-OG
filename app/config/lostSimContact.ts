/**
 * ONE canonical record for "lost or stolen SIM" help (CTO Lost SIM Engineering Handoff, 9 Dec 2026).
 *
 * Used ONLY where there is no backend response to read it from (signed-out public panel, login
 * screen, or when nothing could be loaded). When signed in, the backend `help.contact` wins.
 * Never use 0333 004 0333 for loss/theft.
 */
export const LOST_SIM_CONTACT = {
  phoneDisplay: "+44 207 164 6399",
  phoneTel: "+442071646399",

  /** Staffed hours, UK time. */
  hours: "Mon–Fri 08:00–20:00, Sat 09:00–17:00 (UK time)",

  /** Holiday exceptions (none approved yet). */
  holidayNote: null as string | null,

  /** No after-hours route is approved yet, so we state the limitation. */
  afterHours: null as string | null,
  afterHoursNote: "Our phone line is staffed only during the hours shown.",

  /** Public page that holds the shared panel. */
  helpUrl: "/lost-or-stolen-sim",
  contactUrl: "/contact-us",
  contactAbsoluteUrl: "https://zoikomobile.co.uk/contact-us",
} as const;

/** Copy required by the handoff, word for word. */
export const LOST_SIM_COPY = {
  assistedOnly:
    "If your phone or SIM is lost or stolen, contact our team from another phone to request a block on your mobile service.",
  barPending:
    "We’ve received your report. We haven’t yet confirmed that your mobile service is barred. If you need urgent help, use the contact options below.",
  notRecorded:
    "We couldn’t confirm that your report was received. Please use the contact options below to report the loss or theft.",
} as const;
