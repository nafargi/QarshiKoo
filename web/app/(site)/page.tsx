"use client";

import Link from "next/link";
import { useRef } from "react";
import "./landing.css";
import { allCases, queueOrder, useStore } from "@/lib/store";
import { money, stampLabel } from "@/lib/format";
import { PriorityBreakdown } from "@/components/case-parts";
import { DispositionTag, Shape } from "@/components/ui";

function Mark({ light }: { light?: boolean }) {
  return (
    <svg width="26" height="26" viewBox="0 0 22 22" aria-hidden>
      <rect width="22" height="22" fill={light ? "#fff" : "#000"} />
      <path d="M5 15.5V6.5h5.2c2.2 0 3.6 1.2 3.6 3s-1.4 3-3.6 3H8.2" fill="none" stroke={light ? "#000" : "#fff"} strokeWidth="1.8" />
      <path d="M12 12.5l4.2 3" stroke={light ? "#000" : "#fff"} strokeWidth="1.8" />
    </svg>
  );
}

const Arrow = () => (
  <svg className="arrow" width="16" height="16" viewBox="0 0 16 16" aria-hidden>
    <path d="M2 8h11M9 3.5 13.5 8 9 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

export default function Landing() {
  const s = useStore();
  const views = allCases(s);
  const live = views.filter((v) => !["RESOLVED", "CLOSED"].includes(v.kase.state));
  const top = queueOrder(live)
    .filter((v) => v.priority.score !== null)
    .slice(0, 5);
  const k1 = views.find((v) => v.kase.id === "k1")!;
  const k3 = views.find((v) => v.kase.id === "k3")!;
  const draft = k3.steps[0];
  const ticker = [...s.audit].slice(-14).reverse();
  const hero = useRef<HTMLDivElement>(null);

  const onMove = (e: React.PointerEvent) => {
    const el = hero.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 - 1;
    const y = ((e.clientY - r.top) / r.height) * 2 - 1;
    el.style.setProperty("--px", x.toFixed(3));
    el.style.setProperty("--py", y.toFixed(3));
    el.style.setProperty("--rx", (x * 4).toFixed(2));
    el.style.setProperty("--ry", (y * 3).toFixed(2));
  };
  const onLeave = () => {
    const el = hero.current;
    if (!el) return;
    ["--px", "--py", "--rx", "--ry"].forEach((k) => el.style.setProperty(k, "0"));
  };

  return (
    <div className="lp">
      {/* ================= HERO ================= */}
      <header className="hero focus-light" onPointerMove={onMove} onPointerLeave={onLeave}>
        <div className="field" aria-hidden>
          <div className="blob b4" />
          <div className="blob b1" />
          <div className="blob b2" />
          <div className="blob b5" />
          <div className="blob b3" />
          <div className="fade" />
          <div className="grain" />
          <div className="grain fine" />
        </div>

        <nav className="nav content" aria-label="Main">
          <Link href="/" className="brand">
            <Mark light />
            QarshiKoo
          </Link>
          <div className="links">
            <a href="#how">How it works</a>
            <a href="#principles">Principles</a>
            <a href="#product">See the work</a>
            <a href="#limits">Limits</a>
          </div>
          <span className="spacer" />
          <Link href="/dashboard" className="cta cta-solid cta-sm">
            Open the demo <Arrow />
          </Link>
        </nav>

        <div className="hero-grid content">
          <div>
            <h1 className="display rise" style={{ ["--i" as string]: 0 }}>
              Every late invoice, chased. <span className="soft">Nothing sent until you approve.</span>
            </h1>
            <p className="lede rise" style={{ ["--i" as string]: 2 }}>
              QarshiKoo turns each overdue invoice into a tracked case. It ranks who to chase first and shows why, drafts the next message, reads the reply, and holds every customer-facing action for a person to approve.
            </p>
            <div className="actions rise" style={{ ["--i" as string]: 3 }}>
              <Link href="/dashboard" className="cta cta-solid">
                Open the live demo <Arrow />
              </Link>
              <a href="#how" className="cta cta-ghost">
                See how it works
              </a>
            </div>
            <p className="note-line rise" style={{ ["--i" as string]: 4 }}>
              Prototype on synthetic data. Email sending is simulated; nothing reaches a customer.
            </p>
            <div className="proof rise" style={{ ["--i" as string]: 4 }}>
              <div>
                <b>An explainable score</b>
                Six factors, every one visible.
              </div>
              <div>
                <b>AI drafts, code checks</b>
                Amounts and wording are verified.
              </div>
              <div>
                <b>One audit chain</b>
                Every change, hash-linked.
              </div>
            </div>
          </div>

          <div className="stack-wrap" ref={hero} aria-hidden>
            <div className="stack">
              {/* queue */}
              <div className="layer l-queue panel-in" style={{ ["--i" as string]: 0 }}>
                <div className="bar">
                  Recovery queue <span>Ordered by score</span>
                </div>
                <table className="tbl">
                  <tbody>
                    {top.map((v, i) => (
                      <tr key={v.kase.id}>
                        <td className="num" style={{ width: 22, color: "#8a8a8a" }}>
                          {i + 1}
                        </td>
                        <td>
                          <b>{v.customer.name}</b>
                          <div className="sub">
                            {v.invoice.number} · {v.priority.daysOverdue} days overdue
                          </div>
                        </td>
                        <td>
                          <DispositionTag d={v.priority.disposition} />
                        </td>
                        <td className="num" style={{ fontWeight: 650 }}>
                          {v.priority.score?.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* approval */}
              <div className="layer l-approval panel-in" style={{ ["--i" as string]: 1 }}>
                <div className="bar">
                  Send reminder <span>You approve (L2)</span>
                </div>
                <div className="draft-body">
                  <b>{draft.draft?.subject}</b>
                  <p style={{ marginTop: 6 }}>
                    Hello Priya, our records show invoice INV-2063 for {money(k3.balance)}, due on 2 October 2026, is still open. If it has already been paid, please tell us the payment date…
                  </p>
                </div>
                <div style={{ marginTop: 6 }}>
                  {["Amounts match case facts", "No banned terms", "Length within limit"].map((c) => (
                    <div className="checkrow" key={c}>
                      <Shape kind="square" />
                      <span style={{ fontWeight: 560 }}>Pass</span>
                      <span style={{ color: "#595959" }}>{c}</span>
                    </div>
                  ))}
                </div>
                <div className="approve-row">
                  <span className="b">Reject</span>
                  <span className="b">Edit draft</span>
                  <span className="b p">Approve and send</span>
                </div>
              </div>

              {/* stale */}
              <div className="layer l-stale panel-in" style={{ ["--i" as string]: 2 }}>
                <div className="bar">
                  <span style={{ display: "inline-flex", gap: 8, alignItems: "center", color: "#08070a", fontWeight: 600 }}>
                    <Shape kind="diamond" /> Approval stale
                  </span>
                </div>
                <div style={{ padding: "12px 16px 14px", lineHeight: 1.5 }}>
                  <div style={{ color: "#595959" }}>Invoice balance changed</div>
                  <div style={{ marginTop: 4 }}>
                    <s style={{ color: "#8a8a8a" }}>$6,420.00</s> <b>→ $4,420.00</b>
                  </div>
                  <div style={{ marginTop: 8, color: "#595959" }}>A payment was recorded after approval. It cannot send until renewed.</div>
                </div>
              </div>

              {/* score */}
              <div className="layer l-score panel-in" style={{ ["--i" as string]: 3 }}>
                <div className="bar">
                  Why {k1.priority.score?.toFixed(1)} <span>{k1.customer.name}</span>
                </div>
                <div style={{ padding: "8px 0 12px" }}>
                  {k1.priority.factors.map((f) => (
                    <div className="dial-row" key={f.key}>
                      <b>{f.key}</b>
                      <div className="meter">
                        <i style={{ width: `${(f.value ?? 0) * 100}%` }} />
                      </div>
                      <span className="num">{f.points.toFixed(1)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* hash */}
              <div className="layer l-hash panel-in" style={{ ["--i" as string]: 4 }}>
                <div style={{ padding: "13px 16px", lineHeight: 1.5 }}>
                  <div style={{ opacity: 0.7 }}>Bound to content hash</div>
                  <div className="mono" style={{ color: "#fff", marginTop: 2 }}>
                    {draft.contentHash}
                  </div>
                  <div style={{ marginTop: 8, opacity: 0.7 }}>Simulated send. Never marked verified.</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="ticker content" aria-label="Recent audit events from the demo" role="marquee">
          <div className="ticker-track">
            {[0, 1].map((dup) => (
              <div key={dup} style={{ display: "flex" }} aria-hidden={dup === 1}>
                {ticker.map((a) => (
                  <span className="ticker-item" key={`${dup}-${a.seq}`}>
                    <span className="t">{stampLabel(a.at)}</span>
                    <b className="mono" style={{ fontWeight: 500 }}>
                      {a.action}
                    </b>
                    <span>{a.entity}</span>
                    <span className="h">{a.hash.slice(0, 8)}</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </header>

      {/* ================= PROBLEM ================= */}
      <section className="sec wrap" aria-labelledby="p-h">
        <div className="problem">
          <h2 id="p-h" className="display">
            Late invoices are chased from inboxes, spreadsheets and memory.
          </h2>
          <div className="rows">
            <div>
              <span className="n">1</span>
              <div>
                <b>Follow-ups are forgotten.</b>
                <p>Nobody knows who was written to last, or when the next nudge is due.</p>
              </div>
            </div>
            <div>
              <span className="n">2</span>
              <div>
                <b>Replies are read inconsistently.</b>
                <p>A promise, a dispute and a payment claim all look like “a reply”, and each needs a different response.</p>
              </div>
            </div>
            <div>
              <span className="n">3</span>
              <div>
                <b>Promises are not tracked to their dates.</b>
                <p>“We will pay on the 30th” is remembered until the 30th, and then no one checks.</p>
              </div>
            </div>
            <div>
              <span className="n">4</span>
              <div>
                <b>Disputes freeze balances that are not in dispute.</b>
                <p>One damaged pallet should not stop a request for the other $18,400.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= HOW ================= */}
      <section id="how" className="sec wrap" aria-labelledby="h-h">
        <h2 id="h-h" className="display">
          One case per invoice, from first reminder to paid.
        </h2>
        <ol className="steps">
          {[
            ["Import", "Upload a CSV. Every overdue invoice becomes a case with its own history.", "System"],
            ["Rank", "A 0 to 100 score from six visible factors orders the queue and explains itself.", "System"],
            ["Propose", "One next step from a fixed ladder, with a draft, evidence, and a fallback.", "System + AI"],
            ["Approve", "You read it, edit it, and approve. If the facts change first, the approval goes stale.", "You"],
            ["Record", "Replies are read and checked; payments you record are the only thing that moves a balance.", "You"],
          ].map(([t, d, who], i) => (
            <li key={t}>
              <div className="no">{i + 1}</div>
              <h3>{t}</h3>
              <p>{d}</p>
              <span className={`who ${who === "You" ? "you" : ""}`}>{who}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* ================= PRINCIPLES ================= */}
      <section id="principles" className="sec wrap" aria-labelledby="pr-h" style={{ paddingTop: "clamp(72px,10vw,150px)" }}>
        <div className="grain-panel" style={{ padding: "clamp(40px,6vw,96px) clamp(24px,4vw,72px)" }}>
          <h2 id="pr-h" className="display" style={{ color: "#fff", maxWidth: "20ch" }}>
            Four rules that hold the system together.
          </h2>
          <div className="principles">
            <div>
              <span className="tag">Code</span>
              <div className="big">Calculates and enforces.</div>
              <p>Balances, scores, dates and approval levels come from deterministic code you can read, never from a model.</p>
            </div>
            <div>
              <span className="tag">AI</span>
              <div className="big">Reads and writes.</div>
              <p>It extracts facts from replies and drafts wording. Every output is checked by code before it can touch a record.</p>
            </div>
            <div>
              <span className="tag">People</span>
              <div className="big">Approve.</div>
              <p>Every customer-facing message needs a person, bound to the exact text. No bulk approval.</p>
            </div>
            <div>
              <span className="tag">Database</span>
              <div className="big">Refuses inconsistency.</div>
              <p>Constraints block a second live promise, a duplicate send, or a payment in the wrong currency.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ================= PRODUCT ================= */}
      <section id="product" className="sec wrap" aria-labelledby="pd-h">
        <div className="tour">
          <div className="copy">
            <h2 id="pd-h" className="display">
              A score you can argue with.
            </h2>
            <p>
              Each case stores every factor behind its priority: the input, the value, the weight and the points. If you disagree with the order, you can see exactly which weight to question.
            </p>
            <p>The weights are labelled as configurable assumptions, not validated predictions, because that is what they are.</p>
            <div style={{ marginTop: 28, display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Link href="/cases/k1" className="cta cta-ink">
                Open this case <Arrow />
              </Link>
              <Link href="/approvals/s11" className="cta" style={{ border: "1px solid #08070a" }}>
                See a stale approval
              </Link>
            </div>
          </div>
          <div>
            <div className="window">
              <PriorityBreakdown v={k1} />
            </div>
            <p className="window-cap">Halvorsen Marine Supply, INV-2041, from the demo data. Invented customer and amounts.</p>
          </div>
        </div>
      </section>

      {/* ================= LIMITS ================= */}
      <section id="limits" className="sec wrap" aria-labelledby="l-h">
        <h2 id="l-h" className="display">
          What it will not do, and what this prototype does not yet.
        </h2>
        <div className="limits">
          <div>
            <h3>It will never</h3>
            <ul>
              {[
                "Send a customer message without a person approving that exact text.",
                "Threaten, mention legal action, credit reporting or agency referral. No such step exists.",
                "Change a balance without a payment you recorded.",
                "Let the AI decide that a payment happened or a promise was kept.",
              ].map((t) => (
                <li key={t}>
                  <Shape kind="cross" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3>This prototype does not yet</h3>
            <ul>
              {[
                "Send real email. Gmail and Telegram are simulated and clearly labelled.",
                "Read a bank feed. Payments are recorded by an operator, the only trusted source.",
                "Prove its AI accuracy. That needs a labelled test set; every extraction is confirmed by a person until then.",
                "Give legal advice. Collection rules vary by jurisdiction.",
              ].map((t) => (
                <li key={t}>
                  <Shape kind="square-open" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ================= CLOSER ================= */}
      <section className="closer grain-panel focus-light" aria-labelledby="c-h">
        <h2 id="c-h" className="display">
          See a whole case, start to finish.
        </h2>
        <p>The demo runs on invented customers. Approve a draft, record a payment, watch an approval go stale.</p>
        <div style={{ marginTop: 34, display: "flex", gap: 12, flexWrap: "wrap" }}>
          <Link href="/dashboard" className="cta cta-solid">
            Open the live demo <Arrow />
          </Link>
          <Link href="/help" className="cta cta-ghost">
            Read the two-minute explanation
          </Link>
        </div>
      </section>

      <footer className="foot">
        <span>QarshiKoo · stateful payment recovery for B2B invoices · prototype on synthetic data</span>
        <span>Nothing here is legal advice.</span>
      </footer>
    </div>
  );
}
