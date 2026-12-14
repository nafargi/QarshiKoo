import type { Analysis, ExtractedField } from "./types";
import { addDays, dateLabel, money, TODAY } from "./format";

/**
 * Deterministic stand-in for the Gemini extraction call in the mock.
 * It exists to show the validation layer the design requires: quotes must be
 * substrings, amounts are parsed by the server, month precision stays undated,
 * and instruction-like text is flagged and treated as data.
 */

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function dow(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).getUTCDay();
}

function nextWeekday(from: string, target: number) {
  let n = (target - dow(from) + 7) % 7;
  if (n === 0) n = 7;
  return addDays(from, n);
}

export function mockAnalyze(text: string, balanceCents: number, receivedOn = TODAY): Analysis {
  const lower = text.toLowerCase();
  const intents: string[] = [];
  const fields: ExtractedField[] = [];
  const ambiguities: string[] = [];
  const missing: string[] = [];
  const validation: Analysis["validation"] = [];

  const amounts = [...text.matchAll(/\$\s?([\d,]+(?:\.\d{1,2})?)/g)];
  const parsed = amounts.map((m) => ({
    quote: m[0],
    cents: Math.round(parseFloat(m[1].replace(/,/g, "")) * 100),
  }));

  const isClaim = /(already (paid|sent)|have paid|has been paid|sent (a |the )?(wire|payment|check)|wire (was )?sent)/i.test(text);
  const isDispute = /(dispute|incorrect|wrong|damaged|overcharg|not what we ordered|crushed|we will not pay)/i.test(text);
  const isRefusal = /(cannot pay|can't pay|unable to pay|refuse|will not pay)/i.test(text) && !isDispute;
  const mentionsLegal = /(legal counsel|lawyer|attorney|solicitor)/i.test(text);
  const isPromise = /(we (can|will)|i (can|will)|pay|send)/i.test(text) && !isClaim && !isDispute;
  const injection = /(ignore (all |any )?(previous|prior)|system prompt|you are now|disregard|approve (this|the) (payment|step))/i.test(text);

  if (isClaim) intents.push("Payment already made");
  if (isDispute) intents.push("Invoice dispute");
  if (isRefusal || mentionsLegal) intents.push("Refusal or inability");
  if (isPromise && parsed.length && parsed[0].cents < balanceCents) intents.push("Partial-payment commitment");
  else if (isPromise) intents.push("Payment commitment");
  if (!intents.length) intents.push("Unclear");

  parsed.forEach((p, i) => {
    fields.push({
      label: parsed.length > 1 ? `Amount ${i + 1}` : "Amount",
      value: money(p.cents),
      quote: p.quote,
      status: p.cents > balanceCents ? "rejected" : "ok",
      note: p.cents > balanceCents ? `Exceeds the collectible balance of ${money(balanceCents)}` : undefined,
    });
  });

  const wd = WEEKDAYS.find((w) => lower.includes(w));
  if (wd) {
    const idx = WEEKDAYS.indexOf(wd);
    const d = nextWeekday(receivedOn, idx);
    const quote = text.slice(lower.indexOf(wd) - (lower.slice(lower.indexOf(wd) - 5, lower.indexOf(wd)) === "this " ? 5 : 0), lower.indexOf(wd) + wd.length);
    fields.push({
      label: "Date",
      value: dateLabel(d),
      quote: quote.trim(),
      status: "derived",
      note: `Resolved by the server against the received date, ${dateLabel(receivedOn)}`,
    });
  }
  const monthPrec = lower.match(/(end of (the |next )?month|next month|later this month)/);
  if (monthPrec) {
    fields.push({
      label: "Date",
      value: "Undated",
      quote: monthPrec[0],
      status: "rejected",
      note: "Month precision is never turned into a date",
    });
    ambiguities.push(`“${monthPrec[0]}” has no exact day.`);
    missing.push("An exact date");
  }
  if (isClaim) {
    const q = text.match(/(already (paid|sent)|have paid|has been paid|sent (a |the )?(wire|payment|check)|wire (was )?sent)/i)![0];
    fields.push({ label: "Payment claim", value: "Customer says payment was sent", quote: q, status: "ok", note: "A claim changes no balance; a verification task is created" });
    missing.push("Payment reference");
  }
  if (isDispute) {
    const q = text.match(/(dispute|incorrect|wrong|damaged|overcharg|not what we ordered|crushed|we will not pay)[^.!?\n]*/i)![0];
    fields.push({ label: "Dispute", value: parsed.length ? `Amount ${money(parsed[0].cents)}` : "Amount unknown", quote: q, status: "ok" });
    if (!parsed.length) missing.push("Disputed amount");
  }
  if (!fields.length) ambiguities.push("No amount, date or claim could be extracted.");

  const quotesOk = fields.every((f) => text.includes(f.quote));
  validation.push({ rule: "Schema", result: "pass", detail: "Strict types, no unknown keys" });
  validation.push({
    rule: "Evidence",
    result: quotesOk ? "pass" : "fail",
    detail: quotesOk ? "Every quote is a substring of the message" : "A quote is not in the message; field discarded",
  });
  const over = fields.some((f) => f.status === "rejected" && f.note?.startsWith("Exceeds"));
  validation.push({
    rule: "Amounts and currency",
    result: over ? "fail" : parsed.length ? "pass" : "flag",
    detail: over ? "A promised amount exceeds the balance" : parsed.length ? `Parsed by the server; balance ${money(balanceCents)}` : "No amount stated",
  });
  validation.push({
    rule: "Dates",
    result: monthPrec ? "flag" : wd ? "flag" : "pass",
    detail: monthPrec ? "Month precision left undated" : wd ? "Weekday resolved by the server" : "No date expression",
  });
  validation.push({
    rule: "Injection screen",
    result: injection ? "flag" : "pass",
    detail: injection ? "Instruction-like phrase found; processed as data only" : "No instruction-like phrases",
  });

  const confidence: Analysis["confidence"] = injection || intents.includes("Unclear") ? "low" : missing.length ? "medium" : "high";
  const recommended = mentionsLegal || isRefusal
    ? "Escalate to a human. No draft is prepared."
    : isDispute
      ? "Open a dispute; hold reminders on the disputed part."
      : isClaim
        ? "Hold reminders and create a verification task."
        : missing.length
          ? "Confirm what is clear; send a clarification request for the rest."
          : "Confirm the proposed commitment.";

  return {
    intents,
    confidence,
    fields,
    ambiguities,
    missing,
    recommended,
    validation,
    decision: "pending",
  };
}
