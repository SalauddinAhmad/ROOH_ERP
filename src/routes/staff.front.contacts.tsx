import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Mail, Phone, Search, Users } from "lucide-react";
import { Card, PageHeader, Pill, StatCard } from "@/components/app/ui";
import { FrontGate } from "@/components/app/front-ui";
import { sInput } from "@/components/app/settings-ui";
import { useHR } from "@/lib/hr-store";

export const Route = createFileRoute("/staff/front/contacts")({
  head: () => ({
    meta: [{ title: "Employee Contact — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <FrontGate>
      <Page />
    </FrontGate>
  ),
});

const TYPES = ["All", "Academic", "Admin", "Support Staff"] as const;

function Page() {
  const employees = useHR((s) => s.employees);
  const [q, setQ] = useState("");
  const [type, setType] = useState<(typeof TYPES)[number]>("All");
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return employees
      .filter(
        (e) =>
          (type === "All" || e.employeeType === type) &&
          (!t ||
            `${e.id} ${e.name} ${e.designation} ${e.department} ${e.phone} ${e.email}`
              .toLowerCase()
              .includes(t)),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [employees, q, type]);
  const tel = (p: string) => `tel:${p.replace(/[^\d+]/g, "")}`;
  return (
    <div className="space-y-5">
      <PageHeader
        title="Employee Contact"
        subtitle="School phonebook — call or email any staff member"
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={Users} label="Employees" value={String(employees.length)} tone="brand" />
        <StatCard
          icon={Users}
          label="Academic"
          value={String(employees.filter((e) => e.employeeType === "Academic").length)}
        />
        <StatCard
          icon={Users}
          label="Admin & support"
          value={String(employees.filter((e) => e.employeeType !== "Academic").length)}
        />
      </div>
      <Card
        title="Contacts"
        action={
          <div className="flex gap-2">
            <select
              aria-label="Employee type"
              className={`${sInput} h-9 w-36`}
              value={type}
              onChange={(e) => setType(e.target.value as (typeof TYPES)[number])}
            >
              {TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <input
                aria-label="Search"
                className={`${sInput} h-9 w-48 pl-9`}
                placeholder="Search…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                {["SL", "Name", "Designation", "Employee Type", "Mobile No", "Email"].map((h) => (
                  <th key={h} className="py-2 pr-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((e, i) => (
                <tr key={e.id}>
                  <td className="py-3 pr-3 text-muted-foreground">{i + 1}</td>
                  <td className="pr-3">
                    <p className="font-medium">{e.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">{e.id}</p>
                  </td>
                  <td className="pr-3">
                    {e.designation}
                    <p className="text-xs text-muted-foreground">{e.department}</p>
                  </td>
                  <td className="pr-3">
                    <Pill tone="info">{e.employeeType}</Pill>
                  </td>
                  <td className="pr-3">
                    {e.phone ? (
                      <a
                        href={tel(e.phone)}
                        className="inline-flex items-center gap-1.5 hover:text-brand"
                      >
                        <Phone className="size-3.5" />
                        {e.phone}
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="pr-3">
                    {e.email ? (
                      <a
                        href={`mailto:${encodeURIComponent(e.email)}`}
                        className="inline-flex items-center gap-1.5 break-all hover:text-brand"
                      >
                        <Mail className="size-3.5" />
                        {e.email}
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (
            <p className="py-8 text-center text-sm text-muted-foreground">No contacts found</p>
          )}
        </div>
      </Card>
    </div>
  );
}
