import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { BookCopy, Boxes, HandHelping } from "lucide-react";
import { Card, Pill, StatCard } from "@/components/app/ui";
import { AcademicsPage } from "@/components/app/academics-ui";
import { DataTable, FilterSelect, SearchBar, matches } from "@/components/app/forms";
import { outOnLoan, useSpr } from "@/lib/spr-store";
import { taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/academics/library-items")({
  head: () => ({ meta: [{ title: "Library Items — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: LibraryItemsPage,
});

function LibraryItemsPage() {
  const st = useSpr((s) => s);
  const [q, setQ] = useState(""), [cat, setCat] = useState("");
  const cats = [...new Set(st.items.map((i) => i.category))].sort();
  const rows = st.items.filter((i) => (!cat || i.category === cat) && matches(q, i.id, i.title));
  const loan = st.issues.filter((i) => !i.returnedOn).reduce((a, i) => a + i.qty, 0);
  return (
    <AcademicsPage title="Library Items" subtitle="Everything in the library, with stock and items on loan.">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={BookCopy} label="Titles" value={String(st.items.length)} />
        <StatCard icon={Boxes} label="Copies in stock" value={String(st.items.reduce((a, i) => a + i.qty, 0))} tone="success" />
        <StatCard icon={HandHelping} label="On loan" value={String(loan)} tone="brand" />
      </div>
      <Card><SearchBar value={q} onChange={setQ} placeholder="Search title or item ID…"><FilterSelect value={cat} onChange={setCat} options={cats} placeholder="All categories" /></SearchBar></Card>
      <Card title={`Items (${rows.length})`}>
        <DataTable rowKey={(i) => i.id} rows={rows} cols={[
          { label: "Item ID", cell: (i) => i.id },
          { label: "Title", cell: (i) => <b className="text-primary">{i.title}</b>, primary: true },
          { label: "Category", cell: (i) => i.category },
          { label: "Price", cell: (i) => taka(i.price) },
          { label: "Total", cell: (i) => i.qty },
          { label: "Available", cell: (i) => { const free = i.qty - outOnLoan(i.id, st); return <Pill tone={free > 5 ? "success" : free > 0 ? "brand" : "danger"}>{free}</Pill>; } },
        ]} />
      </Card>
    </AcademicsPage>
  );
}
