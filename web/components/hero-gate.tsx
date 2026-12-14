"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef } from "react";

type Theme = "light" | "dark";
type Item = { name: string; amt: number; score: number };

const ITEMS: Item[] = [
  { name: "Halvorsen Marine Supply", amt: 1840000, score: 91 },
  { name: "Pinecrest Fabrication", amt: 1275000, score: 82 },
  { name: "Okonkwo & Reyes", amt: 318000, score: 63 },
  { name: "Brightwell Foods", amt: 642000, score: 48 },
  { name: "Wexford Tooling", amt: 420000, score: 41 },
  { name: "Harbour & Finch", amt: 930000, score: 57 },
  { name: "Meridian Freight", amt: 780000, score: 36 },
  { name: "Castellan Textiles", amt: 1560000, score: 74 },
  { name: "Lindqvist Optics", amt: 215000, score: 22 },
  { name: "Dunmore Plastics", amt: 540000, score: 38 },
  { name: "Ashgrove Print", amt: 198000, score: 18 },
  { name: "Teague & Moss", amt: 880000, score: 52 },
  { name: "Norwood Cable", amt: 1120000, score: 69 },
  { name: "Calder Hydraulics", amt: 360000, score: 29 },
  { name: "Fenwick Paper", amt: 610000, score: 44 },
  { name: "Rowan Glassworks", amt: 275000, score: 31 },
];

type Card = { id: number; lane: number; x: number; speed: number; passing: boolean; counted: boolean; item: Item };
type Colors = { fg: string; bg: string; card: string; line: string; red: string; muted: string };

const GAP = 8;
const PITCH = 46;
const CH = 34;

function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const usd = (c: number) => "$" + Math.round(c / 100).toLocaleString("en-US");

export function HeroGate({ theme, onToggleTheme }: { theme: Theme; onToggleTheme: () => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const heldRef = useRef<HTMLElement>(null);
  const apprRef = useRef<HTMLElement>(null);
  const colorsRef = useRef<Colors>({ fg: "#0a0809", bg: "#fff", card: "#fff", line: "#b1b1b1", red: "#e1173b", muted: "#5b5558" });
  const approveNext = useRef<() => void>(() => {});

  useEffect(() => {
    const root = stageRef.current?.closest(".lp") as HTMLElement | null;
    if (!root) return;
    const cs = getComputedStyle(root);
    const g = (n: string, d: string) => cs.getPropertyValue(n).trim() || d;
    colorsRef.current = {
      fg: g("--fg", "#0a0809"),
      bg: g("--bg", "#fff"),
      card: g("--card", "#fff"),
      line: g("--line", "#b1b1b1"),
      red: g("--red", "#e1173b"),
      muted: g("--muted", "#5b5558"),
    };
  }, [theme]);

  useEffect(() => {
    const stage = stageRef.current!;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rnd = mulberry(7);
    let W = 0;
    let H = 0;
    let dpr = 1;
    let CW = 216;
    let gateX = 0;
    let lanes = 8;
    let top = 0;
    let cards: Card[] = [];
    let nextId = 1;
    let nextItem = 0;
    let approved = 0;
    let hover: number | null = null;
    let raf = 0;
    let last = 0;
    let visible = true;
    let autoT = 0;
    let userAt = -99;
    let boost = 0;
    let clock = 0;
    const spawnT: number[] = [];

    const laneY = (l: number) => top + l * PITCH + PITCH / 2;
    const frontOf = (l: number) => cards.find((c) => c.lane === l && !c.passing);
    const limitFor = (c: Card) => {
      const ahead = cards.filter((o) => o.lane === c.lane && !o.passing && o.id < c.id);
      const prev = ahead.length ? ahead[ahead.length - 1] : null;
      return prev ? prev.x - CW - GAP : gateX - CW - 6;
    };
    const isHeld = (c: Card) => !c.passing && c.x >= limitFor(c) - 1.5 && (frontOf(c.lane) === c ? true : true);

    const resize = () => {
      const r = stage.getBoundingClientRect();
      W = Math.max(300, Math.round(r.width));
      H = Math.max(240, Math.round(r.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = W + "px";
      canvas.style.height = H + "px";
      CW = Math.min(216, W * 0.36);
      gateX = Math.max(CW * 2 + 80, W * 0.64);
      lanes = Math.max(4, Math.floor((H - 28) / PITCH));
      top = (H - lanes * PITCH) / 2 + 6;
      cards = cards.filter((c) => c.lane < lanes);
      while (spawnT.length < lanes) spawnT.push(rnd() * 1.5);
    };

    const spawn = (lane: number) => {
      const it = ITEMS[nextItem++ % ITEMS.length];
      cards.push({ id: nextId++, lane, x: -CW - 12, speed: 52 + rnd() * 50, passing: false, counted: false, item: it });
    };

    const approve = (c: Card) => {
      if (c.passing) return;
      c.passing = true;
    };

    const autoApprove = () => {
      let best: Card | null = null;
      for (let l = 0; l < lanes; l++) {
        const f = frontOf(l);
        if (f && f.x >= gateX - CW - 8 && (!best || f.item.score > best.item.score)) best = f;
      }
      if (best) approve(best);
    };
    approveNext.current = () => {
      userAt = clock;
      boost = 120;
      autoApprove();
    };

    const step = (dt: number) => {
      clock += dt;
      for (let l = 0; l < lanes; l++) {
        spawnT[l] -= dt;
        const lead = cards.filter((c) => c.lane === l).pop();
        if (spawnT[l] <= 0 && (!lead || lead.x > 24)) {
          spawn(l);
          spawnT[l] = 0.7 + rnd() * 1.4;
        }
      }
      for (const c of cards) {
        if (c.passing) {
          c.x += 400 * dt;
          if (!c.counted && c.x > gateX - CW * 0.5) {
            c.counted = true;
            approved++;
          }
        } else {
          c.x = Math.min(c.x + c.speed * dt, limitFor(c));
        }
      }
      cards = cards.filter((c) => c.x < W + 20);
      if (!reduce) {
        autoT += dt;
        if (autoT > 1.15 && clock - userAt > 4) {
          autoT = 0;
          autoApprove();
        }
      }
    };

    const draw = () => {
      const k = colorsRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // rails
      ctx.strokeStyle = k.line;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1;
      for (let l = 0; l < lanes; l++) {
        const y = Math.round(laneY(l)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // gate
      const gr = ctx.createLinearGradient(gateX - 70, 0, gateX + 70, 0);
      gr.addColorStop(0, "rgba(225,23,59,0)");
      gr.addColorStop(0.5, "rgba(225,23,59,0.14)");
      gr.addColorStop(1, "rgba(225,23,59,0)");
      ctx.fillStyle = gr;
      ctx.fillRect(gateX - 70, 0, 140, H);
      ctx.fillStyle = k.red;
      ctx.fillRect(gateX - 1, 0, 2.5, H);
      ctx.font = '700 11px "Archivo Variable", sans-serif';
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      ctx.fillText("HUMAN APPROVAL", gateX + 12, 18);
      ctx.fillStyle = k.muted;
      ctx.fillText("WAITING FOR A PERSON", Math.max(12, gateX - 12 - 150), 18);

      // cards
      let held = 0;
      for (const c of cards) {
        const y = laneY(c.lane) - CH / 2;
        const heldNow = isHeld(c);
        if (heldNow) held++;
        const fade = Math.min(1, Math.max(0, (c.x + CW) / 140)) * Math.min(1, Math.max(0, (W - c.x) / 160));
        if (fade <= 0.01) continue;
        ctx.globalAlpha = fade;
        const ok = c.passing && c.x > gateX - CW * 0.5;
        const hov = hover === c.id && heldNow && frontOf(c.lane) === c;
        ctx.fillStyle = ok ? k.red : k.card;
        ctx.fillRect(c.x, y, CW, CH);
        ctx.lineWidth = hov ? 2 : 1;
        ctx.strokeStyle = ok ? k.red : hov ? k.red : k.fg;
        ctx.strokeRect(c.x + 0.5, y + 0.5, CW - 1, CH - 1);
        if (!ok) {
          ctx.fillStyle = c.item.score >= 45 ? k.red : k.line;
          ctx.fillRect(c.x, y, 4, CH);
        }
        ctx.textAlign = "left";
        ctx.fillStyle = ok ? "#fff" : k.fg;
        ctx.font = '600 12.5px "Archivo Variable", sans-serif';
        let nm = c.item.name;
        const maxW = CW - 98;
        while (nm.length > 4 && ctx.measureText(nm).width > maxW) nm = nm.slice(0, -2);
        if (nm !== c.item.name) nm = nm.trimEnd() + "…";
        ctx.fillText(nm, c.x + 14, y + CH / 2 + 4.5);
        ctx.textAlign = "right";
        ctx.font = '500 12px "JetBrains Mono", monospace';
        ctx.fillStyle = ok ? "#fff" : k.fg;
        ctx.fillText(usd(c.item.amt), c.x + CW - 10, y + CH / 2 - 1);
        ctx.font = '600 10px "Archivo Variable", sans-serif';
        if (hov) {
          ctx.fillStyle = k.red;
          ctx.fillText("APPROVE →", c.x + CW - 10, y + CH / 2 + 11);
        } else {
          ctx.fillStyle = ok ? "rgba(255,255,255,.85)" : k.muted;
          ctx.fillText(ok ? "APPROVED" : "SCORE " + c.item.score, c.x + CW - 10, y + CH / 2 + 11);
        }
        ctx.globalAlpha = 1;
      }
      if (heldRef.current) heldRef.current.textContent = String(held);
      if (apprRef.current) apprRef.current.textContent = String(approved);
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible) {
        last = now;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      if (reduce) {
        if (boost > 0) {
          boost--;
          step(dt);
          draw();
        }
        return;
      }
      step(dt);
      draw();
    };

    const hit = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      for (let l = 0; l < lanes; l++) {
        const f = frontOf(l);
        if (!f || f.x < gateX - CW - 10) continue;
        const y = laneY(l) - CH / 2;
        if (px >= f.x && px <= f.x + CW && py >= y && py <= y + CH) return f;
      }
      return null;
    };
    const onMove = (e: PointerEvent) => {
      const f = hit(e);
      hover = f ? f.id : null;
      canvas.style.cursor = f ? "pointer" : "default";
      if (reduce) {
        boost = Math.max(boost, 1);
      }
    };
    const onLeave = () => {
      hover = null;
      canvas.style.cursor = "default";
    };
    const onDown = (e: PointerEvent) => {
      const f = hit(e);
      if (f) {
        userAt = clock;
        boost = 120;
        approve(f);
      }
    };

    const ro = new ResizeObserver(() => {
      resize();
      draw();
    });
    ro.observe(stage);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(stage);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("pointerdown", onDown);

    resize();
    for (let i = 0; i < 320; i++) step(0.05); // prefill so the first paint is already busy
    approved = 0;
    clock = 0;
    autoT = 0;
    draw();
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointerdown", onDown);
    };
  }, []);

  const toggle = useCallback(() => onToggleTheme(), [onToggleTheme]);

  return (
    <header className="hx">
      <nav className="hx-nav container" aria-label="Main">
        <Link href="/" className="brand">
          <svg width="26" height="26" viewBox="0 0 22 22" aria-hidden>
            <rect width="22" height="22" fill="#e1173b" />
            <path d="M5 15.5V6.5h5.2c2.2 0 3.6 1.2 3.6 3s-1.4 3-3.6 3H8.2" fill="none" stroke="#fff" strokeWidth="1.8" />
            <path d="M12 12.5l4.2 3" stroke="#fff" strokeWidth="1.8" />
          </svg>
          QarshiKoo
        </Link>
        <div className="links">
          <a href="#how">How it works</a>
          <a href="#principles">Principles</a>
          <a href="#product">See the work</a>
          <a href="#limits">Limits</a>
        </div>
        <span className="spacer" />
        <button type="button" className="theme" onClick={toggle} aria-pressed={theme === "dark"} aria-label="Dark mode">
          {theme === "dark" ? (
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
              <circle cx="8" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path d="M8 1.2v2M8 12.8v2M1.2 8h2M12.8 8h2M3.2 3.2l1.4 1.4M11.4 11.4l1.4 1.4M3.2 12.8l1.4-1.4M11.4 4.6l1.4-1.4" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
              <path d="M13.5 9.6A5.8 5.8 0 0 1 6.4 2.5a5.8 5.8 0 1 0 7.1 7.1z" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          )}
          <span>{theme === "dark" ? "Light" : "Dark"}</span>
        </button>
        <Link href="/dashboard" className="cta cta-red cta-sm">
          Open the demo
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <path d="M2 8h11M9 3.5 13.5 8 9 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </Link>
      </nav>

      <div className="hx-top container">
        <h1 className="display">
          Every late invoice, chased. Nothing sent until you <em>approve</em>.
        </h1>
        <div className="hx-side">
          <p className="lede">
            QarshiKoo turns each overdue invoice into a tracked case. It ranks who to chase first and shows why, drafts the next message, reads the reply, and holds every customer-facing action for a person to approve.
          </p>
          <div className="hx-actions">
            <Link href="/dashboard" className="cta cta-ink">
              Open the live demo
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
                <path d="M2 8h11M9 3.5 13.5 8 9 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </Link>
            <a href="#how" className="cta cta-line">
              How it works
            </a>
          </div>
        </div>
      </div>

      <div className="hx-stage" ref={stageRef}>
        <canvas ref={canvasRef} aria-label="Animation: ranked invoices queue at an approval gate and pass only when a person approves them. Click a waiting invoice to approve it." role="img" />
      </div>

      <div className="hx-strip">
        <div className="container hx-strip-grid">
          <div className="stat">
            <span className="k">Held for approval</span>
            <b className="display" ref={heldRef}>0</b>
          </div>
          <div className="stat">
            <span className="k">Approved by a person</span>
            <b className="display" ref={apprRef}>0</b>
          </div>
          <div className="stat">
            <span className="k">Emails actually sent</span>
            <b className="display">0</b>
            <span className="s">Simulated demo. Nothing reaches a customer.</span>
          </div>
          <div className="hx-hint">
            <p>Click a waiting invoice to approve it, or let the demo approve the highest score first.</p>
            <button type="button" className="cta cta-line cta-sm" onClick={() => approveNext.current()}>
              Approve next
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
