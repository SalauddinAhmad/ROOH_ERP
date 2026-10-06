import { createFileRoute } from "@tanstack/react-router";
import { Card } from "@/components/app/ui";
import { Brand } from "@/components/app/Brand";
import { HRPage, useStaffFilter } from "@/components/app/hr-ui";
import { PrintBtn } from "@/components/app/forms";

export const Route = createFileRoute("/staff/hr/id-cards")({
  head: () => ({ meta: [{ title: "Employee ID Card — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: IdCards,
});

function IdCards() {
  const f = useStaffFilter();
  return (
    <HRPage title="Employee ID Card" subtitle="Printable staff ID cards." action={<PrintBtn label="Print cards" />}>
      <div className="print:hidden"><Card>{f.ui}</Card></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3">
        {f.list.map((e) => (
          <div key={e.id} className="break-inside-avoid overflow-hidden rounded-3xl border bg-card">
            <div className="bg-primary px-4 py-3"><Brand light className="h-7" /></div>
            <div className="flex flex-col items-center gap-1 p-5 text-center">
              <span className="grid size-16 place-items-center rounded-full bg-brand/15 text-lg font-bold text-brand">{e.name.split(" ").map((x) => x[0]).slice(0, 2).join("")}</span>
              <p className="mt-2 font-bold text-primary">{e.name}</p>
              <p className="text-xs text-muted-foreground">{e.designation} · {e.department}</p>
              <p className="mt-2 rounded-full bg-muted px-3 py-1 font-mono text-sm font-bold text-primary">{e.id}</p>
              <p className="text-xs text-muted-foreground">{e.phone}</p>
            </div>
            <div className="h-2 bg-brand" />
          </div>
        ))}
      </div>
    </HRPage>
  );
}
