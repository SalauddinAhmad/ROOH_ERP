import { createFileRoute } from "@tanstack/react-router";
import { MessageSquareWarning } from "lucide-react";
import { CrudPage, FileChip, FrontGate, Pill } from "@/components/app/front-ui";
import { front, useFront, type Draft } from "@/lib/front-client";
import { COMPLAINT_STATUS, COMPLAINT_TYPES, type Complaint } from "@/lib/front-rules";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/front/complaints")({
  head: () => ({
    meta: [{ title: "Complain Box — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <FrontGate>
      <Page />
    </FrontGate>
  ),
});

const tone = (s: Complaint["status"]) =>
  s === "Resolved" ? "success" : s === "Open" ? "danger" : "brand";

function Page() {
  const complaints = useFront((s) => s.complaints);
  const rows = complaints ?? [];
  return (
    <CrudPage<Complaint>
      title="Complain Box"
      subtitle="Record, track and resolve complaints"
      icon={MessageSquareWarning}
      noun="Complaint"
      rows={complaints}
      fileList="complaints"
      stats={[
        {
          label: "Open",
          value: String(rows.filter((r) => r.status === "Open").length),
          tone: "danger",
        },
        {
          label: "In progress",
          value: String(rows.filter((r) => r.status === "In progress").length),
          tone: "brand",
        },
        {
          label: "Resolved",
          value: String(rows.filter((r) => r.status === "Resolved").length),
          tone: "success",
        },
      ]}
      blank={() => ({
        date: today(),
        type: "",
        by: "",
        mobile: "",
        details: "",
        file: undefined,
        status: "Open",
        resolution: "",
      })}
      fields={[
        { key: "date", label: "Date", kind: "date", required: true },
        {
          key: "type",
          label: "Complaint Type",
          kind: "select",
          options: COMPLAINT_TYPES,
          required: true,
        },
        { key: "by", label: "Complain By", kind: "text", required: true, max: 80 },
        { key: "mobile", label: "Mobile Number", kind: "tel", required: true },
        { key: "details", label: "Complain Details", kind: "textarea", required: true },
        { key: "file", label: "Attachment (JPG, PNG, PDF · max 5 MB)", kind: "file" },
        {
          key: "status",
          label: "Status",
          kind: "select",
          options: COMPLAINT_STATUS,
          required: true,
        },
        { key: "resolution", label: "Resolution / action taken", kind: "textarea", max: 1000 },
      ]}
      cols={[
        { label: "Date", cell: (r) => r.date },
        { label: "Type", cell: (r) => r.type },
        {
          label: "Complain By",
          cell: (r) => (
            <>
              <p className="font-medium">{r.by}</p>
              <FileChip f={r.file} list="complaints" id={r.id} />
            </>
          ),
        },
        { label: "Mobile", cell: (r) => r.mobile },
        { label: "Status", cell: (r) => <Pill tone={tone(r.status)}>{r.status}</Pill> },
      ]}
      filter={{ label: "Status", options: COMPLAINT_STATUS, get: (r) => r.status }}
      search={(r) => `${r.by} ${r.mobile} ${r.type} ${r.details}`}
      save={(d) => front.saveComplaint(d as Draft<Complaint>)}
      remove={(id) => front.remove("complaints", id)}
    />
  );
}
