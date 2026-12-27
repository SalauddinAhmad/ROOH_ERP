import { Button } from "@/components/ui/button";
import { useEmployee } from "@/lib/session";
import { RequirePerm } from "@/components/app/RequirePerm";
import { TextArea } from "@/components/app/forms";
import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card } from "@/components/app/ui";
import { FeesPage } from "@/components/app/fees-ui";
import {
  ConfirmBox,
  Field,
  FilterSelect,
  FormGrid,
  SelectField,
  SubmitBtn,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { CLASSES, SECTIONS_LIST, fullName, useStudents } from "@/lib/student-store";
import { fees, useFees } from "@/lib/fee-store";

const schema = z.object({
  typeName: v.req(60),
  applicableFor: v.req(60),
  mode: z.enum(["%", "Fixed"]),
  value: v.money(),
  confirm: confirmSchema,
});

export function DiscountAssignPage({ recommendation = false }: { recommendation?: boolean }) {
  const me = useEmployee();
  const dtypes = useFees((s) => s.discountTypes.map((d) => d.name));
  const ftypes = useFees((s) => s.feeTypes.filter((t) => t.approved).map((t) => t.name));
  const [cls, setCls] = useState(""),
    [sec, setSec] = useState("");
  const studs = useStudents((s) =>
    s.students.filter(
      (x) => x.status === "Active" && (!cls || x.className === cls) && (!sec || x.section === sec),
    ),
  );
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const navigate = useNavigate();
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    if (!picked.size) return void toast.error("Tick at least one student");
    if (d.value <= 0 || (d.mode === "%" && d.value > 100))
      return void toast.error(
        d.mode === "%" ? "Percent must be 1–100" : "Amount must be more than 0",
      );
    const detail = {
      typeName: d.typeName,
      applicableFor: d.applicableFor,
      mode: d.mode,
      value: Math.round(d.value),
    };
    const result = fees.recommendDiscount(
      [...picked],
      {
        ...detail,
        reason: String(new FormData(e.currentTarget).get("reason") ?? "Office recommendation"),
      },
      me?.id ?? "",
    );
    if ("error" in result) return void toast.error(result.error);
    const n = result.count;
    toast.success(
      n
        ? `Discount sent for approval for ${n} students`
        : "These students already have this discount",
    );
    navigate({ to: "/staff/fees/financial-aid" });
  };
  return (
    <RequirePerm perm="fees.discount">
      <FeesPage
        title={recommendation ? "Discount Recommendations" : "Discount Assign"}
        subtitle="Give a discount to one or many students. It applies after approval."
      >
        <form onSubmit={submit} className="space-y-5" noValidate>
          <Card title="Discount">
            <FormGrid>
              <SelectField label="Discount Type" name="typeName" required options={dtypes} />
              <SelectField
                label="Applicable For"
                name="applicableFor"
                required
                options={ftypes}
                defaultValue="Tuition Fee"
              />
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-muted-foreground">Discount as</span>
                <div className="flex gap-2">
                  {(["%", "Fixed"] as const).map((o) => (
                    <label
                      key={o}
                      className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border py-2.5 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:text-brand"
                    >
                      <input
                        type="radio"
                        name="mode"
                        value={o}
                        defaultChecked={o === "%"}
                        className="size-4 accent-[var(--color-brand)]"
                      />
                      {o === "%" ? "Percent %" : "Fixed Amount ৳"}
                    </label>
                  ))}
                </div>
              </div>
              <Field label="Amount" name="value" type="number" required min={1} />
            </FormGrid>
          </Card>
          <Card
            title={`Students (${picked.size} selected)`}
            action={
              <Button
                type="button"
                variant="ghost"
                onClick={() => setPicked(new Set(studs.map((s) => s.id)))}
                className="text-xs font-semibold text-brand"
              >
                Select all
              </Button>
            }
          >
            <div className="mb-3 flex flex-col gap-2 sm:flex-row">
              <FilterSelect
                value={cls}
                onChange={setCls}
                options={CLASSES}
                placeholder="All classes"
              />
              <FilterSelect
                value={sec}
                onChange={setSec}
                options={SECTIONS_LIST}
                placeholder="All sections"
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {studs.map((s) => (
                <label
                  key={s.id}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft"
                >
                  <input
                    type="checkbox"
                    checked={picked.has(s.id)}
                    onChange={() => toggle(s.id)}
                    className="size-5 accent-[var(--color-brand)]"
                  />
                  <span>
                    <b className="text-primary">{fullName(s)}</b>
                    <br />
                    <span className="text-xs text-muted-foreground">
                      {s.id} · {s.className}-{s.section}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </Card>
          <TextArea label="Recommendation reason" name="reason" required />
          <ConfirmBox />
          <SubmitBtn>Submit recommendation</SubmitBtn>
        </form>
      </FeesPage>
    </RequirePerm>
  );
}
