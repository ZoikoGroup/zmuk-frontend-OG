# Chatbot cookie-consent CMP

A deny-by-default Consent Management Platform **scoped to the Zovie chatbot
widget**, implementing the Group *Global Cookie Consent & Tracking Technologies
Standard* (19 Dec 2026) for the chat surface only.

> Scope note: this implementation governs the chatbot (`ChatbotWidget` +
> `public/zovie-chat.html`). A site-wide rollout (footer link on every page,
> gating of all site trackers) is a separate, larger task.

## Files

| File | Role |
|------|------|
| `consentTypes.ts` | Types: categories, state machine, stored decision, receipt |
| `consentConfig.ts` | Versioned config: categories, vendors, GPC-suppressed set, 6‑month expiry, controller |
| `consentStore.ts` | Pure logic: GPC detection, persistence, state machine, receipt builder |
| `consentState.ts` | SSR-safe external store (`useSyncExternalStore`) |
| `ConsentProvider.tsx` | React context + actions (accept/reject/save/withdraw), posts receipt |
| `ChatConsentBanner.tsx` | First layer — master copy + equal Accept/Reject + Manage |
| `ChatConsentPreferences.tsx` | Second layer — 5 categories, toggles OFF by default |
| `ChatConsentLayer.tsx` | Composes both layers + persistent "Cookie settings" control |
| `../../api/consent/route.ts` | Server receipt sink: validates, pseudonymises IP, HMAC-signs, logs |
| `../../../lib/consentReceipt.ts` | HMAC sign/verify for receipts |

## How the standard maps to the code

- **§2 Approved UX** — First-layer master copy, buttons *Reject All Optional /
  Accept All Optional / Manage Preferences*, Cookie/Privacy Policy links. Second
  layer: Strictly Necessary (always on) + Functional, Analytics, Personalisation,
  Advertising. Optional toggles **default OFF, never pre-ticked**; Accept and
  Reject have equal prominence; dismissing leaves optional **off**; the
  persistent *Cookie settings* item in the chat's "…" menu reopens preferences.
- **§3 State machine** — `UNKNOWN / REJECTED / PARTIAL / ACCEPTED / EXPIRED /
  INVALID` in `computeStatus`; deny-by-default in `allowedCategories`. The
  decision is pushed into the iframe (`zoiko:consent`) so the chat enforces the
  same decision. Withdrawal clears controllable optional storage and records a
  withdrawal receipt. Receipts are pseudonymous and HMAC-signed.
- **§4 Regional / lifecycle** — GPC (`navigator.globalPrivacyControl` + `Sec-GPC`
  header) suppresses advertising + personalisation and cannot be overridden by
  Accept All. 6-month max renewal; a refusal is remembered for the same period.
  A material policy/config version bump invalidates stored consent.

## Gating a new optional technology in the chat

The chatbot ships with **no** optional trackers. Anything added later must be
gated. In `public/zovie-chat.html`:

```js
if (window.zoikoConsentAllows('analytics')) {
  // load/measure here
}
window.addEventListener('zoiko:consentchange', (e) => {
  // stop collection immediately if the category is withdrawn
});
```

In React code, read `useChatConsent().allowed.<category>`.

## Configuration

Server env (see `.env.example`): `CONSENT_RECEIPT_SECRET` (HMAC key — set in prod),
`CONSENT_RECEIPT_LOG` (optional NDJSON path). Receipts are always logged to the
server console. Swap the file sink for a restricted append-only datastore with an
approved retention schedule before production.
