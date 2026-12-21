/**
 * Activate your SIM: API client (FRONTEND_GUIDE_Activate-your-SIM, ZMUK-ACT-001 v1.0).
 *
 * Rules from the guide:
 *  - `credentials: "include"` on EVERY /api/v1/activation/ call (and nowhere else). The guest pass is an
 *    HttpOnly cookie set by the API; we never read, store or send it ourselves.
 *  - Signed-in customers also send `Authorization: Token <key>` (never Bearer).
 *  - Show the backend `message` as given and branch on `code`.
 *  - The ICCID is sent only in the sim-match POST body (never a URL, log or analytics).
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
const BASE = `${API_BASE}/api/v1/activation`;

export type ActivationState =
  | "PAYMENT_IN_PROGRESS"
  | "PAYMENT_NOT_CONFIRMED"
  | "NO_SIM_IN_ORDER"
  | "ORDER_CONFIRMED_CHECKING"
  | "NETWORK_PROCESSING"
  | "SIM_ACTIVE"
  | "ESIM_SETUP_IN_MYZOIKO"
  | "CANNOT_CONFIRM"
  | "SECURITY_REVIEW";

export type NextAction =
  | "WAIT"
  | "REQUEST_HELP"
  | "CONTACT_SUPPORT"
  | "SET_UP_ESIM_IN_MYZOIKO"
  | "NONE";

export interface NumberTransfer {
  type: "PAC" | "STAC";
  state: "IN_PROGRESS" | "COMPLETED" | "NEEDS_ATTENTION";
}

export interface ActivationSim {
  sim_type: "psim" | "esim" | string;
  state: ActivationState;
  message: string;
  source?: string;
  updated_at: string;
  /** Signed-in only. */
  iccid_masked?: string;
  number_masked?: string;
  number_transfer?: NumberTransfer | null;
}

export interface HelpCase {
  reference: string;
  status: string;
  message?: string;
}

export interface ActivationOrder {
  order_ref: string;
  placed_at: string;
  state: ActivationState;
  message: string;
  next_action: NextAction;
  updated_at: string;
  help_case: HelpCase | null;
  sims: ActivationSim[];
  /** Signed-in only. */
  can_claim?: boolean;
  /** Guest only. */
  create_account_to_manage?: boolean;
}

export interface StatusResponse {
  orders: ActivationOrder[];
  pass_expires_at?: string;
  help_case?: HelpCase | null;
}

export class ActivationError extends Error {
  status: number;
  code: string;
  errors?: Record<string, string[] | string>;
  retryAfter?: number;
  constructor(
    status: number,
    code: string,
    message: string,
    errors?: Record<string, string[] | string>,
    retryAfter?: number
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.retryAfter = retryAfter;
  }
}

/** Signed-in customers send the token as well; guests rely on the cookie only. */
export function hasSignedInToken(): boolean {
  return typeof window !== "undefined" && !!localStorage.getItem("zoiko_token");
}

async function call<T>(path: string, method: "GET" | "POST", body?: unknown): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("zoiko_token") : null;
  let res: Response;
  try {
    res = await fetch(`${BASE}/${path}`, {
      method,
      credentials: "include", // REQUIRED on every /api/v1/activation/ call
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Token ${token}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ActivationError(0, "NETWORK", "We couldn’t reach our servers. Please check your connection and try again.");
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const retry = Number(res.headers.get("Retry-After"));
    throw new ActivationError(
      res.status,
      (data && data.code) || "ERROR",
      (data && (data.message || data.detail)) || "Something went wrong. Please try again.",
      data?.errors,
      Number.isFinite(retry) && retry > 0 ? retry : undefined
    );
  }
  return data as T;
}

export const startGuest = (order_ref: string, email: string) =>
  call<{ message: string; expires_in: number }>("guest/start/", "POST", { order_ref, email });

export const verifyGuest = (order_ref: string, email: string, otp: string) =>
  call<{ verified: boolean; expires_in: number }>("guest/verify/", "POST", { order_ref, email, otp });

export const getStatus = (orderRef?: string) =>
  call<StatusResponse>(`status/${orderRef ? `?order_ref=${encodeURIComponent(orderRef)}` : ""}`, "GET");

/** ICCID goes only in this POST body. `order_ref` is for signed-in customers only. */
export const simMatch = (iccid: string, order_ref?: string) =>
  call<{ matched: boolean; sim_type?: string }>("sim-match/", "POST", {
    iccid,
    ...(order_ref ? { order_ref } : {}),
  });

export type AssistanceKind = "still_pending" | "sim_not_matched" | "something_else";

export const requestAssistance = (kind: AssistanceKind, order_ref?: string) =>
  call<HelpCase>("assistance/", "POST", { kind, ...(order_ref ? { order_ref } : {}) });

export const endGuest = () => call<unknown>("guest/end/", "POST", {});
