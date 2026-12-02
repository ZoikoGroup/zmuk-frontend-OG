/**
 * Change or upgrade plan — real backend client.
 * Implements "FRONTEND_GUIDE_Change-or-Upgrade-Plan" (backend app `apps/plan_change`).
 *
 * Rules baked in here:
 *  - The backend decides everything. We only show what it sends.
 *  - `null` means unknown, never 0 — keep money as strings/null, never calculate it.
 *  - Errors always carry `code` + `message`; show `message`, branch on `code`.
 *  - Everything needs `Authorization: Token <key>`.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

// ── Types ──

export type PlanTerm = "30D" | "12M" | "24M";

export interface Reason {
  code: string;
  message: string;
}

export interface EligiblePlan {
  id: number;
  name: string;
  data_allowance: string | null;
  calls: string | null;
  texts: string | null;
  roaming: string | null;
  plan_version: string | null;
  plan_sku: string | null;
  price: string | null;
  term: PlanTerm;
  price_difference: string | null;
  eligible: boolean;
  reason: Reason | null;
}

export interface EligibleResponse {
  line_id: string;
  dry_run: boolean;
  current_price: string | null;
  can_change_plan: boolean;
  change_block_reason: Reason | null;
  commercial_data: { available: boolean; message: string | null };
  terms_available: PlanTerm[];
  plans: EligiblePlan[];
  hidden_reason: string | null;
  policy_text: string | null;
}

export interface QuoteDocument {
  type: "contract_summary" | "contract_information" | string;
  version?: string | null;
  download_url?: string | null;
  dry_run?: boolean;
}

export interface PlanChangeQuote {
  quote_id: string;
  quote_token: string;
  valid_until: string;
  server_time: string;
  dry_run: boolean;
  policy_version: string | null;
  line: { id: string; msisdn_masked: string };
  from: {
    plan_id: number;
    plan: string;
    price: string | null;
    term: PlanTerm | null;
    contract_end: string | null;
  };
  to: {
    plan_id: number;
    plan: string;
    price: string | null;
    term: PlanTerm;
    contract_start: string | null;
    contract_end: string | null;
    data_allowance: string | null;
    calls: string | null;
    texts: string | null;
    roaming: string | null;
    plan_version: string | null;
    plan_sku: string | null;
  };
  start_date: string | null;
  price_difference: string | null;
  new_contract: boolean;
  new_contract_message: string | null;
  charges: {
    early_exit_charge: string | null;
    early_exit_message: string | null;
    part_month_charge: string | null;
    due_today: string | null;
    next_bill_message: string | null;
  };
  currency: string;
  vat_basis: string;
  documents: QuoteDocument[];
  consent_version: string | null;
  consent_statement: string | null;
  cancel_until: string | null;
  self_service_allowed: boolean;
  blocked_reason: Reason | null;
}

export type ChangeStatusKey =
  | "requested"
  | "scheduled"
  | "processing"
  | "effective"
  | "under_review"
  | "cancelled"
  | "failed";

export interface StatusStep {
  key: string;
  label: string;
  state: "done" | "current" | "pending" | "stopped";
}

export interface ChangeDownload {
  type?: string;
  label?: string;
  version?: string | null;
  download_url?: string | null;
}

export interface PlanChangeStatus {
  reference: string;
  status: ChangeStatusKey;
  internal_status?: string;
  message: string;
  dry_run: boolean;
  line: { id: string; msisdn_masked: string };
  from_plan: string;
  to_plan: string;
  to_term: PlanTerm | null;
  start_date: string | null;
  new_contract: boolean;
  steps: StatusStep[];
  confirmations: { network_partner: string; billing: string };
  can_cancel: boolean;
  cancel_until: string | null;
  bill: {
    this_bill: string | null;
    from_date: string | null;
    new_price: string | null;
    change_per_month: string | null;
  } | null;
  downloads: ChangeDownload[];
  created_at: string;
}

export class PlanChangeError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message);
    this.name = "PlanChangeError";
  }
}

// ── Core request helper ──

function authHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("zoiko_token") : null;
  return token ? { Authorization: `Token ${token}` } : {};
}

async function request<T>(
  path: string,
  opts: { method?: "GET" | "POST" | "PATCH"; body?: unknown; headers?: Record<string, string> } = {}
): Promise<T> {
  const { method = "GET", body, headers = {} } = opts;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/v1/${path}`, {
      method,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...authHeader(),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new PlanChangeError(0, "NETWORK", "We couldn't reach the service. Please try again.");
  }

  if (res.status === 401) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("zoiko_token");
      localStorage.removeItem("zoiko_user");
      window.location.href = "/login";
    }
    throw new PlanChangeError(401, "UNAUTHENTICATED", "Please log in again.");
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new PlanChangeError(
      res.status,
      data?.code || (res.status === 429 ? "RATE_LIMITED" : "ERROR"),
      data?.message ||
        data?.detail ||
        (res.status === 429
          ? "Too many attempts. Please try again later."
          : "Something went wrong. Please try again or contact support.")
    );
  }
  return data as T;
}

// ── Endpoints (guide §3) ──

export const setNickname = (lineId: string, nickname: string) =>
  request<{ id: string; nickname: string }>(`lines/${encodeURIComponent(lineId)}/nickname/`, {
    method: "PATCH",
    body: { nickname },
  });

export const getEligiblePlans = (lineId: string, term?: PlanTerm) =>
  request<EligibleResponse>(
    `lines/${encodeURIComponent(lineId)}/change-plan/eligible/${term ? `?term=${term}` : ""}`
  );

export const postPlanQuote = (lineId: string, plan_id: number, term: PlanTerm) =>
  request<PlanChangeQuote>(`lines/${encodeURIComponent(lineId)}/change-plan/quote/`, {
    method: "POST",
    body: { plan_id, term },
  });

export interface ConfirmBody {
  quote_id: string;
  quote_token: string;
  consent_version: string | null;
  documents_opened: string[];
}

export const confirmPlanChange = (lineId: string, body: ConfirmBody, idempotencyKey: string) =>
  request<PlanChangeStatus>(`lines/${encodeURIComponent(lineId)}/change-plan/`, {
    method: "POST",
    body,
    headers: { "Idempotency-Key": idempotencyKey },
  });

export const listPlanChanges = () =>
  request<PlanChangeStatus[] | { results: PlanChangeStatus[] }>("change-plan/").then((r) =>
    Array.isArray(r) ? r : Array.isArray(r?.results) ? r.results : []
  );

export const getPlanChange = (reference: string) =>
  request<PlanChangeStatus>(`change-plan/${encodeURIComponent(reference)}/`);

export const cancelPlanChange = (reference: string) =>
  request<PlanChangeStatus>(`change-plan/${encodeURIComponent(reference)}/cancel/`, {
    method: "POST",
    body: {},
  });

/**
 * Open a contract document. The download_url needs the login token, so fetch it
 * with the header and open the result (the backend records the open).
 * Returns true when the document was fetched and opened.
 */
export async function openDocument(downloadUrl: string): Promise<boolean> {
  const url = /^https?:\/\//i.test(downloadUrl)
    ? downloadUrl
    : `${API_BASE}${downloadUrl.startsWith("/") ? "" : "/"}${downloadUrl}`;
  // Open the tab first (inside the click) so pop-up blockers allow it.
  const win = typeof window !== "undefined" ? window.open("", "_blank") : null;
  try {
    const res = await fetch(url, { headers: { ...authHeader() }, cache: "no-store" });
    if (!res.ok) {
      win?.close();
      return false;
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    if (win) win.location.href = objectUrl;
    else window.open(objectUrl, "_blank");
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    return true;
  } catch {
    win?.close();
    return false;
  }
}

// ── Helpers ──

/** One random key per confirm screen (reused on retry / double-click). */
export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return `zm-pc-${crypto.randomUUID()}`;
  return `zm-pc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/** Show a backend decimal string as pounds. null/invalid => "—" (never £0.00). */
export function gbp(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return `£${n.toFixed(2)}`;
}

/** Signed difference, e.g. "+£11.33" / "-£1.16". null => "—". */
export function gbpSigned(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  if (n === 0) return "£0.00";
  return `${n > 0 ? "+" : "-"}£${Math.abs(n).toFixed(2)}`;
}

export const TERM_LABEL: Record<PlanTerm, string> = {
  "30D": "30-day rolling",
  "12M": "12 months",
  "24M": "24 months",
};

/** Error codes after which the customer should simply ask for a new quote. */
export const REQUOTE_CODES = new Set([
  "QUOTE_INVALID",
  "QUOTE_EXPIRED",
  "QUOTE_CHANGED",
  "CONSENT_VERSION_MISMATCH",
]);

export const TERMINAL_STATUSES = new Set<ChangeStatusKey>(["effective", "cancelled", "failed"]);
