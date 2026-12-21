/**
 * Replace this SIM + Report lost or stolen (CT-004) — real backend client.
 * Implements "FRONTEND_GUIDE_Replace-SIM-and-Lost-Stolen" (backend app `apps/sim_change`).
 * This replaces the old fake flow in `simReplacementApi.ts` (that file is no longer imported).
 *
 * Rules baked in here:
 *  - `Authorization: Token <key>` everywhere (never `Bearer`).
 *  - Never log request/response bodies, and never put anything about these cases in storage:
 *    no ICCID, full number, address or eSIM details (spec §09).
 *  - Errors carry `code` + `message`; show `message`, branch on `code`.
 *  - Nothing in the browser decides an outcome: barred / secured / replaced only when the backend says so.
 */

import { SimChangeCase, SimChangeError, SimKind } from "./simChangeApi";
import { LOST_SIM_CONTACT } from "../config/lostSimContact";

export { SimChangeError as ReplaceError } from "./simChangeApi";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

// ── Contact route (guide rule 6: always shown on lost/stolen screens, never "24/7") ──

export interface ContactRoute {
  url: string;
  phone: string;
  /** tap-to-call number, e.g. +442071646399 */
  tel?: string;
  hours: string;
  bank_holidays?: string | null;
  after_hours?: string | null;
  after_hours_note?: string | null;
}

/** `help` block: on every security-incident response (guide §4.1) and every error body. */
export interface IncidentHelp {
  self_report_available: boolean;
  assisted_message: string;
  not_recorded_message: string;
  contact: ContactRoute;
}

/** SimChangeError plus the `help` block the backend adds to error bodies. */
export type HelpError = SimChangeError & { help?: IncidentHelp };

/** Used only when a response did not carry its own `contact` (e.g. when nothing could be loaded). */
export const FALLBACK_CONTACT: ContactRoute = {
  url: LOST_SIM_CONTACT.contactAbsoluteUrl,
  phone: LOST_SIM_CONTACT.phoneDisplay,
  tel: LOST_SIM_CONTACT.phoneTel,
  hours: LOST_SIM_CONTACT.hours,
  after_hours: LOST_SIM_CONTACT.afterHours,
  after_hours_note: LOST_SIM_CONTACT.afterHoursNote,
};

// ── Types ──

export type IncidentReason = "lost" | "stolen" | "suspected_fraud";
export type BarStatus = "PENDING" | "BARRED" | "RESTORED";

export interface SecurityIncident {
  reference: string;
  line_id: string;
  msisdn_masked: string;
  reason: IncidentReason;
  bar_status: BarStatus;
  bar_confirmed_at: string | null;
  /** The CTO-approved wording. Show it as is. */
  message: string;
  copy_source?: string;
  billing_message?: string | null;
  contact?: ContactRoute;
  replacement_case_id: string | null;
  allowed_actions: string[];
  reported_at: string;
}

export type ReplacementReasonKey = "damaged" | "deleted_esim" | "lost" | "stolen" | "other";

export interface ReplacementBlockedReason {
  code: string;
  message: string;
}

export interface ReplacementReasonOption {
  reason: ReplacementReasonKey;
  available: boolean;
  requires_assistance: boolean;
  blocked_reasons: ReplacementBlockedReason[];
}

export interface ReplacementOptions {
  line_id: string;
  msisdn_masked: string;
  current_type: SimKind;
  line_status: string;
  /** off | assisted_only | on */
  mode: string;
  reasons: ReplacementReasonOption[];
  open_case_id: string | null;
  replacement_stock_available: boolean;
  contact?: ContactRoute;
  supplier_read_at?: string | null;
  correlation_id?: string;
}

export interface ReplacementDevice {
  device_esim_compatible?: boolean;
  device_unlocked?: boolean;
  wifi_available?: boolean;
  device_takes_physical_sim?: boolean;
}

/** The signed quote. It is sent back to the create call UNCHANGED, so extra fields are kept. */
export interface ReplacementQuote {
  quote_version: string;
  case_kind: string;
  reason: string;
  line_id: string;
  target_type: SimKind;
  direction: string;
  charge: { status: string; amount: string | null; currency: string; message: string };
  delivery: unknown;
  requirements: string[];
  expires_at: string;
  quote_hash: string;
  consent_wording_version: string;
  [k: string]: unknown;
}

export interface ReplacementAddress {
  line1: string;
  line2: string;
  town: string;
  county: string;
  postcode: string;
}

export interface ReplacementCase extends SimChangeCase {
  case_kind?: "REPLACEMENT";
  replacement_reason?: string;
}

// ── Core request helper ──

interface ReqOpts {
  method?: "GET" | "POST";
  body?: unknown;
  headers?: Record<string, string>;
}

async function request<T>(url: string, opts: ReqOpts = {}): Promise<T> {
  const { method = "GET", body, headers = {} } = opts;
  const token = typeof window !== "undefined" ? localStorage.getItem("zoiko_token") : null;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${url}`, {
      method,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(token ? { Authorization: `Token ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new SimChangeError(0, "NETWORK", "We couldn't reach the service. Please try again.");
  }

  if (res.status === 401) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("zoiko_token");
      localStorage.removeItem("zoiko_user");
      window.location.href = "/login";
    }
    throw new SimChangeError(401, "UNAUTHENTICATED", "Please log in again.");
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw Object.assign(
      new SimChangeError(
        res.status,
        data?.code || (res.status === 429 ? "RATE_LIMITED" : "ERROR"),
        data?.message ||
          data?.detail ||
          (res.status === 429
            ? `Too many attempts. Please try again later or call ${LOST_SIM_CONTACT.phoneDisplay}.`
            : "Something went wrong. Please try again or contact us."),
        data?.errors,
        data?.correlation_id
      ),
      { help: data?.help as IncidentHelp | undefined }
    );
  }
  return data as T;
}

const v1 = (p: string) => `/api/v1/${p}`;
const enc = encodeURIComponent;

// ── A. Report lost or stolen (guide §4) ──

export interface IncidentResponse {
  incident: SecurityIncident | null;
  help?: IncidentHelp;
}

/** `help.self_report_available` false (today) = no report form; show the assisted route. */
export const getIncident = (lineId: string) =>
  request<IncidentResponse>(v1(`lines/${enc(lineId)}/security-incident/`));

/**
 * 201 = new report, 200 = already open. Both return `{ incident, help }`.
 * 403 ASSISTED_ONLY while self-reporting is off (error carries `help`).
 */
export const reportIncident = (lineId: string, reason: IncidentReason) =>
  request<IncidentResponse>(v1(`lines/${enc(lineId)}/security-incident/`), {
    method: "POST",
    body: { reason, confirm: true },
  });

/** Signs the customer out on every device, including this browser. */
export const signOutEverywhere = () =>
  request<unknown>("/api/accounts/sign-out-all/", { method: "POST", body: { confirm: true } });

// ── B. Replace this SIM (guide §5–§7) ──

export const getReplacementOptions = (lineId: string) =>
  request<ReplacementOptions>(v1(`lines/${enc(lineId)}/sim-replacement-options/`));

export const postReplacementQuote = (
  lineId: string,
  reason: ReplacementReasonKey,
  device: ReplacementDevice
) =>
  request<ReplacementQuote>(v1(`lines/${enc(lineId)}/sim-replacements/quote/`), {
    method: "POST",
    body: { reason, device },
  });

export interface CreateReplacementBody {
  reason: ReplacementReasonKey;
  device: ReplacementDevice;
  quote: ReplacementQuote;
  consent: { accepted: true; wording_version: string };
  delivery_address?: ReplacementAddress;
}

export const createReplacement = (lineId: string, body: CreateReplacementBody, idempotencyKey: string) =>
  request<ReplacementCase>(v1(`lines/${enc(lineId)}/sim-replacements/`), {
    method: "POST",
    body,
    headers: { "Idempotency-Key": idempotencyKey },
  });

export const listReplacements = () =>
  request<ReplacementCase[] | { results: ReplacementCase[] }>(v1("sim-replacements/")).then((r) =>
    Array.isArray(r) ? r : Array.isArray(r?.results) ? r.results : []
  );

export const getReplacement = (caseId: string) =>
  request<ReplacementCase>(v1(`sim-replacements/${enc(caseId)}/`));

export const confirmReplacement = (caseId: string, quote_hash: string) =>
  request<ReplacementCase>(v1(`sim-replacements/${enc(caseId)}/confirm/`), {
    method: "POST",
    body: { quote: { quote_hash } },
  });

export const cancelReplacement = (caseId: string, expected_version: number) =>
  request<ReplacementCase>(v1(`sim-replacements/${enc(caseId)}/cancel/`), {
    method: "POST",
    body: { expected_version },
  });

/** No ICCID: the customer just confirms the new SIM has arrived. */
export const confirmReplacementReceipt = (caseId: string) =>
  request<ReplacementCase>(v1(`sim-replacements/${enc(caseId)}/confirm-receipt/`), {
    method: "POST",
    body: { confirm: true },
  });

export const getReplacementActivationAccess = <T>(caseId: string) =>
  request<T>(v1(`sim-replacements/${enc(caseId)}/activation-access/`), { method: "POST", body: {} });

export const reportReplacementInstalled = (caseId: string) =>
  request<ReplacementCase>(v1(`sim-replacements/${enc(caseId)}/installed/`), { method: "POST", body: {} });

export const reportReplacementUnauthorised = (caseId: string, note?: string) =>
  request<ReplacementCase>(v1(`sim-replacements/${enc(caseId)}/report-unauthorised/`), {
    method: "POST",
    body: note ? { note } : {},
  });

// ── Helpers ──

/** One random key per form session (8–128 chars of letters/digits/-_:.). */
export function newReplacementKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return `zm-rp-${crypto.randomUUID()}`;
  return `zm-rp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export const REASON_LABEL: Record<ReplacementReasonKey, { title: string; desc: string }> = {
  damaged: { title: "Damaged SIM card", desc: "The card is cracked, scratched or shows a SIM error." },
  deleted_esim: { title: "Deleted eSIM", desc: "The eSIM profile was removed from your phone." },
  lost: { title: "Lost SIM or phone", desc: "You can't find your SIM or phone." },
  stolen: { title: "Stolen SIM or phone", desc: "Your SIM or phone was taken without your permission." },
  other: { title: "Another reason", desc: "Something else is wrong with your SIM." },
};
