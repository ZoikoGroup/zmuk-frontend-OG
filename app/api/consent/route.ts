import { NextRequest, NextResponse } from "next/server";
import { appendFile } from "node:fs/promises";
import { signReceipt } from "../../../lib/consentReceipt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Consent receipt sink for the chatbot CMP.
 *
 * Implements the "minimal pseudonymous consent receipt" requirement of the
 * Group Global Cookie Consent & Tracking Standard (§3):
 *   - record property/controller, purposes, vendors, state, timestamp,
 *     policy/config/interface version, locale and expiry/withdrawal;
 *   - integrity-protect records (HMAC-SHA256);
 *   - avoid full IPs or unnecessary identifiers (IP is truncated here);
 *   - restrict access and set an approved retention schedule (operational).
 *
 * Storage: always written to the server log. If CONSENT_RECEIPT_LOG is set, the
 * signed record is also appended as NDJSON to that file. Swap this for a
 * restricted, append-only datastore in production.
 */

const ALLOWED_STATES = new Set(["UNKNOWN", "REJECTED", "PARTIAL", "ACCEPTED", "EXPIRED", "INVALID"]);
const CATEGORY_KEYS = ["necessary", "functional", "analytics", "personalisation", "advertising"];

interface IncomingReceipt {
  receiptId?: unknown;
  property?: unknown;
  controller?: unknown;
  source?: unknown;
  state?: unknown;
  purposes?: Record<string, unknown>;
  vendors?: unknown;
  gpc?: unknown;
  locale?: unknown;
  policyVersion?: unknown;
  configVersion?: unknown;
  interfaceVersion?: unknown;
  timestamp?: unknown;
  expiresAt?: unknown;
  withdrawal?: unknown;
}

function str(v: unknown, max = 128): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

function bool(v: unknown): boolean {
  return v === true;
}

/** Pseudonymise the caller IP: keep only the network prefix, never the full address. */
function truncateIp(raw: string | null): string {
  if (!raw) return "";
  const ip = raw.split(",")[0]!.trim();
  if (!ip) return "";
  if (ip.includes(":")) {
    // IPv6 -> keep first 3 hextets (/48), drop the host portion.
    return ip.split(":").slice(0, 3).join(":") + "::/48";
  }
  const parts = ip.split(".");
  if (parts.length === 4) return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
  return "";
}

export async function POST(req: NextRequest) {
  let body: IncomingReceipt;
  try {
    body = (await req.json()) as IncomingReceipt;
  } catch {
    return NextResponse.json({ status: "error", detail: "Invalid JSON" }, { status: 400 });
  }

  const state = str(body.state, 16);
  if (!ALLOWED_STATES.has(state)) {
    return NextResponse.json({ status: "error", detail: "Invalid state" }, { status: 400 });
  }

  // Normalise purposes to a known-shape boolean map — ignore unexpected keys.
  const purposes: Record<string, boolean> = {};
  for (const key of CATEGORY_KEYS) {
    purposes[key] = bool(body.purposes?.[key]);
  }

  const vendors = Array.isArray(body.vendors)
    ? body.vendors.filter((v): v is string => typeof v === "string").slice(0, 50).map((v) => v.slice(0, 128))
    : [];

  // Canonical, pseudonymous record. No names, emails or full IPs.
  const record = {
    receiptId: str(body.receiptId, 64) || "unknown",
    property: str(body.property, 128),
    controller: str(body.controller, 128),
    source: str(body.source, 32) || "chatbot",
    state,
    purposes,
    vendors,
    gpc: bool(body.gpc),
    locale: str(body.locale, 16),
    policyVersion: str(body.policyVersion, 64),
    configVersion: str(body.configVersion, 64),
    interfaceVersion: str(body.interfaceVersion, 64),
    consentTimestamp: str(body.timestamp, 40),
    expiresAt: str(body.expiresAt, 40) || null,
    withdrawal: bool(body.withdrawal),
    // Server-observed fields:
    recordedAt: new Date().toISOString(),
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip")),
    // A Sec-GPC request header is also a legally recognised signal (Standard §4).
    secGpc: req.headers.get("sec-gpc") === "1",
  };

  // Integrity protection: sign the canonical payload (Standard §3).
  const payload = JSON.stringify(record);
  const signature = signReceipt(payload);
  const signed = { ...record, signature };

  console.log("[consent] receipt", JSON.stringify(signed));

  const logPath = process.env.CONSENT_RECEIPT_LOG;
  if (logPath) {
    try {
      await appendFile(logPath, JSON.stringify(signed) + "\n", { encoding: "utf8" });
    } catch (err) {
      console.error("[consent] Failed to append receipt log:", err);
    }
  }

  return NextResponse.json({ status: "recorded", receiptId: record.receiptId });
}
