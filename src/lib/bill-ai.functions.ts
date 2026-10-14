import { createServerFn } from "@tanstack/react-start";
import type { BillAiInput } from "./bill-ai.server";

const s = (v: unknown, n: number) => String(v ?? "").slice(0, n);

export const analyseBillFn = createServerFn({ method: "POST" })
  .inputValidator((d: BillAiInput): BillAiInput => ({
    supplier: s(d.supplier, 120), billNo: s(d.billNo, 40), poNo: s(d.poNo, 40), date: s(d.date, 10), contact: s(d.contact, 15),
    amount: Number(d.amount) || 0, notes: s(d.notes, 2000),
    heads: (Array.isArray(d.heads) ? d.heads : []).map((h) => s(h, 80)).slice(0, 80),
  }))
  .handler(async ({ data }) => {
    if (!data.heads.length) throw new Error("No expense heads are set up");
    const { analyseBill } = await import("./bill-ai.server");
    return analyseBill(data);
  });
