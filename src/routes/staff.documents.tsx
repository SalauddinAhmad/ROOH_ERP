import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Download, FileSpreadsheet, FileText, Search } from "lucide-react";
import { Card, IconTile, PageHeader, Pill } from "@/components/app/ui";
import { Input } from "@/components/ui/input";
import { DOCUMENTS, driveDownloadUrl, type SchoolDocument } from "@/lib/staff-data";

export const Route = createFileRoute("/staff/documents")({
  head: () => ({ meta: [{ title: "Documents & Forms — ROOH Staff Workspace" }] }),
  component: Documents,
});

const CATS = ["All", "Academic", "HR & Leave", "Finance", "Admin"] as const;

function Documents() {
  const [cat, setCat] = useState<(typeof CATS)[number]>("All");
  const [q, setQ] = useState("");
  const list = DOCUMENTS.filter(
    (d) => (cat === "All" || d.category === cat) && d.title.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Documents & forms"
        subtitle="Templates and forms you use often. Tap to download from Google Drive."
      />
      <div className="relative">
        <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search forms…"
          className="h-12 rounded-xl bg-card pl-10"
        />
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {CATS.map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition ${cat === c ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted"}`}
          >
            {c}
          </button>
        ))}
      </div>
      <Card>
        {list.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No documents found.</p>
        ) : (
          <div className="divide-y">
            {list.map((d) => (
              <DocRow key={d.id} d={d} />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function DocRow({ d }: { d: SchoolDocument }) {
  return (
    <a
      href={driveDownloadUrl(d.driveFileId)}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 py-3.5 transition hover:opacity-80"
    >
      <IconTile
        icon={d.format === "XLSX" ? FileSpreadsheet : FileText}
        tone={d.format === "PDF" ? "danger" : d.format === "XLSX" ? "success" : "info"}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{d.title}</p>
        <div className="mt-0.5 flex gap-2">
          <Pill>{d.category}</Pill>
          <Pill tone="info">{d.format}</Pill>
        </div>
      </div>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft">
        <Download className="size-4 text-brand" />
      </span>
    </a>
  );
}
