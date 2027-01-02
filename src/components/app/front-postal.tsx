import { Mail } from "lucide-react";
import { CrudPage, FileChip } from "@/components/app/front-ui";
import { front, useFront, type Draft } from "@/lib/front-client";
import type { Post } from "@/lib/front-rules";
import { thisMonth, today } from "@/lib/dates";

/** Postal Dispatch and Postal Receive share one page; only direction and field order differ. */
export function PostalPage({ kind }: { kind: Post["kind"] }) {
  const all = useFront((s) => s.posts);
  const rows = (all ?? []).filter((p) => p.kind === kind);
  const out = kind === "dispatch";
  const month = thisMonth();
  const party = out
    ? ({ key: "to", label: "Post To" } as const)
    : ({ key: "from", label: "Post From" } as const);
  const self = out
    ? ({ key: "from", label: "Post From" } as const)
    : ({ key: "to", label: "Post To" } as const);
  return (
    <CrudPage<Post>
      title={out ? "Postal Dispatch" : "Postal Receive"}
      subtitle={
        out
          ? "Letters and parcels sent from the school"
          : "Letters and parcels received by the school"
      }
      icon={Mail}
      noun={out ? "Dispatch" : "Receipt"}
      rows={all && rows}
      fileList="posts"
      stats={[
        { label: "Total", value: String(rows.length), tone: "brand" },
        { label: "This month", value: String(rows.filter((r) => r.date.startsWith(month)).length) },
        { label: "With attachment", value: String(rows.filter((r) => r.file).length) },
      ]}
      blank={() => ({
        kind,
        date: today(),
        from: out ? "ROOH International School" : "",
        to: out ? "" : "ROOH International School",
        ref: "",
        address: "",
        note: "",
        file: undefined,
      })}
      fields={[
        { key: "date", label: "Date", kind: "date", required: true },
        { ...party, kind: "text", required: true, max: 100 },
        { key: "ref", label: "Reference No", kind: "text", required: true, max: 60 },
        { ...self, kind: "text", required: true, max: 100 },
        { key: "address", label: "Address", kind: "textarea", max: 300 },
        { key: "note", label: "Note", kind: "textarea", max: 1000 },
        { key: "file", label: "Attachment (JPG, PNG, PDF · max 5 MB)", kind: "file" },
      ]}
      cols={[
        { label: "Date", cell: (r) => r.date },
        { label: "Reference", cell: (r) => <span className="font-mono text-xs">{r.ref}</span> },
        {
          label: party.label,
          cell: (r) => (
            <>
              <p className="font-medium">{r[party.key]}</p>
              <FileChip f={r.file} list="posts" id={r.id} />
            </>
          ),
        },
        { label: self.label, cell: (r) => r[self.key] },
      ]}
      search={(r) => `${r.ref} ${r.from} ${r.to} ${r.address} ${r.note}`}
      save={(d) => front.savePost({ ...(d as Draft<Post>), kind })}
      remove={(id) => front.remove("posts", id)}
    />
  );
}
