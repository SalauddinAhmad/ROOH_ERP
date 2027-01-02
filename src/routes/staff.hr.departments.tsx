import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Card, Pill } from "@/components/app/ui";
import { HRPage, useStaff } from "@/components/app/hr-ui";
import { DataTable, FilterSelect, GhostBtn, inputCls } from "@/components/app/forms";
import { EMP_TYPES, usePayroll, type Department } from "@/lib/payroll-store";
import { payrollServer } from "@/lib/hr-payroll-client";

export const Route = createFileRoute("/staff/hr/departments")({
  head: () => ({
    meta: [{ title: "Departments — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Departments,
});

function Departments() {
  const list = usePayroll((s) => s.departments);
  const emps = useStaff();
  const [name, setName] = useState(""),
    [type, setType] = useState("");
  const add = async () => {
    const n = name.replace(/\s+/g, " ").trim().slice(0, 60);
    if (!n || !type) return void toast.error("Department name and type are required");
    const err = await payrollServer.addListItem("departments", n, type as Department["type"]);
    if (err) toast.error(err);
    else {
      toast.success("Department added");
      setName("");
    }
  };
  return (
    <HRPage title="Department" subtitle="Departments and their employee type.">
      <Card>
        <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Department"
            aria-label="Department"
            className={inputCls}
          />
          <FilterSelect
            value={type}
            onChange={setType}
            options={EMP_TYPES}
            placeholder="Select type"
          />
          <button
            type="button"
            onClick={add}
            className="h-11 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-foreground"
          >
            Add
          </button>
        </div>
        <DataTable
          rowKey={(d) => d.name}
          rows={list}
          cols={[
            { label: "SL.", cell: (d) => list.indexOf(d) + 1 },
            { label: "Department", cell: (d) => d.name, primary: true },
            { label: "Type", cell: (d) => <Pill tone="brand">{d.type}</Pill> },
            { label: "Staff", cell: (d) => emps.filter((e) => e.department === d.name).length },
            {
              label: "Action",
              cell: (d) => (
                <GhostBtn
                  tone="danger"
                  onClick={async () => {
                    const err = await payrollServer.removeListItem("departments", d.name);
                    if (err) toast.error(err);
                  }}
                >
                  <Trash2 className="inline size-4" />
                </GhostBtn>
              ),
            },
          ]}
        />
      </Card>
    </HRPage>
  );
}
