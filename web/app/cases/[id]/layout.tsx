"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { actions, allCases, useStore } from "@/lib/store";
import { dateLabel, money } from "@/lib/format";
import { DispositionTag, EmptyState, StateGate, StateTag, useHydrated, useToast } from "@/components/ui";
import { RecordPayment, ReasonForm } from "@/components/case-parts";

export default function CaseLayout({ children }: { children: ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const pathname = usePathname();
  const s = useStore();
  const ready = useHydrated();
  const toast = useToast();
  const [panel, setPanel] = useState<null | "pay" | "pause" | "close">(null);
  const v = allCases(s).find((x) => x.kase.id === id);

  if (!v) {
    return (
      <div className="page">
        <EmptyState title="Case not found" action={<Link href="/queue" className="btn">Back to the queue</Link>}>
          No case with this id exists in your organization.
        </EmptyState>
      </div>
    );
  }
  const base = `/cases/${id}`;
  const tabs = [
    { href: base, label: "Overview" },
    { href: `${base}/plan`, label: "Plan", n: v.steps.filter((x) => ["proposed", "stale", "uncertain"].includes(x.effective)).length },
    { href: `${base}/commitments`, label: "Commitments" },
    { href: `${base}/dispute`, label: "Dispute" },
  ];
  const closed = ["RESOLVED", "CLOSED"].includes(v.kase.state);

  return (
    <div className="page">
      <nav aria-label="Breadcrumb" className="text-xs text-ink-2 mb-3">
        <Link href="/queue" className="underline">
          Recovery queue
        </Link>
        <span className="mx-1.5">/</span>
        {v.invoice.number}
      </nav>

      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-b-2 border-ink pb-4">
        <div>
          <h1 className="text-xl leading-tight">{v.customer.name}</h1>
          <p className="mt-1 text-ink-2">
            {v.invoice.number} · issued {dateLabel(v.invoice.issuedOn)} · due {dateLabel(v.invoice.dueOn)} · {v.customer.contact}, {v.customer.contactRole}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <StateTag s={v.kase.state} />
            <DispositionTag d={v.priority.disposition} />
            {v.priority.score !== null && <span className="font-semibold">Score {v.priority.score.toFixed(1)}</span>}
            {v.priority.daysOverdue > 0 && <span className="text-ink-2">{v.priority.daysOverdue} days overdue</span>}
          </div>
        </div>
        <div className="flex items-end gap-6">
          <div className="text-right">
            <div className="text-xs text-ink-2">Outstanding</div>
            <div className="text-2xl font-semibold tabular-nums leading-none mt-1">{money(v.balance)}</div>
          </div>
          <div className="flex gap-2 no-print">
            <button className="btn btn-primary" disabled={closed} onClick={() => setPanel(panel === "pay" ? null : "pay")}>
              Record payment
            </button>
            {v.kase.state === "PAUSED" ? (
              <button
                className="btn"
                onClick={() => {
                  const r = actions.resumeCase(v.kase.id);
                  toast(r.ok ? (r.message ?? "Resumed.") : r.error, r.ok ? "ok" : "err");
                }}
              >
                Resume
              </button>
            ) : (
              <button className="btn" disabled={closed} onClick={() => setPanel(panel === "pause" ? null : "pause")}>
                Pause
              </button>
            )}
            <button className="btn btn-danger" disabled={closed} onClick={() => setPanel(panel === "close" ? null : "close")}>
              Close
            </button>
          </div>
        </div>
      </header>

      {v.kase.state === "PAUSED" && v.kase.pausedReason && (
        <div className="note mt-4">
          <p>
            <span className="font-semibold">Paused.</span> {v.kase.pausedReason} Resuming re-evaluates the case from current facts; it does not restore an old state.
          </p>
        </div>
      )}
      {v.kase.state === "NEEDS_HUMAN" && (
        <div className="note note-risk mt-4" role="alert">
          <p>
            <span className="font-semibold text-risk">Needs a human.</span> {v.kase.needsHumanReason} No customer draft was prepared.
          </p>
        </div>
      )}

      {panel === "pay" && <RecordPayment v={v} onDone={() => setPanel(null)} />}
      {panel === "pause" && (
        <ReasonForm
          title="Pause this case"
          confirmLabel="Pause case"
          help="A paused case is excluded from the queue and no steps are proposed."
          onCancel={() => setPanel(null)}
          onSubmit={(reason) => {
            const r = actions.pauseCase(v.kase.id, reason);
            if (!r.ok) return r.error;
            toast("Case paused.");
            setPanel(null);
            return null;
          }}
        />
      )}
      {panel === "close" && (
        <ReasonForm
          title="Close this case"
          confirmLabel="Close case"
          danger
          help="Closing cancels every unexecuted step. A write-off needs an owner (L3). The invoice and its history stay."
          onCancel={() => setPanel(null)}
          onSubmit={(reason) => {
            const r = actions.closeCase(v.kase.id, reason);
            if (!r.ok) return r.error;
            toast("Case closed.");
            setPanel(null);
            return null;
          }}
        />
      )}

      <div className="tabs mt-6 no-print" role="tablist" aria-label="Case sections">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} className="tab" aria-current={pathname === t.href ? "page" : undefined}>
            {t.label}
            {t.n ? <span className="ml-2 tabular-nums font-semibold text-ink">{t.n}</span> : null}
          </Link>
        ))}
      </div>

      <StateGate loaded={ready} what="This case" rows={6}>
        {children}
      </StateGate>
    </div>
  );
}
