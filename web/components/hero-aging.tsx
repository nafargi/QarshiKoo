"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CONFIG } from "@/lib/priority";
import { money } from "@/lib/format";

const MAX_DAY = 90;
const AMOUNT = 1_840_000; // cents, the illustrative invoice

/** The same formula the app uses (section 4), for one never-contacted invoice with no history. */
function scoreAt(day: number) {
  if (day <= 0) return null;
  const w = CONFIG.weights;
  const A = Math.min(1, AMOUNT / CONFIG.amountRefCents);
  const D = Math.min(1, day / CONFIG.daysRef);
  const R = 0.8; // never contacted from the system
  // H is excluded (no resolved history); M and X are zero but included.
  const sum = w.A + w.D + w.M + w.R + w.X;
  return (100 * (w.A * A + w.D * D + w.R * R)) / sum;
}

function stage(day: number) {
  if (day <= 0) return { title: "Due today", body: "Not overdue. The case is monitored and no score is calculated." };
  if (day < 6) return { title: "Reminder proposed", body: "A friendly reminder is drafted and waits for a person to approve it." };
  if (day < 11) return { title: "Firm reminder proposed", body: "Five days on, a firm reminder without threats. Still your approval first." };
  return { title: "Handed to a person", body: "After the last step on the ladder, a human decides. There is no automatic escalation." };
}

const RAMP = ["#0a0809", "#ffffff", "#ffd9ce", "#ff5434", "#e1173b", "#b01230"];
const ALPHAS = [1, 0.7, 0.42, 0.2];
const NB = RAMP.length * ALPHAS.length;

const IW = 340;
const IH = 440;

function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function HeroAging() {
  const [day, setDay] = useState(0);
  const dayRef = useRef(0);
  const touched = useRef(false);
  const heroRef = useRef<HTMLElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const set = (d: number) => {
    dayRef.current = d;
    setDay(d);
  };

  // autoplay once, unless the person drags first or prefers reduced motion
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      set(47);
      return;
    }
    let raf = 0;
    const t0 = performance.now() + 900;
    const dur = 6200;
    const tick = (now: number) => {
      if (touched.current) return;
      const k = Math.min(1, Math.max(0, (now - t0) / dur));
      const e = 1 - Math.pow(1 - k, 3);
      set(Math.round(e * 47));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const hero = heroRef.current!;
    const slot = slotRef.current!;
    const ctx = canvas.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0;
    let H = 0;
    let raf = 0;
    let visible = true;
    let cur = 0;
    let built = false;

    // particle store
    let n = 0;
    let ox = new Float32Array(0);
    let oy = new Float32Array(0);
    let a0 = new Uint8Array(0);
    let thr = new Float32Array(0);
    let ang = new Float32Array(0);
    let mag = new Float32Array(0);
    let sd = new Float32Array(0);
    // ambient dust
    const DN = 5200;
    const dx = new Float32Array(DN);
    const dy = new Float32Array(DN);
    const dth = new Float32Array(DN);
    const dsd = new Float32Array(DN);
    const dtone = new Uint8Array(DN);

    const binX = Array.from({ length: NB }, () => new Float32Array(0));
    const binY = Array.from({ length: NB }, () => new Float32Array(0));
    const binN = new Int32Array(NB);

    const build = async () => {
      try {
        await Promise.race([
          Promise.all([document.fonts.load("700 26px 'Archivo Variable'"), document.fonts.load("500 13px 'Archivo Variable'")]),
          new Promise((r) => setTimeout(r, 1500)),
        ]);
      } catch {}
      const off = document.createElement("canvas");
      off.width = IW;
      off.height = IH;
      const o = off.getContext("2d", { willReadFrequently: true })!;
      o.fillStyle = "#fff";
      o.fillRect(0, 0, IW, IH);
      o.fillStyle = "#000";
      o.strokeStyle = "#000";
      o.lineWidth = 1.2;
      const F = "'Archivo Variable', sans-serif";
      o.strokeRect(0.6, 0.6, IW - 1.2, IH - 1.2);
      o.textBaseline = "alphabetic";
      o.font = `760 27px ${F}`;
      o.fillText("INVOICE", 24, 52);
      o.font = `600 15px ${F}`;
      o.textAlign = "right";
      o.fillText("INV-2041", IW - 24, 50);
      o.textAlign = "left";
      o.font = `600 14px ${F}`;
      o.fillText("Halvorsen Marine Supply", 24, 92);
      o.font = `500 11.5px ${F}`;
      o.fillStyle = "#222";
      o.fillText("Accounts payable, Ingrid Halvorsen", 24, 110);
      o.fillText("Issued 15 Jul 2026", 24, 130);
      o.textAlign = "right";
      o.fillText("Due 14 Aug 2026", IW - 24, 130);
      o.textAlign = "left";
      o.fillStyle = "#000";
      o.fillRect(24, 148, IW - 48, 1.6);
      o.font = `500 11px ${F}`;
      o.fillText("DESCRIPTION", 24, 168);
      o.textAlign = "right";
      o.fillText("AMOUNT", IW - 24, 168);
      o.textAlign = "left";
      o.font = `500 13px ${F}`;
      const rows: [string, string][] = [
        ["Marine-grade cable, 500 m", "$9,640.00"],
        ["Bilge pump assemblies x 6", "$5,760.00"],
        ["Freight and handling", "$3,000.00"],
      ];
      rows.forEach(([a, b], i) => {
        const y = 200 + i * 34;
        o.textAlign = "left";
        o.fillText(a, 24, y);
        o.textAlign = "right";
        o.fillText(b, IW - 24, y);
        o.fillRect(24, y + 12, IW - 48, 0.8);
      });
      o.textAlign = "left";
      o.fillRect(24, 322, IW - 48, 1.2);
      o.fillRect(24, 326, IW - 48, 1.2);
      o.font = `640 14px ${F}`;
      o.fillText("Total due", 24, 358);
      o.textAlign = "right";
      o.font = `760 30px ${F}`;
      o.fillText("$18,400.00", IW - 24, 392);
      o.textAlign = "left";
      o.font = `500 11px ${F}`;
      o.fillStyle = "#222";
      o.fillText("Payment terms: net 30", 24, 418);

      const img = o.getImageData(0, 0, IW, IH).data;
      const rnd = mulberry(20260415);
      const tx: number[] = [];
      const ty: number[] = [];
      const ta: number[] = [];
      for (let y = 0; y < IH; y++) {
        for (let x = 0; x < IW; x++) {
          const i = (y * IW + x) * 4;
          const lum = (img[i] + img[i + 1] + img[i + 2]) / 3;
          if (lum < 170) {
            tx.push(x);
            ty.push(y);
            ta.push(Math.min(255, Math.round((1 - lum / 255) * 300)));
          }
        }
      }
      n = tx.length;
      ox = Float32Array.from(tx);
      oy = Float32Array.from(ty);
      a0 = Uint8Array.from(ta);
      thr = new Float32Array(n);
      ang = new Float32Array(n);
      mag = new Float32Array(n);
      sd = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const sx = ox[i] / IW;
        // the right edge erodes first, so the wind has something to take
        thr[i] = 0.8 * (1 - sx) + 0.14 * rnd() + 0.02 * (oy[i] / IH);
        ang[i] = -0.28 + (rnd() - 0.5) * 0.8;
        mag[i] = 0.3 + 0.7 * Math.pow(rnd(), 0.7);
        sd[i] = rnd();
      }
      for (let i = 0; i < DN; i++) {
        dx[i] = Math.pow(rnd(), 0.55);
        dy[i] = rnd();
        dth[i] = Math.pow(rnd(), 1.25);
        dsd[i] = rnd();
        dtone[i] = rnd() < 0.5 ? 4 : rnd() < 0.5 ? 3 : 1;
      }
      const cap = n + DN;
      for (let b = 0; b < NB; b++) {
        binX[b] = new Float32Array(cap);
        binY[b] = new Float32Array(cap);
      }
      built = true;
    };

    const resize = () => {
      const r = hero.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      canvas.width = W;
      canvas.height = H;
    };

    const smooth = (a: number, b: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || !built) return;
      const target = dayRef.current / MAX_DAY;
      cur += (target - cur) * (reduce ? 1 : 0.1);
      const p = cur;
      const tsec = reduce ? 0 : now / 1000;

      ctx.clearRect(0, 0, W, H);
      const hr = hero.getBoundingClientRect();
      const sr = slot.getBoundingClientRect();
      const cx = sr.left - hr.left + sr.width / 2;
      const cy = sr.top - hr.top + sr.height / 2;
      const sc = Math.min(1.75, (sr.width * 0.9) / IW, (sr.height * 0.96) / IH);
      const left = cx - (IW * sc) / 2;
      const top = cy - (IH * sc) / 2;

      // paper: its right edge retreats in ragged strips
      ctx.fillStyle = "#fff";
      const strip = 3;
      for (let y = 0; y < IH; y += strip) {
        const h = Math.sin(y * 0.11) * 0.5 + Math.sin(y * 0.037 + 1.3) * 0.5 + Math.sin(y * 0.23 + 4) * 0.25;
        const r = Math.min(1, Math.max(0, p * 1.14 - 0.1 * (h + 1)));
        const w = IW * (1 - r);
        if (w > 0.5) ctx.fillRect(left, top + y * sc, w * sc, strip * sc + 0.6);
      }

      // bins
      binN.fill(0);
      const rest = Math.max(2, Math.ceil(sc * 1.15));
      for (let i = 0; i < n; i++) {
        const tr = p - thr[i];
        let x: number;
        let y: number;
        let ci = 0;
        let al = a0[i] / 255;
        if (tr <= 0) {
          x = left + ox[i] * sc;
          y = top + oy[i] * sc;
        } else {
          const d = Math.pow(tr, 0.85) * 1350 * mag[i];
          const wob = reduce ? 0 : Math.sin(sd[i] * 40 + tsec * 0.8 + tr * 9) * 16 * Math.min(1, tr * 4);
          x = left + ox[i] * sc + Math.cos(ang[i]) * d;
          y = top + oy[i] * sc + Math.sin(ang[i]) * d + wob;
          ci = tr < 0.012 ? 0 : Math.min(5, 1 + Math.floor(tr * 9));
          al *= 1 - smooth(0.3, 0.92, tr);
        }
        if (al < 0.1) continue;
        const ai = al > 0.85 ? 0 : al > 0.55 ? 1 : al > 0.3 ? 2 : 3;
        const b = ci * 4 + ai;
        const k = binN[b]++;
        binX[b][k] = x;
        binY[b][k] = y;
      }

      // ambient red and white grain that thickens as the invoice ages
      const whiteEnd = W / 2 - 100;
      for (let i = 0; i < DN; i++) {
        if (p * 1.12 <= dth[i]) continue;
        const x = dx[i] * W;
        const y = dy[i] * H;
        const flick = reduce ? 1 : 0.4 + 0.6 * ((Math.sin(tsec * 2.2 + dsd[i] * 60) + 1) / 2);
        const tone = x < whiteEnd ? 4 : dtone[i];
        const ai = flick > 0.85 ? 0 : flick > 0.6 ? 1 : flick > 0.4 ? 2 : 3;
        const b = tone * 4 + ai;
        const k = binN[b]++;
        binX[b][k] = x;
        binY[b][k] = y;
      }

      for (let b = 0; b < NB; b++) {
        const c = binN[b];
        if (!c) continue;
        ctx.globalAlpha = ALPHAS[b % 4];
        ctx.fillStyle = RAMP[Math.floor(b / 4)];
        const bx = binX[b];
        const by = binY[b];
        const s = b >= 4 ? 2 : rest;
        for (let k = 0; k < c; k++) ctx.fillRect(bx[k], by[k], s, s);
      }
      ctx.globalAlpha = 1;
    };

    const ro = new ResizeObserver(resize);
    ro.observe(hero);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { threshold: 0 });
    io.observe(hero);
    resize();
    build().then(() => {
      raf = requestAnimationFrame(frame);
    });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  const score = scoreAt(day);
  const band = score === null ? "Monitor" : score >= CONFIG.bands.actNow ? "Act now" : score >= CONFIG.bands.reviewSoon ? "Review soon" : "Routine";
  const st = useMemo(() => stage(day), [day]);

  return (
    <header className="hx" ref={heroRef}>
      <div className="hx-bg" aria-hidden />
      <canvas className="hx-canvas" ref={canvasRef} aria-hidden />

      <nav className="hx-nav container" aria-label="Main">
        <Link href="/" className="brand">
          <svg width="26" height="26" viewBox="0 0 22 22" aria-hidden>
            <rect width="22" height="22" fill="#000" />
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
        <Link href="/dashboard" className="cta cta-white cta-sm">
          Open the demo
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <path d="M2 8h11M9 3.5 13.5 8 9 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </Link>
      </nav>

      <div className="hx-main container">
        <div className="hx-copy">
          <h1 className="display">Every day overdue, an invoice fades.</h1>
          <p className="lede">
            QarshiKoo turns each late invoice into a tracked case. It ranks who to chase first and shows why, drafts the next message, reads the reply, and holds every customer-facing action until a person approves.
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
          <p className="hx-note">Drag the days. The score is calculated by the same formula the app uses. The invoice is invented; nothing is sent.</p>
        </div>
        <div className="hx-slot" ref={slotRef} aria-hidden />
      </div>

      <div className="hx-strip">
        <div className="container hx-strip-grid">
          <div className="hx-days">
            <output className="display" aria-live="off">
              {String(day).padStart(2, "0")}
            </output>
            <span>days overdue</span>
          </div>

          <div className="hx-scrub">
            <label htmlFor="age" className="sr-only">
              Days overdue, 0 to 90
            </label>
            <input
              id="age"
              type="range"
              min={0}
              max={MAX_DAY}
              step={1}
              value={day}
              onChange={(e) => {
                touched.current = true;
                set(Number(e.target.value));
              }}
              onPointerDown={() => (touched.current = true)}
              aria-valuetext={`${day} days overdue. ${st.title}.`}
            />
            <div className="ticks" aria-hidden>
              {[0, 15, 30, 45, 60, 75, 90].map((t) => (
                <span key={t} style={{ left: `${(t / MAX_DAY) * 100}%` }}>
                  {t}
                </span>
              ))}
            </div>
            <p className="stage">
              <b>{st.title}.</b> {st.body}
            </p>
          </div>

          <div className="hx-read">
            <div>
              <span className="k">Priority score</span>
              <span className={`v ${band === "Act now" ? "risk" : ""}`}>{score === null ? "None" : score.toFixed(1)}</span>
              <span className="s">{band}</span>
            </div>
            <div>
              <span className="k">Collectible</span>
              <span className="v">{money(AMOUNT)}</span>
              <span className="s">Act now from day 11</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
