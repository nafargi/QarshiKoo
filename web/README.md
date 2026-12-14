# QarshiKoo: mock frontend

A clickable prototype of QarshiKoo, a stateful payment-recovery agent for B2B invoices.
Every name, amount and date is synthetic. The demo clock is fixed at 19 Oct 2026, 10:42.

This is a **mock**: there is no backend, database or AI call. State lives in the browser
(session storage) so the workflow can be exercised end to end. It exists so the screens and
flows can be reviewed before the backend is built.

## What is real in the mock

- The **priority engine** (`lib/priority.ts`): six weighted factors, gates G1 to G5, bands, tie-breaks, stored breakdown.
- **Draft lint** (`lib/logic.ts`): amounts must match case facts; banned terms are blocked.
- **Approvals** bound to a content hash and a snapshot of the facts; drift makes them stale.
- **Payments** are the only thing that changes a balance; idempotency keys return the first result.
- **Audit trail** with a verifiable hash chain.
- **Reply analysis** is a deterministic stand-in for the model, with the validation layer the design requires.

## What is simulated

Gemini extraction, Gmail send and read, Telegram, CSV parsing, and persistence.

## Run

```bash
cd web
npm install
npm run dev
```

Open http://localhost:3000. Use the role selector in the top bar to act as operator, owner or viewer,
and the screen-state selector to preview loading, empty and error states.
