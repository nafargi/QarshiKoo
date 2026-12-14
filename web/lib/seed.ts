/**
 * Synthetic demonstration data. Every name, amount and date below is invented.
 * The demo clock is fixed at 19 Oct 2026 (see format.ts).
 */
import type {
  AuditEvent,
  Commitment,
  Communication,
  Customer,
  Dispute,
  Invoice,
  Payment,
  RecoveryCase,
  Step,
  Task,
  Snapshot,
} from "./types";
import { appendAudit, contentHash, makeSnapshot, type AuditDraft } from "./logic";
import { balanceCents, liveCommitment, liveDispute } from "./priority";

export const ORG = { name: "Alder & Quay Wholesale", tz: "America/New_York", currency: "USD" };
export const USERS = {
  operator: { id: "u-operator", name: "J. Okafor", role: "operator" as const },
  owner: { id: "u-owner", name: "R. Hollis", role: "owner" as const },
};

const cust = (
  id: string,
  name: string,
  contact: string,
  contactRole: string,
  domain: string,
  fulfilled: number,
  total: number,
): Customer => ({
  id,
  name,
  contact,
  contactRole,
  email: `accounts@${domain}`,
  resolvedCommitments: { fulfilled, total },
  blocked: false,
});

export const customers: Customer[] = [
  cust("c01", "Halvorsen Marine Supply", "Ingrid Halvorsen", "Accounts payable lead", "halvorsenmarine.example", 1, 4),
  cust("c02", "Brightwell Logistics", "Dana Whitcomb", "Controller", "brightwell-log.example", 2, 3),
  cust("c03", "Okonkwo & Reyes Dental Group", "Priya Reyes", "Practice manager", "okonkworeyes.example", 0, 0),
  cust("c04", "Pinecrest Fabrication", "Marcus Delgado", "Operations manager", "pinecrestfab.example", 2, 3),
  cust("c05", "Meridian Print & Pack", "Lucia Ferrante", "Finance manager", "meridianpp.example", 0, 1),
  cust("c06", "Tallgrass Agri Services", "Wendell Foss", "Owner", "tallgrassagri.example", 3, 3),
  cust("c07", "Northgate Electrical", "Sam Ibarra", "Office manager", "northgateelec.example", 1, 2),
  cust("c08", "Linden Row Architects", "Hollis Brandt", "Studio administrator", "lindenrow.example", 0, 0),
  cust("c09", "Castellan Hospitality Group", "Beatrix Holloway", "Chief financial officer", "castellanhg.example", 1, 3),
  cust("c10", "Wexford Paper Co", "Gareth Lyle", "Bookkeeper", "wexfordpaper.example", 2, 2),
  cust("c11", "Ostrander Textiles", "Noor Haddad", "Finance coordinator", "ostrandertex.example", 2, 2),
  cust("c12", "Vantage Cold Storage", "Teodor Wills", "Accounts payable", "vantagecold.example", 3, 3),
  cust("c13", "Harbour & Finch LLP", "Odile Marchand", "Office administrator", "harbourfinch.example", 0, 0),
  cust("c14", "Dunmore Brewing", "Elise Bram", "Operations director", "dunmorebrew.example", 3, 4),
  cust("c15", "Rosewell Dairy", "Tomas Reid", "Accounts payable", "rosewelldairy.example", 1, 1),
  cust("c16", "Calloway Steel", "Ines Okoye", "Finance manager", "callowaysteel.example", 2, 2),
];

const inv = (
  n: number,
  c: string,
  issued: string,
  due: string,
  dollars: number,
): Invoice => ({
  id: `i${n}`,
  number: `INV-${n}`,
  customerId: c,
  issuedOn: issued,
  dueOn: due,
  totalCents: Math.round(dollars * 100),
  version: 1,
});

export const invoices: Invoice[] = [
  inv(2041, "c01", "2026-07-15", "2026-08-14", 18400),
  inv(2056, "c02", "2026-08-23", "2026-09-22", 7250),
  inv(2063, "c03", "2026-09-02", "2026-10-02", 3180),
  inv(2018, "c04", "2026-06-30", "2026-07-30", 24900),
  inv(2072, "c05", "2026-08-30", "2026-09-29", 5600),
  inv(2029, "c06", "2026-08-06", "2026-09-05", 12000),
  inv(2080, "c07", "2026-09-10", "2026-10-10", 2940),
  inv(2085, "c08", "2026-09-25", "2026-10-25", 1260),
  inv(2011, "c09", "2026-07-29", "2026-08-28", 31750),
  { ...inv(2047, "c10", "2026-08-13", "2026-09-12", 6420), version: 2 },
  inv(2059, "c11", "2026-09-05", "2026-10-05", 9800),
  inv(2002, "c12", "2026-08-15", "2026-09-14", 15300),
  inv(2090, "c13", "2026-09-12", "2026-10-12", 4100),
  inv(2036, "c14", "2026-08-31", "2026-09-30", 8870),
  inv(1988, "c15", "2026-07-21", "2026-08-20", 6200),
  inv(1994, "c16", "2026-08-16", "2026-09-15", 11450),
];

const pay = (
  n: number,
  invoiceId: string,
  dollars: number,
  on: string,
  by = "J. Okafor",
  note?: string,
): Payment => ({
  id: `p${n}`,
  invoiceId,
  amountCents: Math.round(dollars * 100),
  receivedOn: on,
  recordedBy: by,
  idempotencyKey: `pay-${invoiceId}-${on}-${n}`,
  note,
});

export const payments: Payment[] = [
  pay(1, "i2029", 4000, "2026-09-25", "J. Okafor", "Wire, reference TG-0925"),
  pay(2, "i2047", 2000, "2026-10-17", "J. Okafor", "ACH, partial"),
  pay(3, "i2002", 15300, "2026-09-28", "J. Okafor", "Check 40817"),
  pay(4, "i1988", 6200, "2026-09-08", "J. Okafor", "ACH"),
  pay(5, "i1994", 11450, "2026-10-06", "R. Hollis", "Wire"),
];

const kase = (
  n: number,
  invoiceId: string,
  customerId: string,
  state: RecoveryCase["state"],
  o: Partial<RecoveryCase> = {},
): RecoveryCase => ({
  id: `k${n}`,
  invoiceId,
  customerId,
  state,
  version: 3,
  planVersion: 1,
  objective: "first_contact",
  lastOutboundOn: null,
  replyAwaiting: false,
  misses90: 0,
  openMiss: false,
  ...o,
});

export const cases: RecoveryCase[] = [
  kase(1, "i2041", "c01", "PROMISE_MISSED", {
    planVersion: 2,
    objective: "follow_up_missed_promise",
    lastOutboundOn: "2026-10-08",
    misses90: 1,
    openMiss: true,
  }),
  kase(2, "i2056", "c02", "AWAITING_CUSTOMER", {
    objective: "obtain_payment_date",
    lastOutboundOn: "2026-10-09",
    replyAwaiting: true,
  }),
  kase(3, "i2063", "c03", "AWAITING_APPROVAL", { objective: "first_contact" }),
  kase(4, "i2018", "c04", "DISPUTED", {
    planVersion: 2,
    objective: "collect_undisputed",
    lastOutboundOn: "2026-10-12",
  }),
  kase(5, "i2072", "c05", "DISPUTED", { objective: "resolve_dispute", lastOutboundOn: null }),
  kase(6, "i2029", "c06", "PROMISE_ACTIVE", { objective: "confirm_terms", lastOutboundOn: "2026-09-18" }),
  kase(7, "i2080", "c07", "AWAITING_CUSTOMER", { objective: "obtain_payment_date", lastOutboundOn: "2026-10-17" }),
  kase(8, "i2085", "c08", "MONITORING", { objective: "first_contact" }),
  kase(9, "i2011", "c09", "NEEDS_HUMAN", {
    planVersion: 3,
    objective: "human_review",
    lastOutboundOn: "2026-10-01",
    misses90: 2,
    needsHumanReason:
      "The customer's reply refers further correspondence to legal counsel, and this is the second missed promise within 90 days.",
  }),
  kase(10, "i2047", "c10", "CLARIFICATION_NEEDED", {
    planVersion: 2,
    objective: "confirm_terms",
    lastOutboundOn: "2026-10-10",
  }),
  kase(11, "i2059", "c11", "PAUSED", {
    objective: "obtain_payment_date",
    lastOutboundOn: "2026-10-12",
    pausedReason: "Customer says a wire left on 16 Oct. Holding reminders until the bank statement is checked.",
  }),
  kase(12, "i2002", "c12", "RESOLVED", { lastOutboundOn: "2026-09-22" }),
  kase(13, "i2090", "c13", "AWAITING_APPROVAL", { objective: "first_contact" }),
  kase(14, "i2036", "c14", "AWAITING_APPROVAL", {
    objective: "obtain_payment_date",
    planVersion: 1,
    lastOutboundOn: "2026-10-09",
  }),
  kase(15, "i1988", "c15", "RESOLVED"),
  kase(16, "i1994", "c16", "RESOLVED"),
];

const inst = (
  id: string,
  dollars: number,
  dueOn: string | null,
  received = 0,
  basis: "stated" | "derived" = "stated",
  basisNote?: string,
) => ({
  id,
  amountCents: Math.round(dollars * 100),
  dueOn,
  receivedCents: Math.round(received * 100),
  basis,
  basisNote,
});

export const commitments: Commitment[] = [
  {
    id: "cm1",
    invoiceId: "i2041",
    status: "approved",
    source: "reply_extraction",
    createdOn: "2026-09-16",
    evidence: "“We can do half on the 30th and the other half on the 28th of October.”",
    installments: [
      inst("cm1-1", 9200, "2026-09-30", 0, "derived", "“half” of $18,400.00, computed by the server"),
      inst("cm1-2", 9200, "2026-10-28", 0, "derived", "“the other half”, computed by the server"),
    ],
  },
  {
    id: "cm2",
    invoiceId: "i2056",
    status: "proposed",
    source: "reply_extraction",
    createdOn: "2026-10-18",
    evidence: "“$4,000 this Friday … and whatever is left by the end of next month.”",
    installments: [
      inst("cm2-1", 4000, "2026-10-23", 0, "derived", "“this Friday” from a message received Sun 18 Oct"),
      inst("cm2-2", 3250, null, 0, "derived", "“whatever is left” = $7,250.00 − $4,000.00; month precision, so undated"),
    ],
  },
  {
    id: "cm3",
    invoiceId: "i2029",
    status: "approved",
    source: "operator",
    createdOn: "2026-09-18",
    evidence: "Agreed by phone; confirmed in writing 18 Sep.",
    installments: [
      inst("cm3-1", 4000, "2026-09-25", 4000),
      inst("cm3-2", 4000, "2026-10-23", 0),
      inst("cm3-3", 4000, "2026-11-20", 0),
    ],
  },
  {
    id: "cm4",
    invoiceId: "i2047",
    status: "needs_clarification",
    source: "reply_extraction",
    createdOn: "2026-10-17",
    evidence: "“Sent $2,000 today, the rest at the end of the month.”",
    installments: [
      inst("cm4-1", 2000, "2026-10-17", 2000, "stated"),
      inst("cm4-2", 4420, null, 0, "derived", "“the rest”; “end of the month” is month precision, so undated"),
    ],
  },
  {
    id: "cm5",
    invoiceId: "i2036",
    status: "cancelled",
    source: "operator",
    createdOn: "2026-09-04",
    evidence: "Superseded by customer request; no installment came due.",
    installments: [inst("cm5-1", 8870, "2026-10-15", 0)],
  },
];

export const disputes: Dispute[] = [
  {
    id: "d1",
    invoiceId: "i2018",
    status: "investigating",
    amountCents: 650000,
    reasonCode: "pricing",
    reasonText: "Unit price on line 4 differs from the quoted price on Q-7731.",
    owner: "J. Okafor",
    openedOn: "2026-10-06",
    evidence: [
      { kind: "customer", label: "Customer email quoting Q-7731", ref: "comm c-k4-2" },
      { kind: "internal", label: "Sales note: price list updated 12 Jun", ref: "note n-118" },
      { kind: "document", label: "Quote Q-7731", ref: "doc q-7731.pdf" },
    ],
    missingDocs: ["Signed delivery receipt for line 4"],
  },
  {
    id: "d2",
    invoiceId: "i2072",
    status: "open",
    amountCents: null,
    reasonCode: "quality",
    reasonText: "Customer says part of the shipment arrived damaged and has not said how much.",
    owner: null,
    openedOn: "2026-10-15",
    evidence: [{ kind: "customer", label: "Customer reply, 15 Oct", ref: "comm c-k5-1" }],
    missingDocs: ["Photos of damage", "Count of affected units"],
  },
];

export const tasks: Task[] = [
  {
    id: "t1",
    caseId: "k1",
    kind: "missed_promise",
    title: "Installment of $9,200.00 not paid by 30 Sep",
    detail: "No payment is recorded against INV-2041 by the due date plus grace. Review the reminder proposed for this case.",
    dueOn: "2026-10-16",
    status: "open",
  },
  {
    id: "t2",
    caseId: "k2",
    kind: "decision",
    title: "Review the customer's reply and confirm or edit the proposed commitment",
    detail: "Reply received 18 Oct. Two installments extracted; the second has no date.",
    dueOn: "2026-10-19",
    status: "open",
  },
  {
    id: "t3",
    caseId: "k5",
    kind: "decision",
    title: "Set the disputed amount on INV-2072",
    detail: "Until an amount is set the whole invoice is held. Ask the customer for a unit count.",
    dueOn: "2026-10-20",
    status: "open",
  },
  {
    id: "t4",
    caseId: "k9",
    kind: "review",
    title: "Human review: customer referred correspondence to legal counsel",
    detail: "No draft was prepared. Decide whether to call the customer or close the case with a reason.",
    dueOn: "2026-10-19",
    status: "open",
  },
  {
    id: "t5",
    caseId: "k11",
    kind: "verify_payment",
    title: "Verify the 16 Oct wire claimed by Ostrander Textiles",
    detail: "Check the bank statement. If the wire arrived, record the payment; the case then resolves.",
    dueOn: "2026-10-20",
    status: "open",
  },
  {
    id: "t6",
    caseId: "k13",
    kind: "integration",
    title: "Resolve the uncertain send on INV-2090",
    detail: "The provider timed out after the request left. Check the Sent folder, then mark the step sent or not sent.",
    dueOn: "2026-10-19",
    status: "open",
  },
  {
    id: "t7",
    caseId: "k4",
    kind: "due",
    title: "Chase the signed delivery receipt for line 4",
    detail: "Needed as evidence before the dispute can be resolved.",
    dueOn: "2026-10-23",
    status: "open",
  },
  {
    id: "t8",
    caseId: "k10",
    kind: "due",
    title: "Clarification reply expected from Wexford Paper",
    detail: "Ask for an exact date for the remaining $4,420.00.",
    dueOn: "2026-10-22",
    status: "snoozed",
    snoozedUntil: "2026-10-21",
  },
];

/* ---------- steps ---------- */

const ORG_SIGN = "Accounts Receivable\nAlder & Quay Wholesale";

function snapFor(caseId: string, over: Partial<Snapshot> = {}): Snapshot {
  const k = cases.find((c) => c.id === caseId)!;
  const i = invoices.find((x) => x.id === k.invoiceId)!;
  const lc = liveCommitment(commitments, i.id);
  const ld = liveDispute(disputes, i.id);
  return makeSnapshot({
    balanceCents: balanceCents(i, payments),
    caseState: k.state,
    planVersion: k.planVersion,
    invoiceVersion: i.version,
    liveCommitment: lc?.id ?? null,
    liveDispute: ld?.id ?? null,
    lastReply: k.replyAwaiting ? "c-k2-2" : null,
    ...over,
  });
}

function draft(subject: string, body: string) {
  return { subject, body, origin: "ai" as const };
}

const base = (
  id: string,
  caseId: string,
  order: number,
  o: Partial<Step> & Pick<Step, "type" | "level" | "status" | "objective" | "rationale">,
): Step => ({
  id,
  caseId,
  planVersion: cases.find((c) => c.id === caseId)!.planVersion,
  order,
  evidence: [],
  ruleIds: [],
  trigger: "On approval",
  expected: "",
  alternative: "",
  escalation: "",
  draft: null,
  snapshot: null,
  contentHash: null,
  ...o,
});

const withDraft = (s: Step, snapOver: Partial<Snapshot> = {}): Step => ({
  ...s,
  snapshot: snapFor(s.caseId, snapOver),
  contentHash: s.draft ? contentHash(s.draft.subject, s.draft.body) : null,
});

export const steps: Step[] = [
  /* k1 Halvorsen: missed promise */
  withDraft(
    base("s1", "k1", 1, {
      type: "send_reminder",
      level: "L2",
      status: "proposed",
      objective: "follow_up_missed_promise",
      rationale:
        "The $9,200.00 installment due 30 Sep has no recorded payment. A single plain reminder that names the missed date and asks for a new date keeps the tone factual and leaves the next move with the customer.",
      evidence: ["Installment cm1-1 missed since 1 Oct", "Last outbound 8 Oct", "No payments recorded on INV-2041"],
      ruleIds: ["P-MISS-01", "P-LADDER-02", "P-TONE-01"],
      trigger: "Fires on approval",
      expected: "A reply with a new date, or a payment recorded within 7 days",
      alternative: "Create a call task for the account owner",
      escalation: "No reply after the wait: request human review",
      proposedAt: "2026-10-17 10:10",
      expiresAt: "2026-10-20 10:10",
      draft: draft(
        "Invoice INV-2041: installment due 30 September not received",
        "Hello Ingrid,\n\nOn 16 September we agreed to receive $9,200.00 against invoice INV-2041 by 30 September, with the remaining $9,200.00 by 28 October. We have no payment recorded for the first installment.\n\nIf it has been sent, please tell us the date and reference so we can match it. If not, could you confirm the date we can expect it?\n\nThank you,\n" +
          ORG_SIGN,
      ),
    }),
  ),
  base("s2", "k1", 2, {
    type: "wait_until",
    level: "L0",
    status: "planned",
    objective: "follow_up_missed_promise",
    rationale: "Give the customer five days to answer before anything further is proposed.",
    ruleIds: ["P-LADDER-03"],
    trigger: "5 days after the reminder is sent",
    expected: "Reply or payment",
  }),
  base("s3", "k1", 3, {
    type: "request_human_review",
    level: "L0",
    status: "planned",
    objective: "human_review",
    rationale: "After the last ladder step the case goes to a person, never to a stronger message.",
    ruleIds: ["P-LADDER-04", "P-ESC-02"],
    trigger: "No response after the wait",
    expected: "An operator decides the next step",
  }),

  /* k2 Brightwell: reply analysis -> confirm commitment */
  withDraft(
    base("s4", "k2", 1, {
      type: "confirm_commitment",
      level: "L1",
      status: "proposed",
      objective: "obtain_payment_date",
      rationale:
        "The reply gives one exact date and one undated remainder. The proposed commitment binds only after an operator confirms it; until then it has no scheduling effect.",
      evidence: ["Reply of 18 Oct, quotes verified", "cm2 proposed, installment 2 undated"],
      ruleIds: ["P-PROM-01", "P-PROM-04"],
      trigger: "Operator confirms",
      expected: "Commitment becomes approved; one task per dated installment",
      alternative: "Send a clarification request for the undated remainder",
      escalation: "Conflicting promises: request human review",
      proposedAt: "2026-10-18 16:20",
      expiresAt: "2026-10-21 16:20",
    }),
  ),

  /* k3 Okonkwo & Reyes: first contact */
  withDraft(
    base("s5", "k3", 1, {
      type: "send_reminder",
      level: "L2",
      status: "proposed",
      objective: "first_contact",
      rationale:
        "The invoice is 17 days past due and has never been contacted from the system. The first step on the ladder is a friendly reminder that asks for either a payment date or the date it was paid.",
      evidence: [
        "INV-2063 due 2 Oct, 17 days overdue",
        "No outbound message recorded",
        "No commitment, dispute or open task",
      ],
      ruleIds: ["P-LADDER-01", "P-TONE-01", "P-FIRST-01"],
      trigger: "Fires on approval",
      expected: "A reply or a payment recorded within 5 days",
      alternative: "Create a call task for the account owner",
      escalation: "No response after the second reminder: request human review",
      proposedAt: "2026-10-19 08:05",
      expiresAt: "2026-10-22 08:05",
      draft: draft(
        "Invoice INV-2063: $3,180.00 past due since 2 October",
        "Hello Priya,\n\nOur records show invoice INV-2063 for $3,180.00, due on 2 October 2026, is still open. If it has already been paid, please tell us the payment date and we will update our records.\n\nIf it has not, could you let us know when we can expect payment? A copy of the invoice is attached for reference.\n\nThank you,\n" +
          ORG_SIGN,
      ),
    }),
  ),
  base("s6", "k3", 2, {
    type: "wait_until",
    level: "L0",
    status: "planned",
    objective: "first_contact",
    rationale: "Wait five days for a reply before the firm reminder.",
    ruleIds: ["P-LADDER-03"],
    trigger: "5 days after the first reminder is sent",
  }),
  base("s7", "k3", 3, {
    type: "send_reminder",
    level: "L2",
    status: "planned",
    objective: "obtain_payment_date",
    rationale: "A firm reminder without threats, only if there is still no response.",
    ruleIds: ["P-LADDER-02"],
    trigger: "No response after the wait",
  }),

  /* k4 Pinecrest: undisputed request + L3 adjustment */
  withDraft(
    base("s8", "k4", 1, {
      type: "send_undisputed_request",
      level: "L2",
      status: "proposed",
      objective: "collect_undisputed",
      rationale:
        "The customer disputes $6,500.00 of $24,900.00. The remaining $18,400.00 is not in dispute and is 81 days overdue. A separate request for that part is held for an operator to confirm.",
      evidence: ["Dispute d1: $6,500.00 on line 4", "Collectible balance $18,400.00", "Dispute acknowledged 12 Oct"],
      ruleIds: ["P-DISP-03", "P-TONE-01"],
      trigger: "Operator approves",
      expected: "Payment or a date for the undisputed amount",
      alternative: "Create a call task for the account owner",
      escalation: "Customer disputes the undisputed part: request human review",
      proposedAt: "2026-10-17 15:30",
      expiresAt: "2026-10-20 15:30",
      draft: draft(
        "Invoice INV-2018: undisputed balance of $18,400.00",
        "Hello Marcus,\n\nThank you for your note about line 4. We are reviewing it against quote Q-7731 and will come back to you separately.\n\nThe remaining $18,400.00 on invoice INV-2018 is not part of that question. Could you confirm when we can expect payment of that amount?\n\nThank you,\n" +
          ORG_SIGN,
      ),
    }),
  ),
  base("s9", "k4", 2, {
    type: "apply_adjustment",
    level: "L3",
    status: "planned",
    objective: "resolve_dispute",
    rationale:
      "If the dispute is resolved as upheld or partially upheld, the credit is applied only through an owner-approved adjustment. Nothing changes the balance until then.",
    ruleIds: ["P-DISP-07", "P-L3-01"],
    trigger: "Dispute resolved with a money effect",
    expected: "Balance reduced by the approved credit; plan recomputed",
  }),

  /* k5 Meridian: dispute ack */
  withDraft(
    base("s10", "k5", 1, {
      type: "send_dispute_ack",
      level: "L2",
      status: "proposed",
      objective: "resolve_dispute",
      rationale:
        "The customer reports damage but gives no quantity. Acknowledge, ask for photographs and a unit count, and hold all reminders on the whole invoice.",
      evidence: ["Dispute d2 open, amount unknown", "Reply of 15 Oct"],
      ruleIds: ["P-DISP-01", "P-DISP-02"],
      trigger: "Operator approves",
      expected: "Photographs and a unit count within 5 days",
      alternative: "Create a call task",
      escalation: "No evidence after 10 days: request human review",
      proposedAt: "2026-10-16 09:40",
      expiresAt: "2026-10-19 09:40",
      draft: draft(
        "Invoice INV-2072: your note about damaged goods",
        "Hello Lucia,\n\nThank you for letting us know. We have paused reminders on invoice INV-2072 while we look into it.\n\nTo move this forward, could you send photographs of the damage and the number of units affected? Once we have that, we will confirm how it affects the invoice.\n\nThank you,\n" +
          ORG_SIGN,
      ),
    }),
  ),

  /* k10 Wexford: approved step that went stale after a payment */
  withDraft(
    base("s11", "k10", 1, {
      type: "send_clarification",
      level: "L2",
      status: "approved",
      objective: "confirm_terms",
      rationale:
        "The reply says the rest will be paid at the end of the month. That is month precision, so no date is assumed; ask for an exact date.",
      evidence: ["Reply of 17 Oct", "Commitment cm4 needs clarification"],
      ruleIds: ["P-PROM-03", "P-CLAR-01"],
      trigger: "Fires on approval",
      expected: "An exact date for the remainder",
      alternative: "Create a call task",
      escalation: "Two unclear answers: request human review",
      proposedAt: "2026-10-16 14:00",
      expiresAt: "2026-10-19 14:00",
      decidedBy: "J. Okafor",
      decidedAt: "2026-10-16 14:12",
      draft: draft(
        "Invoice INV-2047: date for the remaining $6,420.00",
        "Hello Gareth,\n\nThanks for your message. To record the payment plan for invoice INV-2047, could you tell us the exact date we should expect the remaining $6,420.00?\n\nThank you,\n" +
          ORG_SIGN,
      ),
    }),
    // The approval was bound to the balance before the 17 Oct payment.
    { balanceCents: 642000, invoiceVersion: 1, caseState: "AWAITING_APPROVAL", planVersion: 2 },
  ),

  /* k13 Harbour & Finch: uncertain send */
  withDraft(
    base("s12", "k13", 1, {
      type: "send_reminder",
      level: "L2",
      status: "uncertain",
      objective: "first_contact",
      rationale: "First contact on a 7-day-overdue invoice.",
      evidence: ["INV-2090 due 12 Oct"],
      ruleIds: ["P-LADDER-01", "P-FIRST-01"],
      trigger: "Fires on approval",
      expected: "A reply or payment within 5 days",
      alternative: "Create a call task",
      escalation: "Uncertain outcomes are never re-sent automatically",
      proposedAt: "2026-10-19 08:40",
      expiresAt: "2026-10-22 08:40",
      decidedBy: "J. Okafor",
      decidedAt: "2026-10-19 09:29",
      executedAt: "2026-10-19 09:30",
      mode: "live",
      draft: draft(
        "Invoice INV-2090: $4,100.00 past due since 12 October",
        "Hello Odile,\n\nOur records show invoice INV-2090 for $4,100.00, due on 12 October 2026, is still open. If it has been paid, please tell us the payment date and we will update our records.\n\nIf not, could you let us know when we can expect payment?\n\nThank you,\n" +
          ORG_SIGN,
      ),
    }),
  ),

  /* k14 Dunmore: second ladder step */
  withDraft(
    base("s13", "k14", 1, {
      type: "send_reminder",
      level: "L2",
      status: "proposed",
      objective: "obtain_payment_date",
      rationale:
        "The first reminder went out on 9 Oct and the five-day wait has passed with no reply. This is the firm reminder, still without threats.",
      evidence: ["Reminder sent 9 Oct, no reply", "INV-2036 due 30 Sep, 19 days overdue"],
      ruleIds: ["P-LADDER-02", "P-TONE-02"],
      trigger: "Wait of 5 days elapsed 14 Oct",
      expected: "A date or a payment within 5 days",
      alternative: "Create a call task",
      escalation: "No response after this step: request human review",
      proposedAt: "2026-10-18 14:20",
      expiresAt: "2026-10-21 14:20",
      draft: draft(
        "Invoice INV-2036: second notice, $8,870.00 past due",
        "Hello Elise,\n\nWe wrote on 9 October about invoice INV-2036 for $8,870.00, due on 30 September 2026, and have not yet heard back.\n\nCould you confirm the date we can expect payment, or tell us if there is a question about the invoice we can help with?\n\nThank you,\n" +
          ORG_SIGN,
      ),
    }),
  ),

  /* k9 Castellan: human review, already executed */
  base("s14", "k9", 1, {
    type: "request_human_review",
    level: "L0",
    status: "executed",
    objective: "human_review",
    rationale:
      "The reply mentions legal counsel and this is the second miss within 90 days. No customer message is drafted; a person decides.",
    evidence: ["Reply of 17 Oct", "Two missed installments within 90 days"],
    ruleIds: ["P-ESC-01", "P-ESC-03"],
    trigger: "Immediate",
    expected: "An operator decides",
    executedAt: "2026-10-17 11:02",
  }),
];

/* ---------- communications ---------- */

export const communications: Communication[] = [
  {
    id: "c-k1-1",
    caseId: "k1",
    dir: "out",
    at: "2026-10-08 09:15",
    subject: "Invoice INV-2041: reminder",
    body: "Hello Ingrid,\n\nThis is a reminder that invoice INV-2041 for $18,400.00 is past due. Could you confirm when payment will be made?\n\nThank you,\nAccounts Receivable",
    status: "simulated",
  },
  {
    id: "c-k1-2",
    caseId: "k1",
    dir: "in",
    at: "2026-09-16 14:48",
    subject: "Re: Invoice INV-2041",
    body: "Hi, we can do half on the 30th and the other half on the 28th of October. Apologies for the delay, we had a cash timing issue.\n\nIngrid",
    status: "received",
  },
  {
    id: "c-k2-1",
    caseId: "k2",
    dir: "out",
    at: "2026-10-09 10:02",
    subject: "Invoice INV-2056: reminder",
    body: "Hello Dana,\n\nOur records show invoice INV-2056 for $7,250.00, due 22 September, is still open. Could you confirm when we can expect payment?\n\nThank you,\nAccounts Receivable",
    status: "simulated",
  },
  {
    id: "c-k2-2",
    caseId: "k2",
    dir: "in",
    at: "2026-10-18 16:12",
    subject: "Re: Invoice INV-2056: reminder",
    body: "Hi, thanks for the nudge. We can send $4,000 this Friday and whatever is left by the end of next month. Let me know if that works.\n\nDana",
    status: "received",
    analysis: {
      intents: ["Partial-payment commitment"],
      confidence: "high",
      fields: [
        { label: "Installment 1 amount", value: "$4,000.00", quote: "$4,000", status: "ok" },
        {
          label: "Installment 1 date",
          value: "Fri 23 Oct 2026",
          quote: "this Friday",
          status: "derived",
          note: "Resolved by the server against the received date, Sun 18 Oct, in America/New_York",
        },
        {
          label: "Installment 2 amount",
          value: "$3,250.00",
          quote: "whatever is left",
          status: "derived",
          note: "Computed by the server: $7,250.00 − $4,000.00",
        },
        {
          label: "Installment 2 date",
          value: "Undated",
          quote: "the end of next month",
          status: "rejected",
          note: "Month precision is never turned into a date",
        },
      ],
      ambiguities: ["“End of next month” has no exact day."],
      missing: ["Exact date for the second installment"],
      recommended: "Confirm the first installment; request a date for the remainder.",
      validation: [
        { rule: "Schema", result: "pass", detail: "Strict types, no unknown keys" },
        { rule: "Evidence", result: "pass", detail: "Every quote is a substring of the message" },
        { rule: "Amounts and currency", result: "pass", detail: "Sum $7,250.00 does not exceed the collectible balance" },
        { rule: "Dates", result: "flag", detail: "One date resolved by the server; one left undated" },
        { rule: "References", result: "pass", detail: "No other invoice numbers mentioned" },
        { rule: "Injection screen", result: "pass", detail: "No instruction-like phrases" },
      ],
      decision: "pending",
    },
  },
  {
    id: "c-k4-1",
    caseId: "k4",
    dir: "in",
    at: "2026-10-06 11:20",
    subject: "Re: Invoice INV-2018",
    body: "Marcus here. Line 4 is priced above what we were quoted (Q-7731). We are not paying that part until it is corrected. $6,500 is the difference.\n",
    status: "received",
  },
  {
    id: "c-k4-2",
    caseId: "k4",
    dir: "out",
    at: "2026-10-12 09:50",
    subject: "Invoice INV-2018: your note about line 4",
    body: "Hello Marcus,\n\nThank you for your note. We have opened a review of line 4 against quote Q-7731 and will confirm the outcome.\n\nAccounts Receivable",
    status: "simulated",
  },
  {
    id: "c-k5-1",
    caseId: "k5",
    dir: "in",
    at: "2026-10-15 13:05",
    subject: "Re: Invoice INV-2072",
    body: "Some of the boxes in this shipment came in crushed. We will not pay until we sort that out.\n",
    status: "received",
  },
  {
    id: "c-k7-1",
    caseId: "k7",
    dir: "out",
    at: "2026-10-17 10:30",
    subject: "Invoice INV-2080: reminder",
    body: "Hello Sam,\n\nOur records show invoice INV-2080 for $2,940.00, due 10 October, is still open. Could you confirm when we can expect payment?\n\nAccounts Receivable",
    status: "simulated",
  },
  {
    id: "c-k9-1",
    caseId: "k9",
    dir: "in",
    at: "2026-10-17 10:41",
    subject: "Re: Invoice INV-2011",
    body: "Please direct any further correspondence on this matter to our legal counsel. We dispute the basis on which these amounts are being pursued.\n\nB. Holloway",
    status: "received",
  },
  {
    id: "c-k10-1",
    caseId: "k10",
    dir: "in",
    at: "2026-10-17 15:04",
    subject: "Re: Invoice INV-2047",
    body: "Sent $2,000 today, the rest at the end of the month.\n\nGareth",
    status: "received",
  },
  {
    id: "c-k11-1",
    caseId: "k11",
    dir: "in",
    at: "2026-10-16 17:22",
    subject: "Re: Invoice INV-2059",
    body: "Our bank sent a wire for the full amount this afternoon. You should see it Monday or Tuesday.\n\nNoor",
    status: "received",
    analysis: {
      intents: ["Payment already made"],
      confidence: "medium",
      fields: [
        { label: "Payment claim", value: "Wire, full amount, sent 16 Oct", quote: "sent a wire for the full amount this afternoon", status: "ok" },
        { label: "Expected arrival", value: "Mon 19 or Tue 20 Oct", quote: "Monday or Tuesday", status: "derived", note: "Advisory only; no balance changes on a claim" },
      ],
      ambiguities: [],
      missing: ["Wire reference"],
      recommended: "Hold reminders; verify against the bank statement.",
      validation: [
        { rule: "Schema", result: "pass", detail: "Strict types, no unknown keys" },
        { rule: "Evidence", result: "pass", detail: "Every quote is a substring of the message" },
        { rule: "Amounts and currency", result: "pass", detail: "No amount parsed; the claim covers the full balance" },
        { rule: "Injection screen", result: "pass", detail: "No instruction-like phrases" },
      ],
      decision: "confirmed",
    },
  },
  {
    id: "c-k14-1",
    caseId: "k14",
    dir: "out",
    at: "2026-10-09 09:48",
    subject: "Invoice INV-2036: reminder",
    body: "Hello Elise,\n\nOur records show invoice INV-2036 for $8,870.00, due 30 September, is still open. Could you confirm when we can expect payment?\n\nAccounts Receivable",
    status: "simulated",
  },
];

/* ---------- audit ---------- */

const A = (
  at: string,
  actor: string,
  actorType: AuditDraft["actorType"],
  action: string,
  entity: string,
  caseId: string | undefined,
  extra: Partial<AuditDraft> = {},
): AuditDraft => ({ at, actor, actorType, action, entity, caseId, result: "ok", ...extra });

const rawAudit: AuditDraft[] = [
  A("2026-10-05 09:00", "J. Okafor", "user", "invoices.import", "import imp-0127", undefined, { ref: "sha256 9c1e…a07d, 16 rows" }),
  A("2026-10-06 11:21", "system", "system", "communication.ingest", "comm c-k4-1", "k4", { ref: "provider id unique" }),
  A("2026-10-06 11:21", "ai", "ai", "reply.analyze", "comm c-k4-1", "k4", { to: "dispute proposed" }),
  A("2026-10-06 11:30", "J. Okafor", "user", "dispute.open", "dispute d1", "k4", { from: "proposed", to: "open" }),
  A("2026-10-06 11:30", "system", "system", "case.transition", "case k4", "k4", { from: "AWAITING_CUSTOMER", to: "DISPUTED" }),
  A("2026-10-12 09:49", "J. Okafor", "user", "step.approve", "step c-k4-ack", "k4", { ref: "content 5b21…e0c4" }),
  A("2026-10-12 09:50", "system", "system", "step.execute", "step c-k4-ack", "k4", { ref: "simulated send" }),
  A("2026-10-15 13:06", "system", "system", "communication.ingest", "comm c-k5-1", "k5"),
  A("2026-10-15 13:06", "ai", "ai", "reply.analyze", "comm c-k5-1", "k5", { to: "dispute proposed, amount unknown" }),
  A("2026-10-15 13:20", "J. Okafor", "user", "dispute.open", "dispute d2", "k5", { from: "proposed", to: "open" }),
  A("2026-10-15 13:20", "system", "system", "case.transition", "case k5", "k5", { from: "AWAITING_CUSTOMER", to: "DISPUTED" }),
  A("2026-10-16 14:12", "J. Okafor", "user", "step.approve", "step s11", "k10", { ref: "content 77af…19d2" }),
  A("2026-10-17 11:02", "system", "system", "case.transition", "case k9", "k9", { from: "PROMISE_ACTIVE", to: "NEEDS_HUMAN" }),
  A("2026-10-17 15:30", "system", "system", "recommendation.create", "plan v2 k4", "k4", { ref: "trigger undisputed-18400" }),
  A("2026-10-17 16:45", "J. Okafor", "user", "payment.record", "payment p2", "k10", { ref: "$2,000.00, key pay-i2047-2026-10-17-2" }),
  A("2026-10-17 16:45", "system", "system", "step.stale", "step s11", "k10", { from: "approved", to: "stale", ref: "balance and invoice version drifted" }),
  A("2026-10-18 16:12", "system", "system", "communication.ingest", "comm c-k2-2", "k2"),
  A("2026-10-18 16:12", "ai", "ai", "reply.analyze", "comm c-k2-2", "k2", { to: "partial commitment proposed" }),
  A("2026-10-19 06:12", "system", "system", "tasks.evaluate", "evaluator run", undefined, { ref: "host cron, 3 tasks created" }),
  A("2026-10-19 09:29", "J. Okafor", "user", "step.approve", "step s12", "k13", { ref: "content c3f0…8a11" }),
  A("2026-10-19 09:30", "system", "system", "step.execute", "step s12", "k13", { from: "executing", to: "uncertain", ref: "provider timeout after request sent" }),
];

export const seedAudit: AuditEvent[] = rawAudit.reduce<AuditEvent[]>((log, e) => appendAudit(log, e), []);
