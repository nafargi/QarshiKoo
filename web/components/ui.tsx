"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Band, CaseState, Disposition, Level, StepStatus } from "@/lib/types";
import { STATE_LABEL } from "@/lib/logic";
import { money } from "@/lib/format";

/* ---------- shapes: status is always text plus a shape ---------- */

type ShapeKind = "triangle" | "diamond" | "circle" | "square" | "square-open" | "dash" | "cross" | "ring-dot";

export function Shape({ kind, risk, size = 10 }: { kind: ShapeKind; risk?: boolean; size?: number }) {
  const c = risk ? "var(--color-risk)" : "currentColor";
  const common = { width: size, height: size, viewBox: "0 0 10 10", "aria-hidden": true, style: { flex: "none" } } as const;
  switch (kind) {
    case "triangle":
      return (
        <svg {...common}>
          <path d="M5 1 9.5 9h-9z" fill={c} />
        </svg>
      );
    case "diamond":
      return (
        <svg {...common}>
          <path d="M5 .8 9.2 5 5 9.2.8 5z" fill="none" stroke={c} strokeWidth="1.3" />
        </svg>
      );
    case "circle":
      return (
        <svg {...common}>
          <circle cx="5" cy="5" r="3.7" fill="none" stroke={c} strokeWidth="1.3" />
        </svg>
      );
    case "ring-dot":
      return (
        <svg {...common}>
          <circle cx="5" cy="5" r="3.9" fill="none" stroke={c} strokeWidth="1.2" />
          <circle cx="5" cy="5" r="1.4" fill={c} />
        </svg>
      );
    case "square":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="8" height="8" fill={c} />
        </svg>
      );
    case "square-open":
      return (
        <svg {...common}>
          <rect x="1.3" y="1.3" width="7.4" height="7.4" fill="none" stroke={c} strokeWidth="1.3" />
        </svg>
      );
    case "dash":
      return (
        <svg {...common}>
          <path d="M1 5h8" stroke={c} strokeWidth="1.6" />
        </svg>
      );
    case "cross":
      return (
        <svg {...common}>
          <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke={c} strokeWidth="1.5" />
        </svg>
      );
  }
}

const DISP: Record<Disposition, { label: string; shape: ShapeKind; risk?: boolean }> = {
  ACT_NOW: { label: "Act now", shape: "triangle", risk: true },
  REVIEW_SOON: { label: "Review soon", shape: "diamond" },
  ROUTINE: { label: "Routine", shape: "circle" },
  WAITING: { label: "Waiting", shape: "square-open" },
  INTERVENE: { label: "Intervene", shape: "square" },
  MONITOR: { label: "Monitor", shape: "dash" },
  EXCLUDED: { label: "Excluded", shape: "cross" },
};

export function DispositionTag({ d }: { d: Disposition }) {
  const m = DISP[d];
  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${m.risk ? "text-risk" : ""}`}>
      <Shape kind={m.shape} risk={m.risk} />
      {m.label}
    </span>
  );
}

export const bandLabel = (b: Band) => DISP[b].label;

const STATE_SHAPE: Record<CaseState, { shape: ShapeKind; risk?: boolean }> = {
  MONITORING: { shape: "dash" },
  AWAITING_APPROVAL: { shape: "ring-dot" },
  AWAITING_CUSTOMER: { shape: "circle" },
  CLARIFICATION_NEEDED: { shape: "diamond" },
  PROMISE_ACTIVE: { shape: "square-open" },
  PROMISE_MISSED: { shape: "triangle", risk: true },
  DISPUTED: { shape: "diamond" },
  NEEDS_HUMAN: { shape: "triangle", risk: true },
  PAUSED: { shape: "dash" },
  RESOLVED: { shape: "square" },
  CLOSED: { shape: "square" },
};

export function StateTag({ s }: { s: CaseState }) {
  const m = STATE_SHAPE[s];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap ${m.risk ? "text-risk font-semibold" : ""}`}>
      <Shape kind={m.shape} risk={m.risk} />
      {STATE_LABEL[s]}
    </span>
  );
}

const STEP_SHAPE: Partial<Record<StepStatus | "stale", { label: string; shape: ShapeKind; risk?: boolean }>> = {
  planned: { label: "Planned", shape: "dash" },
  proposed: { label: "Proposed", shape: "ring-dot" },
  approved: { label: "Approved", shape: "square-open" },
  executing: { label: "Executing", shape: "circle" },
  executed: { label: "Executed", shape: "square" },
  verified: { label: "Verified", shape: "square" },
  failed: { label: "Failed", shape: "cross", risk: true },
  uncertain: { label: "Uncertain", shape: "triangle", risk: true },
  rejected: { label: "Rejected", shape: "cross" },
  stale: { label: "Stale", shape: "diamond", risk: false },
  cancelled: { label: "Cancelled", shape: "cross" },
  superseded: { label: "Superseded", shape: "dash" },
};

export function StepTag({ s }: { s: StepStatus }) {
  const m = STEP_SHAPE[s]!;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap ${m.risk ? "text-risk font-semibold" : ""}`}>
      <Shape kind={m.shape} risk={m.risk} />
      {m.label}
    </span>
  );
}

export function LevelChip({ level }: { level: Level }) {
  const t: Record<Level, string> = {
    L0: "L0 automatic",
    L1: "L1 operator confirms",
    L2: "L2 operator approves",
    L3: "L3 owner approves",
  };
  return <span className={`chip ${level === "L3" ? "chip-solid" : level === "L2" ? "chip-ink" : ""}`}>{t[level]}</span>;
}

export function Amt({ cents, strong, risk }: { cents: number; strong?: boolean; risk?: boolean }) {
  return <span className={`num ${strong ? "font-semibold" : ""} ${risk ? "text-risk" : ""}`}>{money(cents)}</span>;
}

/* ---------- toast ---------- */

type Toast = { id: number; text: string; tone: "ok" | "err" };
const ToastCtx = createContext<(text: string, tone?: Toast["tone"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastHost({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = (text: string, tone: Toast["tone"] = "ok") => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, text, tone }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), tone === "err" ? 7000 : 4500);
  };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-5 right-5 z-50 flex w-[380px] max-w-[calc(100vw-40px)] flex-col gap-2 no-print" aria-live="polite" role="status">
        {items.map((t) => (
          <div
            key={t.id}
            className={`border bg-paper px-4 py-3 shadow-[0_6px_18px_-6px_rgba(0,0,0,0.28)] ${t.tone === "err" ? "border-risk" : "border-ink"}`}
          >
            <span className={`font-semibold ${t.tone === "err" ? "text-risk" : ""}`}>{t.tone === "err" ? "Not done. " : "Done. "}</span>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- screen-state preview (a mock affordance for reviewers) ---------- */

export type ScreenState = "loaded" | "loading" | "empty" | "error";
export const PreviewCtx = createContext<{ mode: ScreenState; set: (m: ScreenState) => void }>({
  mode: "loaded",
  set: () => {},
});

export function Skeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="mt-6" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-5 w-56 mb-5" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-6 border-b border-line-soft py-3">
          <div className="skeleton h-4 w-40" />
          <div className="skeleton h-4 w-24" />
          <div className="skeleton h-4 w-16 ml-auto" />
          <div className="skeleton h-4 w-24" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="border border-line-soft mt-6 px-8 py-12 text-center">
      <p className="font-semibold text-base">{title}</p>
      <p className="text-ink-2 mt-1.5 mx-auto max-w-[52ch]">{children}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorState({ what }: { what: string }) {
  return (
    <div className="note note-risk mt-6" role="alert">
      <Shape kind="triangle" risk />
      <div>
        <p className="font-semibold text-risk">{what} could not be loaded.</p>
        <p className="mt-0.5">The request returned problem+json code <span className="mono">upstream_timeout</span>. Nothing on this screen has changed. Retry, or check Activity for integration health.</p>
        <button className="btn btn-sm mt-2.5" onClick={() => location.reload()}>Retry</button>
      </div>
    </div>
  );
}

/** Wraps screen content with the four states the design requires. */
export function StateGate({
  loaded,
  what,
  empty,
  children,
  rows,
}: {
  loaded: boolean;
  what: string;
  empty?: ReactNode;
  children: ReactNode;
  rows?: number;
}) {
  const { mode } = useContext(PreviewCtx);
  if (!loaded || mode === "loading") return <Skeleton rows={rows} />;
  if (mode === "error") return <ErrorState what={what} />;
  if (mode === "empty" && empty) return <>{empty}</>;
  return <>{children}</>;
}

export function useHydrated() {
  const [h, setH] = useState(false);
  useEffect(() => setH(true), []);
  return h;
}

/* ---------- small layout helpers ---------- */

export function PageHead({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 no-print">{actions}</div>}
    </header>
  );
}

export function Section({ title, aside, children, id }: { title: string; aside?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section className="sect" aria-labelledby={id}>
      <div className="sect-head">
        <h2 id={id}>{title}</h2>
        {aside && <div className="aside">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

export function CaseLink({ id, children }: { id: string; children: ReactNode }) {
  return (
    <Link href={`/cases/${id}`} className="font-semibold hover:underline">
      {children}
    </Link>
  );
}

export function Hash({ v }: { v: string }) {
  return <span className="mono text-ink-2">{v}</span>;
}
