"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { allCases, queueOrder, useStore, type CaseView } from "@/lib/store";
import { nextAction } from "@/lib/next-action";
import { dateLabel, dateShort, money } from "@/lib/format";
import { CaseLink, DispositionTag, EmptyState, PageHead, Section, StateGate, StateTag, useHydrated, useToast } from "@/components/ui";

export default function QueuePage() {
  const s = useStore();
  const ready = useHydrated();
  const [q, setQ] = useState("");
  const [band, setBand] = useState("all");
  const router = useRouter();

  const views = allCases(s);
  const match = (v: CaseView) =>
    (!q || `${v.customer.name} ${v.invoice.number}`.toLowerCase().includes(q.toLowerCase())) &&
    (band === "all" || v.priority.disposition === band);
  const live = queueOrder(views.filter((v) => !["RESOLVED", "CLOSED"].includes(v.kase.state))).filter(match);

  const sections = useMemo(
    () => [
      { key: "queue", title: "Work queue", aside: "Ordered by score, then larger collectible, earlier due date, invoice number", rows: live.filter((v) => v.priority.band) },
      { key: "intervene", title: "Intervene", aside: "A person must decide. Collection score is suppressed.", rows: live.filter((v) => v.priority.disposition === "INTERVENE") },
      { key: "waiting", title: "Waiting", aside: "Excluded from the queue until the date shown", rows: live.filter((v) => v.priority.disposition === "WAITING") },
      { key: "monitor", title: "Monitoring and paused", aside: "Not overdue, or paused by an operator", rows: live.filter((v) => ["MONITOR", "EXCLUDED"].includes(v.priority.disposition)) },
    ],
    [live],
  );
  const resolved = views.filter((v) => ["RESOLVED", "CLOSED"].includes(v.kase.state));

  return (
    <div className="page">
      <PageHead
        title="Recovery queue"
        sub="Each overdue invoice is a case. Order comes from an explainable 0 to 100 score; open a case to see every factor behind it."
        actions={
          <>
            <input className="input !w-56" placeholder="Search account or invoice" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search account or invoice" />
            <select className="select !w-40" value={band} onChange={(e) => setBand(e.target.value)} aria-label="Filter by band">
              <option value="all">All bands</option>
              <option value="ACT_NOW">Act now</option>
              <option value="REVIEW_SOON">Review soon</option>
              <option value="ROUTINE">Routine</option>
              <option value="WAITING">Waiting</option>
              <option value="INTERVENE">Intervene</option>
            </select>
          </>
        }
      />
      <StateGate
        loaded={ready}
        what="The recovery queue"
        rows={9}
        empty={
          <EmptyState title="No overdue invoices to work" action={<a href="#import" className="btn btn-primary">Import invoices</a>}>
            Import a CSV of invoices. Cases are created for invoices past their due date, scored, and ordered here.
          </EmptyState>
        }
      >
        {sections.map((sec) =>
          sec.rows.length === 0 && sec.key !== "queue" ? null : (
            <Section key={sec.key} title={sec.title} aside={sec.aside} id={`h-${sec.key}`}>
              {sec.rows.length === 0 ? (
                <p className="py-6 text-ink-2">No accounts match the current filter.</p>
              ) : (
                <table className="tbl">
                  <thead>
                    <tr>
                      <th style={{ width: 28 }} className="num">#</th>
                      <th>Account and invoice</th>
                      <th className="num">Collectible</th>
                      <th className="num">Overdue</th>
                      <th className="num">Score</th>
                      <th>Band</th>
                      <th>State</th>
                      <th>Next action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sec.rows.map((v, i) => (
                      <tr key={v.kase.id} className="row-link" onClick={() => router.push(`/cases/${v.kase.id}`)}>
                        <td className="num text-ink-2">{i + 1}</td>
                        <td>
                          <CaseLink id={v.kase.id}>{v.customer.name}</CaseLink>
                          <div className="sub">
                            {v.invoice.number} · due {dateShort(v.invoice.dueOn)}
                            {v.priority.disputedCents > 0 && <span className="chip ml-2">{money(v.priority.disputedCents)} disputed</span>}
                            {v.priority.limitedData && v.priority.score !== null && <span className="chip ml-2">limited data</span>}
                          </div>
                        </td>
                        <td className="num">{money(v.priority.collectibleCents || v.balance)}</td>
                        <td className="num">{v.priority.daysOverdue > 0 ? `${v.priority.daysOverdue} d` : "–"}</td>
                        <td className="num font-semibold">{v.priority.score !== null ? v.priority.score.toFixed(1) : "–"}</td>
                        <td>
                          <DispositionTag d={v.priority.disposition} />
                          {v.priority.gate && <div className="sub max-w-[26ch]">{v.priority.gate.until ? `until ${dateShort(v.priority.gate.until)}` : v.priority.gate.id}</div>}
                        </td>
                        <td>
                          <StateTag s={v.kase.state} />
                        </td>
                        <td className="sub" style={{ maxWidth: 240 }}>
                          <span className="text-ink">{nextAction(v)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Section>
          ),
        )}

        {resolved.length > 0 && (
          <Section title="Resolved" aside={`${resolved.length} cases, paid in full or closed`}>
            <table className="tbl">
              <tbody>
                {resolved.map((v) => (
                  <tr key={v.kase.id}>
                    <td>
                      <CaseLink id={v.kase.id}>{v.customer.name}</CaseLink>
                      <div className="sub">{v.invoice.number}</div>
                    </td>
                    <td className="num">{money(v.invoice.totalCents)}</td>
                    <td className="sub">
                      {v.payments.length ? `Paid ${dateLabel(v.payments[v.payments.length - 1].receivedOn)}` : "Closed"}
                    </td>
                    <td>
                      <StateTag s={v.kase.state} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        )}

        <ImportPanel />
      </StateGate>
    </div>
  );
}

function ImportPanel() {
  const toast = useToast();
  const [file, setFile] = useState<string | null>(null);
  return (
    <section className="sect" id="import" aria-labelledby="h-import">
      <div className="sect-head">
        <h2 id="h-import">Import invoices</h2>
        <div className="aside">CSV · UTF-8 · up to 1 MB and 1,000 rows · formulas neutralized</div>
      </div>
      <div className="grid gap-10 pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div>
          <p className="text-ink-2 max-w-[56ch]">
            The same file imported twice returns the stored report; nothing is duplicated. Rows with an error are rejected and listed, the rest are accepted.
          </p>
          <div className="mt-4 flex items-center gap-3">
            <label className="btn btn-primary cursor-pointer">
              Choose CSV file
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setFile(f.name);
                    toast("Prototype only: the file is not read. The report on the right is the stored sample.", "ok");
                  }
                }}
              />
            </label>
            <span className="text-ink-2">{file ?? "No file chosen"}</span>
          </div>
          <p className="hint mt-3">Required columns: invoice number, customer, billing email, issue date, due date, total (USD).</p>
        </div>
        <div>
          <p className="font-semibold">
            Last import: <span className="mono">imp-0127</span> · 5 Oct 2026 · <span className="mono">9c1e…a07d</span>
          </p>
          <p className="text-ink-2 mt-0.5">18 rows read · 16 accepted · 2 rejected</p>
          <table className="tbl mt-3">
            <thead>
              <tr>
                <th className="num">Row</th>
                <th>Field</th>
                <th>Problem</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="num">7</td>
                <td>Due date</td>
                <td>Due date 2026-08-01 is before issue date 2026-08-09.</td>
              </tr>
              <tr>
                <td className="num">12</td>
                <td>Total</td>
                <td>“1,2OO.00” is not a number. Use digits and one decimal point.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
