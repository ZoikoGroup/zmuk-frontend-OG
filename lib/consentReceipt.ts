// Integrity protection for chatbot consent receipts (server-only).
// Single source of truth for the HMAC scheme referenced by the Standard (§3).

import { createHmac, timingSafeEqual } from "node:crypto";

export function signReceipt(payload: string): string {
  const secret = process.env.CONSENT_RECEIPT_SECRET || "dev-consent-secret-change-me";
  return createHmac("sha256", secret).update(payload).digest("hex");
}

/** Verify a stored, signed receipt record. Used by audit tooling. */
export function verifyReceiptSignature(record: Record<string, unknown>): boolean {
  if (typeof record.signature !== "string") return false;
  const { signature, ...rest } = record;
  const expected = signReceipt(JSON.stringify(rest));
  try {
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(signature, "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
