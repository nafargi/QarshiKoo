"use client";

import Link from "next/link";
import "./landing.css";
import { allCases, useStore } from "@/lib/store";
import { PriorityBreakdown } from "@/components/case-parts";
import { Shape } from "@/components/ui";
import { useEffect, useState } from "react";
import { HeroGate } from "@/components/hero-gate";

const Arrow = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
    <path d="M2 8h11M9 3.5 13.5 8 9 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

export default function Landing() {
  const s = useStore();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    const saved = new URLSearchParams(location.search).get("theme") ?? localStorage.getItem("qk-theme");
    setTheme(saved === "dark" || saved === "light" ? saved : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  }, []);
  const toggleTheme = () =>
    setTheme((t) => {
      const n = t === "dark" ? "light" : "dark";
      localStorage.setItem("qk-theme", n);
      return n;
    });
  const k1 = allCases(s).find((v) => v.kase.id === "k1")!;

  return (
    <div className="lp" data-theme={theme}>
      <HeroGate theme={theme} onToggleTheme={toggleTheme} />

      {/* ================= PROBLEM ================= */}
      <section className="sec container" aria-labelledby="p-h">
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
      <section id="how" className="sec container" aria-labelledby="h-h">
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
      <section id="principles" className="sec container" aria-labelledby="pr-h">
        <div className="panel panel-red" style={{ padding: "clamp(40px,6vw,92px) clamp(24px,4vw,72px)" }}>
          <h2 id="pr-h" className="display" style={{ maxWidth: "20ch" }}>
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
      <section id="product" className="sec container" aria-labelledby="pd-h">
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
              <Link href="/approvals/s11" className="cta cta-line">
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
      <section id="limits" className="sec container" aria-labelledby="l-h">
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
      <section className="container" aria-labelledby="c-h">
        <div className="panel panel-ink closer">
          <h2 id="c-h" className="display">
            See a whole case, start to finish.
          </h2>
          <p>The demo runs on invented customers. Approve a draft, record a payment, watch an approval go stale.</p>
          <div style={{ marginTop: 34, display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Link href="/dashboard" className="cta cta-ink">
              Open the live demo <Arrow />
            </Link>
            <Link href="/help" className="cta cta-line">
              Read the two-minute explanation
            </Link>
          </div>
        </div>
      </section>

      <footer className="container foot">
        <span>QarshiKoo · stateful payment recovery for B2B invoices · prototype on synthetic data</span>
        <span>Nothing here is legal advice.</span>
      </footer>
    </div>
  );
}
