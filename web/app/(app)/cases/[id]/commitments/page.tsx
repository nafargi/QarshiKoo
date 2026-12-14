"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { actions, allCases, useStore } from "@/lib/store";
import { dateLabel, money, relDay } from "@/lib/format";
import { installmentStatus } from "@/lib/priority";
import { Section, Shape, useToast } from "@/components/ui";
import { ReasonForm } from "@/components/case-parts";
import type { Commitment, InstallmentStatus } from "@/lib/types";

const ISTAT: Record<InstallmentStatus, { label: string; shape: "dash" | "square-open" | "diamond" | "square" | "triangle"; risk?: boolean }> = {
  undated: { label: "Undated", shape: "dash" },
  pending: { label: "Pending", shape: "square-open" },
  partial: { label: "Partially received", shape: "diamond" },
  received: { label: "Received", shape: "square" },
  missed: { label: "Missed", shape: "triangle", risk: true },
};

const CSTAT: Record<Commitment["status"], string> = {
  proposed: "Proposed: no scheduling effect until confirmed",
  approved: "Approved",
  needs_clarification: "Needs clarification",
  cancelled: "Cancelled",
  superseded: "Superseded",
};

export default function CommitmentsPage() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const toast = useToast();
  const v = allCases(s).find((x) => x.kase.id === id)!;
  const all = s.commitments.filter((c) => c.invoiceId === v.invoice.id);
  const live = all.find((c) => ["approved", "proposed", "needs_clarification"].includes(c.status));
  const history = all.filter((c) => c !== live);
  const [panel, setPanel] = useState<null | "cancel" | "reschedule" | "new">(null);

  return (
    <div>
      {live ? (
        <Section title={`Commitment ${live.id}`} aside={CSTAT[live.status]}>
          <div className="py-4 flex flex-wrap items-start justify-between gap-6">
            <div className="max-w-[70ch]">
              <p className="text-ink-2">
                {live.source === "reply_extraction" ? "Extracted from a customer reply" : "Entered by an operator"} on {dateLabel(live.createdOn)}.
              </p>
              {live.evidence && <p className="mt-1">{live.evidence}</p>}
            </div>
            <div className="flex gap-2 no-print">
              {live.status !== "approved" && (
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    const r = actions.confirmCommitment(live.id);
                    toast(r.ok ? (r.message ?? "Confirmed.") : r.error, r.ok ? "ok" : "err");
                  }}
                >
                  Confirm commitment (L1)
                </button>
              )}
              {live.status === "approved" && (
                <button className="btn" onClick={() => setPanel(panel === "reschedule" ? null : "reschedule")}>
                  Reschedule
                </button>
              )}
              <button className="btn btn-danger" onClick={() => setPanel(panel === "cancel" ? null : "cancel")}>
                Cancel commitment
              </button>
            </div>
          </div>

          <table className="tbl">
            <thead>
              <tr>
                <th className="num">#</th>
                <th className="num">Amount</th>
                <th>Due</th>
                <th>Basis</th>
                <th className="num">Received</th>
                <th className="num">Shortfall</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {live.installments.map((i, n) => {
                const st = installmentStatus(i);
                const m = ISTAT[st];
                return (
                  <tr key={i.id}>
                    <td className="num text-ink-2">{n + 1}</td>
                    <td className="num font-semibold">{money(i.amountCents)}</td>
                    <td>
                      {i.dueOn ? dateLabel(i.dueOn) : <span className="text-ink-2">No date</span>}
                      {i.dueOn && <div className="sub">{relDay(i.dueOn)}, plus 1 day grace</div>}
                    </td>
                    <td className="sub" style={{ maxWidth: 300 }}>
                      <span className="text-ink">{i.basis === "stated" ? "Stated by the customer" : "Derived by the server"}</span>
                      {i.basisNote && <div>{i.basisNote}</div>}
                    </td>
                    <td className="num">{money(i.receivedCents)}</td>
                    <td className={`num ${st === "missed" ? "text-risk font-semibold" : ""}`}>{i.amountCents - i.receivedCents > 0 ? money(i.amountCents - i.receivedCents) : "–"}</td>
                    <td>
                      <span className={`inline-flex items-center gap-1.5 ${m.risk ? "text-risk font-semibold" : ""}`}>
                        <Shape kind={m.shape} risk={m.risk} />
                        {m.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
              <tr className="total-row">
                <td />
                <td className="num">{money(live.installments.reduce((t, i) => t + i.amountCents, 0))}</td>
                <td colSpan={2}>Committed</td>
                <td className="num">{money(live.installments.reduce((t, i) => t + i.receivedCents, 0))}</td>
                <td className="num">{money(live.installments.reduce((t, i) => t + (i.amountCents - i.receivedCents), 0))}</td>
                <td />
              </tr>
            </tbody>
          </table>

          <div className="mt-4 grid gap-6 md:grid-cols-2 text-ink-2">
            <p>
              <span className="font-semibold text-ink">Uncovered balance.</span>{" "}
              {money(Math.max(0, v.balance - live.installments.reduce((t, i) => t + (i.amountCents - i.receivedCents), 0)))} of the {money(v.balance)} outstanding is not covered by this commitment.
            </p>
            <p>
              A missed installment means <span className="font-semibold text-ink">no payment recorded by the date plus grace</span>. It is a date rule on recorded data, not a finding of default. A payment recorded later inside the window reconciles it.
            </p>
          </div>

          {panel === "cancel" && (
            <ReasonForm
              title="Cancel this commitment"
              confirmLabel="Cancel commitment"
              danger
              onCancel={() => setPanel(null)}
              onSubmit={(reason) => {
                const r = actions.cancelCommitment(live.id, reason);
                if (!r.ok) return r.error;
                toast("Commitment cancelled. History is kept.");
                setPanel(null);
                return null;
              }}
            />
          )}
          {panel === "reschedule" && <CommitmentForm v={v} supersede={live.id} onDone={() => setPanel(null)} />}
        </Section>
      ) : (
        <Section title="Commitments" aside="One live commitment per invoice">
          <div className="py-8 max-w-[64ch]">
            <p className="font-semibold text-base">No live commitment</p>
            <p className="mt-1 text-ink-2">
              When a customer promises a payment, it is proposed here with no scheduling effect until an operator confirms it. You can also enter terms by hand.
            </p>
            <button className="btn btn-primary mt-4" onClick={() => setPanel(panel === "new" ? null : "new")}>
              Propose a commitment
            </button>
          </div>
          {panel === "new" && <CommitmentForm v={v} onDone={() => setPanel(null)} />}
        </Section>
      )}

      {history.length > 0 && (
        <Section title="History" aside="Nothing is deleted; terms are superseded with a reason">
          <table className="tbl">
            <thead>
              <tr>
                <th>Commitment</th>
                <th>Status</th>
                <th className="num">Total</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {history.map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="mono">{c.id}</span>
                    <div className="sub">{dateLabel(c.createdOn)}</div>
                  </td>
                  <td>{CSTAT[c.status]}</td>
                  <td className="num">{money(c.installments.reduce((t, i) => t + i.amountCents, 0))}</td>
                  <td className="sub">{c.supersededReason ?? c.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}
    </div>
  );
}

function CommitmentForm({ v, supersede, onDone }: { v: ReturnType<typeof allCases>[number]; supersede?: string; onDone: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState([
    { a: "", d: "" },
    { a: "", d: "" },
  ]);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  return (
    <form
      className="border border-ink p-4 mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = rows.map((r) => ({ amountCents: Math.round(parseFloat(r.a.replace(/[$,]/g, "")) * 100) || 0, dueOn: r.d || null }));
        const r = actions.createCommitment(v.invoice.id, parsed, supersede ? { supersedeId: supersede, reason } : {});
        if (r.ok) {
          toast(r.message ?? "Saved.");
          onDone();
        } else setErr(r.error);
      }}
    >
      <p className="font-semibold">{supersede ? "Reschedule: new terms supersede the old commitment" : "Propose a commitment"}</p>
      <p className="hint">Balance {money(v.balance)}. An installment needs an amount and an exact date to be pending; an undated one creates no task and triggers clarification.</p>
      <div className="mt-3 grid gap-3 max-w-[520px]">
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[28px_1fr_1fr] items-end gap-3">
            <span className="pb-2 text-ink-2 tabular-nums text-right">{i + 1}</span>
            <div className="field">
              {i === 0 && <label htmlFor={`a${i}`}>Amount (USD)</label>}
              <input id={`a${i}`} aria-label={`Installment ${i + 1} amount`} className="input num" inputMode="decimal" value={r.a} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))} />
            </div>
            <div className="field">
              {i === 0 && <label htmlFor={`d${i}`}>Due date</label>}
              <input id={`d${i}`} aria-label={`Installment ${i + 1} due date`} type="date" className="input" value={r.d} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, d: e.target.value } : x)))} />
            </div>
          </div>
        ))}
        <button type="button" className="btn btn-quiet btn-sm justify-self-start" onClick={() => setRows([...rows, { a: "", d: "" }])}>
          Add installment
        </button>
        {supersede && (
          <div className="field">
            <label htmlFor="why">Reason</label>
            <input id="why" className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Customer asked to move the second date" />
          </div>
        )}
      </div>
      {err && (
        <p className="err mt-3" role="alert">
          {err}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button className="btn btn-primary" type="submit">
          {supersede ? "Approve new terms" : "Save as proposed"}
        </button>
        <button type="button" className="btn" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}
