"use client";

import Link from "next/link";
import { useState } from "react";
import { allCases, queueOrder, useStore } from "@/lib/store";
import { dateLabel, money, moneyShort, relDay, TODAY, NOW_LABEL } from "@/lib/format";
import { installmentStatus } from "@/lib/priority";
import { Amt, CaseLink, DispositionTag, PageHead, Section, StateGate, StateTag, Shape, useHydrated, StepTag } from "@/components/ui";
import { STEP_LABEL } from "@/lib/logic";

export default function CommandCenter() {
  const s = useStore();
  const ready = useHydrated();
  const views = allCases(s);
  const live = views.filter((v) => !["RESOLVED", "CLOSED"].includes(v.kase.state));

  const outstanding = live.reduce((t, v) => t + v.balance, 0);
  const overdue = live.filter((v) => v.priority.daysOverdue > 0).reduce((t, v) => t + v.balance, 0);
  const disputed = live.reduce((t, v) => t + v.priority.disputedCents, 0);
  const missedShortfall = live.reduce((t, v) => {
    const c = s.commitments.find((c) => c.invoiceId === v.invoice.id && c.status === "approved");
    if (!c) return t;
    return t + c.installments.filter((i) => installmentStatus(i) === "missed").reduce((x, i) => x + (i.amountCents - i.receivedCents), 0);
  }, 0);
  const waiting = live.filter((v) => v.priority.disposition === "WAITING");
  const waitingSum = waiting.reduce((t, v) => t + v.balance, 0);

  const pending = views.flatMap((v) => v.steps.map((st) => ({ v, st }))).filter(({ st }) => st.effective === "proposed" || st.effective === "stale" || st.effective === "uncertain" || st.effective === "failed");
  const missed = live.filter((v) => v.kase.state === "PROMISE_MISSED");
  const pastDue = s.tasks.filter((t) => t.status === "open" && t.dueOn < TODAY);
  const dueToday = s.tasks.filter((t) => t.status === "open" && t.dueOn === TODAY);
  const needsHuman = live.filter((v) => v.kase.state === "NEEDS_HUMAN");
  const top = queueOrder(live).filter((v) => v.priority.score !== null).slice(0, 5);
  const act = live.filter((v) => v.priority.band === "ACT_NOW").length;
  const inbox = views.filter((v) => v.kase.replyAwaiting);
  const [intro, setIntro] = useState(true);

  return (
    <div className="page">
      <PageHead
        title="Command center"
        sub={`What needs you now, as of ${NOW_LABEL}. Every figure is calculated from recorded invoices and payments, per currency (USD).`}
      />
      <StateGate loaded={ready} what="The command center" rows={8}>
        {intro && (
          <div className="note note-ink mt-5 items-start justify-between gap-6">
            <div className="max-w-[110ch]">
              <p className="font-semibold text-base">New here? This is a tool for chasing late invoices.</p>
              <p className="mt-1">
                Every overdue invoice is a <span className="font-semibold">case</span>. QarshiKoo ranks the cases, drafts the next message for each, and waits for <span className="font-semibold">you</span> to approve before anything is sent. In this prototype nothing is real: the customers are invented and email is simulated.
              </p>
              <p className="mt-1.5">
                Start with <Link href="/approvals" className="underline font-semibold">Approvals</Link> ({pending.length} waiting for you), or read the <Link href="/help" className="underline font-semibold">two-minute explanation</Link>.
              </p>
            </div>
            <button className="btn btn-sm flex-none" onClick={() => setIntro(false)}>
              Hide
            </button>
          </div>
        )}
        {/* The ledger: five balance figures as one statement, not five tiles. */}
        <Section title="Balances" aside="USD · only imported invoices · payments are operator-recorded">
          <table className="tbl">
            <tbody>
              <LedgerRow label="Outstanding" note="All open invoices, net of recorded payments" cents={outstanding} />
              <LedgerRow label="Overdue" note="Due date before today" cents={overdue} strong />
              <LedgerRow label="Under dispute" note={`Known amounts only${s.disputes.some((d) => d.status !== "resolved" && d.amountCents === null) ? "; one dispute has no amount yet" : ""}`} cents={disputed} />
              <LedgerRow label="Missed commitments" note="No payment recorded by the date plus grace" cents={missedShortfall} risk={missedShortfall > 0} />
              <LedgerRow label="Waiting on a commitment or cooldown" note={`${waiting.length} accounts, excluded from the queue until their date`} cents={waitingSum} />
            </tbody>
          </table>
        </Section>

        <div className="grid gap-x-12 gap-y-0 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div>
            <Section
              title="Waiting for you"
              aside={
                <Link href="/approvals" className="underline">
                  All approvals
                </Link>
              }
            >
              {pending.length === 0 ? (
                <p className="py-6 text-ink-2">Nothing is waiting for a decision.</p>
              ) : (
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th>Action</th>
                      <th>Status</th>
                      <th>Level</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pending.map(({ v, st }) => (
                      <tr key={st.id}>
                        <td>
                          <Link href={`/approvals/${st.id}`} className="font-semibold hover:underline">
                            {v.customer.name}
                          </Link>
                          <div className="sub">
                            {v.invoice.number} · {money(v.balance)}
                          </div>
                        </td>
                        <td>{STEP_LABEL[st.type]}</td>
                        <td>
                          <StepTag s={st.effective} />
                        </td>
                        <td>{st.level}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Section>

            <Section title="Missed promises and exceptions" aside={`${missed.length + needsHuman.length} accounts`}>
              <table className="tbl">
                <tbody>
                  {[...missed, ...needsHuman].map((v) => (
                    <tr key={v.kase.id}>
                      <td>
                        <CaseLink id={v.kase.id}>{v.customer.name}</CaseLink>
                        <div className="sub">{v.invoice.number}</div>
                      </td>
                      <td>
                        <StateTag s={v.kase.state} />
                      </td>
                      <td className="sub" style={{ maxWidth: 340 }}>
                        {v.kase.state === "NEEDS_HUMAN" ? v.kase.needsHumanReason : "No payment recorded by the installment date plus grace."}
                      </td>
                      <td className="num">{money(v.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>
          </div>

          <div>
            <Section title="Top of the queue" aside={<Link href="/queue" className="underline">Full queue</Link>}>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Account</th>
                    <th className="num">Score</th>
                    <th className="num">Collectible</th>
                  </tr>
                </thead>
                <tbody>
                  {top.map((v) => (
                    <tr key={v.kase.id}>
                      <td>
                        <CaseLink id={v.kase.id}>{v.customer.name}</CaseLink>
                        <div className="sub flex items-center gap-3">
                          <DispositionTag d={v.priority.disposition} />
                          <span>{v.priority.daysOverdue} days overdue</span>
                        </div>
                      </td>
                      <td className="num font-semibold">{v.priority.score?.toFixed(1)}</td>
                      <td className="num">{money(v.priority.collectibleCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="hint mt-2">
                {act} of {live.length} open cases are at Act now (score 45 or above). Weights are configurable assumptions, not validated predictions.
              </p>
            </Section>

            <Section title="Today" aside={dateLabel(TODAY)}>
              <ul className="divide-y divide-line-soft">
                <TodayRow label="Replies waiting to be handled" n={inbox.length} href="/queue" />
                <TodayRow label="Tasks past due" n={pastDue.length} href="/tasks" risk={pastDue.length > 0} />
                <TodayRow label="Tasks due today" n={dueToday.length} href="/tasks" />
                <TodayRow label="Integration problems" n={s.steps.filter((x) => x.status === "uncertain" || x.status === "failed").length} href="/activity" risk />
              </ul>
              {pastDue.length > 0 && (
                <ul className="mt-3 text-ink-2 space-y-1">
                  {pastDue.map((t) => (
                    <li key={t.id}>
                      <Link href={`/cases/${t.caseId}`} className="underline">
                        {t.title}
                      </Link>{" "}
                      <span className="text-risk">due {relDay(t.dueOn)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </div>
      </StateGate>
    </div>
  );
}

function LedgerRow({ label, note, cents, strong, risk }: { label: string; note: string; cents: number; strong?: boolean; risk?: boolean }) {
  return (
    <tr>
      <td style={{ width: "34%" }} className={strong ? "font-semibold" : ""}>
        {label}
      </td>
      <td className="sub">{note}</td>
      <td className={`num text-base ${strong ? "font-semibold" : ""} ${risk ? "text-risk font-semibold" : ""}`} style={{ width: 180 }}>
        {money(cents)}
      </td>
    </tr>
  );
}

function TodayRow({ label, n, href, risk }: { label: string; n: number; href: string; risk?: boolean }) {
  return (
    <li className="flex items-center justify-between py-2.5">
      <Link href={href} className="hover:underline">
        {label}
      </Link>
      <span className={`tabular-nums font-semibold flex items-center gap-1.5 ${risk && n > 0 ? "text-risk" : ""}`}>
        {risk && n > 0 && <Shape kind="triangle" risk />}
        {n}
      </span>
    </li>
  );
}

void moneyShort;
