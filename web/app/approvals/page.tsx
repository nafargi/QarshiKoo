"use client";

import Link from "next/link";
import { useState } from "react";
import { allCases, useStore } from "@/lib/store";
import { money, stampLabel } from "@/lib/format";
import { STEP_LABEL } from "@/lib/logic";
import { EmptyState, LevelChip, PageHead, Section, StateGate, StepTag, useHydrated } from "@/components/ui";

export default function ApprovalsPage() {
  const s = useStore();
  const ready = useHydrated();
  const [show, setShow] = useState<"open" | "done">("open");
  const rows = allCases(s).flatMap((v) => v.steps.map((st) => ({ v, st })));
  const open = rows.filter(({ st }) => ["proposed", "stale", "uncertain", "failed"].includes(st.effective));
  const done = rows.filter(({ st }) => ["executed", "verified", "rejected", "superseded", "cancelled", "approved"].includes(st.effective) && st.type !== "wait_until");

  const list = show === "open" ? open : done;

  return (
    <div className="page">
      <PageHead
        title="Approvals"
        sub="Every customer-facing message needs a person. Approvals are bound to the content hash and to a snapshot of the facts; if either drifts, they go stale. No bulk approval."
        actions={
          <div className="flex border border-ink" role="group" aria-label="Show">
            <button className={`btn !border-0 ${show === "open" ? "btn-primary" : ""}`} onClick={() => setShow("open")} aria-pressed={show === "open"}>
              Needs a decision ({open.length})
            </button>
            <button className={`btn !border-0 ${show === "done" ? "btn-primary" : ""}`} onClick={() => setShow("done")} aria-pressed={show === "done"}>
              Decided ({done.length})
            </button>
          </div>
        }
      />
      <StateGate
        loaded={ready}
        what="Approvals"
        empty={<EmptyState title="Nothing is waiting for a decision">Steps appear here when a plan proposes them, a promise needs confirming, or a send is uncertain.</EmptyState>}
      >
        <Section title={show === "open" ? "Needs a decision" : "Decided"} aside={show === "open" ? "Oldest first" : "Most recent first"}>
          {list.length === 0 ? (
            <p className="py-8 text-ink-2">Nothing here.</p>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Action</th>
                  <th>Level</th>
                  <th>Status</th>
                  <th>{show === "open" ? "Proposed" : "Decided"}</th>
                  <th className="num">Balance</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...list]
                  .sort((a, b) => (show === "open" ? (a.st.proposedAt ?? "").localeCompare(b.st.proposedAt ?? "") : (b.st.decidedAt ?? b.st.executedAt ?? "").localeCompare(a.st.decidedAt ?? a.st.executedAt ?? "")))
                  .map(({ v, st }) => (
                    <tr key={st.id}>
                      <td>
                        <Link href={`/approvals/${st.id}`} className="font-semibold hover:underline">
                          {v.customer.name}
                        </Link>
                        <div className="sub">{v.invoice.number}</div>
                      </td>
                      <td>
                        {STEP_LABEL[st.type]}
                        {st.draft && <div className="sub max-w-[40ch] truncate">{st.draft.subject}</div>}
                      </td>
                      <td>
                        <LevelChip level={st.level} />
                      </td>
                      <td>
                        <StepTag s={st.effective} />
                      </td>
                      <td className="sub">{stampLabel((show === "open" ? st.proposedAt : (st.decidedAt ?? st.executedAt)) ?? "2026-10-19 00:00")}</td>
                      <td className="num">{money(v.balance)}</td>
                      <td className="num">
                        <Link href={`/approvals/${st.id}`} className="btn btn-sm">
                          Open
                        </Link>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </Section>
      </StateGate>
    </div>
  );
}
