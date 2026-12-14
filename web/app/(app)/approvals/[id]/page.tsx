"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { actions, allCases, currentSnapshot, useStore } from "@/lib/store";
import { SNAPSHOT_FIELDS, STEP_LABEL, OBJECTIVE_LABEL, lintDraft, contentHash, isCustomerFacing } from "@/lib/logic";
import { dateLabel, money, stampLabel, NOW_STAMP } from "@/lib/format";
import { EmptyState, LevelChip, Section, Shape, StateGate, StepTag, useHydrated, useToast } from "@/components/ui";
import type { Snapshot } from "@/lib/types";

const REASONS = [
  ["wrong_amount", "Amount or balance is wrong"],
  ["wrong_tone", "Tone is not right for this customer"],
  ["contacted_elsewhere", "Customer was contacted another way"],
  ["not_now", "Not the right time"],
  ["other", "Other (add a note)"],
];

function fmt(key: keyof Snapshot, v: unknown): string {
  if (v === null || v === undefined) return "none";
  if (key === "balanceCents") return money(v as number);
  return String(v);
}

function hoursLeft(exp?: string) {
  if (!exp) return null;
  const a = new Date(NOW_STAMP.replace(" ", "T") + ":00Z").getTime();
  const b = new Date(exp.replace(" ", "T") + ":00Z").getTime();
  return Math.round((b - a) / 3_600_000);
}

export default function ApprovalPanel() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const ready = useHydrated();
  const toast = useToast();
  const views = allCases(s);
  const v = views.find((x) => x.steps.some((st) => st.id === id));
  const st = v?.steps.find((x) => x.id === id);

  const [edit, setEdit] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");

  if (!v || !st) {
    return (
      <div className="page">
        <EmptyState title="Approval not found" action={<Link href="/approvals" className="btn">Back to approvals</Link>}>
          This step does not exist or has been removed.
        </EmptyState>
      </div>
    );
  }

  const live = currentSnapshot(s, v.kase.id);
  const eff = st.effective;
  const canDecide = eff === "proposed";
  const needsOwner = st.level === "L3" && s.role !== "owner";
  const bufferChecks = edit ? lintDraft(subject, body, st.allowedCents) : st.checks;
  const failing = st.checks.some((c) => !c.pass);
  const left = hoursLeft(st.expiresAt);
  const dirty = edit && st.draft && (subject !== st.draft.subject || body !== st.draft.body);

  const run = (r: ReturnType<typeof actions.approveStep>) => toast(r.ok ? (r.message ?? "Done.") : r.error, r.ok ? "ok" : "err");

  return (
    <div className="page">
      <nav aria-label="Breadcrumb" className="text-xs text-ink-2 mb-3">
        <Link href="/approvals" className="underline">Approvals</Link>
        <span className="mx-1.5">/</span>
        <Link href={`/cases/${v.kase.id}`} className="underline">{v.customer.name}</Link>
        <span className="mx-1.5">/</span>
        {STEP_LABEL[st.type]}
      </nav>

      <header className="flex flex-wrap items-end justify-between gap-6 border-b-2 border-ink pb-4">
        <div>
          <h1 className="text-xl leading-tight">{STEP_LABEL[st.type]}</h1>
          <p className="mt-1 text-ink-2">
            {v.customer.name} · {v.invoice.number} · outstanding {money(v.balance)} · {OBJECTIVE_LABEL[st.objective]}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
            <StepTag s={eff} />
            <LevelChip level={st.level} />
            {left !== null && canDecide && <span className="text-ink-2">Expires in {left} h ({stampLabel(st.expiresAt!)})</span>}
          </div>
        </div>
        {canDecide && (
          <div className="flex items-center gap-2 no-print">
            <button className="btn btn-danger" onClick={() => setRejecting(!rejecting)}>
              Reject
            </button>
            {isCustomerFacing(st.type) && (
              <button
                className="btn"
                onClick={() => {
                  setSubject(st.draft!.subject);
                  setBody(st.draft!.body);
                  setEdit(!edit);
                }}
              >
                {edit ? "Stop editing" : "Edit draft"}
              </button>
            )}
            <button
              className="btn btn-primary"
              disabled={failing || needsOwner || s.role === "viewer" || !!dirty}
              onClick={() => run(actions.approveStep(st.id))}
              title={needsOwner ? "Owner approval required" : undefined}
            >
              {st.level === "L1" ? "Confirm" : st.level === "L3" ? "Approve as owner" : "Approve and send"}
            </button>
          </div>
        )}
      </header>

      <StateGate loaded={ready} what="This approval" rows={5}>
        {/* mode banner */}
        {isCustomerFacing(st.type) && (
          <div className="note note-ink mt-4">
            <Shape kind="square-open" />
            <p>
              <span className="font-semibold">Simulated mode.</span> Gmail send is not connected. Approving records the message as sent in simulated mode, watermarked, and it is never marked verified. Nothing reaches the customer.
            </p>
          </div>
        )}
        {needsOwner && canDecide && (
          <div className="note mt-3">
            <p>
              <span className="font-semibold">Owner approval required (L3).</span> This step changes money. Use the role selector in the top bar to act as the owner. In a single-user setup one person may hold both roles; real separation of duties needs two users.
            </p>
          </div>
        )}

        {/* stale */}
        {eff === "stale" && (
          <div className="mt-4 border border-ink">
            <div className="border-b border-ink bg-wash px-4 py-2.5 flex items-center gap-2">
              <Shape kind="diamond" />
              <p className="font-semibold">This approval is stale. It cannot execute.</p>
            </div>
            <div className="px-4 py-3">
              <p className="max-w-[78ch]">
                {st.staleDiff.length > 0
                  ? "The facts this approval was bound to have changed. The server revalidates immediately before sending and refuses stale approvals. The draft is kept; renew it on the current facts and approve again."
                  : "This approval expired after 72 hours. Renew it to approve again."}
              </p>
              {st.staleDiff.length > 0 && (
                <table className="tbl mt-3 max-w-[640px]">
                  <thead>
                    <tr>
                      <th>Bound fact</th>
                      <th>When approved</th>
                      <th>Now</th>
                    </tr>
                  </thead>
                  <tbody>
                    {st.staleDiff.map((d) => (
                      <tr key={d.key}>
                        <td>{d.label}</td>
                        <td className="text-ink-2 line-through decoration-1">{fmt(d.key, d.was)}</td>
                        <td className="font-semibold">{fmt(d.key, d.now)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <button
                className="btn btn-primary mt-4"
                disabled={s.role === "viewer"}
                onClick={() => {
                  const r = actions.renewStep(st.id);
                  toast(r.ok ? (r.message ?? "Renewed.") : r.error, r.ok ? "ok" : "err");
                }}
              >
                Renew on current facts
              </button>
            </div>
          </div>
        )}

        {/* uncertain */}
        {eff === "uncertain" && (
          <div className="note note-risk mt-4" role="alert">
            <Shape kind="triangle" risk />
            <div>
              <p className="font-semibold text-risk">Uncertain send. It will not be re-sent automatically.</p>
              <p className="mt-1 max-w-[78ch]">
                The request left at {stampLabel(st.executedAt!)} but the provider timed out before confirming. The message may or may not have been delivered. Check the Sent folder (or probe by Message-ID), then tell the system what happened.
              </p>
              <div className="mt-3 flex gap-2">
                <button className="btn" onClick={() => run(actions.resolveUncertain(st.id, "sent"))}>
                  It was sent
                </button>
                <button className="btn" onClick={() => run(actions.resolveUncertain(st.id, "not_sent"))}>
                  It was not sent
                </button>
              </div>
              <p className="hint mt-2">“Not sent” returns the step to proposed and needs a fresh approval.</p>
            </div>
          </div>
        )}

        {eff === "executed" && (
          <div className="note mt-4">
            <Shape kind="square" />
            <p>
              <span className="font-semibold">Executed</span> {st.executedAt && stampLabel(st.executedAt)}
              {st.decidedBy && <> · approved by {st.decidedBy}</>}
              {st.mode === "simulated" || isCustomerFacing(st.type) ? " · simulated, not verified" : ""}.
            </p>
          </div>
        )}
        {eff === "rejected" && (
          <div className="note mt-4">
            <Shape kind="cross" />
            <p>
              <span className="font-semibold">Rejected</span> by {st.decidedBy}. Reason: {st.rejectReason}. An identical draft is not regenerated for 24 hours.
            </p>
          </div>
        )}

        {rejecting && canDecide && (
          <form
            className="border border-risk p-4 mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              const r = actions.rejectStep(st.id, code, note);
              if (r.ok) {
                toast(r.message ?? "Rejected.");
                setRejecting(false);
              } else setErr(r.error);
            }}
          >
            <p className="font-semibold text-risk">Reject this step</p>
            <div className="grid gap-3 md:grid-cols-2 mt-3 max-w-[760px]">
              <div className="field">
                <label htmlFor="rc">Reason code</label>
                <select id="rc" className="select" value={code} onChange={(e) => setCode(e.target.value)} aria-invalid={!!err}>
                  <option value="">Choose a reason</option>
                  {REASONS.map(([k, l]) => (
                    <option key={k} value={k}>{l}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="rn">Note</label>
                <input id="rn" className="input" value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
            </div>
            {err && <p className="err mt-2" role="alert">{err}</p>}
            <div className="mt-3 flex gap-2">
              <button className="btn btn-danger" type="submit">Reject step</button>
              <button className="btn" type="button" onClick={() => setRejecting(false)}>Cancel</button>
            </div>
          </form>
        )}

        <div className="grid gap-x-12 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div>
            {st.draft ? (
              <Section title="Message" aside={st.draft.origin === "template" ? "Template fallback" : "Drafted by the model, linted by code"}>
                {edit && canDecide ? (
                  <div className="pt-3">
                    <div className="field">
                      <label htmlFor="subj">Subject</label>
                      <input id="subj" className="input" value={subject} onChange={(e) => setSubject(e.target.value)} />
                    </div>
                    <div className="field mt-3">
                      <label htmlFor="body">Body</label>
                      <textarea id="body" className="textarea" rows={13} value={body} onChange={(e) => setBody(e.target.value)} />
                      <span className="hint">
                        {body.length} of 1,200 characters. Amounts must match case facts. Saving relints the draft and rebinds the approval to the new content hash.
                      </span>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button
                        className="btn btn-primary"
                        disabled={!dirty}
                        onClick={() => {
                          const r = actions.editDraft(st.id, subject, body);
                          if (r.ok) {
                            toast("Saved. Checks re-run and the approval is rebound to the new content.");
                            setEdit(false);
                          } else toast(r.error, "err");
                        }}
                      >
                        Save edits
                      </button>
                      <button className="btn" onClick={() => setEdit(false)}>Discard</button>
                    </div>
                  </div>
                ) : (
                  <article className="mt-4 border border-line relative" aria-label="Draft preview">
                    <div className="border-b border-line-soft px-5 py-3 bg-wash">
                      <p className="text-xs text-ink-2">To {v.customer.contact} · {v.customer.email}</p>
                      <p className="font-semibold mt-0.5">{st.draft.subject}</p>
                    </div>
                    <pre className="whitespace-pre-wrap font-[inherit] px-5 py-4 leading-relaxed max-w-[66ch]">{st.draft.body}</pre>
                    {isCustomerFacing(st.type) && (
                      <div className="border-t border-line-soft px-5 py-2 text-xs text-ink-2 flex items-center gap-2">
                        <Shape kind="square-open" />
                        Simulated send: this message will carry a visible watermark and is never marked verified.
                      </div>
                    )}
                  </article>
                )}

                <div className="mt-5">
                  <p className="font-semibold mb-1.5">
                    Checks {edit ? "on the edited text" : "passed by the server"}
                  </p>
                  <ul className="divide-y divide-line-soft border-y border-line-soft">
                    {bufferChecks.map((c) => (
                      <li key={c.label} className="py-2 flex gap-3 items-baseline">
                        <span className={`inline-flex items-center gap-1.5 w-[64px] flex-none font-medium ${c.pass ? "" : "text-risk"}`}>
                          <Shape kind={c.pass ? "square" : "triangle"} risk={!c.pass} />
                          {c.pass ? "Pass" : "Fail"}
                        </span>
                        <span className="font-medium w-[210px] flex-none">{c.label}</span>
                        <span className="text-ink-2">{c.detail}</span>
                      </li>
                    ))}
                  </ul>
                  {st.contentHash && (
                    <p className="mt-3 text-xs text-ink-2">
                      Approval is bound to content hash <span className="mono text-ink">{edit && dirty ? contentHash(subject, body) : st.contentHash}</span>. Any edit changes the hash and needs renewed approval.
                    </p>
                  )}
                </div>
              </Section>
            ) : (
              <Section title="What this step does">
                <p className="py-4 max-w-[62ch]">
                  {st.type === "confirm_commitment"
                    ? "Confirming binds the proposed installments. Until then the commitment has no scheduling effect. Review the extracted terms and their evidence on the case."
                    : st.type === "apply_adjustment"
                      ? "Applies an owner-approved credit to the invoice. This is the only way a dispute outcome changes a balance, and it is recorded as an adjustment with an approver."
                      : "An internal step with no customer-facing message."}
                </p>
                <Link href={`/cases/${v.kase.id}${st.type === "confirm_commitment" ? "/commitments" : st.type === "apply_adjustment" ? "/dispute" : ""}`} className="btn btn-sm">
                  Open on the case
                </Link>
              </Section>
            )}
          </div>

          <div>
            <Section title="Why this step">
              <p className="pt-3 max-w-[60ch]">{st.rationale}</p>
              <p className="font-semibold mt-4 mb-1">Evidence</p>
              <ul className="list-disc pl-4 text-ink-2">
                {st.evidence.map((e) => <li key={e}>{e}</li>)}
              </ul>
              <p className="mt-3 text-xs text-ink-2">
                Rules fired: {st.ruleIds.map((r) => <span key={r} className="mono mr-2">{r}</span>)}
              </p>
              <dl className="kv mt-4">
                <dt>Trigger</dt>
                <dd>{st.trigger}</dd>
                <dt>Expected outcome</dt>
                <dd>{st.expected || "–"}</dd>
                <dt>Alternative</dt>
                <dd>{st.alternative || "–"}</dd>
                <dt>Escalation</dt>
                <dd>{st.escalation || "–"}</dd>
              </dl>
            </Section>

            <Section title="What this approval is bound to" aside="Any drift makes it stale">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Fact</th>
                    <th>At approval</th>
                    <th>Now</th>
                  </tr>
                </thead>
                <tbody>
                  {SNAPSHOT_FIELDS.map((f) => {
                    const was = st.snapshot ? st.snapshot[f.key] : undefined;
                    const now = live[f.key];
                    const changed = st.snapshot && was !== now;
                    return (
                      <tr key={f.key}>
                        <td>{f.label}</td>
                        <td className={changed ? "text-ink-2 line-through decoration-1" : ""}>{st.snapshot ? fmt(f.key, was) : "–"}</td>
                        <td className={changed ? "font-semibold" : ""}>{fmt(f.key, now)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {st.snapshot && (
                <p className="text-xs text-ink-2 mt-2">
                  Snapshot hash <span className="mono text-ink">{st.snapshot.hash}</span>
                </p>
              )}
              {st.proposedAt && <p className="text-xs text-ink-2 mt-1">Proposed {stampLabel(st.proposedAt)}. Approvals expire after 72 hours.</p>}
            </Section>

            <Section title="Customer">
              <dl className="kv">
                <dt>Account</dt>
                <dd><Link className="underline" href={`/cases/${v.kase.id}`}>{v.customer.name}</Link></dd>
                <dt>Due</dt>
                <dd>{dateLabel(v.invoice.dueOn)} · {v.priority.daysOverdue} days overdue</dd>
                <dt>Priority</dt>
                <dd>{v.priority.score !== null ? `${v.priority.score.toFixed(1)}, ${v.priority.disposition.replace("_", " ").toLowerCase()}` : "Gated"}</dd>
              </dl>
            </Section>
          </div>
        </div>
      </StateGate>
    </div>
  );
}
