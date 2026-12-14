"use client";

import { useMemo, useState } from "react";
import { allCases, useStore } from "@/lib/store";
import { stampLabel } from "@/lib/format";
import { verifyChain } from "@/lib/logic";
import { EmptyState, Hash, PageHead, Section, Shape, StateGate, useHydrated } from "@/components/ui";

const INTEGRATIONS = [
  { name: "Gemini", role: "Reply analysis and drafting", mode: "Live", status: "Healthy", last: "19 Oct, 10:31", err: "none", note: "Access and quota are unverified. Circuit breaker opens after 3 failures in 5 minutes; cases stay operable without it." },
  { name: "Gmail send", role: "Customer messages", mode: "Simulated", status: "OAuth not completed", last: "n/a", err: "none", note: "Sends are watermarked and never marked verified. Live sending needs the OAuth flow." },
  { name: "Gmail read", role: "Reply ingestion", mode: "Not built", status: "Replies enter by paste", last: "n/a", err: "n/a", note: "Polling is a follow-up item; restricted-scope rules are unverified." },
  { name: "Telegram", role: "Internal alerts", mode: "Simulated", status: "No bot token", last: "n/a", err: "none", note: "Alerts never block the workflow." },
];

export default function ActivityPage() {
  const s = useStore();
  const ready = useHydrated();
  const views = allCases(s);
  const [action, setAction] = useState("all");
  const [caseId, setCaseId] = useState("all");
  const [actor, setActor] = useState("all");
  const verify = useMemo(() => verifyChain(s.audit), [s.audit]);
  const actions = [...new Set(s.audit.map((a) => a.action))].sort();
  const rows = [...s.audit]
    .filter((a) => (action === "all" || a.action === action) && (caseId === "all" || a.caseId === caseId) && (actor === "all" || a.actorType === actor))
    .reverse();

  return (
    <div className="page">
      <PageHead title="Activity and integrations" sub="Integration mode and health, and the append-only audit trail. Events carry ids and hashes, never message bodies or addresses." />
      <StateGate loaded={ready} what="Activity" empty={<EmptyState title="No audit events yet">Every state change writes an audit event in the same transaction.</EmptyState>}>
        <Section id="integrations" title="Integrations" aside="Live or simulated is always shown">
          <table className="tbl">
            <thead>
              <tr>
                <th>Integration</th>
                <th>Mode</th>
                <th>Status</th>
                <th>Last success</th>
                <th>Last error</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {INTEGRATIONS.map((i) => (
                <tr key={i.name}>
                  <td>
                    <span className="font-semibold">{i.name}</span>
                    <div className="sub">{i.role}</div>
                  </td>
                  <td>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Shape kind={i.mode === "Live" ? "square" : i.mode === "Simulated" ? "square-open" : "dash"} />
                      {i.mode}
                    </span>
                  </td>
                  <td>{i.status}</td>
                  <td>{i.last}</td>
                  <td>{i.err}</td>
                  <td className="sub" style={{ maxWidth: 380 }}>{i.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section
          title="Audit trail"
          aside={
            <span className="inline-flex items-center gap-1.5">
              <Shape kind={verify.ok ? "square" : "triangle"} risk={!verify.ok} />
              {verify.ok ? `Hash chain verified, ${s.audit.length} events` : `Chain broken at event ${verify.brokenAt}`}
            </span>
          }
        >
          <div className="flex flex-wrap items-end gap-4 py-3 no-print">
            <div className="field">
              <label htmlFor="fa">Action</label>
              <select id="fa" className="select !w-52" value={action} onChange={(e) => setAction(e.target.value)}>
                <option value="all">All actions</option>
                {actions.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="fc">Case</label>
              <select id="fc" className="select !w-52" value={caseId} onChange={(e) => setCaseId(e.target.value)}>
                <option value="all">All cases</option>
                {views.map((v) => (
                  <option key={v.kase.id} value={v.kase.id}>
                    {v.customer.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="fb">Actor</label>
              <select id="fb" className="select !w-36" value={actor} onChange={(e) => setActor(e.target.value)}>
                <option value="all">Anyone</option>
                <option value="user">People</option>
                <option value="system">System</option>
                <option value="ai">Model</option>
              </select>
            </div>
            <p className="hint ml-auto max-w-[44ch]">The app role may insert and read only. The chain makes edits detectable, not impossible; it is not tamper-proof against a superuser.</p>
          </div>
          <table className="tbl">
            <thead>
              <tr>
                <th className="num">#</th>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Change</th>
                <th>Reference</th>
                <th>Hash</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.seq}>
                  <td className="num text-ink-2">{a.seq}</td>
                  <td className="whitespace-nowrap">{stampLabel(a.at)}</td>
                  <td className="whitespace-nowrap">
                    {a.actor}
                    <div className="sub">{a.actorType === "ai" ? "model" : a.actorType}</div>
                  </td>
                  <td>
                    <span className="mono">{a.action}</span>
                    {a.result === "noop" && <span className="chip ml-2">no-op</span>}
                  </td>
                  <td>{a.entity}</td>
                  <td className="sub whitespace-nowrap">{a.from || a.to ? `${a.from ?? "–"} → ${a.to ?? "–"}` : "–"}</td>
                  <td className="sub" style={{ maxWidth: 300 }}>{a.ref ?? "–"}</td>
                  <td>
                    <Hash v={a.hash.slice(0, 8)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="py-8 text-ink-2">No events match these filters.</p>}
        </Section>
      </StateGate>
    </div>
  );
}
