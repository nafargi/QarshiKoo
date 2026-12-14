import Link from "next/link";
import { PageHead, Section } from "@/components/ui";

const STEPS: [string, string][] = [
  ["Import your overdue invoices", "You upload a list of invoices. Each invoice that is past its due date becomes a case. Nothing is sent to anyone."],
  ["QarshiKoo ranks them", "Every case gets a score from 0 to 100 so you know who to work on first, and it shows exactly why. Higher means more urgent."],
  ["It proposes the next step", "For each case it suggests one step, for example a friendly reminder email, and writes a draft. It never sends anything by itself."],
  ["You approve or change it", "You read the draft, edit it if you like, and approve. Only then is it sent. If the facts change before you approve, the approval expires and you check again."],
  ["Replies and payments are recorded", "When a customer replies or promises to pay, you paste the reply in, the system extracts the dates and amounts, and you confirm. A balance only changes when you record a real payment."],
];

const WORDS: [string, string][] = [
  ["Case", "One overdue invoice and everything that has happened to it."],
  ["Score and band", "A 0 to 100 urgency number. Act now is 45 or above, Review soon is 30 to 45, Routine is below 30. The weights are adjustable assumptions, not predictions."],
  ["Waiting", "Nothing to do yet: the customer promised a date that has not arrived, or you wrote to them in the last 3 days."],
  ["Intervene", "A person has to decide. For example, the customer disputes the invoice and the amount is not known."],
  ["Proposed", "The system suggested it. Nothing has happened yet."],
  ["Stale", "You or the system approved something, but the invoice changed afterwards (for example a payment came in). It cannot be sent until you review it again."],
  ["Uncertain", "A message was sent but the email service never confirmed it. It is never re-sent automatically; you check your Sent folder and tell the system."],
  ["Simulated", "Pretend mode. Email is not connected yet, so approving only records that it would have been sent. Nothing reaches a customer."],
  ["Missed promise", "A customer promised a payment by a date and no payment is recorded by that date plus one day. It is a rule on recorded data, not a verdict."],
  ["Commitment", "A promise to pay, split into installments with dates. It only counts after you confirm it."],
  ["Dispute", "The customer says part of the invoice is wrong. The disputed part is held back from reminders; the rest stays collectible."],
];

const LEVELS: [string, string, string][] = [
  ["Automatic (L0)", "Internal and reversible", "Creating a task, holding a case, ranking the queue."],
  ["You confirm (L1)", "Changes a fact the system relies on", "Confirming a promise, recording a payment, opening a dispute."],
  ["You approve (L2)", "Anything a customer will read", "Every email. Each one is approved individually, no bulk approval."],
  ["Owner approves (L3)", "Changes money or reopens things", "Credits, write-offs, cancellations. Switch the top-bar role to Owner to try it."],
];

const TRY: [string, string, string][] = [
  ["Approve a first reminder", "/approvals/s5", "Okonkwo & Reyes Dental. Read the draft, then try editing the amount to something wrong and watch the checks fail."],
  ["See a stale approval", "/approvals/s11", "Wexford Paper. A payment arrived after approval, so it cannot be sent until you renew it."],
  ["Read a customer reply", "/cases/k2", "Brightwell Logistics. The system extracted a promise from the reply; confirm it."],
  ["See why one account ranks first", "/cases/k1", "Halvorsen Marine. Every factor behind the score is listed."],
  ["Record a payment", "/cases/k6", "Tallgrass Agri. Use Record payment at the top right and watch the balance change."],
  ["Handle a dispute", "/cases/k4/dispute", "Pinecrest Fabrication. Part of the invoice is disputed, the rest is still collectible."],
];

export default function HelpPage() {
  return (
    <div className="page">
      <PageHead title="What is QarshiKoo?" sub="A tool for a small finance team that chases late B2B invoices. It keeps every overdue invoice organised, tells you who to chase first, drafts the messages, and makes sure a person approves everything a customer sees." />

      <Section title="How it works, in five steps">
        <ol className="divide-y divide-line-soft">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="grid grid-cols-[36px_minmax(0,300px)_1fr] gap-4 py-3.5">
              <span className="text-lg font-semibold tabular-nums text-ink-2">{i + 1}</span>
              <span className="font-semibold">{t}</span>
              <span className="text-ink-2 max-w-[80ch]">{d}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 max-w-[90ch]">
          <span className="font-semibold">The rule behind everything:</span> the code does the arithmetic and enforces the rules, the AI only reads and writes text, and a person approves. The AI never sends anything, changes a balance, or decides a payment happened.
        </p>
      </Section>

      <Section title="Try the demo" aside="This is a prototype with invented customers. Nothing is real or sent.">
        <table className="tbl">
          <tbody>
            {TRY.map(([t, href, d]) => (
              <tr key={t}>
                <td className="font-semibold" style={{ width: 280 }}>{t}</td>
                <td className="text-ink-2">{d}</td>
                <td className="num"><Link href={href} className="btn btn-sm btn-primary">Open</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <div className="grid gap-x-12 xl:grid-cols-2">
        <Section title="Words you will see">
          <dl className="kv" style={{ gridTemplateColumns: "150px 1fr" }}>
            {WORDS.map(([w, d]) => (
              <div key={w} className="contents">
                <dt className="font-semibold text-ink">{w}</dt>
                <dd className="text-ink-2">{d}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <div>
          <Section title="Who has to approve what">
            <table className="tbl">
              <tbody>
                {LEVELS.map(([l, w, e]) => (
                  <tr key={l}>
                    <td className="font-semibold whitespace-nowrap">{l}</td>
                    <td>
                      {w}
                      <div className="sub">{e}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>

          <Section title="The top bar" aside="Click any status to see details">
            <dl className="kv" style={{ gridTemplateColumns: "150px 1fr" }}>
              <dt>AI</dt>
              <dd className="text-ink-2">Reads customer replies and drafts messages. Connected.</dd>
              <dt>Email</dt>
              <dd className="text-ink-2">Not connected, so sending is simulated and nothing reaches a customer.</dd>
              <dt>Alerts</dt>
              <dd className="text-ink-2">Telegram alerts. Not connected yet.</dd>
              <dt>Screen state</dt>
              <dd className="text-ink-2">Prototype tool: previews how a screen looks while loading, empty, or in error.</dd>
              <dt>Signed in as</dt>
              <dd className="text-ink-2">Prototype tool: switch between operator, owner and viewer to see what each may do.</dd>
            </dl>
          </Section>
        </div>
      </div>
    </div>
  );
}
