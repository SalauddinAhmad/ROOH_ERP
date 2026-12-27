import { createFileRoute } from "@tanstack/react-router";
import { Building2, CheckCircle2, Clock, Phone, Receipt, AlertCircle } from "lucide-react";
import { usePortalStudent } from "@/components/app/context";
import { Card } from "@/components/app/ui";
import { feeSummary, fmtDate, SCHOOL_SETTINGS, taka } from "@/lib/portal-data";
import { isoDate } from "@/lib/dates";

export const Route = createFileRoute("/portal/fees")({
  head: () => ({
    meta: [
      { title: "Fees — ROOH Student Portal" },
      {
        name: "description",
        content: "View ROOH school fee dues, approved payments and collections awaiting approval.",
      },
      { property: "og:title", content: "Fees — ROOH Student Portal" },
      {
        property: "og:description",
        content: "Student fee history and payment status for ROOH School.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FeesPage,
});

const today = isoDate();

function FeesPage() {
  const s = usePortalStudent();
  const fs = feeSummary(s);
  const list = [...s.fees].sort((a, b) => b.dueDate.localeCompare(a.dueDate));

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-primary">Fees</h1>

      <div className="grid gap-3 sm:grid-cols-3">
        <div
          className={`rounded-3xl p-5 sm:col-span-1 ${fs.total ? "bg-hero text-primary-foreground" : "border bg-card"}`}
        >
          <p className="text-sm opacity-75">Total due</p>
          <p className="mt-1 text-3xl font-bold">{taka(fs.total)}</p>
          <p className="mt-2 text-xs opacity-75">
            {fs.nextDue ? `Earliest due ${fmtDate(fs.nextDue.dueDate)}` : "All clear — thank you!"}
          </p>
        </div>
        <div className="rounded-3xl border bg-card p-5 shadow-soft">
          <p className="text-sm text-muted-foreground">Paid this session</p>
          <p className="mt-1 text-3xl font-bold text-primary">{taka(fs.paidTotal)}</p>
        </div>
        <div className="rounded-3xl border bg-card p-5 shadow-soft">
          <p className="text-sm text-muted-foreground">Overdue items</p>
          <p
            className={`mt-1 text-3xl font-bold ${fs.overdue.length ? "text-destructive" : "text-primary"}`}
          >
            {fs.overdue.length}
          </p>
        </div>
      </div>

      {fs.due.length > 0 && (
        <Card title="How to pay">
          <div className="grid gap-3 sm:grid-cols-3">
            <Info
              icon={Building2}
              title="Pay at the accounts office"
              text={`${SCHOOL_SETTINGS.campusLabel} accounts desk`}
            />
            <Info icon={Clock} title="Office hours" text={SCHOOL_SETTINGS.officeHours} />
            <Info icon={Phone} title="Accounts helpline" text={SCHOOL_SETTINGS.accountsPhone} />
          </div>
          <p className="mt-4 flex items-start gap-2 rounded-xl bg-brand-soft p-3 text-xs text-accent-foreground">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            Access is paused {s.graceDays ?? SCHOOL_SETTINGS.feeLockGraceDays} days after a due date
            passes. It reopens once all overdue fees are covered by approved payments.
          </p>
        </Card>
      )}

      <Card title="Fee history">
        <div className="divide-y">
          {list.map((f) => {
            const overdue = f.status === "due" && f.dueDate < today;
            return (
              <div key={f.id} className="flex items-center gap-3 py-3.5">
                <span
                  className={`grid size-10 shrink-0 place-items-center rounded-xl ${f.status === "paid" ? "bg-success-soft" : overdue ? "bg-destructive/10" : "bg-muted"}`}
                >
                  {f.status === "paid" ? (
                    <CheckCircle2 className="size-5 text-success" />
                  ) : overdue ? (
                    <AlertCircle className="size-5 text-destructive" />
                  ) : (
                    <Clock className="size-5 text-muted-foreground" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {f.month} · {f.type}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {f.status === "paid"
                      ? `Paid ${f.paidOn ? fmtDate(f.paidOn) : ""} · ${f.receiptNo ?? "—"}`
                      : `Due ${fmtDate(f.dueDate)}`}
                  </p>
                  {!!f.pendingAmount && (
                    <p className="text-xs font-medium text-brand-ink">
                      Awaiting approval · {taka(f.pendingAmount)}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="font-semibold">{taka(f.amount)}</p>
                  <span
                    className={`text-[11px] font-semibold ${f.status === "paid" ? "text-success" : overdue ? "text-destructive" : f.status === "due" ? "text-brand" : "text-muted-foreground"}`}
                  >
                    {f.status === "paid"
                      ? "Paid"
                      : overdue
                        ? "Overdue"
                        : f.status === "due"
                          ? "Due"
                          : "Upcoming"}
                  </span>
                </div>
                {f.status === "paid" && (
                  <Receipt className="hidden size-4 text-muted-foreground sm:block" />
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

function Info({ icon: Icon, title, text }: { icon: typeof Clock; title: string; text: string }) {
  return (
    <div className="flex gap-3 rounded-2xl border p-4">
      <Icon className="size-5 shrink-0 text-brand" />
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}
