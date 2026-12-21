/**
 * Change SIM type (CT-005) — real backend client.
 * Implements "FRONTEND_GUIDE_Change-SIM-type" (backend app `apps/sim_change`).
 *
 * Rules baked in here:
 *  - Never log request/response bodies (the activation-access response is an installable credential).
 *  - Errors always carry `code` + `message`; show `message`, branch on `code`.
 *  - Everything except the email-link report needs `Authorization: Token <key>`.
 *
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

// ── Types ──

export type SimKind = "esim" | "psim";

export interface BlockedReason {
  code: string;
  message: string;
}

export interface SimTypeOptions {
  line_id: string;
  msisdn_masked: string;
  plan: { id: number; name: string } | null;
  current_type: SimKind;
  line_status: string;
  mode: string;
  available: boolean;
  target: { type: SimKind; label: string; message: string } | null;
  blocked_reasons: BlockedReason[];
  open_case_id: string | null;
  replacement_stock_available: boolean;
  supplier_read_at?: string | null;
  correlation_id?: string;
}

export interface DeviceAnswers {
  device_esim_compatible?: boolean;
  device_unlocked?: boolean;
  wifi_available?: boolean;
  device_takes_physical_sim?: boolean;
}

export interface Charge {
  status: string;
  amount: number | null;
  currency: string;
  message: string;
}

export interface SimChangeQuote {
  quote_version: string;
  line_id: string;
  target_type: SimKind;
  direction: string;
  charge: Charge;
  delivery: unknown;
  requirements: string[];
  expires_at: string;
  quote_hash: string;
  consent_wording_version: string;
}

export interface DeliveryAddress {
  line1: string;
  line2: string;
  town: string;
  county: string;
  postcode: string;
  country: "GB";
}

export type AllowedAction =
  | "confirm"
  | "cancel"
  | "confirm_receipt"
  | "esim_setup"
  | "report_installed"
  | "report_unauthorised";

export interface SimChangeCase {
  case_id: string;
  line_id: string;
  msisdn_masked: string;
  direction: string;
  from_type: SimKind;
  to_type: SimKind;
  status: string;
  status_label: string;
  status_source?: string;
  action_owner: "customer" | "support" | "network_ops" | "security" | "supplier" | null;
  message: string;
  copy_source?: string;
  allowed_actions: AllowedAction[];
  physical_fulfilment: string | null;
  esim_fulfilment: string | null;
  delivery: { carrier?: string; tracking_reference?: string } | null;
  new_sim_last4: string | null;
  charge: Charge;
  quote: { quote_hash: string; expires_at: string; requirements: string[] } | null;
  supplier_confirmed_at: string | null;
  service_ready_at: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

export interface ActivationAccess {
  activation_code: string;
  smdp_address: string;
  matching_id: string;
  qr_image: string;
  instructions: string[];
  one_time: boolean;
}

export class SimChangeError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public errors?: Record<string, string>,
    public correlationId?: string
  ) {
    super(message);
    this.name = "SimChangeError";
  }
}

// ── Core request helper ──

interface ReqOpts {
  method?: "GET" | "POST";
  body?: unknown;
  headers?: Record<string, string>;
  auth?: boolean; // default true
}

async function request<T>(path: string, opts: ReqOpts = {}): Promise<T> {
  const { method = "GET", body, headers = {}, auth = true } = opts;

  const token = typeof window !== "undefined" ? localStorage.getItem("zoiko_token") : null;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/v1/${path}`, {
      method,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(auth && token ? { Authorization: `Token ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new SimChangeError(0, "NETWORK", "We couldn't reach the service. Please try again.");
  }

  if (res.status === 401 && auth) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("zoiko_token");
      localStorage.removeItem("zoiko_user");
      window.location.href = "/login";
    }
    throw new SimChangeError(401, "UNAUTHENTICATED", "Please log in again.");
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new SimChangeError(
      res.status,
      data?.code || (res.status === 429 ? "RATE_LIMITED" : "ERROR"),
      data?.message ||
        data?.detail ||
        (res.status === 429
          ? "Too many attempts. Please try again later."
          : "Something went wrong. Please try again or contact support."),
      data?.errors,
      data?.correlation_id
    );
  }
  return data as T;
}

// ── Endpoints (guide §3) ──

export const getSimTypeOptions = (lineId: string) =>
  request<SimTypeOptions>(`lines/${encodeURIComponent(lineId)}/sim-type-options/`);

export const postQuote = (
  lineId: string,
  target_type: SimKind,
  device: DeviceAnswers
) =>
  request<SimChangeQuote>(`lines/${encodeURIComponent(lineId)}/sim-type-changes/quote/`, {
    method: "POST",
    body: { target_type, device },
  });

export interface CreateBody {
  target_type: SimKind;
  device: DeviceAnswers;
  quote: { quote_hash: string; expires_at: string };
  consent: { accepted: true; wording_version: string };
  delivery_address?: DeliveryAddress;
}

export const createRequest = (lineId: string, body: CreateBody, idempotencyKey: string) =>
  request<SimChangeCase>(`lines/${encodeURIComponent(lineId)}/sim-type-changes/`, {
    method: "POST",
    body,
    headers: { "Idempotency-Key": idempotencyKey },
  });

export const listRequests = () =>
  request<SimChangeCase[] | { results: SimChangeCase[] }>("sim-type-changes/").then((r) =>
    Array.isArray(r) ? r : Array.isArray(r?.results) ? r.results : []
  );

export const getRequest = (caseId: string) =>
  request<SimChangeCase>(`sim-type-changes/${encodeURIComponent(caseId)}/`);

export const confirmRequest = (caseId: string, quote_hash: string) =>
  request<SimChangeCase>(`sim-type-changes/${encodeURIComponent(caseId)}/confirm/`, {
    method: "POST",
    body: { quote: { quote_hash } },
  });

export const cancelRequest = (caseId: string, expected_version: number) =>
  request<SimChangeCase>(`sim-type-changes/${encodeURIComponent(caseId)}/cancel/`, {
    method: "POST",
    body: { expected_version },
  });

/**
 * Physical SIM arrived. Since 8 Dec 2026 (CTO decision CT-004 V1.2 §5) the customer no longer types the ICCID:
 * the number printed on a SIM isn't secret, so it proved nothing. Never ask for or store it.
 * Old version, kept for reference:
 *   export const confirmReceipt = (caseId: string, iccid: string) => ... body: { iccid }
 */
export const confirmReceipt = (caseId: string) =>
  request<SimChangeCase>(`sim-type-changes/${encodeURIComponent(caseId)}/confirm-receipt/`, {
    method: "POST",
    body: { confirm: true },
  });

export const getActivationAccess = (caseId: string) =>
  request<ActivationAccess>(`sim-type-changes/${encodeURIComponent(caseId)}/activation-access/`, {
    method: "POST",
    body: {},
  });

export const reportInstalled = (caseId: string) =>
  request<SimChangeCase>(`sim-type-changes/${encodeURIComponent(caseId)}/installed/`, {
    method: "POST",
    body: {},
  });

export const reportUnauthorised = (caseId: string, note?: string) =>
  request<SimChangeCase>(`sim-type-changes/${encodeURIComponent(caseId)}/report-unauthorised/`, {
    method: "POST",
    body: note ? { note } : {},
  });

/** Email-link report. No login, no Authorization header. */
export const reportUnauthorisedLink = (token: string, note?: string) =>
  request<{ status: string; message: string }>("sim-type-changes/report-unauthorised-link/", {
    method: "POST",
    body: note ? { token, note } : { token },
    auth: false,
  });

// ── Helpers ──

/** One random key per form session (8–128 chars of letters/digits/-_:.). */
export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return `zm-sc-${crypto.randomUUID()}`;
  return `zm-sc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/** Customer-facing tracker steps (guide §5.2). */
export const TRACKER_STEPS = [
  "Request received",
  "Confirm your request",
  "Preparing your new SIM",
  "Switching your SIM",
  "Ready on your new SIM",
] as const;

const STEP_BY_STATUS: Record<string, number> = {
  REQUESTED: 0,
  ELIGIBILITY_PENDING: 0,
  VERIFY_REQUIRED: 0,
  VERIFIED: 0,
  QUOTED: 0,
  AWAITING_CONFIRMATION: 1,
  CASE_ACCEPTED: 2,
  STOCK_RESERVED: 2,
  PROVIDER_PENDING: 3,
  SWAP_IN_PROGRESS: 3,
  SUPPLIER_BINDING_CONFIRMED: 4,
  SERVICE_READY: 4,
  CLOSED: 4,
};

export const OFF_TRACK_STATUSES = new Set([
  "HOLD_FRAUD",
  "HOLD_CUSTOMER",
  "SUPPORT_REQUIRED",
  "RECONCILIATION_REQUIRED",
  "FAILED",
  "CANCELLED",
]);

/** Returns the 0-based tracker step, or null for off-track statuses. */
export function trackerStep(status: string): number | null {
  if (OFF_TRACK_STATUSES.has(status)) return null;
  return STEP_BY_STATUS[status] ?? 0;
}

export const PHYSICAL_SUBSTEP: Record<string, string> = {
  AWAITING_DISPATCH: "Preparing to send",
  SHIPPED: "Sent",
  DELIVERED: "Courier says delivered",
  RECEIPT_CONFIRMED: "You've confirmed you have it",
  EXCEPTION: "Delivery problem — we'll contact you",
};

export const ESIM_SUBSTEP: Record<string, string> = {
  ACCESS_READY: "Ready to set up",
  ACCESS_ISSUED: "Setup details opened",
  INSTALLATION_REPORTED: "You said it's installed",
  INSTALLATION_VERIFIED: "Confirmed working",
  EXCEPTION: "Setup problem — we'll contact you",
};

/** Approved consent tick-box wording (guide §4.3 / §9). */
export const CONSENT_TEXT =
  "This is a request, not an instant SIM change. Any applicable charge will be shown before you confirm.";
