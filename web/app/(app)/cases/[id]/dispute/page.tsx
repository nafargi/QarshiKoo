"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { actions, allCases, useStore } from "@/lib/store";
import { dateLabel, money } from "@/lib/format";
import { Section, Shape, useToast } from "@/components/ui";
import type { Dispute } from "@/lib/types";

const STAGES: { key: Dispute["status"]; label: string }[] = [
  { key: "proposed", label: "Proposed" },
  { key: "open", label: "Open" },
  { key: "investigating", label: "Investigating" },
  { key: "awaiting_customer", label: "Awaiting customer" },
  { key: "resolved", label: "Resolved" },
];

const OUTCOME_LABEL = { rejected: "Rejected", partially_upheld: "Partially upheld", upheld: "Upheld", withdrawn: "Withdrawn" };

export default function DisputePage() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const toast = useToast();
  const v = allCases(s).find((x) => x.kase.id === id)!;
  const d = v.dispute;
  const [amt, setAmt] = useState("");
  const [err, setErr] = useState("");

  if (!d) return <OpenDispute caseId={v.kase.id} balance={v.balance} />;

  const final = d.status === "resolved";
  const undisputed = v.balance - (d.amountCents ?? 0);
  const idx = STAGES.findIndex((x) => x.key === d.status);

  return (
    <div>
      <Section title={`Dispute ${d.id}`} aside={`Opened ${dateLabel(d.openedOn)} · owner ${d.owner ?? "unassigned"}`}>
        <div className="py-4 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <p className="font-semibold">{d.reasonCode.replace("_", " ")}</p>
            <p className="mt-1 max-w-[60ch]">{d.reasonText}</p>
            <ol className="mt-5 flex flex-wrap gap-x-5 gap-y-2" aria-label="Dispute status">
              {STAGES.map((st, i) => (
                <li key={st.key} className={`inline-flex items-center gap-1.5 ${i === idx ? "font-semibold" : "text-ink-2"}`} aria-current={i === idx ? "step" : undefined}>
                  <Shape kind={i < idx ? "square" : i === idx ? "ring-dot" : "circle"} />
                  {st.label}
                </li>
              ))}
            </ol>
            {!final && (
              <div className="mt-4 flex flex-wrap gap-2 no-print">
                {STAGES.filter((x) => x.key !== "proposed" && x.key !== "resolved" && x.key !== d.status).map((x) => (
                  <button
                    key={x.key}
                    className="btn btn-sm"
                    onClick={() => {
                      const r = actions.setDisputeStatus(d.id, x.key);
                      toast(r.ok ? `Status set to ${x.label.toLowerCase()}.` : r.error, r.ok ? "ok" : "err");
                    }}
                  >
                    Mark {x.label.toLowerCase()}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="font-semibold mb-2">Disputed against undisputed</p>
            {d.amountCents === null ? (
              <div className="note note-risk" role="alert">
                <div>
                  <p className="font-semibold text-risk">Amount unknown: the whole invoice is held.</p>
                  <p className="mt-0.5">No reminder can go out and the collection score is suppressed until an amount is set.</p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex h-5 border border-ink" role="img" aria-label={`Disputed ${money(d.amountCents)} of ${money(v.balance)}; undisputed ${money(undisputed)}`}>
                  <div className="bg-ink" style={{ width: `${(d.amountCents / v.balance) * 100}%` }} />
                  <div className="flex-1 bg-paper" />
                </div>
                <table className="tbl mt-2">
                  <tbody>
                    <tr>
                      <td>
                        <span className="inline-block h-2.5 w-2.5 bg-ink mr-2 align-middle" />
                        Disputed, held from reminders and scoring
                      </td>
                      <td className="num">{money(d.amountCents)}</td>
                    </tr>
                    <tr>
                      <td>
                        <span className="inline-block h-2.5 w-2.5 border border-ink mr-2 align-middle" />
                        Undisputed, still collectible
                      </td>
                      <td className="num">{money(undisputed)}</td>
                    </tr>
                    <tr className="total-row">
                      <td>Outstanding</td>
                      <td className="num">{money(v.balance)}</td>
                    </tr>
                  </tbody>
                </table>
              </>
            )}
            {!final && (
              <form
                className="mt-4 flex items-end gap-2 no-print"
                onSubmit={(e) => {
                  e.preventDefault();
                  const r = actions.setDisputeAmount(d.id, Math.round(parseFloat(amt.replace(/[$,]/g, "")) * 100));
                  if (r.ok) {
                    setErr("");
                    setAmt("");
                    toast(r.message ?? "Set.");
                  } else setErr(r.error);
                }}
              >
                <div className="field w-48">
                  <label htmlFor="damt">{d.amountCents === null ? "Set disputed amount" : "Change disputed amount"}</label>
                  <input id="damt" className="input num" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} aria-invalid={!!err} placeholder="0.00" />
                </div>
                <button className="btn" type="submit">
                  Save amount (L1)
                </button>
              </form>
            )}
            {err && (
              <p className="err mt-2" role="alert">
                {err}
              </p>
            )}
          </div>
        </div>
      </Section>

      <div className="grid gap-x-12 lg:grid-cols-2">
        <Section title="Evidence" aside="Customer, internal or document references">
          {d.evidence.length === 0 ? (
            <p className="py-6 text-ink-2">No evidence attached yet.</p>
          ) : (
            <ul className="divide-y divide-line-soft">
              {d.evidence.map((e) => (
                <li key={e.ref} className="py-2.5 flex items-baseline justify-between gap-4">
                  <span>
                    <span className="chip mr-2">{e.kind}</span>
                    {e.label}
                  </span>
                  <span className="mono text-ink-2">{e.ref}</span>
                </li>
              ))}
            </ul>
          )}
          {d.missingDocs.length > 0 && (
            <div className="note mt-4">
              <div>
                <p className="font-semibold">Missing documents</p>
                <ul className="list-disc pl-4 mt-1 text-ink-2">
                  {d.missingDocs.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </Section>

        <Section title={final ? "Resolution" : "Resolve"} aside="Outcome and notes are mandatory">
          {final ? (
            <p className="py-4">
              Resolved as <span className="font-semibold">{OUTCOME_LABEL[d.outcome!]}</span>. The case replans on the current collectible balance.
            </p>
          ) : (
            <ResolveForm d={d} />
          )}
        </Section>
      </div>
    </div>
  );
}

function ResolveForm({ d }: { d: Dispute }) {
  const toast = useToast();
  const [outcome, setOutcome] = useState<NonNullable<Dispute["outcome"]>>("rejected");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const money_effect = outcome === "upheld" || outcome === "partially_upheld";
  return (
    <form
      className="pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        const r = actions.resolveDispute(d.id, outcome, note);
        if (r.ok) toast(r.message ?? "Resolved.");
        else setErr(r.error);
      }}
    >
      <div className="field max-w-[320px]">
        <label htmlFor="out">Outcome</label>
        <select id="out" className="select" value={outcome} onChange={(e) => setOutcome(e.target.value as typeof outcome)}>
          <option value="rejected">Rejected: the invoice stands</option>
          <option value="withdrawn">Withdrawn by the customer</option>
          <option value="partially_upheld">Partially upheld: credit needed</option>
          <option value="upheld">Upheld: credit or cancellation needed</option>
        </select>
      </div>
      <div className="field mt-3">
        <label htmlFor="note">Outcome notes</label>
        <textarea id="note" className="textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={!!err} />
      </div>
      {money_effect && (
        <div className="note note-ink mt-3">
          <p>
            A money effect needs an <span className="font-semibold">owner-approved (L3) credit</span>. Resolving creates that proposal; the balance does not change until the owner approves it. A debt is never erased by resolving.
          </p>
        </div>
      )}
      {err && (
        <p className="err mt-2" role="alert">
          {err}
        </p>
      )}
      <button className="btn btn-primary mt-3" type="submit">
        Resolve dispute
      </button>
    </form>
  );
}

function OpenDispute({ caseId, balance }: { caseId: string; balance: number }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("pricing");
  const [text, setText] = useState("");
  const [amt, setAmt] = useState("");
  const [err, setErr] = useState("");
  return (
    <div className="py-10 max-w-[68ch]">
      <p className="font-semibold text-base">No dispute on this invoice</p>
      <p className="mt-1 text-ink-2">
        A dispute-like reply holds reminders and creates a review task without opening anything. Open a dispute here to split the balance into disputed and undisputed parts. The debt is never erased.
      </p>
      {!open ? (
        <button className="btn btn-primary mt-4" onClick={() => setOpen(true)}>
          Open a dispute (L1)
        </button>
      ) : (
        <form
          className="border border-ink p-4 mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            const cents = amt.trim() === "" ? null : Math.round(parseFloat(amt.replace(/[$,]/g, "")) * 100);
            const r = actions.openDispute(caseId, code, text, cents);
            if (r.ok) toast(r.message ?? "Opened.");
            else setErr(r.error);
          }}
        >
          <div className="grid gap-3 md:grid-cols-2">
            <div className="field">
              <label htmlFor="code">Reason</label>
              <select id="code" className="select" value={code} onChange={(e) => setCode(e.target.value)}>
                <option value="pricing">Pricing</option>
                <option value="quality">Quality or damage</option>
                <option value="not_received">Goods or service not received</option>
                <option value="duplicate">Duplicate invoice</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="amt">Disputed amount (USD), if known</label>
              <input id="amt" className="input num" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder={`Leave empty if unknown (max ${(balance / 100).toFixed(2)})`} />
              <span className="hint">Empty means unknown: the whole invoice is held.</span>
            </div>
          </div>
          <div className="field mt-3">
            <label htmlFor="why">What the customer says</label>
            <textarea id="why" className="textarea" rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={!!err} />
          </div>
          {err && (
            <p className="err mt-2" role="alert">
              {err}
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <button className="btn btn-primary" type="submit">
              Open dispute
            </button>
            <button className="btn" type="button" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
