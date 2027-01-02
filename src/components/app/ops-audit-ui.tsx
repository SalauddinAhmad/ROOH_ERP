// The Audit Trail of store, procurement and transport, read from the school server's audit log. The
// log is append-only: nothing on this page can change it.
import { useState } from "react";
import { DataTable, PrintBtn } from "./forms";
import { Card } from "./ui";
import { EmpCell } from "./hr-ui";
import { Search, ServerOpsPage, has, useEmpName } from "./ops-shared";

export function AuditTrailPage() {
  const nm = useEmpName();
  const [q, setQ] = useState("");
  return (
    <ServerOpsPage
      title="Audit Trail"
      subtitle="Who did what and when, across store, procurement and transport. Entries cannot be edited."
      action={<PrintBtn />}
    >
      {(data) => (
        <Card action={<Search q={q} setQ={setQ} />}>
          <DataTable
            rowKey={(a) => a.at + a.ref + a.action}
            rows={data.audit.filter((a) => has(q, a.ref, a.action, nm(a.byId)))}
            empty="No activity yet"
            cols={[
              {
                label: "Time",
                cell: (a) =>
                  new Date(a.at).toLocaleString("en-GB", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }),
              },
              { label: "By", cell: (a) => <EmpCell e={{ id: a.byId, name: nm(a.byId) }} /> },
              {
                label: "Action",
                cell: (a) => <b className="text-primary">{a.action}</b>,
                primary: true,
              },
              {
                label: "Reference",
                cell: (a) => <span className="font-mono text-xs">{a.ref}</span>,
              },
            ]}
          />
        </Card>
      )}
    </ServerOpsPage>
  );
}
