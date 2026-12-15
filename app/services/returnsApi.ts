/**
 * Returns, refunds and repairs: API client (FRONTEND_GUIDE_Returns-refunds-repairs, ZMUK-RET-DEC-001 v1.0 + v1.1).
 *
 * Guest calls  (/api/v1/returns/guest/): HttpOnly session cookie set by the API.
 *   - `credentials: "include"` ONLY on these calls.
 *   - `X-Requested-With: XMLHttpRequest` on every guest call (required on POST/DELETE, else 403 FORBIDDEN).
 *   - We never read, store or send the cookie ourselves.
 * Account calls (/api/v1/returns/account/): `Authorization: Token <key>` (never Bearer),
 *   no credentials and no X-Requested-With.
 * The RET-… reference is made by the server, never in the browser. Errors are { code, message }.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
const BASE = `${API_BASE}/api/v1/returns`;

export type ReturnReason =
  | "change_of_mind"
  | "faulty"
  | "not_as_described"
  | "damaged_in_transit"
  | "wrong_item"
  | "other";

export type ReturnRemedy = "undecided" | "refund" | "repair" | "replacement";

export type ReturnStatus =
  | "requested"
  | "review"
  | "return_in_transit"
  | "received"
  | "assessed"
  | "refund"
  | "repair"
  | "replacement"
  | "closed"
  | "closed_not_upheld";

export interface OrderItem {
  id: number;
  name: string;
  quantity: number;
  returnable_quantity: number;
}

export interface ReturnOrder {
  order_ref: string;
  ordered_on: string;
  email: string;
  items: OrderItem[];
  items_pending: boolean;
}

export interface TimelineEntry {
  at: string;
  kind: "created" | "status" | "logistics" | "financial" | "review_requested" | string;
  to?: string;
}

export interface ReturnCase {
  reference: string;
  order_ref: string;
  status: ReturnStatus | string;
  status_label: string;
  reason: ReturnReason | string;
  requested_remedy: ReturnRemedy | string;
  refund_status: string;
  refund_label: string;
  return_parcel: string;
  decision: "upheld" | "partially_upheld" | "not_upheld" | null;
  decision_explanation: string;
  can_withdraw: boolean;
  can_request_review: boolean;
  notice_received_at: string;
  created_at: string;
  items: { name: string; quantity: number }[];
  timeline: TimelineEntry[];
}

export interface NewReturnBody {
  items: { order_item_id: number; quantity: number }[];
  reason: ReturnReason;
  requested_remedy?: ReturnRemedy;
  description?: string;
}

export class ReturnsError extends Error {
  status: number;
  code: string;
  extra?: Record<string, unknown>;
  constructor(status: number, code: string, message: string, extra?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

async function run<T>(url: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ReturnsError(0, "NETWORK", "We couldn’t reach our servers. Please check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 429) {
      throw new ReturnsError(429, "RATE_LIMITED", "Please wait a few minutes and try again.");
    }
    const { code, message, ...extra } = (data || {}) as Record<string, unknown>;
    throw new ReturnsError(
      res.status,
      typeof code === "string" ? code : "ERROR",
      typeof message === "string" ? message : "Something went wrong. Please try again.",
      extra
    );
  }
  return data as T;
}

// ── Guest (cookie session) ───────────────────────────────────────────────────

function guest<T>(path: string, init: RequestInit = {}) {
  return run<T>(`${BASE}/guest/${path}`, {
    ...init,
    credentials: "include", // REQUIRED on every /returns/guest/ call
    headers: {
      "Content-Type": "application/json",
      "X-Requested-With": "XMLHttpRequest", // REQUIRED on POST/DELETE
      ...((init.headers as Record<string, string>) || {}),
    },
  });
}

export const requestLink = (order_ref: string, email: string) =>
  guest<{ message: string }>("link/", { method: "POST", body: JSON.stringify({ order_ref, email }) });

export const openSession = (token: string) =>
  guest<{ order: ReturnOrder; session_expires_at: string; idle_minutes: number }>("session/", {
    method: "POST",
    body: JSON.stringify({ token }),
  });

export const endSession = () => guest<void>("session/", { method: "DELETE" });

// ── Account (Authorization: Token) ───────────────────────────────────────────

function account<T>(path: string, init: RequestInit = {}) {
  const token = typeof window !== "undefined" ? localStorage.getItem("zoiko_token") : null;
  return run<T>(`${BASE}/account/${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Token ${token}` } : {}),
      ...((init.headers as Record<string, string>) || {}),
    },
  });
}

export const listAccountOrders = () => account<{ results: ReturnOrder[] }>("orders/");

// ── Same operations for both routes ──────────────────────────────────────────

export interface ReturnsRoute {
  mode: "guest" | "account";
  getOrder(orderRef: string): Promise<ReturnOrder>;
  listReturns(): Promise<{ results: ReturnCase[] }>;
  createReturn(orderRef: string, body: NewReturnBody, idempotencyKey: string): Promise<ReturnCase>;
  getReturn(ref: string): Promise<ReturnCase>;
  withdraw(ref: string, reason?: string): Promise<ReturnCase>;
  review(ref: string, reason: string): Promise<ReturnCase>;
}

export const guestRoute: ReturnsRoute = {
  mode: "guest",
  getOrder: () => guest<ReturnOrder>("order/"),
  listReturns: () => guest<{ results: ReturnCase[] }>("returns/"),
  createReturn: (_orderRef, body, key) =>
    guest<ReturnCase>("returns/", { method: "POST", headers: { "Idempotency-Key": key }, body: JSON.stringify(body) }),
  getReturn: (ref) => guest<ReturnCase>(`returns/${encodeURIComponent(ref)}/`),
  withdraw: (ref, reason) =>
    guest<ReturnCase>(`returns/${encodeURIComponent(ref)}/withdraw/`, {
      method: "POST",
      body: JSON.stringify(reason ? { reason } : {}),
    }),
  review: (ref, reason) =>
    guest<ReturnCase>(`returns/${encodeURIComponent(ref)}/review/`, { method: "POST", body: JSON.stringify({ reason }) }),
};

export const accountRoute: ReturnsRoute = {
  mode: "account",
  getOrder: (orderRef) => account<ReturnOrder>(`orders/${encodeURIComponent(orderRef)}/`),
  listReturns: () => account<{ results: ReturnCase[] }>("returns/"),
  createReturn: (orderRef, body, key) =>
    account<ReturnCase>(`orders/${encodeURIComponent(orderRef)}/returns/`, {
      method: "POST",
      headers: { "Idempotency-Key": key },
      body: JSON.stringify(body),
    }),
  getReturn: (ref) => account<ReturnCase>(`returns/${encodeURIComponent(ref)}/`),
  withdraw: (ref, reason) =>
    account<ReturnCase>(`returns/${encodeURIComponent(ref)}/withdraw/`, {
      method: "POST",
      body: JSON.stringify(reason ? { reason } : {}),
    }),
  review: (ref, reason) =>
    account<ReturnCase>(`returns/${encodeURIComponent(ref)}/review/`, { method: "POST", body: JSON.stringify({ reason }) }),
};
