import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card, Pill } from "@/components/app/ui";
import { AcademicsPage } from "@/components/app/academics-ui";
import { DataTable, FilterSelect, GhostBtn } from "@/components/app/forms";
import { spr, useSpr } from "@/lib/spr-client";
import { toast } from "sonner";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/academics/library-receive")({
  head: () => ({
    meta: [{ title: "Receive From Store — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ReceivePage,
});

/** Items the Store sends to the library; approving adds them to library stock. */
function ReceivePage() {
  const all = useSpr((s) => s.receipts);
  const [status, setStatus] = useState("");
  const rows = all.filter((r) => !status || r.status === status);
  return (
    <AcademicsPage
      title="Receive From Store"
      subtitle="Approve items sent by the Store — they are added to library stock."
    >
      <Card
        title={`Received items (${rows.length})`}
        action={
          <FilterSelect
            value={status}
            onChange={setStatus}
            options={["Pending", "Approved"]}
            placeholder="All"
          />
        }
      >
        <DataTable
          rowKey={(r) => r.id}
          rows={rows}
          empty="Nothing received yet"
          cols={[
            { label: "Date", cell: (r) => fmtDate(r.date) },
            {
              label: "Item Name",
              cell: (r) => <b className="text-primary">{r.itemName}</b>,
              primary: true,
            },
            { label: "Campus", cell: (r) => r.campus },
            { label: "Quantity", cell: (r) => r.qty },
            {
              label: "Status",
              cell: (r) => (
                <Pill tone={r.status === "Approved" ? "success" : "brand"}>{r.status}</Pill>
              ),
            },
            {
              label: "Action",
              cell: (r) =>
                r.status === "Pending" ? (
                  <GhostBtn
                    tone="success"
                    onClick={async () => {
                      const err = await spr.approveReceipt(r.id);
                      if (err) toast.error(err);
                    }}
                  >
                    Approve
                  </GhostBtn>
                ) : (
                  "—"
                ),
            },
          ]}
        />
      </Card>
      <p className="text-xs text-muted-foreground">
        When the Store section is built, its “send to library” entries will appear here
        automatically.
      </p>
    </AcademicsPage>
  );
}
