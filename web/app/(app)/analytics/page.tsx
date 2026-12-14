"use client";

import { useState } from "react";
import { allCases, useStore } from "@/lib/store";
import { addDays, dateLabel, daysBetween, money, NOW_LABEL, TODAY } from "@/lib/format";
import { installmentStatus } from "@/lib/priority";
import { EmptyState, PageHead, Section, StateGate, useHydrated } from "@/components/ui";

function weekStart(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
  return addDays(d, -((dow + 6) % 7));
}

const BUCKETS = [
  { label: "Current", test: (n: number) => n <= 0 },
  { label: "1 to 30 days", test: (n: number) => n >= 1 && n <= 30 },
  { label: "31 to 60 days", test: (n: number) => n >= 31 && n <= 60 },
  { label: "61 to 90 days", test: (n: number) => n >= 61 && n <= 90 },
  { label: "Over 90 days", test: (n: number) => n > 90 },
];

function Insufficient({ have, need, unit }: { have: number; need: number; unit: string }) {
  return (
    <p className="py-4 text-ink-2">
      <span className="font-semibold text-ink">Insufficient data.</span> {have} of the {need} {unit} needed. A figure would suggest precision the data does not have.
    </p>
  );
}

export default function AnalyticsPage() {
  const s = useStore();
  const ready = useHydrated();
  const views = allCases(s);
  const live = views.filter((v) => !["RESOLVED", "CLOSED"].includes(v.kase.state));
  const [tier, setTier] = useState({ low: "10", base: "25", high: "40" });

  const outstanding = live.reduce((t, v) => t + v.balance, 0);
  const overdue = live.filter((v) => v.priority.daysOverdue > 0).reduce((t, v) => t + v.balance, 0);
  const known = live.reduce((t, v) => t + v.priority.disputedCents, 0);
  const unknownDisputes = s.disputes.filter((d) => d.status !== "resolved" && d.amountCents === null);

  const aging = BUCKETS.map((b) => {
    const rows = live.filter((v) => b.test(daysBetween(v.invoice.dueOn, TODAY)));
    return { label: b.label, n: rows.length, cents: rows.reduce((t, v) => t + v.balance, 0) };
  });
  const agingMax = Math.max(...aging.map((a) => a.cents), 1);

  // Promised vs confirmed
  const insts = s.commitments.filter((c) => c.status === "approved").flatMap((c) => c.installments.filter((i) => i.dueOn));
  const dueInsts = insts.filter((i) => i.dueOn! <= TODAY);
  const resolvedInsts = dueInsts.filter((i) => ["received", "missed"].includes(installmentStatus(i)));
  const receivedInsts = resolvedInsts.filter((i) => installmentStatus(i) === "received");
  const missedInsts = dueInsts.filter((i) => installmentStatus(i) === "missed");
  const promisedDue = dueInsts.reduce((t, i) => t + i.amountCents, 0);
  const confirmed = dueInsts.reduce((t, i) => t + i.receivedCents, 0);
  const shortfall = missedInsts.reduce((t, i) => t + (i.amountCents - i.receivedCents), 0);

  // Recovered over time
  const byWeek = new Map<string, number>();
  for (const p of s.payments) {
    const inv = s.invoices.find((i) => i.id === p.invoiceId)!;
    if (p.receivedOn > inv.dueOn) byWeek.set(weekStart(p.receivedOn), (byWeek.get(weekStart(p.receivedOn)) ?? 0) + p.amountCents);
  }
  const weeks = [...byWeek.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const weekMax = Math.max(...weeks.map((w) => w[1]), 1);

  // Action outcomes: within 7 days of an outbound message
  const outs = s.comms.filter((c) => c.dir === "out");
  const outcome = { payment: 0, commitment: 0, reply: 0, none: 0 };
  for (const o of outs) {
    const day = o.at.slice(0, 10);
    const v = views.find((x) => x.kase.id === o.caseId)!;
    const withinPay = s.payments.some((p) => p.invoiceId === v.invoice.id && p.receivedOn >= day && daysBetween(day, p.receivedOn) <= 7);
    const withinCm = s.commitments.some((c) => c.invoiceId === v.invoice.id && c.createdOn >= day && daysBetween(day, c.createdOn) <= 7 && c.status !== "cancelled");
    const withinReply = s.comms.some((c) => c.caseId === o.caseId && c.dir === "in" && c.at > o.at && daysBetween(day, c.at.slice(0, 10)) <= 7);
    if (withinPay) outcome.payment++;
    else if (withinCm) outcome.commitment++;
    else if (withinReply) outcome.reply++;
    else outcome.none++;
  }

  const intervention = live.filter((v) => ["NEEDS_HUMAN", "PROMISE_MISSED"].includes(v.kase.state)).length;
  const pastDueTasks = s.tasks.filter((t) => t.status === "open" && t.dueOn < TODAY).length;

  // Time to recovery
  const paid = views.filter((v) => v.balance === 0 && v.payments.length);
  const ttr = paid.length >= 10 ? paid.reduce((t, v) => t + daysBetween(v.invoice.dueOn, v.payments[v.payments.length - 1].receivedOn), 0) / paid.length : null;

  // Expected receipts
  const tier1 = s.commitments
    .filter((c) => c.status === "approved")
    .flatMap((c) => c.installments.filter((i) => i.dueOn && i.dueOn >= TODAY && i.receivedCents < i.amountCents))
    .sort((a, b) => a.dueOn!.localeCompare(b.dueOn!));
  const tier1Sum = tier1.reduce((t, i) => t + (i.amountCents - i.receivedCents), 0);
  const covered = tier1Sum;
  const rest = Math.max(0, live.reduce((t, v) => t + v.priority.collectibleCents, 0) - covered);
  const pctOf = (v: string) => Math.min(100, Math.max(0, parseFloat(v) || 0)) / 100;
  const resolvedInvoices = views.filter((v) => v.balance === 0).length;

  return (
    <div className="page">
      <PageHead
        title="Analytics"
        sub={`Metrics read the same tables as the workflow, per currency (USD), as of ${NOW_LABEL}. None of them states a performance gain.`}
      />
      <StateGate loaded={ready} what="Analytics" rows={8} empty={<EmptyState title="Not enough data yet">Import invoices and record payments to see aging, recovery and commitment figures.</EmptyState>}>
        <Section title="Outstanding, overdue and aging" aside="Imported invoices only. Overdue means the due date is before today.">
          <div className="grid items-start gap-10 pt-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <table className="tbl">
              <tbody>
                <tr>
                  <td>Outstanding</td>
                  <td className="num">{money(outstanding)}</td>
                </tr>
                <tr>
                  <td>Overdue</td>
                  <td className="num font-semibold">{money(overdue)}</td>
                </tr>
                <tr>
                  <td>
                    Under dispute
                    <div className="sub">
                      {unknownDisputes.length > 0 ? `${unknownDisputes.length} more with an unknown amount, counted separately` : "Known amounts only"}
                    </div>
                  </td>
                  <td className="num">{money(known)}</td>
                </tr>
              </tbody>
            </table>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Age past due</th>
                  <th className="num">Invoices</th>
                  <th className="num">Balance</th>
                  <th style={{ width: "34%" }} aria-hidden />
                </tr>
              </thead>
              <tbody>
                {aging.map((a) => (
                  <tr key={a.label}>
                    <td>{a.label}</td>
                    <td className="num">{a.n}</td>
                    <td className="num">{money(a.cents)}</td>
                    <td aria-hidden>
                      <div className="h-3 bg-ink" style={{ width: `${(a.cents / agingMax) * 100}%`, minWidth: a.cents ? 2 : 0 }} />
                    </td>
                  </tr>
                ))}
                <tr className="total-row">
                  <td>Total</td>
                  <td className="num">{aging.reduce((t, a) => t + a.n, 0)}</td>
                  <td className="num">{money(aging.reduce((t, a) => t + a.cents, 0))}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        </Section>

        <div className="grid gap-x-12 lg:grid-cols-2">
          <Section title="Promised against confirmed" aside="Approved installments due on or before today">
            <table className="tbl">
              <tbody>
                <tr>
                  <td>Installments due</td>
                  <td className="num">{dueInsts.length}</td>
                  <td className="num">{money(promisedDue)}</td>
                </tr>
                <tr>
                  <td>Payments allocated to them</td>
                  <td className="num">{receivedInsts.length} received</td>
                  <td className="num">{money(confirmed)}</td>
                </tr>
                <tr>
                  <td>Missed, no payment by date plus grace</td>
                  <td className={`num ${missedInsts.length ? "text-risk font-semibold" : ""}`}>{missedInsts.length}</td>
                  <td className={`num ${missedInsts.length ? "text-risk font-semibold" : ""}`}>{money(shortfall)}</td>
                </tr>
              </tbody>
            </table>
            {resolvedInsts.length >= 10 ? (
              <p className="py-3 font-semibold">{Math.round((receivedInsts.length / resolvedInsts.length) * 100)}% of resolved installments were met.</p>
            ) : (
              <p className="hint mt-2">A percentage is shown only with 10 or more resolved installments. There are {resolvedInsts.length}, so counts are shown.</p>
            )}
          </Section>

          <Section title="Needs intervention" aside="Human attention required">
            <table className="tbl">
              <tbody>
                <tr>
                  <td>Cases needing a human or with a missed promise</td>
                  <td className="num font-semibold">{intervention}</td>
                </tr>
                <tr>
                  <td>Tasks past due</td>
                  <td className={`num ${pastDueTasks ? "text-risk font-semibold" : ""}`}>{pastDueTasks}</td>
                </tr>
                <tr>
                  <td>Approvals waiting</td>
                  <td className="num">{views.flatMap((v) => v.steps).filter((x) => x.effective === "proposed").length}</td>
                </tr>
              </tbody>
            </table>
          </Section>
        </div>

        <Section title="Recovered over time" aside="Payments received after the invoice due date, per week starting Monday">
          {weeks.length === 0 ? (
            <p className="py-6 text-ink-2">No payments have been recorded after a due date.</p>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>Week of</th>
                  <th className="num">Recovered</th>
                  <th style={{ width: "55%" }} aria-hidden />
                </tr>
              </thead>
              <tbody>
                {weeks.map(([w, c]) => (
                  <tr key={w}>
                    <td>{dateLabel(w)}</td>
                    <td className="num">{money(c)}</td>
                    <td aria-hidden>
                      <div className="h-3 bg-ink" style={{ width: `${(c / weekMax) * 100}%` }} />
                    </td>
                  </tr>
                ))}
                <tr className="total-row">
                  <td>Total</td>
                  <td className="num">{money(weeks.reduce((t, w) => t + w[1], 0))}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          )}
        </Section>

        <div className="grid gap-x-12 lg:grid-cols-2">
          <Section title="Outcomes within 7 days of a message" aside="Association, not causation">
            <table className="tbl">
              <tbody>
                {(
                  [
                    ["Payment recorded", outcome.payment],
                    ["Commitment proposed or made", outcome.commitment],
                    ["Reply received", outcome.reply],
                    ["No response yet", outcome.none],
                  ] as const
                ).map(([l, n]) => (
                  <tr key={l}>
                    <td>{l}</td>
                    <td className="num">{n}</td>
                  </tr>
                ))}
                <tr className="total-row">
                  <td>Messages sent</td>
                  <td className="num">{outs.length}</td>
                </tr>
              </tbody>
            </table>
            <p className="hint mt-2">Customers may have paid for other reasons. This does not claim that a message caused a result.</p>
          </Section>

          <Section title="Time to recovery" aside="Mean days from due date to final payment">
            {ttr === null ? <Insufficient have={paid.length} need={10} unit="paid invoices" /> : <p className="py-4 text-xl font-semibold">{ttr.toFixed(1)} days</p>}
            <p className="hint">Excludes unpaid invoices, so it flatters the figure while many are still open.</p>
          </Section>
        </div>

        <Section title="Expected receipts" aside="Not guaranteed. Three tiers, kept apart on purpose.">
          <div className="grid items-start gap-10 pt-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <div>
              <p className="font-semibold">Tier 1: approved installments</p>
              <p className="text-ink-2 mb-2">Dated installments from approved commitments. A promise is not a payment.</p>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Due</th>
                    <th>Account</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {tier1.map((i) => {
                    const v = views.find((x) => x.invoice.id === s.commitments.find((c) => c.installments.includes(i))?.invoiceId);
                    return (
                      <tr key={i.id}>
                        <td>{dateLabel(i.dueOn)}</td>
                        <td>{v?.customer.name}</td>
                        <td className="num">{money(i.amountCents - i.receivedCents)}</td>
                      </tr>
                    );
                  })}
                  <tr className="total-row">
                    <td colSpan={2}>Tier 1 total</td>
                    <td className="num">{money(tier1Sum)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div>
              <p className="font-semibold">Tier 2: your own scenario for everything else</p>
              <p className="text-ink-2 mb-2">The rest of the collectible balance ({money(rest)}) at percentages you enter. These are your assumptions, not predictions.</p>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Scenario</th>
                    <th className="num">Assumed %</th>
                    <th className="num">Receipts</th>
                  </tr>
                </thead>
                <tbody>
                  {(["low", "base", "high"] as const).map((k) => (
                    <tr key={k}>
                      <td className="capitalize">{k}</td>
                      <td className="num">
                        <input aria-label={`${k} percentage`} className="input num !w-20 !h-7" inputMode="numeric" value={tier[k]} onChange={(e) => setTier({ ...tier, [k]: e.target.value })} />
                      </td>
                      <td className="num">{money(Math.round(rest * pctOf(tier[k])))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="font-semibold mt-6">Tier 3: history-based rate</p>
              <p className="text-ink-2">
                Disabled below 30 resolved invoices. There are {resolvedInvoices}.
              </p>
            </div>
          </div>
        </Section>
      </StateGate>
    </div>
  );
}
