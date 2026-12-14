"use client";

import { useSyncExternalStore } from "react";
import type {
  AuditEvent,
  CaseState,
  Commitment,
  Communication,
  Customer,
  Dispute,
  Invoice,
  Payment,
  Priority,
  RecoveryCase,
  Role,
  Snapshot,
  Step,
  Task,
} from "./types";
import * as seed from "./seed";
import { USERS } from "./seed";
import { NOW_STAMP, TODAY, addDays, daysBetween, money, stampLabel } from "./format";
import {
  appendAudit,
  contentHash,
  lintDraft,
  makeSnapshot,
  snapshotDiff,
  isCustomerFacing,
  STEP_LABEL,
  type Check,
} from "./logic";
import {
  approvedCommitment,
  balanceCents,
  compareQueue,
  computePriority,
  installmentStatus,
  liveCommitment,
  liveDispute,
} from "./priority";
import { mockAnalyze } from "./extract";

export interface State {
  role: Role;
  customers: Customer[];
  invoices: Invoice[];
  payments: Payment[];
  cases: RecoveryCase[];
  commitments: Commitment[];
  disputes: Dispute[];
  tasks: Task[];
  steps: Step[];
  comms: Communication[];
  audit: AuditEvent[];
  lastEvaluated: string;
  seq: number;
}

const initial = (): State => ({
  role: "operator",
  customers: structuredClone(seed.customers),
  invoices: structuredClone(seed.invoices),
  payments: structuredClone(seed.payments),
  cases: structuredClone(seed.cases),
  commitments: structuredClone(seed.commitments),
  disputes: structuredClone(seed.disputes),
  tasks: structuredClone(seed.tasks),
  steps: structuredClone(seed.steps),
  comms: structuredClone(seed.communications),
  audit: structuredClone(seed.seedAudit),
  lastEvaluated: "2026-10-19 06:12",
  seq: 100,
});

let state: State = initial();
const listeners = new Set<() => void>();
const SERVER_STATE = state;

function emit(next: State) {
  state = next;
  try {
    sessionStorage.setItem("qk-mock-v1", JSON.stringify(state));
  } catch {}
  listeners.forEach((l) => l());
}

export function hydrateFromSession() {
  try {
    const raw = sessionStorage.getItem("qk-mock-v1");
    if (raw) {
      state = JSON.parse(raw) as State;
      listeners.forEach((l) => l());
    }
  } catch {}
}

export function useStore(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => SERVER_STATE,
  );
}

/* ---------- derived views ---------- */

export function currentSnapshot(s: State, caseId: string): Snapshot {
  const k = s.cases.find((c) => c.id === caseId)!;
  const i = s.invoices.find((x) => x.id === k.invoiceId)!;
  const inbound = s.comms.filter((c) => c.caseId === caseId && c.dir === "in");
  return makeSnapshot({
    balanceCents: balanceCents(i, s.payments),
    caseState: k.state,
    planVersion: k.planVersion,
    invoiceVersion: i.version,
    liveCommitment: liveCommitment(s.commitments, i.id)?.id ?? null,
    liveDispute: liveDispute(s.disputes, i.id)?.id ?? null,
    lastReply: k.replyAwaiting ? (inbound[0]?.id ?? null) : null,
  });
}

export interface StepView extends Step {
  effective: Step["status"];
  staleDiff: ReturnType<typeof snapshotDiff>;
  expired: boolean;
  checks: Check[];
  allowedCents: number[];
}

export function allowedAmounts(s: State, caseId: string): number[] {
  const k = s.cases.find((c) => c.id === caseId)!;
  const i = s.invoices.find((x) => x.id === k.invoiceId)!;
  const bal = balanceCents(i, s.payments);
  const out = new Set<number>([bal, i.totalCents]);
  const d = liveDispute(s.disputes, i.id);
  if (d?.amountCents) {
    out.add(d.amountCents);
    out.add(Math.max(0, bal - d.amountCents));
  }
  s.commitments
    .filter((c) => c.invoiceId === i.id && c.status !== "cancelled")
    .forEach((c) => c.installments.forEach((n) => out.add(n.amountCents)));
  s.payments.filter((p) => p.invoiceId === i.id).forEach((p) => out.add(p.amountCents));
  return [...out];
}

export function stepView(s: State, st: Step): StepView {
  const snapNow = currentSnapshot(s, st.caseId);
  const open = st.status === "proposed" || st.status === "approved";
  const diff = open && st.snapshot ? snapshotDiff(st.snapshot, snapNow) : [];
  const expired = open && !!st.expiresAt && st.expiresAt < NOW_STAMP;
  const effective = open && (diff.length || expired) ? "stale" : st.status;
  const allowed = allowedAmounts(s, st.caseId);
  const checks = st.draft ? lintDraft(st.draft.subject, st.draft.body, allowed) : [];
  return { ...st, effective, staleDiff: diff, expired, checks, allowedCents: allowed };
}

export interface CaseView {
  kase: RecoveryCase;
  invoice: Invoice;
  customer: Customer;
  balance: number;
  priority: Priority;
  steps: StepView[];
  tasks: Task[];
  comms: Communication[];
  commitment: Commitment | undefined;
  dispute: Dispute | undefined;
  payments: Payment[];
}

const cache = new WeakMap<State, CaseView[]>();

export function allCases(s: State): CaseView[] {
  const hit = cache.get(s);
  if (hit) return hit;
  const out = s.cases.map((kase) => {
    const invoice = s.invoices.find((i) => i.id === kase.invoiceId)!;
    const customer = s.customers.find((c) => c.id === kase.customerId)!;
    const priority = computePriority({
      kase,
      invoice,
      customer,
      payments: s.payments,
      commitments: s.commitments,
      disputes: s.disputes,
      tasks: s.tasks,
      steps: s.steps,
    });
    return {
      kase,
      invoice,
      customer,
      balance: balanceCents(invoice, s.payments),
      priority,
      steps: s.steps
        .filter((x) => x.caseId === kase.id)
        .sort((a, b) => a.planVersion - b.planVersion || a.order - b.order)
        .map((x) => stepView(s, x)),
      tasks: s.tasks.filter((t) => t.caseId === kase.id),
      comms: s.comms.filter((c) => c.caseId === kase.id).sort((a, b) => b.at.localeCompare(a.at)),
      commitment: liveCommitment(s.commitments, invoice.id) ?? s.commitments.find((c) => c.invoiceId === invoice.id),
      dispute: liveDispute(s.disputes, invoice.id) ?? s.disputes.find((d) => d.invoiceId === invoice.id),
      payments: s.payments.filter((p) => p.invoiceId === invoice.id),
    } satisfies CaseView;
  });
  cache.set(s, out);
  return out;
}

export const queueOrder = (views: CaseView[]) =>
  [...views].sort((a, b) => compareQueue({ p: a.priority, inv: a.invoice }, { p: b.priority, inv: b.invoice }));

/* ---------- mutations ---------- */

type Result = { ok: true; message?: string } | { ok: false; error: string };

function actorName(s: State) {
  return s.role === "owner" ? USERS.owner.name : USERS.operator.name;
}

function log(
  s: State,
  e: {
    action: string;
    entity: string;
    caseId?: string;
    from?: string;
    to?: string;
    ref?: string;
    result?: AuditEvent["result"];
    actor?: string;
    actorType?: AuditEvent["actorType"];
  },
): State {
  return {
    ...s,
    audit: appendAudit(s.audit, {
      at: NOW_STAMP,
      actor: e.actor ?? actorName(s),
      actorType: e.actorType ?? "user",
      action: e.action,
      entity: e.entity,
      caseId: e.caseId,
      from: e.from,
      to: e.to,
      ref: e.ref,
      result: e.result ?? "ok",
    }),
  };
}

function setCase(s: State, id: string, patch: Partial<RecoveryCase>): State {
  return {
    ...s,
    cases: s.cases.map((c) => (c.id === id ? { ...c, ...patch, version: c.version + 1 } : c)),
  };
}

/** Recompute a case's state from facts after a mutation; audits a transition only if it changed. */
function reevaluate(s: State, caseId: string): State {
  const k = s.cases.find((c) => c.id === caseId)!;
  const inv = s.invoices.find((i) => i.id === k.invoiceId)!;
  if (k.state === "CLOSED") return s;
  const bal = balanceCents(inv, s.payments);
  let next: CaseState = k.state;
  const approved = approvedCommitment(s.commitments, inv.id);
  const proposedC = s.commitments.find(
    (c) => c.invoiceId === inv.id && (c.status === "proposed" || c.status === "needs_clarification"),
  );
  const pendingCustomerStep = s.steps.some(
    (x) => x.caseId === caseId && x.status === "proposed" && isCustomerFacing(x.type),
  );
  if (bal === 0) next = "RESOLVED";
  else if (k.state === "PAUSED" || k.state === "NEEDS_HUMAN") next = k.state;
  else if (liveDispute(s.disputes, inv.id)) next = "DISPUTED";
  else if (approved) {
    const missed = approved.installments.some((i) => installmentStatus(i) === "missed");
    next = missed ? "PROMISE_MISSED" : "PROMISE_ACTIVE";
  } else if (proposedC) next = proposedC.installments.some((i) => !i.dueOn) ? "CLARIFICATION_NEEDED" : "AWAITING_APPROVAL";
  else if (pendingCustomerStep) next = "AWAITING_APPROVAL";
  else if (k.lastOutboundOn) next = "AWAITING_CUSTOMER";
  else next = daysBetween(inv.dueOn, TODAY) > 0 ? "AWAITING_APPROVAL" : "MONITORING";
  if (next === k.state) return s;
  let out = setCase(s, caseId, { state: next });
  out = log(out, {
    action: "case.transition",
    entity: `case ${caseId}`,
    caseId,
    from: k.state,
    to: next,
    actor: "system",
    actorType: "system",
  });
  return out;
}

const req = (s: State, min: "operator" | "owner"): string | null => {
  if (s.role === "viewer") return "Viewers can read but not change anything.";
  if (min === "owner" && s.role !== "owner") return "Owner approval is required (L3). Switch role to Owner to continue.";
  return null;
};

export const actions = {
  setRole(role: Role) {
    emit({ ...state, role });
  },

  reset() {
    try {
      sessionStorage.removeItem("qk-mock-v1");
    } catch {}
    emit(initial());
  },

  approveStep(stepId: string): Result {
    let s = state;
    const raw = s.steps.find((x) => x.id === stepId);
    if (!raw) return { ok: false, error: "Step not found." };
    const v = stepView(s, raw);
    const err = req(s, v.level === "L3" ? "owner" : "operator");
    if (err) return { ok: false, error: err };
    if (v.effective !== "proposed") {
      emit(log(s, { action: "step.approve", entity: `step ${stepId}`, caseId: v.caseId, result: "noop", ref: `status is ${v.effective}` }));
      return { ok: false, error: v.effective === "stale" ? "This approval is stale. Renew it first." : `Step is ${v.effective}.` };
    }
    if (v.checks.some((c) => !c.pass)) return { ok: false, error: "Draft checks failed. Edit the draft before approving." };
    s = {
      ...s,
      steps: s.steps.map((x) =>
        x.id === stepId
          ? { ...x, status: "executed", decidedBy: actorName(s), decidedAt: NOW_STAMP, executedAt: NOW_STAMP, mode: "simulated" }
          : x,
      ),
    };
    s = log(s, { action: "step.approve", entity: `step ${stepId}`, caseId: v.caseId, from: "proposed", to: "approved", ref: v.contentHash ? `content ${v.contentHash.slice(0, 8)}…` : undefined });
    if (v.draft && isCustomerFacing(v.type)) {
      const comm: Communication = {
        id: `c-${stepId}-${s.seq}`,
        caseId: v.caseId,
        dir: "out",
        at: NOW_STAMP,
        subject: v.draft.subject,
        body: v.draft.body,
        status: "simulated",
      };
      s = { ...s, comms: [comm, ...s.comms], seq: s.seq + 1 };
      s = setCase(s, v.caseId, { lastOutboundOn: TODAY });
      s = log(s, { action: "step.execute", entity: `step ${stepId}`, caseId: v.caseId, from: "approved", to: "executed", actor: "system", actorType: "system", ref: "simulated send, watermarked, not verified" });
    } else {
      s = log(s, { action: "step.execute", entity: `step ${stepId}`, caseId: v.caseId, from: "approved", to: "executed", actor: "system", actorType: "system" });
    }
    if (v.type === "apply_adjustment") {
      const d = s.disputes.find((x) => x.invoiceId === s.cases.find((c) => c.id === v.caseId)!.invoiceId);
      if (d?.amountCents) {
        s = {
          ...s,
          invoices: s.invoices.map((i) =>
            i.id === d.invoiceId ? { ...i, totalCents: i.totalCents - d.amountCents!, version: i.version + 1 } : i,
          ),
        };
        s = log(s, { action: "adjustment.apply", entity: `invoice ${d.invoiceId}`, caseId: v.caseId, ref: `credit ${money(d.amountCents)}, approver ${actorName(s)}` });
      }
    }
    // Waiting steps next in the ladder start their clocks.
    s = reevaluate(s, v.caseId);
    emit(s);
    return { ok: true, message: v.draft ? "Approved. Sent in simulated mode; not verified." : "Approved." };
  },

  rejectStep(stepId: string, reasonCode: string, note: string): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    const st = state.steps.find((x) => x.id === stepId);
    if (!st) return { ok: false, error: "Step not found." };
    if (!reasonCode) return { ok: false, error: "A reason code is required to reject." };
    let s: State = {
      ...state,
      steps: state.steps.map((x) =>
        x.id === stepId ? { ...x, status: "rejected", rejectReason: `${reasonCode}${note ? `: ${note}` : ""}`, decidedBy: actorName(state), decidedAt: NOW_STAMP } : x,
      ),
    };
    s = log(s, { action: "step.reject", entity: `step ${stepId}`, caseId: st.caseId, from: st.status, to: "rejected", ref: `reason ${reasonCode}; identical regeneration blocked 24 h` });
    s = reevaluate(s, st.caseId);
    emit(s);
    return { ok: true, message: "Rejected. An identical draft will not be regenerated for 24 hours." };
  },

  editDraft(stepId: string, subject: string, body: string): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    const st = state.steps.find((x) => x.id === stepId);
    if (!st?.draft) return { ok: false, error: "No draft to edit." };
    const hash = contentHash(subject, body);
    let s: State = {
      ...state,
      steps: state.steps.map((x) =>
        x.id === stepId
          ? { ...x, draft: { ...x.draft!, subject, body, origin: "ai" }, contentHash: hash, status: "proposed", snapshot: currentSnapshot(state, x.caseId) }
          : x,
      ),
    };
    s = log(s, { action: "step.edit", entity: `step ${stepId}`, caseId: st.caseId, ref: `relinted; approval rebound to content ${hash.slice(0, 8)}…` });
    emit(s);
    return { ok: true };
  },

  /** Replace a stale step with a fresh proposal bound to the current facts. */
  renewStep(stepId: string): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    const st = state.steps.find((x) => x.id === stepId);
    if (!st) return { ok: false, error: "Step not found." };
    const k = state.cases.find((c) => c.id === st.caseId)!;
    const inv = state.invoices.find((i) => i.id === k.invoiceId)!;
    const oldBal = st.snapshot?.balanceCents ?? 0;
    const newBal = balanceCents(inv, state.payments);
    const swap = (t: string) => t.split(money(oldBal)).join(money(newBal));
    const newId = `${st.id}r`;
    const planVersion = k.planVersion + 1;
    let s: State = { ...state, steps: state.steps.map((x) => (x.id === stepId ? { ...x, status: "superseded" } : x)) };
    s = setCase(s, k.id, { planVersion });
    const draft = st.draft ? { ...st.draft, subject: swap(st.draft.subject), body: swap(st.draft.body) } : null;
    const fresh: Step = {
      ...st,
      id: newId,
      planVersion,
      status: "proposed",
      draft,
      contentHash: draft ? contentHash(draft.subject, draft.body) : null,
      snapshot: null,
      proposedAt: NOW_STAMP,
      expiresAt: `${addDays(TODAY, 3)} 10:42`,
      decidedBy: undefined,
      decidedAt: undefined,
    };
    s = { ...s, steps: [...s.steps, fresh] };
    s = { ...s, steps: s.steps.map((x) => (x.id === newId ? { ...x, snapshot: currentSnapshot(s, k.id) } : x)) };
    s = log(s, { action: "step.renew", entity: `step ${stepId}`, caseId: k.id, from: "stale", to: "superseded", ref: `new step ${newId}, plan v${planVersion}` });
    s = reevaluate(s, k.id);
    emit(s);
    return { ok: true, message: "Renewed on the current balance. It needs approval again." };
  },

  recordPayment(invoiceId: string, amountCents: number, receivedOn: string, key: string, note: string): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    const k = state.cases.find((c) => c.invoiceId === invoiceId)!;
    const inv = state.invoices.find((i) => i.id === invoiceId)!;
    const dup = state.payments.find((p) => p.idempotencyKey === key);
    if (dup) {
      emit(log(state, { action: "payment.record", entity: `invoice ${invoiceId}`, caseId: k.id, result: "noop", ref: `idempotency key ${key} returned the original result` }));
      return { ok: true, message: "Same idempotency key: returned the original payment. Nothing was recorded twice." };
    }
    if (!(amountCents > 0)) return { ok: false, error: "Enter an amount above zero." };
    const bal = balanceCents(inv, state.payments);
    if (amountCents > bal) return { ok: false, error: `That is ${money(amountCents - bal)} more than the balance of ${money(bal)}. Overpayments are not recorded.` };
    if (receivedOn > TODAY) return { ok: false, error: "Received date cannot be in the future." };
    const p: Payment = {
      id: `p${state.seq}`,
      invoiceId,
      amountCents,
      receivedOn,
      recordedBy: actorName(state),
      idempotencyKey: key,
      note: note || undefined,
    };
    let s: State = { ...state, payments: [...state.payments, p], seq: state.seq + 1 };
    s = { ...s, invoices: s.invoices.map((i) => (i.id === invoiceId ? { ...i, version: i.version + 1 } : i)) };
    // Allocate to the earliest unsettled installment of the approved commitment.
    const cm = approvedCommitment(s.commitments, invoiceId);
    let left = amountCents;
    if (cm) {
      const insts = cm.installments.map((i) => ({ ...i }));
      for (const i of insts.filter((x) => x.dueOn).sort((a, b) => a.dueOn!.localeCompare(b.dueOn!))) {
        if (left <= 0) break;
        const room = i.amountCents - i.receivedCents;
        if (room > 0) {
          const take = Math.min(room, left);
          i.receivedCents += take;
          left -= take;
        }
      }
      s = { ...s, commitments: s.commitments.map((c) => (c.id === cm.id ? { ...c, installments: insts } : c)) };
    }
    s = log(s, { action: "payment.record", entity: `payment ${p.id}`, caseId: k.id, ref: `${money(amountCents)} received ${receivedOn}; key ${key}` });
    const newBal = bal - amountCents;
    if (newBal === 0) {
      s = { ...s, tasks: s.tasks.map((t) => (t.caseId === k.id && t.status !== "done" ? { ...t, status: "done" } : t)), steps: s.steps.map((x) => (x.caseId === k.id && (x.status === "proposed" || x.status === "planned") ? { ...x, status: "cancelled" } : x)) };
    }
    s = reevaluate(s, k.id);
    emit(s);
    return { ok: true, message: newBal === 0 ? "Recorded. Balance is zero; the case is resolved." : `Recorded. New balance ${money(newBal)}. Open approvals on this case are now stale.` };
  },

  confirmCommitment(commitmentId: string): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    const c = state.commitments.find((x) => x.id === commitmentId);
    if (!c) return { ok: false, error: "Commitment not found." };
    const k = state.cases.find((x) => x.invoiceId === c.invoiceId)!;
    let s: State = {
      ...state,
      commitments: state.commitments.map((x) => (x.id === commitmentId ? { ...x, status: "approved" } : x)),
      steps: state.steps.map((x) =>
        x.caseId === k.id && x.type === "confirm_commitment" && x.status === "proposed" ? { ...x, status: "executed", decidedBy: actorName(state), decidedAt: NOW_STAMP, executedAt: NOW_STAMP } : x,
      ),
      comms: state.comms.map((m) => (m.caseId === k.id && m.analysis?.decision === "pending" ? { ...m, analysis: { ...m.analysis, decision: "confirmed" } } : m)),
    };
    s = setCase(s, k.id, { replyAwaiting: false });
    s = log(s, { action: "commitment.approve", entity: `commitment ${commitmentId}`, caseId: k.id, from: c.status, to: "approved", ref: "L1 confirmed by operator" });
    const dated = c.installments.filter((i) => i.dueOn);
    if (dated.length) {
      s = {
        ...s,
        tasks: [
          ...s.tasks,
          ...dated.map((i, n) => ({
            id: `t-${commitmentId}-${n}-${s.seq}`,
            caseId: k.id,
            kind: "due" as const,
            title: `Check for ${money(i.amountCents)} due ${i.dueOn}`,
            detail: `Installment ${n + 1} of commitment ${commitmentId}. Evaluated on the due date plus 1 day grace.`,
            dueOn: i.dueOn!,
            status: "open" as const,
          })),
        ],
        seq: s.seq + 1,
      };
      s = log(s, { action: "tasks.create", entity: `commitment ${commitmentId}`, caseId: k.id, actor: "system", actorType: "system", ref: `${dated.length} installment task(s)` });
    }
    s = reevaluate(s, k.id);
    emit(s);
    const undated = c.installments.filter((i) => !i.dueOn).length;
    return { ok: true, message: undated ? `Confirmed. ${undated} installment has no date and creates no task until one is set.` : "Confirmed. Installments are now tracked." };
  },

  cancelCommitment(commitmentId: string, reason: string): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    if (!reason.trim()) return { ok: false, error: "A reason is required." };
    const c = state.commitments.find((x) => x.id === commitmentId)!;
    const k = state.cases.find((x) => x.invoiceId === c.invoiceId)!;
    let s: State = { ...state, commitments: state.commitments.map((x) => (x.id === commitmentId ? { ...x, status: "cancelled", supersededReason: reason } : x)) };
    s = log(s, { action: "commitment.cancel", entity: `commitment ${commitmentId}`, caseId: k.id, from: c.status, to: "cancelled", ref: reason });
    s = reevaluate(s, k.id);
    emit(s);
    return { ok: true };
  },

  createCommitment(
    invoiceId: string,
    rows: { amountCents: number; dueOn: string | null }[],
    opts: { supersedeId?: string; reason?: string } = {},
  ): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    const k = state.cases.find((c) => c.invoiceId === invoiceId)!;
    const inv = state.invoices.find((i) => i.id === invoiceId)!;
    const bal = balanceCents(inv, state.payments);
    const clean = rows.filter((r) => r.amountCents > 0 || r.dueOn);
    if (!clean.length) return { ok: false, error: "Add at least one installment with an amount." };
    if (clean.some((r) => !(r.amountCents > 0))) return { ok: false, error: "Every installment needs an amount above zero." };
    const sum = clean.reduce((t, r) => t + r.amountCents, 0);
    if (sum > bal) return { ok: false, error: `Installments total ${money(sum)}, which is more than the balance of ${money(bal)}.` };
    if (clean.some((r) => r.dueOn && r.dueOn < TODAY)) return { ok: false, error: "A pending installment needs a date that is today or later." };
    const live = liveCommitment(state.commitments, invoiceId);
    if (live && !opts.supersedeId) return { ok: false, error: `Only one live commitment is allowed per invoice. ${live.id} is ${live.status.replace("_", " ")}: reschedule or cancel it first.` };
    if (opts.supersedeId && !opts.reason?.trim()) return { ok: false, error: "A reason is required to supersede a commitment." };
    const id = `cm${state.seq}`;
    const c: Commitment = {
      id,
      invoiceId,
      status: opts.supersedeId ? "approved" : "proposed",
      source: "operator",
      createdOn: TODAY,
      evidence: opts.reason ? `Rescheduled: ${opts.reason}` : "Entered by an operator.",
      installments: clean.map((r, n) => ({ id: `${id}-${n + 1}`, amountCents: r.amountCents, dueOn: r.dueOn, receivedCents: 0, basis: "stated" as const })),
    };
    let s: State = {
      ...state,
      seq: state.seq + 1,
      commitments: [
        ...state.commitments.map((x) => (x.id === opts.supersedeId ? { ...x, status: "superseded" as const, supersededReason: opts.reason } : x)),
        c,
      ],
    };
    if (opts.supersedeId) {
      s = log(s, { action: "commitment.supersede", entity: `commitment ${opts.supersedeId}`, caseId: k.id, from: "approved", to: "superseded", ref: `${opts.reason}; replaced by ${id}` });
    }
    s = log(s, { action: opts.supersedeId ? "commitment.approve" : "commitment.create", entity: `commitment ${id}`, caseId: k.id, to: c.status, ref: `${clean.length} installment(s), ${money(sum)}` });
    s = reevaluate(s, k.id);
    emit(s);
    return { ok: true, message: opts.supersedeId ? "New terms approved. The old commitment is superseded; its history is kept." : "Proposed. It has no scheduling effect until you confirm it." };
  },

  decideAnalysis(commId: string, decision: "confirmed" | "dismissed"): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    const m = state.comms.find((c) => c.id === commId);
    if (!m?.analysis) return { ok: false, error: "No analysis." };
    const k = state.cases.find((c) => c.id === m.caseId)!;
    const proposed = state.commitments.find((c) => c.invoiceId === k.invoiceId && c.status === "proposed");
    if (decision === "confirmed" && proposed) return actions.confirmCommitment(proposed.id);
    let s: State = {
      ...state,
      comms: state.comms.map((c) => (c.id === commId ? { ...c, analysis: { ...c.analysis!, decision } } : c)),
    };
    if (decision === "dismissed" && proposed) s = { ...s, commitments: s.commitments.map((c) => (c.id === proposed.id ? { ...c, status: "cancelled", supersededReason: "Extraction dismissed" } : c)) };
    s = setCase(s, k.id, { replyAwaiting: false });
    s = log(s, { action: `analysis.${decision}`, entity: `comm ${commId}`, caseId: k.id });
    emit(s);
    return { ok: true };
  },

  analyzePasted(caseId: string, text: string, allowDuplicate: boolean): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    const trimmed = text.trim();
    if (trimmed.length < 8) return { ok: false, error: "Paste the customer's message text first." };
    const dup = state.comms.find((c) => c.caseId === caseId && c.dir === "in" && c.body.trim() === trimmed);
    if (dup && !allowDuplicate) return { ok: false, error: "DUPLICATE: this exact text is already stored for the case. Tick “Allow duplicate” to analyze it again." };
    const k = state.cases.find((c) => c.id === caseId)!;
    const inv = state.invoices.find((i) => i.id === k.invoiceId)!;
    const analysis = mockAnalyze(trimmed, balanceCents(inv, state.payments));
    const id = `c-${caseId}-p${state.seq}`;
    let s: State = {
      ...state,
      seq: state.seq + 1,
      comms: [{ id, caseId, dir: "in", at: NOW_STAMP, subject: "Pasted reply", body: trimmed, status: "received", analysis }, ...state.comms],
    };
    s = setCase(s, caseId, { replyAwaiting: true });
    s = log(s, { action: "communication.ingest", entity: `comm ${id}`, caseId, ref: "pasted text; body hash stored" });
    s = log(s, { action: "reply.analyze", entity: `comm ${id}`, caseId, actor: "ai", actorType: "ai", ref: `${analysis.intents.join(", ")}; confidence ${analysis.confidence}` });
    emit(s);
    return { ok: true, message: "Analyzed. Nothing changes until you decide on the proposal." };
  },

  pauseCase(caseId: string, reason: string): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    if (!reason.trim()) return { ok: false, error: "A reason is required." };
    const k = state.cases.find((c) => c.id === caseId)!;
    let s = setCase(state, caseId, { state: "PAUSED", pausedReason: reason });
    s = log(s, { action: "case.pause", entity: `case ${caseId}`, caseId, from: k.state, to: "PAUSED", ref: reason });
    emit(s);
    return { ok: true };
  },

  resumeCase(caseId: string): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    let s = setCase(state, caseId, { state: "MONITORING", pausedReason: undefined });
    s = log(s, { action: "case.resume", entity: `case ${caseId}`, caseId, from: "PAUSED", to: "re-evaluating" });
    s = reevaluate(s, caseId);
    emit(s);
    return { ok: true, message: "Resumed. State re-evaluated from current facts, not restored." };
  },

  closeCase(caseId: string, reason: string): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    if (!reason.trim()) return { ok: false, error: "A reason is required." };
    const k = state.cases.find((c) => c.id === caseId)!;
    let s = setCase(state, caseId, { state: "CLOSED" });
    s = { ...s, steps: s.steps.map((x) => (x.caseId === caseId && ["proposed", "planned", "approved"].includes(x.status) ? { ...x, status: "cancelled" } : x)) };
    s = log(s, { action: "case.close", entity: `case ${caseId}`, caseId, from: k.state, to: "CLOSED", ref: reason });
    emit(s);
    return { ok: true };
  },

  completeTask(taskId: string): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    const t = state.tasks.find((x) => x.id === taskId)!;
    let s: State = { ...state, tasks: state.tasks.map((x) => (x.id === taskId ? { ...x, status: "done" } : x)) };
    s = log(s, { action: "task.complete", entity: `task ${taskId}`, caseId: t.caseId });
    emit(s);
    return { ok: true };
  },

  snoozeTask(taskId: string, until: string): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    const t = state.tasks.find((x) => x.id === taskId)!;
    let s: State = { ...state, tasks: state.tasks.map((x) => (x.id === taskId ? { ...x, status: "snoozed", snoozedUntil: until } : x)) };
    s = log(s, { action: "task.snooze", entity: `task ${taskId}`, caseId: t.caseId, ref: `until ${until}` });
    emit(s);
    return { ok: true };
  },

  evaluateDue(): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    let s = state;
    let changes = 0;
    for (const k of s.cases) {
      const before = s.cases.find((c) => c.id === k.id)!.state;
      s = reevaluate(s, k.id);
      if (s.cases.find((c) => c.id === k.id)!.state !== before) changes++;
    }
    s = { ...s, lastEvaluated: NOW_STAMP };
    s = log(s, { action: "tasks.evaluate", entity: "evaluator run", actor: "system", actorType: "system", result: changes ? "ok" : "noop", ref: changes ? `${changes} case state change(s)` : "no changes; duplicates are audited no-ops" });
    emit(s);
    return { ok: true, message: changes ? `${changes} case(s) changed state.` : "Evaluated. Nothing was due; no changes." };
  },

  resolveUncertain(stepId: string, outcome: "sent" | "not_sent"): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    const st = state.steps.find((x) => x.id === stepId)!;
    let s: State;
    if (outcome === "sent") {
      s = { ...state, steps: state.steps.map((x) => (x.id === stepId ? { ...x, status: "executed" } : x)) };
      if (st.draft) {
        const comm: Communication = { id: `c-${stepId}-${state.seq}`, caseId: st.caseId, dir: "out", at: st.executedAt ?? NOW_STAMP, subject: st.draft.subject, body: st.draft.body, status: "sent" };
        s = { ...s, comms: [comm, ...s.comms], seq: s.seq + 1 };
      }
      s = setCase(s, st.caseId, { lastOutboundOn: TODAY });
    } else {
      s = { ...state, steps: state.steps.map((x) => (x.id === stepId ? { ...x, status: "proposed", snapshot: currentSnapshot(state, x.caseId), proposedAt: NOW_STAMP, executedAt: undefined } : x)) };
    }
    s = {
      ...s,
      tasks: s.tasks.map((t) => (t.caseId === st.caseId && t.kind === "integration" ? { ...t, status: "done" } : t)),
    };
    s = log(s, { action: "step.resolve_send_outcome", entity: `step ${stepId}`, caseId: st.caseId, from: "uncertain", to: outcome === "sent" ? "executed" : "proposed", ref: outcome === "sent" ? "operator confirmed it was sent" : "operator confirmed not sent; fresh approval required" });
    s = reevaluate(s, st.caseId);
    emit(s);
    return { ok: true, message: outcome === "sent" ? "Marked sent." : "Marked not sent. It needs a fresh approval before it can go out." };
  },

  openDispute(caseId: string, reasonCode: string, text: string, amountCents: number | null): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    const k = state.cases.find((c) => c.id === caseId)!;
    const inv = state.invoices.find((i) => i.id === k.invoiceId)!;
    if (liveDispute(state.disputes, inv.id)) return { ok: false, error: "This invoice already has a non-final dispute." };
    if (!text.trim()) return { ok: false, error: "Describe the reason." };
    const bal = balanceCents(inv, state.payments);
    if (amountCents !== null && amountCents > bal) return { ok: false, error: `Disputed amount cannot exceed the balance of ${money(bal)}.` };
    const d: Dispute = { id: `d${state.seq}`, invoiceId: inv.id, status: "open", amountCents, reasonCode, reasonText: text.trim(), owner: actorName(state), openedOn: TODAY, evidence: [], missingDocs: [] };
    let s: State = { ...state, disputes: [...state.disputes, d], seq: state.seq + 1 };
    s = { ...s, steps: s.steps.map((x) => (x.caseId === caseId && x.status === "proposed" && isCustomerFacing(x.type) && x.type !== "send_dispute_ack" ? { ...x, status: "superseded" } : x)) };
    s = log(s, { action: "dispute.open", entity: `dispute ${d.id}`, caseId, to: "open", ref: amountCents === null ? "amount unknown: whole invoice held" : `amount ${money(amountCents)}` });
    s = reevaluate(s, caseId);
    emit(s);
    return { ok: true, message: amountCents === null ? "Dispute opened. The whole invoice is held until an amount is set." : "Dispute opened. The disputed part leaves reminders and scoring." };
  },

  setDisputeAmount(disputeId: string, amountCents: number): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    const d = state.disputes.find((x) => x.id === disputeId)!;
    const k = state.cases.find((c) => c.invoiceId === d.invoiceId)!;
    const inv = state.invoices.find((i) => i.id === d.invoiceId)!;
    const bal = balanceCents(inv, state.payments);
    if (!(amountCents > 0)) return { ok: false, error: "Enter an amount above zero." };
    if (amountCents > bal) return { ok: false, error: `Disputed amount cannot exceed the balance of ${money(bal)}.` };
    let s: State = { ...state, disputes: state.disputes.map((x) => (x.id === disputeId ? { ...x, amountCents } : x)) };
    s = log(s, { action: "dispute.set_amount", entity: `dispute ${disputeId}`, caseId: k.id, ref: money(amountCents) });
    emit(s);
    return { ok: true, message: `Set. ${money(bal - amountCents)} is now collectible.` };
  },

  setDisputeStatus(disputeId: string, status: Dispute["status"]): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    const d = state.disputes.find((x) => x.id === disputeId)!;
    const k = state.cases.find((c) => c.invoiceId === d.invoiceId)!;
    let s: State = { ...state, disputes: state.disputes.map((x) => (x.id === disputeId ? { ...x, status, owner: x.owner ?? actorName(state) } : x)) };
    s = log(s, { action: "dispute.status", entity: `dispute ${disputeId}`, caseId: k.id, from: d.status, to: status });
    emit(s);
    return { ok: true };
  },

  resolveDispute(disputeId: string, outcome: NonNullable<Dispute["outcome"]>, note: string): Result {
    const err = req(state, "operator");
    if (err) return { ok: false, error: err };
    if (!note.trim()) return { ok: false, error: "Outcome notes are mandatory." };
    const d = state.disputes.find((x) => x.id === disputeId)!;
    const k = state.cases.find((c) => c.invoiceId === d.invoiceId)!;
    const money_effect = outcome === "upheld" || outcome === "partially_upheld";
    if (money_effect && d.amountCents === null) return { ok: false, error: "Set the disputed amount before resolving with a money effect." };
    let s: State = { ...state, disputes: state.disputes.map((x) => (x.id === disputeId ? { ...x, status: "resolved", outcome } : x)) };
    s = log(s, { action: "dispute.resolve", entity: `dispute ${disputeId}`, caseId: k.id, from: d.status, to: `resolved (${outcome})`, ref: note });
    if (money_effect) {
      s = { ...s, steps: s.steps.map((x) => (x.caseId === k.id && x.type === "apply_adjustment" && x.status === "planned" ? { ...x, status: "proposed", proposedAt: NOW_STAMP, expiresAt: `${addDays(TODAY, 3)} 10:42`, snapshot: null } : x)) };
      s = { ...s, steps: s.steps.map((x) => (x.id && x.caseId === k.id && x.type === "apply_adjustment" && x.status === "proposed" && !x.snapshot ? { ...x, snapshot: currentSnapshot(s, k.id) } : x)) };
    }
    s = reevaluate(s, k.id);
    emit(s);
    return { ok: true, message: money_effect ? "Resolved. The credit needs owner approval (L3) before the balance changes." : "Resolved. The case returns to recovery on the current balance." };
  },
};

export function actionLabel(type: string) {
  return STEP_LABEL[type] ?? type;
}

export { stampLabel };
