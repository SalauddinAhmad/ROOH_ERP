import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/app/ui";
import { HRPage } from "@/components/app/hr-ui";
import { ProfileTable } from "@/components/app/hr-profile";
import { AmountInput } from "@/components/app/forms";
import { aitOf, usePayroll } from "@/lib/payroll-store";
import { payrollServer } from "@/lib/hr-payroll-client";
import { taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/hr/ait")({
  head: () => ({
    meta: [{ title: "AIT Management — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Ait,
});

function Ait() {
  return (
    <HRPage
      title="AIT Management"
      subtitle="Advance income tax rule and other payroll rules used for every payslip."
    >
      <Rules />
      <ProfileTable
        embedded
        title="Employee gender for tax limit"
        subtitle=""
        cols={[{ key: "gender", label: "Gender", kind: ["Male", "Female"] as const }]}
      />
    </HRPage>
  );
}

/** Mounted only once the saved rules have loaded, so the boxes start from them. */
function Rules() {
  const s = usePayroll((x) => x);
  const [a, setA] = useState(s.ait),
    [ot, setOt] = useState(s.otRate),
    [late, setLate] = useState(s.lateRule);
  const save = async () => {
    if (a.exemptPct > 100 || a.ratePct > 50) return void toast.error("Percentages look wrong");
    if (late < 1 || late > 10) return void toast.error("Late rule must be between 1 and 10");
    const err = await payrollServer.saveSettings(a, ot, late);
    if (err) toast.error(err);
    else toast.success("Payroll rules saved");
  };
  const F = ({
    label,
    value,
    on,
    decimals = 2,
  }: {
    label: string;
    value: number;
    on: (n: number) => void;
    decimals?: number;
  }) => (
    <label className="space-y-1 text-xs font-semibold text-muted-foreground">
      {label}
      <AmountInput value={value} onChange={on} decimals={decimals} />
    </label>
  );
  return (
    <Card title="Tax & payroll rules">
      <div className="grid gap-3 sm:grid-cols-3">
        {F({
          label: "Exempted amount (%)",
          value: a.exemptPct,
          on: (n) => setA({ ...a, exemptPct: n }),
        })}
        {F({
          label: "Tax-free limit — male (৳/year)",
          value: a.maleThreshold,
          on: (n) => setA({ ...a, maleThreshold: n }),
        })}
        {F({
          label: "Tax-free limit — female (৳/year)",
          value: a.femaleThreshold,
          on: (n) => setA({ ...a, femaleThreshold: n }),
        })}
        {F({ label: "Tax rate (%)", value: a.ratePct, on: (n) => setA({ ...a, ratePct: n }) })}
        {F({ label: "Overtime rate (৳/hour)", value: ot, on: setOt })}
        {F({ label: "Lates that cost 1 day salary", value: late, on: setLate, decimals: 0 })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Example: gross ৳60,000 (male) → monthly AIT {taka(aitOf(60000, "Male", { ...s, ait: a }))}.
        The school's accountant should confirm these rates each tax year.
      </p>
      <button
        type="button"
        onClick={save}
        className="mt-4 h-11 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-foreground"
      >
        Save changes
      </button>
    </Card>
  );
}
