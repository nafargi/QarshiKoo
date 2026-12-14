import type { CaseView } from "./store";
import { dateShort } from "./format";
import { STEP_LABEL } from "./logic";

export function nextAction(v: CaseView): string {
  const open = v.steps.find((x) => x.effective === "uncertain");
  if (open) return "Resolve the uncertain send";
  const stale = v.steps.find((x) => x.effective === "stale");
  if (stale) return `Renew approval: ${STEP_LABEL[stale.type].toLowerCase()}`;
  const prop = v.steps.find((x) => x.effective === "proposed");
  if (prop) return `${prop.level === "L1" ? "Confirm" : "Approve"}: ${STEP_LABEL[prop.type].toLowerCase()}`;
  if (v.priority.gate?.until) return `Wait until ${dateShort(v.priority.gate.until)}`;
  if (v.kase.state === "NEEDS_HUMAN") return "Human review";
  if (v.kase.state === "PAUSED") return "Resume after checking";
  if (v.kase.state === "MONITORING") return "Monitor";
  return "Review case";
}

