import type { AuditEvent, CaseState, Snapshot } from "./types";
import { fnv, money } from "./format";

export interface Check {
  label: string;
  pass: boolean;
  detail: string;
}

const BANNED: [RegExp, string][] = [
  [/\b(lawsuit|sue|suing|attorney|legal action|litigation|court)\b/i, "legal action"],
  [/\b(credit (bureau|report|reporting)|blacklist)\b/i, "credit reporting"],
  [/\b(collection agency|collections agency|debt collector|agency referral)\b/i, "agency referral"],
  [/\b(or else|final warning|last chance|consequences)\b/i, "threatening language"],
];

/** Draft lint: deterministic checks the AI output must pass before an operator sees it as ready. */
export function lintDraft(subject: string, body: string, allowedCents: number[]): Check[] {
  const text = `${subject}\n${body}`;
  const found = [...text.matchAll(/\$\s?([\d,]+(?:\.\d{1,2})?)/g)].map((m) =>
    Math.round(parseFloat(m[1].replace(/,/g, "")) * 100),
  );
  const unknown = found.filter((c) => !allowedCents.includes(c));
  const banned = BANNED.filter(([re]) => re.test(text)).map(([, n]) => n);
  const placeholders = text.match(/\{\{?[^}]+\}?\}|\[[A-Z_ ]{3,}\]/g) ?? [];
  return [
    {
      label: "Amounts match case facts",
      pass: unknown.length === 0,
      detail:
        unknown.length === 0
          ? found.length
            ? `${found.length} amount(s) found, all in the allowed set`
            : "No amounts quoted"
          : `Not in the allowed set: ${unknown.map(money).join(", ")}`,
    },
    {
      label: "No banned terms",
      pass: banned.length === 0,
      detail: banned.length === 0 ? "No legal, credit-reporting, agency or threat terms" : `Found: ${banned.join(", ")}`,
    },
    {
      label: "No unresolved placeholders",
      pass: placeholders.length === 0,
      detail: placeholders.length === 0 ? "None" : `Found: ${placeholders.join(" ")}`,
    },
    {
      label: "Length within limit",
      pass: body.length <= 1200 && body.trim().length > 40,
      detail: `${body.length} of 1,200 characters`,
    },
  ];
}

export function contentHash(subject: string, body: string): string {
  return fnv(subject + "\u0000" + body);
}

export function makeSnapshot(s: Omit<Snapshot, "hash">): Snapshot {
  return {
    ...s,
    hash: fnv(
      [
        s.balanceCents,
        s.caseState,
        s.planVersion,
        s.invoiceVersion,
        s.liveCommitment,
        s.liveDispute,
        s.lastReply,
      ].join("|"),
    ),
  };
}

export const SNAPSHOT_FIELDS: { key: keyof Snapshot; label: string }[] = [
  { key: "balanceCents", label: "Invoice balance" },
  { key: "caseState", label: "Case state" },
  { key: "planVersion", label: "Plan version" },
  { key: "invoiceVersion", label: "Invoice version" },
  { key: "liveCommitment", label: "Live commitment" },
  { key: "liveDispute", label: "Live dispute" },
  { key: "lastReply", label: "Last customer reply" },
];

export function snapshotDiff(a: Snapshot, b: Snapshot) {
  return SNAPSHOT_FIELDS.filter((f) => a[f.key] !== b[f.key]).map((f) => ({
    label: f.label,
    was: a[f.key],
    now: b[f.key],
    key: f.key,
  }));
}

export type AuditDraft = Omit<AuditEvent, "seq" | "hash" | "prev">;

export function appendAudit(log: AuditEvent[], e: AuditDraft): AuditEvent[] {
  const prev = log.length ? log[log.length - 1].hash : "0000000000000000";
  const seq = log.length + 1;
  const hash = fnv(prev + JSON.stringify(e) + seq);
  return [...log, { ...e, seq, prev, hash }];
}

export function verifyChain(log: AuditEvent[]): { ok: boolean; brokenAt?: number } {
  let prev = "0000000000000000";
  for (const ev of log) {
    const { seq, hash, prev: p, ...rest } = ev;
    if (p !== prev) return { ok: false, brokenAt: seq };
    if (fnv(prev + JSON.stringify(rest) + seq) !== hash) return { ok: false, brokenAt: seq };
    prev = hash;
  }
  return { ok: true };
}

export const STATE_LABEL: Record<CaseState, string> = {
  MONITORING: "Monitoring",
  AWAITING_APPROVAL: "Awaiting approval",
  AWAITING_CUSTOMER: "Awaiting customer",
  CLARIFICATION_NEEDED: "Clarification needed",
  PROMISE_ACTIVE: "Promise active",
  PROMISE_MISSED: "Promise missed",
  DISPUTED: "Disputed",
  NEEDS_HUMAN: "Needs human",
  PAUSED: "Paused",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export const STEP_LABEL: Record<string, string> = {
  send_reminder: "Send reminder",
  send_clarification: "Send clarification request",
  send_dispute_ack: "Send dispute acknowledgment",
  send_terms_confirmation: "Send terms confirmation",
  send_undisputed_request: "Request undisputed balance",
  confirm_commitment: "Confirm commitment",
  apply_adjustment: "Apply adjustment",
  create_task: "Create task",
  wait_until: "Wait",
  notify_operator: "Notify operator",
  request_human_review: "Request human review",
};

export const OBJECTIVE_LABEL: Record<string, string> = {
  first_contact: "First contact",
  obtain_payment_date: "Obtain a payment date",
  confirm_terms: "Confirm terms",
  resolve_dispute: "Resolve dispute",
  collect_undisputed: "Collect undisputed balance",
  follow_up_missed_promise: "Follow up missed promise",
  human_review: "Human review",
};

export const isCustomerFacing = (t: string) =>
  ["send_reminder", "send_clarification", "send_dispute_ack", "send_terms_confirmation", "send_undisputed_request"].includes(t);
