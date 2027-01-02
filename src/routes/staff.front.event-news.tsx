import { createFileRoute } from "@tanstack/react-router";
import { Megaphone } from "lucide-react";
import { CrudPage, FileChip, FrontGate, Pill } from "@/components/app/front-ui";
import { front, useFront, type Draft } from "@/lib/front-client";
import { NOTICE_FOR, type Notice } from "@/lib/front-rules";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/front/event-news")({
  head: () => ({
    meta: [{ title: "Event News — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <FrontGate>
      <Page />
    </FrontGate>
  ),
});

function Page() {
  const notices = useFront((s) => s.notices);
  const rows = notices ?? [];
  const t = today();
  return (
    <CrudPage<Notice>
      title="Event News"
      subtitle="Publish notices to students, academic or admin staff"
      icon={Megaphone}
      noun="Notice"
      rows={notices}
      fileList="notices"
      stats={[
        {
          label: "Running now",
          value: String(rows.filter((r) => r.from <= t && t <= r.to).length),
          tone: "success",
        },
        { label: "Upcoming", value: String(rows.filter((r) => r.from > t).length), tone: "brand" },
        { label: "SMS waiting", value: String(rows.filter((r) => r.sms).length) },
      ]}
      blank={() => ({
        for: "",
        name: "",
        description: "",
        from: t,
        to: t,
        sms: false,
        file: undefined,
      })}
      fields={[
        { key: "for", label: "Event For", kind: "select", options: NOTICE_FOR, required: true },
        { key: "name", label: "Event Name", kind: "text", required: true },
        { key: "from", label: "From", kind: "date", required: true },
        { key: "to", label: "To", kind: "date", required: true },
        { key: "sms", label: "Send SMS", kind: "yesno" },
        { key: "description", label: "Description", kind: "textarea", required: true },
        { key: "file", label: "Event Image (JPG, PNG, PDF · max 5 MB)", kind: "file" },
      ]}
      cols={[
        {
          label: "Event Name",
          cell: (r) => (
            <>
              <p className="font-medium">{r.name}</p>
              <FileChip f={r.file} list="notices" id={r.id} />
            </>
          ),
        },
        { label: "For", cell: (r) => <Pill tone="info">{r.for}</Pill> },
        { label: "Date", cell: (r) => (r.from === r.to ? r.from : `${r.from} → ${r.to}`) },
        {
          label: "SMS",
          cell: (r) =>
            r.sms ? <Pill tone="brand">Waiting for SMS service</Pill> : <Pill>No</Pill>,
        },
      ]}
      filter={{ label: "Event for", options: NOTICE_FOR, get: (r) => r.for }}
      search={(r) => `${r.name} ${r.description} ${r.for}`}
      save={(d) => front.saveNotice(d as Draft<Omit<Notice, "smsStatus">>)}
      remove={(id) => front.remove("notices", id)}
    />
  );
}
