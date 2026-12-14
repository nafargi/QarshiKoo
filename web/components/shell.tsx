"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { actions, allCases, hydrateFromSession, useStore } from "@/lib/store";
import { ORG, USERS } from "@/lib/seed";
import { NOW_LABEL } from "@/lib/format";
import type { Role } from "@/lib/types";
import { PreviewCtx, Shape, ToastHost, useToast, type ScreenState } from "./ui";

const NAV = [
  { href: "/dashboard", label: "Command center", match: (p: string) => p.startsWith("/dashboard") },
  { href: "/queue", label: "Recovery queue", match: (p: string) => p.startsWith("/queue") || p.startsWith("/cases") },
  { href: "/approvals", label: "Approvals", match: (p: string) => p.startsWith("/approvals") },
  { href: "/tasks", label: "Tasks", match: (p: string) => p.startsWith("/tasks") },
  { href: "/analytics", label: "Analytics", match: (p: string) => p.startsWith("/analytics") },
  { href: "/activity", label: "Activity", match: (p: string) => p.startsWith("/activity") },
  { href: "/help", label: "Help: what is this?", match: (p: string) => p.startsWith("/help") },
];

function Mark() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
      <rect width="22" height="22" fill="#000" />
      <path d="M5 15.5V6.5h5.2c2.2 0 3.6 1.2 3.6 3s-1.4 3-3.6 3H8.2" fill="none" stroke="#fff" strokeWidth="1.8" />
      <path d="M12 12.5l4.2 3" stroke="#fff" strokeWidth="1.8" />
    </svg>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const s = useStore();
  const toast = useToast();
  const views = allCases(s);
  const approvals = views
    .flatMap((v) => v.steps)
    .filter((x) => x.effective === "proposed" && (x.level === "L2" || x.level === "L1" || x.level === "L3")).length;
  const tasks = s.tasks.filter((t) => t.status === "open").length;
  const [, force] = useState(0);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[232px_1fr]">
      <aside className="bg-wash border-b border-line lg:border-b-0 lg:border-r lg:sticky lg:top-0 lg:h-screen lg:flex lg:flex-col no-print">
        <div className="px-[18px] pt-5 pb-4 flex items-center gap-2.5">
          <Mark />
          <div className="leading-tight">
            <div className="font-semibold text-base tracking-tight">QarshiKoo</div>
            <div className="text-xs text-ink-2">Payment recovery</div>
          </div>
        </div>
        <nav aria-label="Primary" className="flex lg:flex-col overflow-x-auto lg:overflow-visible lg:mt-2 pb-2 lg:pb-0">
          {NAV.map((n) => {
            const active = n.match(pathname);
            const count = n.href === "/approvals" ? approvals : n.href === "/tasks" ? tasks : null;
            return (
              <Link key={n.href} href={n.href} className="rail-link whitespace-nowrap" aria-current={active ? "page" : undefined}>
                <span>{n.label}</span>
                {count !== null && count > 0 && <span className="tabular-nums font-semibold">{count}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="hidden lg:block mt-auto border-t border-line px-[18px] py-4 text-xs text-ink-2 leading-relaxed">
          <p className="font-semibold text-ink">Demonstration data</p>
          <p className="mt-1">Synthetic customers and amounts. The clock is fixed at {NOW_LABEL}.</p>
          <button
            className="btn btn-sm mt-3 w-full"
            onClick={() => {
              actions.reset();
              toast("Demo data restored to its starting state.");
              force((x) => x + 1);
            }}
          >
            Reset demo data
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <TopBar />
        <main id="main" className="min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}

function TopBar() {
  const s = useStore();
  const { mode, set } = useStateMode();
  const toast = useToast();
  return (
    <div className="border-b border-line bg-paper sticky top-0 z-30 no-print">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-8 py-2.5 text-xs">
        <div className="text-ink-2 mr-auto">
          <span className="font-semibold text-ink">{ORG.name}</span>
          <span className="mx-2">·</span>
          {ORG.tz}
          <span className="mx-2">·</span>
          {ORG.currency}
        </div>
        <ul className="flex items-center gap-4" aria-label="Integration modes">
          <Mode name="AI reading and writing (Gemini)" short="AI" live tip="The AI that reads customer replies and drafts messages. Connected (live)." />
          <Mode name="Email sending (Gmail)" short="Email" tip="Email is not connected yet, so sends are simulated and nothing reaches customers." />
          <Mode name="Alerts (Telegram)" short="Alerts" tip="Telegram alerts are not connected yet (simulated)." />
        </ul>
        <div className="flex items-center gap-2 text-ink-2">
          <span>Tasks evaluated {s.lastEvaluated.slice(5, 10) === "10-19" ? "today" : s.lastEvaluated.slice(5, 10)} {s.lastEvaluated.slice(11, 16)}</span>
          <button
            className="btn btn-sm"
            onClick={() => {
              const r = actions.evaluateDue();
              toast(r.ok ? (r.message ?? "Evaluated.") : r.error, r.ok ? "ok" : "err");
            }}
          >
            Run review now
          </button>
        </div>
        <label className="flex items-center gap-1.5 text-ink-2">
          Screen state
          <select className="select !h-[26px] !w-auto !text-xs" value={mode} onChange={(e) => set(e.target.value as ScreenState)} aria-label="Preview screen state (mock)">
            <option value="loaded">Loaded</option>
            <option value="loading">Loading</option>
            <option value="empty">Empty</option>
            <option value="error">Error</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-ink-2">
          Signed in as
          <select
            className="select !h-[26px] !w-auto !text-xs"
            value={s.role}
            onChange={(e) => actions.setRole(e.target.value as Role)}
            aria-label="Role (mock)"
          >
            <option value="operator">{USERS.operator.name}, operator</option>
            <option value="owner">{USERS.owner.name}, owner</option>
            <option value="viewer">Viewer</option>
          </select>
        </label>
      </div>
    </div>
  );
}

function Mode({ name, short, live, tip }: { name: string; short: string; live?: boolean; tip: string }) {
  return (
    <li>
      <Link
        href="/activity#integrations"
        title={`${name}: ${tip} Click for details.`}
        className="inline-flex items-center gap-1.5 px-2 py-1 border border-transparent hover:border-ink hover:bg-wash-2"
      >
        <Shape kind={live ? "square" : "square-open"} />
        <span className="font-medium">{short}</span>
        <span className="text-ink-2">{live ? "connected" : "simulated"}</span>
      </Link>
    </li>
  );
}

import { useContext } from "react";
function useStateMode() {
  return useContext(PreviewCtx);
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ScreenState>("loaded");
  useEffect(() => {
    hydrateFromSession();
  }, []);
  return (
    <PreviewCtx.Provider value={{ mode, set: setMode }}>
      <ToastHost>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-ink focus:text-paper focus:px-3 focus:py-2">
          Skip to content
        </a>
        <Shell>{children}</Shell>
      </ToastHost>
    </PreviewCtx.Provider>
  );
}
