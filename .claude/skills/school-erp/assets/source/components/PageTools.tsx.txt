// Old-ERP parity: every list page had Search + Print/PDF/Excel. This toolbar adds them
// to every page that shows a table, reading the rendered tables so all modules share one rule.
import { useEffect, useRef, useState } from "react";
import { Copy, FileSpreadsheet, FileText, Printer, Search, Share2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { downloadPadPdf, printPad } from "@/lib/print-pad";
import { useEmployee } from "@/lib/session";
import { today } from "@/lib/dates";
import { saveFile } from "@/lib/download";

const UNPRINTED_INPUTS = ["checkbox", "radio", "hidden", "file", "password"];
/** What a person reads in the node: form fields count with their chosen value. */
function shownText(n: Node): string {
  if (n instanceof HTMLSelectElement) return n.selectedOptions[0]?.text ?? "";
  if (n instanceof HTMLTextAreaElement) return n.value;
  if (n instanceof HTMLInputElement) return UNPRINTED_INPUTS.includes(n.type) ? "" : n.value;
  if (n.nodeType === Node.TEXT_NODE) return n.textContent ?? "";
  return Array.from(n.childNodes, shownText).join("");
}
const cellText = (c: Element) => shownText(c).replace(/\s+/g, " ").trim();
/** Neutralise spreadsheet formula injection. */
const safe = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function tablesOf(root: Element | null): HTMLTableElement[] {
  return root
    ? Array.from(root.querySelectorAll("table")).filter((t) => !t.closest("[data-no-export]"))
    : [];
}
/** Columns without a heading (buttons, checkboxes) or named Action(s) never go to paper or files. */
const keepCell = (t: HTMLTableElement) => (c: HTMLTableCellElement) => {
  const h = cellText(t.rows[0]?.cells[c.cellIndex] ?? c);
  return h !== "" && !/^(actions?|select)$/i.test(h);
};
function rowsOf(t: HTMLTableElement, only?: HTMLTableRowElement[]): string[][] {
  const head = t.rows[0] ? [t.rows[0]] : [];
  const body =
    only ??
    Array.from(t.rows)
      .slice(1)
      .filter((r) => r.style.display !== "none");
  return [...head, ...body].map((r) =>
    Array.from(r.cells)
      .filter(keepCell(t))
      .map((c) => safe(cellText(c))),
  );
}
/** Hides the rows without the searched text. */
function filterRows(root: Element | null, query: string) {
  const needle = query.trim().toLowerCase();
  for (const t of tablesOf(root))
    for (const r of Array.from(t.tBodies).flatMap((b) => Array.from(b.rows)))
      r.style.display = !needle || cellText(r).toLowerCase().includes(needle) ? "" : "none";
}
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "export";

export function PageTools({ title }: { title: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hasTable, setHasTable] = useState(false);
  const [ownSearch, setOwnSearch] = useState(false);
  const [q, setQ] = useState("");
  const me = useEmployee();
  const root = () => ref.current?.closest("main") ?? document.querySelector("main");

  useEffect(() => {
    const r = root();
    if (!r) return;
    const check = () => {
      setHasTable(tablesOf(r).length > 0);
      setOwnSearch(
        Array.from(r.querySelectorAll("input[placeholder^='Search']")).some(
          (i) => !i.hasAttribute("data-page-search"),
        ),
      );
    };
    check();
    const mo = new MutationObserver(check);
    mo.observe(r, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);

  // Again whenever the table changes: new rows would otherwise ignore the search.
  useEffect(() => {
    const r = root();
    if (!r) return;
    const apply = () => filterRows(r, q);
    apply();
    const mo = new MutationObserver(apply);
    mo.observe(r, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [q, hasTable]);

  if (!hasTable) return <div ref={ref} className="hidden" />;
  const all = () => tablesOf(root()).map((t) => rowsOf(t));
  const stamp = today();

  const csv = () =>
    saveFile(
      `${slug(title)}-${stamp}.csv`,
      "text/csv;charset=utf-8",
      all()
        .map((rows) =>
          rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\n"),
        )
        .join("\n\n"),
    );
  const excel = () =>
    saveFile(
      `${slug(title)}-${stamp}.xls`,
      "application/vnd.ms-excel",
      `<html><head><meta charset="utf-8"></head><body><h3>${esc(title)}</h3>${all()
        .map(
          (rows) =>
            `<table border="1">${rows.map((r, i) => `<tr>${r.map((v) => (i ? `<td>${esc(v)}</td>` : `<th>${esc(v)}</th>`)).join("")}</tr>`).join("")}</table><br/>`,
        )
        .join("")}</body></html>`,
    );

  /** Selected rows (checkbox in first cell) win; otherwise every visible row. */
  const padTables = () =>
    tablesOf(root())
      .map((t) => {
        const picked = Array.from(t.tBodies)
          .flatMap((b) => Array.from(b.rows))
          .filter(
            (r) => r.style.display !== "none" && r.querySelector("input[type=checkbox]:checked"),
          );
        return rowsOf(t, picked.length ? picked : undefined);
      })
      .map((rows) => rows.map((r) => r.map((v) => v.replace(/^'/, ""))));
  const doc = () => ({
    title,
    subtitle: q.trim() ? `Filtered by “${q.trim()}”` : undefined,
    tables: padTables(),
    printedBy: me ? `${me.name} (${me.id})` : undefined,
  });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        padTables()
          .map((rows) => rows.map((r) => r.join("\t")).join("\n"))
          .join("\n\n"),
      );
      toast.success("Table copied");
    } catch {
      toast.error("Copy is blocked by the browser");
    }
  };
  const btn =
    "inline-flex h-10 items-center gap-1.5 rounded-xl border bg-card px-3 text-xs font-semibold text-primary transition hover:bg-muted";
  const pdf = () => void downloadPadPdf(doc()).catch(() => toast.error("Could not create the PDF"));
  const item =
    "flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-primary hover:bg-muted";
  return (
    <div
      ref={ref}
      className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-wrap print:hidden"
    >
      {!ownSearch && (
        <label className="relative min-w-0 flex-1 sm:flex-none">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search table…"
            aria-label="Search table"
            className="h-10 w-full rounded-xl border bg-card pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-brand/40 sm:w-44 sm:text-xs"
            data-page-search
          />
        </label>
      )}
      <div className="hidden flex-wrap items-center gap-2 sm:flex">
        <button
          type="button"
          className={btn}
          onClick={() => printPad(doc())}
          title="Print on the school pad"
        >
          <Printer className="size-3.5" />
          Print
        </button>
        <button type="button" className={btn} onClick={pdf} title="Download PDF on the school pad">
          <FileText className="size-3.5" />
          PDF
        </button>
        <button type="button" className={btn} onClick={excel}>
          <FileSpreadsheet className="size-3.5" />
          Excel
        </button>
        <button type="button" className={btn} onClick={csv}>
          CSV
        </button>
        <button type="button" className={btn} onClick={() => void copy()}>
          <Copy className="size-3.5" />
          Copy
        </button>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-soft sm:hidden">
          <Share2 className="size-4" />
          Export
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48 rounded-2xl p-1.5">
          <DropdownMenuItem className={item} onSelect={() => printPad(doc())}>
            <Printer className="size-4" />
            Print
          </DropdownMenuItem>
          <DropdownMenuItem className={item} onSelect={pdf}>
            <FileText className="size-4" />
            PDF
          </DropdownMenuItem>
          <DropdownMenuItem className={item} onSelect={excel}>
            <FileSpreadsheet className="size-4" />
            Excel
          </DropdownMenuItem>
          <DropdownMenuItem className={item} onSelect={csv}>
            <FileSpreadsheet className="size-4" />
            CSV
          </DropdownMenuItem>
          <DropdownMenuItem className={item} onSelect={() => void copy()}>
            <Copy className="size-4" />
            Copy
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
