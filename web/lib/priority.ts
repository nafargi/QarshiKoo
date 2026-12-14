import type {
  Commitment,
  Customer,
  Dispute,
  FactorRow,
  Invoice,
  Payment,
  Priority,
  RecoveryCase,
  Task,
  Step,
  Installment,
  InstallmentStatus,
} from "./types";
import { TODAY, addDays, daysBetween, money } from "./format";

/** Configurable assumptions, not validated predictive parameters (PDF section 4). */
export const CONFIG = {
  version: "cfg-2026.10",
  weights: { A: 0.25, D: 0.3, H: 0.15, M: 0.15, R: 0.1, X: 0.05 },
  amountRefCents: 500_000,
  daysRef: 60,
  minResolved: 3,
  cooldownDays: 3,
  graceDays: 1,
  bands: { actNow: 45, reviewSoon: 30 },
};

export function paidCents(payments: Payment[], invoiceId: string): number {
  return payments.filter((p) => p.invoiceId === invoiceId).reduce((s, p) => s + p.amountCents, 0);
}

export function balanceCents(invoice: Invoice, payments: Payment[]): number {
  return Math.max(0, invoice.totalCents - paidCents(payments, invoice.id));
}

export function installmentStatus(i: Installment, today = TODAY): InstallmentStatus {
  if (!i.dueOn) return "undated";
  if (i.receivedCents >= i.amountCents) return "received";
  if (daysBetween(i.dueOn, today) > CONFIG.graceDays) return "missed";
  if (i.receivedCents > 0) return "partial";
  return "pending";
}

export function liveCommitment(cs: Commitment[], invoiceId: string): Commitment | undefined {
  return cs.find(
    (c) =>
      c.invoiceId === invoiceId &&
      (c.status === "approved" || c.status === "proposed" || c.status === "needs_clarification"),
  );
}

export function approvedCommitment(cs: Commitment[], invoiceId: string): Commitment | undefined {
  return cs.find((c) => c.invoiceId === invoiceId && c.status === "approved");
}

export function liveDispute(ds: Dispute[], invoiceId: string): Dispute | undefined {
  return ds.find((d) => d.invoiceId === invoiceId && d.status !== "resolved");
}

export interface PriorityInput {
  kase: RecoveryCase;
  invoice: Invoice;
  customer: Customer;
  payments: Payment[];
  commitments: Commitment[];
  disputes: Dispute[];
  tasks: Task[];
  steps: Step[];
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function computePriority(inp: PriorityInput): Priority {
  const { kase, invoice, customer, payments, commitments, disputes, tasks, steps } = inp;
  const balance = balanceCents(invoice, payments);
  const days = Math.max(0, daysBetween(invoice.dueOn, TODAY));
  const dispute = liveDispute(disputes, invoice.id);
  const disputed =
    dispute && dispute.amountCents !== null ? Math.min(dispute.amountCents, balance) : 0;
  const collectible = Math.max(0, balance - disputed);
  const formula =
    "score = 100 × Σ(weight × factor) ÷ Σ(weight of included factors); excluded factors are dropped, not zeroed";

  const base = {
    factors: [] as FactorRow[],
    formula,
    collectibleCents: collectible,
    disputedCents: disputed,
    daysOverdue: days,
    limitedData: false,
    score: null,
    band: null,
  };

  // Gates, in precedence order.
  if (balance === 0 || days === 0 || kase.state === "RESOLVED" || kase.state === "CLOSED") {
    const closed = kase.state === "RESOLVED" || kase.state === "CLOSED" || balance === 0;
    return {
      ...base,
      disposition: closed ? "EXCLUDED" : "MONITOR",
      gate: closed
        ? { id: "G1", text: "Zero balance or closed: no score" }
        : { id: "G1", text: `Not yet overdue (due ${invoice.dueOn}): monitor, no score` },
    };
  }
  if (kase.state === "PAUSED") {
    return {
      ...base,
      disposition: "EXCLUDED",
      gate: { id: "G5", text: "Paused by operator: excluded from the queue" },
    };
  }
  if ((dispute && dispute.amountCents === null) || kase.state === "NEEDS_HUMAN") {
    return {
      ...base,
      disposition: "INTERVENE",
      gate: {
        id: "G4",
        text:
          dispute && dispute.amountCents === null
            ? "Dispute with unknown amount: whole invoice held, collection score suppressed"
            : "Case needs a human: collection score suppressed",
      },
    };
  }
  const approved = approvedCommitment(commitments, invoice.id);
  if (approved) {
    const next = approved.installments
      .filter((i) => i.dueOn && i.receivedCents < i.amountCents)
      .sort((a, b) => a.dueOn!.localeCompare(b.dueOn!))[0];
    if (next && daysBetween(TODAY, next.dueOn!) >= 0 && installmentStatus(next) !== "missed") {
      return {
        ...base,
        disposition: "WAITING",
        gate: {
          id: "G2",
          text: `Approved commitment: next installment not yet due. Uncovered balance ${money(
            Math.max(
              0,
              balance -
                approved.installments.reduce((s, i) => s + (i.amountCents - i.receivedCents), 0),
            ),
          )}`,
          until: next.dueOn!,
        },
      };
    }
  }
  if (
    kase.lastOutboundOn &&
    !kase.replyAwaiting &&
    daysBetween(kase.lastOutboundOn, TODAY) < CONFIG.cooldownDays
  ) {
    return {
      ...base,
      disposition: "WAITING",
      gate: {
        id: "G3",
        text: "Message sent within the 3-day cooldown and no reply is waiting",
        until: addDays(kase.lastOutboundOn, CONFIG.cooldownDays),
      },
    };
  }

  // Factors.
  const w = CONFIG.weights;
  const factors: FactorRow[] = [];

  const aVal = clamp01(collectible / CONFIG.amountRefCents);
  factors.push({
    key: "A",
    name: "Collectible amount",
    input: `${money(collectible)}${disputed ? ` (excl. ${money(disputed)} disputed)` : ""} ÷ ${money(CONFIG.amountRefCents)}`,
    value: aVal,
    weight: w.A,
    points: 0,
    included: true,
    reason: "Always available",
  });

  const dVal = clamp01(days / CONFIG.daysRef);
  factors.push({
    key: "D",
    name: "Days overdue",
    input: `${days} days ÷ ${CONFIG.daysRef}`,
    value: dVal,
    weight: w.D,
    points: 0,
    included: true,
    reason: "Always available",
  });

  const { fulfilled, total } = customer.resolvedCommitments;
  const hIncluded = total >= CONFIG.minResolved;
  factors.push({
    key: "H",
    name: "History unreliability",
    input: hIncluded ? `1 − ${fulfilled}/${total} fulfilled` : `${total} resolved commitments`,
    value: hIncluded ? clamp01(1 - fulfilled / total) : null,
    weight: w.H,
    points: 0,
    included: hIncluded,
    reason: hIncluded ? "At least 3 resolved commitments" : "Excluded: fewer than 3 resolved (limited data)",
  });

  const mRaw = (kase.openMiss ? 0.6 : 0) + 0.2 * Math.min(2, kase.misses90);
  factors.push({
    key: "M",
    name: "Missed promises",
    input: `${kase.openMiss ? "open miss 0.6 + " : ""}${Math.min(2, kase.misses90)} miss(es) in 90 days × 0.2`,
    value: clamp01(mRaw),
    weight: w.M,
    points: 0,
    included: true,
    reason: "None recorded is a fact: 0",
  });

  let rVal: number;
  let rIn: string;
  if (kase.replyAwaiting) {
    rVal = 1;
    rIn = "A customer reply awaits handling";
  } else if (!kase.lastOutboundOn) {
    rVal = 0.8;
    rIn = "Never contacted from the system";
  } else {
    const since = daysBetween(kase.lastOutboundOn, TODAY);
    rVal = clamp01(since / 14);
    rIn = `${since} days since last outbound ÷ 14`;
  }
  factors.push({
    key: "R",
    name: "Contact and response",
    input: rIn,
    value: rVal,
    weight: w.R,
    points: 0,
    included: true,
    reason: "Contacts outside the system are unknown",
  });

  const taskPastDue = tasks.some(
    (t) => t.caseId === kase.id && t.status === "open" && daysBetween(t.dueOn, TODAY) > 0,
  );
  const approvalWaiting = steps.some(
    (s) =>
      s.caseId === kase.id &&
      s.status === "proposed" &&
      s.proposedAt &&
      daysBetween(s.proposedAt, TODAY) >= 1,
  );
  factors.push({
    key: "X",
    name: "Open internal work",
    input: taskPastDue
      ? "A task is past due"
      : approvalWaiting
        ? "An approval has waited over 24 h"
        : "Nothing past due",
    value: taskPastDue || approvalWaiting ? 1 : 0,
    weight: w.X,
    points: 0,
    included: true,
    reason: "Always available",
  });

  const sumW = factors.filter((f) => f.included).reduce((s, f) => s + f.weight, 0);
  for (const f of factors) {
    f.points = f.included && f.value !== null ? (100 * f.weight * f.value) / sumW : 0;
  }
  const score = Math.round(factors.reduce((s, f) => s + f.points, 0) * 100) / 100;
  const band =
    score >= CONFIG.bands.actNow ? "ACT_NOW" : score >= CONFIG.bands.reviewSoon ? "REVIEW_SOON" : "ROUTINE";

  return {
    disposition: band,
    score,
    band,
    factors,
    gate: null,
    formula,
    collectibleCents: collectible,
    disputedCents: disputed,
    daysOverdue: days,
    limitedData: !hIncluded,
  };
}

/** Queue order: band first by score, ties by larger collectible, earlier due date, invoice number. */
export function compareQueue(
  a: { p: Priority; inv: Invoice },
  b: { p: Priority; inv: Invoice },
): number {
  const sa = a.p.score ?? -1;
  const sb = b.p.score ?? -1;
  if (sb !== sa) return sb - sa;
  if (b.p.collectibleCents !== a.p.collectibleCents) return b.p.collectibleCents - a.p.collectibleCents;
  if (a.inv.dueOn !== b.inv.dueOn) return a.inv.dueOn.localeCompare(b.inv.dueOn);
  return a.inv.number.localeCompare(b.inv.number);
}
