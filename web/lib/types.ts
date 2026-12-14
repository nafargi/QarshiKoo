export type Role = "owner" | "operator" | "viewer";
export type Level = "L0" | "L1" | "L2" | "L3";

export type CaseState =
  | "MONITORING"
  | "AWAITING_APPROVAL"
  | "AWAITING_CUSTOMER"
  | "CLARIFICATION_NEEDED"
  | "PROMISE_ACTIVE"
  | "PROMISE_MISSED"
  | "DISPUTED"
  | "NEEDS_HUMAN"
  | "PAUSED"
  | "RESOLVED"
  | "CLOSED";

export type Band = "ACT_NOW" | "REVIEW_SOON" | "ROUTINE";
export type GateId = "G1" | "G2" | "G3" | "G4" | "G5";
export type Disposition = Band | "WAITING" | "INTERVENE" | "MONITOR" | "EXCLUDED";

export interface Customer {
  id: string;
  name: string;
  contact: string;
  contactRole: string;
  email: string;
  /** Commitments that reached a final result: fulfilled vs total. */
  resolvedCommitments: { fulfilled: number; total: number };
  blocked: boolean;
}

export interface Invoice {
  id: string;
  number: string;
  customerId: string;
  issuedOn: string;
  dueOn: string;
  totalCents: number;
  version: number;
}

export interface Payment {
  id: string;
  invoiceId: string;
  amountCents: number;
  receivedOn: string;
  recordedBy: string;
  idempotencyKey: string;
  note?: string;
}

export interface Installment {
  id: string;
  amountCents: number;
  dueOn: string | null;
  receivedCents: number;
  basis: "stated" | "derived";
  basisNote?: string;
}

export type CommitmentStatus =
  | "proposed"
  | "approved"
  | "needs_clarification"
  | "cancelled"
  | "superseded";

export interface Commitment {
  id: string;
  invoiceId: string;
  status: CommitmentStatus;
  source: "reply_extraction" | "operator";
  createdOn: string;
  installments: Installment[];
  evidence?: string;
  supersededReason?: string;
}

export type InstallmentStatus = "undated" | "pending" | "partial" | "received" | "missed";

export type DisputeStatus =
  | "proposed"
  | "open"
  | "investigating"
  | "awaiting_customer"
  | "resolved";

export interface Dispute {
  id: string;
  invoiceId: string;
  status: DisputeStatus;
  amountCents: number | null;
  reasonCode: string;
  reasonText: string;
  owner: string | null;
  openedOn: string;
  evidence: { kind: "customer" | "internal" | "document"; label: string; ref: string }[];
  missingDocs: string[];
  outcome?: "rejected" | "partially_upheld" | "upheld" | "withdrawn";
}

export type TaskKind =
  | "missed_promise"
  | "decision"
  | "due"
  | "integration"
  | "verify_payment"
  | "review";

export interface Task {
  id: string;
  caseId: string;
  kind: TaskKind;
  title: string;
  detail: string;
  dueOn: string;
  status: "open" | "snoozed" | "done";
  snoozedUntil?: string;
}

export type StepType =
  | "send_reminder"
  | "send_clarification"
  | "send_dispute_ack"
  | "send_terms_confirmation"
  | "send_undisputed_request"
  | "confirm_commitment"
  | "apply_adjustment"
  | "create_task"
  | "wait_until"
  | "notify_operator"
  | "request_human_review";

export type StepStatus =
  | "planned"
  | "proposed"
  | "approved"
  | "executing"
  | "executed"
  | "verified"
  | "failed"
  | "uncertain"
  | "rejected"
  | "stale"
  | "cancelled"
  | "superseded";

export type Objective =
  | "first_contact"
  | "obtain_payment_date"
  | "confirm_terms"
  | "resolve_dispute"
  | "collect_undisputed"
  | "follow_up_missed_promise"
  | "human_review";

export interface Snapshot {
  balanceCents: number;
  caseState: CaseState;
  planVersion: number;
  invoiceVersion: number;
  liveCommitment: string | null;
  liveDispute: string | null;
  lastReply: string | null;
  hash: string;
}

export interface Step {
  id: string;
  caseId: string;
  planVersion: number;
  order: number;
  type: StepType;
  level: Level;
  status: StepStatus;
  objective: Objective;
  rationale: string;
  evidence: string[];
  ruleIds: string[];
  trigger: string;
  expected: string;
  alternative: string;
  escalation: string;
  draft: { subject: string; body: string; origin: "ai" | "template" } | null;
  snapshot: Snapshot | null;
  contentHash: string | null;
  proposedAt?: string;
  expiresAt?: string;
  decidedBy?: string;
  decidedAt?: string;
  rejectReason?: string;
  executedAt?: string;
  mode?: "live" | "simulated";
}

export interface ExtractedField {
  label: string;
  value: string;
  quote: string;
  status: "ok" | "derived" | "rejected";
  note?: string;
}

export interface Analysis {
  intents: string[];
  confidence: "high" | "medium" | "low";
  fields: ExtractedField[];
  ambiguities: string[];
  missing: string[];
  recommended: string;
  validation: { rule: string; result: "pass" | "flag" | "fail"; detail: string }[];
  decision: "pending" | "confirmed" | "dismissed";
}

export interface Communication {
  id: string;
  caseId: string;
  dir: "out" | "in";
  at: string;
  subject: string;
  body: string;
  status: "simulated" | "sent" | "verified" | "uncertain" | "received";
  analysis?: Analysis;
}

export interface AuditEvent {
  seq: number;
  at: string;
  actor: string;
  actorType: "user" | "system" | "ai";
  action: string;
  entity: string;
  caseId?: string;
  from?: string;
  to?: string;
  result: "ok" | "rejected" | "noop" | "error";
  ref?: string;
  hash: string;
  prev: string;
}

export interface RecoveryCase {
  id: string;
  invoiceId: string;
  customerId: string;
  state: CaseState;
  version: number;
  planVersion: number;
  objective: Objective;
  lastOutboundOn: string | null;
  replyAwaiting: boolean;
  pausedReason?: string;
  needsHumanReason?: string;
  misses90: number;
  openMiss: boolean;
  priorityOverride?: undefined;
}

export interface FactorRow {
  key: "A" | "D" | "H" | "M" | "R" | "X";
  name: string;
  input: string;
  value: number | null;
  weight: number;
  points: number;
  included: boolean;
  reason: string;
}

export interface Priority {
  disposition: Disposition;
  score: number | null;
  band: Band | null;
  factors: FactorRow[];
  gate: { id: GateId; text: string; until?: string } | null;
  formula: string;
  collectibleCents: number;
  disputedCents: number;
  daysOverdue: number;
  limitedData: boolean;
}
