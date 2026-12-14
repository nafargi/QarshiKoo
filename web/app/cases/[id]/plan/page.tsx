"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { allCases, useStore } from "@/lib/store";
import { OBJECTIVE_LABEL, STEP_LABEL, isCustomerFacing } from "@/lib/logic";
import { dateLabel } from "@/lib/format";
import { EmptyState, LevelChip, Section, StepTag } from "@/components/ui";

export default function PlanPage() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const v = allCases(s).find((x) => x.kase.id === id)!;
  const versions = [...new Set(v.steps.map((x) => x.planVersion))].sort((a, b) => b - a);

  if (!v.steps.length) {
    return (
      <EmptyState title="No plan yet">
        {v.priority.disposition === "MONITOR"
          ? `This invoice is not overdue. A plan is created on ${dateLabel(v.invoice.dueOn)} plus one day.`
          : "A plan is created for an open, overdue case with a balance above zero that is not paused."}
      </EmptyState>
    );
  }

  return (
    <div>
      <div className="note mt-6">
        <p className="max-w-[88ch]">
          <span className="font-semibold">How a plan works.</span> A fixed policy table chooses step types, approval levels and triggers. The model only writes the wording and a rationale; it cannot add steps or change levels. Only the next actionable step is proposed. Later steps become proposed when their trigger fires and revalidation passes.
        </p>
      </div>

      {versions.map((pv) => {
        const steps = v.steps.filter((x) => x.planVersion === pv);
        const current = pv === v.kase.planVersion;
        return (
          <Section key={pv} title={`Plan version ${pv}${current ? ", current" : ""}`} aside={current ? OBJECTIVE_LABEL[v.kase.objective] : "Superseded by a later plan"}>
            <ol>
              {steps.map((st, i) => (
                <li key={st.id} className={`grid gap-x-8 gap-y-3 py-5 lg:grid-cols-[44px_minmax(0,1.1fr)_minmax(0,1fr)] ${i > 0 ? "border-t border-line-soft" : ""}`}>
                  <div className="text-lg font-semibold tabular-nums text-ink-2">{st.order}</div>
                  <div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <h3 className="text-base">{STEP_LABEL[st.type]}</h3>
                      <StepTag s={st.effective} />
                      <LevelChip level={st.level} />
                    </div>
                    <p className="mt-2 max-w-[62ch]">{st.rationale}</p>
                    {st.evidence.length > 0 && (
                      <ul className="mt-2 text-ink-2 list-disc pl-4">
                        {st.evidence.map((e) => (
                          <li key={e}>{e}</li>
                        ))}
                      </ul>
                    )}
                    <p className="mt-2 text-xs text-ink-2">
                      Rules fired: {st.ruleIds.map((r) => <span key={r} className="mono mr-2">{r}</span>)}
                    </p>
                    {(st.effective === "proposed" || st.effective === "stale" || st.effective === "uncertain") && (
                      <Link href={`/approvals/${st.id}`} className="btn btn-primary btn-sm mt-3">
                        {st.effective === "stale" ? "Review and renew" : st.effective === "uncertain" ? "Resolve send" : isCustomerFacing(st.type) ? "Open approval" : "Open"}
                      </Link>
                    )}
                  </div>
                  <dl className="kv">
                    <dt>Trigger</dt>
                    <dd>{st.trigger}</dd>
                    <dt>Expected outcome</dt>
                    <dd>{st.expected || "–"}</dd>
                    <dt>Alternative</dt>
                    <dd>{st.alternative || "–"}</dd>
                    <dt>Escalation</dt>
                    <dd>{st.escalation || "–"}</dd>
                  </dl>
                </li>
              ))}
            </ol>
          </Section>
        );
      })}
    </div>
  );
}
