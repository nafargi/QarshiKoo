"use client";

import Link from "next/link";
import { actions, allCases, useStore } from "@/lib/store";
import { addDays, dateLabel, relDay, TODAY } from "@/lib/format";
import { EmptyState, PageHead, Section, Shape, StateGate, useHydrated, useToast } from "@/components/ui";
import type { Task, TaskKind } from "@/lib/types";

const GROUPS: { key: string; title: string; aside: string; test: (t: Task) => boolean }[] = [
  { key: "missed", title: "Missed promises", aside: "No payment recorded by the date plus grace", test: (t) => t.status === "open" && t.kind === "missed_promise" },
  { key: "decision", title: "Needs a decision", aside: "A person must confirm, set or review something", test: (t) => t.status === "open" && ["decision", "review", "verify_payment"].includes(t.kind) },
  { key: "integration", title: "Integration failures", aside: "An action ended failed or uncertain", test: (t) => t.status === "open" && t.kind === "integration" },
  { key: "today", title: "Due", aside: "Scheduled checks and follow-ups", test: (t) => t.status === "open" && t.kind === "due" },
  { key: "snoozed", title: "Snoozed", aside: "Back in the list on the date shown", test: (t) => t.status === "snoozed" },
];

const KIND: Record<TaskKind, string> = {
  missed_promise: "Missed promise",
  decision: "Decision",
  due: "Due",
  integration: "Integration",
  verify_payment: "Verify payment",
  review: "Human review",
};

export default function TasksPage() {
  const s = useStore();
  const ready = useHydrated();
  const toast = useToast();
  const views = allCases(s);
  const name = (id: string) => views.find((v) => v.kase.id === id);
  const done = s.tasks.filter((t) => t.status === "done");
  const open = s.tasks.filter((t) => t.status !== "done");

  return (
    <div className="page">
      <PageHead
        title="Tasks and missed promises"
        sub="Due work lives in a persisted task table, evaluated by the host scheduler when there is one, on dashboard load, or when you press Run review now. Evaluation is idempotent."
        actions={
          <button
            className="btn"
            onClick={() => {
              const r = actions.evaluateDue();
              toast(r.ok ? (r.message ?? "Evaluated.") : r.error, r.ok ? "ok" : "err");
            }}
          >
            Run review now
          </button>
        }
      />
      <StateGate
        loaded={ready}
        what="Tasks"
        empty={<EmptyState title="No open tasks">Tasks are created when an installment is missed, a reply needs reading, a send is uncertain, or a case needs a person.</EmptyState>}
      >
        {open.length === 0 && <EmptyState title="No open tasks">Everything due has been handled.</EmptyState>}
        {GROUPS.map((g) => {
          const rows = s.tasks.filter(g.test).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
          if (!rows.length) return null;
          return (
            <Section key={g.key} title={g.title} aside={g.aside}>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Account</th>
                    <th>Due</th>
                    <th className="num" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t) => {
                    const v = name(t.caseId);
                    const late = t.status === "open" && t.dueOn < TODAY;
                    return (
                      <tr key={t.id}>
                        <td style={{ maxWidth: 520 }}>
                          <p className="font-semibold">{t.title}</p>
                          <p className="sub mt-0.5 max-w-[64ch]">{t.detail}</p>
                          <span className="chip mt-1.5">{KIND[t.kind]}</span>
                        </td>
                        <td>
                          {v && (
                            <Link href={`/cases/${v.kase.id}`} className="underline">
                              {v.customer.name}
                            </Link>
                          )}
                          <div className="sub">{v?.invoice.number}</div>
                        </td>
                        <td>
                          <span className={`inline-flex items-center gap-1.5 ${late ? "text-risk font-semibold" : ""}`}>
                            {late && <Shape kind="triangle" risk />}
                            {t.status === "snoozed" ? dateLabel(t.snoozedUntil) : dateLabel(t.dueOn)}
                          </span>
                          <div className={`sub ${late ? "text-risk" : ""}`}>{late ? `Past due, ${relDay(t.dueOn)}` : relDay(t.status === "snoozed" ? t.snoozedUntil! : t.dueOn)}</div>
                        </td>
                        <td className="num">
                          <div className="inline-flex gap-2">
                            {t.status === "open" && (
                              <button
                                className="btn btn-sm"
                                onClick={() => {
                                  const r = actions.snoozeTask(t.id, addDays(TODAY, 2));
                                  toast(r.ok ? "Snoozed for 2 days." : r.error, r.ok ? "ok" : "err");
                                }}
                              >
                                Snooze 2 days
                              </button>
                            )}
                            <button
                              className="btn btn-sm btn-primary"
                              onClick={() => {
                                const r = actions.completeTask(t.id);
                                toast(r.ok ? "Task completed." : r.error, r.ok ? "ok" : "err");
                              }}
                            >
                              Complete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Section>
          );
        })}
        {done.length > 0 && (
          <Section title="Completed" aside={`${done.length}`}>
            <table className="tbl">
              <tbody>
                {done.map((t) => (
                  <tr key={t.id} className="text-ink-2">
                    <td>{t.title}</td>
                    <td>{name(t.caseId)?.customer.name}</td>
                    <td className="num">{dateLabel(t.dueOn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        )}
      </StateGate>
    </div>
  );
}
