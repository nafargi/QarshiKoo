"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { allCases, useStore } from "@/lib/store";
import { dateLabel, money, stampLabel } from "@/lib/format";
import { AnalysisCard, BalanceLedger, PasteReply, PriorityBreakdown, Timeline } from "@/components/case-parts";
import { Section, StepTag } from "@/components/ui";
import { STEP_LABEL } from "@/lib/logic";

export default function CaseOverview() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const v = allCases(s).find((x) => x.kase.id === id)!;
  const openSteps = v.steps.filter((x) => ["proposed", "stale", "uncertain", "approved"].includes(x.effective));
  const tasks = v.tasks.filter((t) => t.status !== "done");

  return (
    <div className="grid gap-x-12 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div>
        {openSteps.length > 0 && (
          <Section title="Needs a decision">
            <table className="tbl">
              <tbody>
                {openSteps.map((st) => (
                  <tr key={st.id}>
                    <td className="font-semibold">{STEP_LABEL[st.type]}</td>
                    <td>
                      <StepTag s={st.effective} />
                    </td>
                    <td>{st.level}</td>
                    <td className="num">
                      <Link href={`/approvals/${st.id}`} className="btn btn-sm btn-primary">
                        Open approval
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        )}

        <Section title="Why this priority" aside={v.priority.score !== null ? `Score ${v.priority.score.toFixed(2)} · ${v.priority.disposition.replace("_", " ").toLowerCase()}` : "Gated"}>
          <div className="pt-3">
            <PriorityBreakdown v={v} />
          </div>
        </Section>

        <Section title="Communications" aside="Simulated sends are watermarked and never marked verified">
          {v.comms.length === 0 ? (
            <p className="py-6 text-ink-2">Nothing has been sent or received on this case.</p>
          ) : (
            <ul className="divide-y divide-line-soft">
              {v.comms.map((c) => (
                <li key={c.id} className="py-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="font-semibold">
                      {c.dir === "out" ? "Sent" : "Received"}: {c.subject}
                    </p>
                    <p className="text-xs text-ink-2 whitespace-nowrap">
                      {stampLabel(c.at)}
                      {c.status === "simulated" && <span className="chip ml-2">Simulated</span>}
                      {c.status === "sent" && <span className="chip ml-2">Sent, not verified</span>}
                    </p>
                  </div>
                  <pre className="mt-2 whitespace-pre-wrap font-[inherit] text-ink-2 max-w-[72ch]">{c.body}</pre>
                  {c.analysis && <AnalysisCard comm={c} />}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4">
            <PasteReply caseId={v.kase.id} />
          </div>
        </Section>
      </div>

      <div>
        <Section title="Balance">
          <BalanceLedger v={v} />
        </Section>

        <Section title="Customer">
          <dl className="kv">
            <dt>Contact</dt>
            <dd>
              {v.customer.contact}, {v.customer.contactRole}
            </dd>
            <dt>Billing email</dt>
            <dd className="mono">{v.customer.email}</dd>
            <dt>Resolved promises</dt>
            <dd>
              {v.customer.resolvedCommitments.total === 0
                ? "None yet"
                : `${v.customer.resolvedCommitments.fulfilled} of ${v.customer.resolvedCommitments.total} fulfilled`}
            </dd>
            <dt>Last outbound</dt>
            <dd>{v.kase.lastOutboundOn ? dateLabel(v.kase.lastOutboundOn) : "Never contacted from the system"}</dd>
            <dt>Case version</dt>
            <dd className="mono">v{v.kase.version} · plan v{v.kase.planVersion}</dd>
          </dl>
        </Section>

        <Section title="Open tasks" aside={`${tasks.length}`}>
          {tasks.length === 0 ? (
            <p className="py-6 text-ink-2">No open tasks.</p>
          ) : (
            <ul className="divide-y divide-line-soft">
              {tasks.map((t) => (
                <li key={t.id} className="py-3">
                  <p className="font-medium">{t.title}</p>
                  <p className="text-xs text-ink-2 mt-0.5">
                    {t.status === "snoozed" ? `Snoozed until ${dateLabel(t.snoozedUntil)}` : `Due ${dateLabel(t.dueOn)}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Timeline" aside="Messages, payments, approvals, state changes">
          <Timeline v={v} />
        </Section>
      </div>
    </div>
  );
}

void money;
