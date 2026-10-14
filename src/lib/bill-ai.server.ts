// Server-only: asks Lovable AI to suggest an expense head, summarise a purchase bill and list missing details.
import { createOpenAI } from "@ai-sdk/openai";
import { streamText } from "ai";

export interface BillAiInput { supplier: string; billNo: string; poNo: string; date: string; amount: number; contact: string; notes: string; heads: string[] }
export interface BillAiResult { head: string; reason: string; summary: string; missing: string[] }

const MODEL = "openai/gpt-6-astra";

export async function analyseBill(input: BillAiInput): Promise<BillAiResult> {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new Error("AI is not set up on this server yet");
  let runId: string | undefined;
  const provider = createOpenAI({
    baseURL: "https://ai.gateway.lovable.dev/v1",
    apiKey: key,
    headers: { "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    fetch: async (url, init) => {
      const h = new Headers(init?.headers);
      if (runId) h.set("X-Lovable-AIG-Run-ID", runId);
      const r = await fetch(url, { ...init, headers: h });
      runId ??= r.headers.get("X-Lovable-AIG-Run-ID") ?? undefined;
      return r;
    },
  });
  const prompt = `You help a school accounts office (Bangladesh, amounts in Taka) file supplier purchase bills.
Allowed expense heads: ${input.heads.join(" | ")}
Bill:
- Supplier: ${input.supplier || "(blank)"}
- Contact: ${input.contact || "(blank)"}
- Bill number: ${input.billNo || "(blank)"}
- PO number: ${input.poNo || "(blank)"}
- Date: ${input.date || "(blank)"}
- Amount: ${input.amount || "(blank)"}
- Staff notes / item details: ${input.notes || "(blank)"}

Reply with JSON only, no markdown: {"head": one allowed head exactly, "reason": one short sentence, "summary": 2-3 plain English sentences for the voucher, "missing": array of short phrases naming details an auditor would expect but are absent or unclear (e.g. PO number, item quantities, unit prices, VAT/AIT, delivery date, approver). Empty array if complete.}`;
  const result = streamText({
    model: provider.responses(MODEL),
    prompt,
    providerOptions: { openai: { store: false, forceReasoning: true, reasoningEffort: "low", reasoningSummary: "auto", include: ["reasoning.encrypted_content"] } },
  });
  const text = await result.text;
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  let p: Partial<BillAiResult>;
  try { p = JSON.parse(json); } catch { throw new Error("The AI reply could not be read — please try again"); }
  const head = input.heads.find((h) => h.toLowerCase() === String(p.head ?? "").toLowerCase()) ?? "";
  return {
    head, reason: String(p.reason ?? "").slice(0, 300), summary: String(p.summary ?? "").slice(0, 800),
    missing: Array.isArray(p.missing) ? p.missing.map(String).slice(0, 10) : [],
  };
}
