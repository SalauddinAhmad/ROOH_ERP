import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader, Pill, ProgressBar } from "@/components/app/ui";
import { useEmployeeCtx } from "@/components/app/context";
import { DateField } from "@/components/app/DateField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { HrData } from "@/components/app/HrData";
import { leaveLeft, leaveTone, leaveUsed, leaveYear } from "@/lib/hr-store";
import { payrollServer } from "@/lib/hr-payroll-client";
import { usePayroll } from "@/lib/payroll-store";
import { fmtDate } from "@/lib/portal-data";
import type { LeaveType } from "@/lib/staff-data";
import { isoDate } from "@/lib/dates";

export const Route = createFileRoute("/staff/leave")({
  head: () => ({ meta: [{ title: "My Leave — ROOH Staff Workspace" }] }),
  component: () => (
    <HrData>
      <Leave />
    </HrData>
  ),
});

const TYPES: LeaveType[] = ["Annual", "Special", "Short", "Early"];

function Leave() {
  const me = useEmployeeCtx();
  // The leave quota is the one the school server holds for this person.
  const e = usePayroll((s) => s.people?.employees.find((x) => x.id === me.id)) ?? me;
  const all = usePayroll((s) => s.people?.leaves) ?? [];
  const mine = all.filter((l) => l.empId === e.id);
  const used = leaveUsed(e.id, all);
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-5">
      <PageHeader
        title="My leave"
        subtitle="Balance, applications and their status"
        action={
          <Button
            onClick={() => setOpen(true)}
            className="h-11 rounded-xl bg-brand text-brand-foreground hover:bg-brand/90"
          >
            <Plus className="size-4" /> Apply for leave
          </Button>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TYPES.map((t) => {
          const left = e.leaveQuota[t] - used[t];
          return (
            <div key={t} className="rounded-2xl border bg-card p-4 shadow-soft">
              <p className="text-xs font-medium text-muted-foreground">{t} leave</p>
              <p className="mt-1 text-2xl font-bold text-primary">
                {left}
                <span className="text-sm font-medium text-muted-foreground">
                  {" "}
                  / {e.leaveQuota[t]} left
                </span>
              </p>
              <div className="mt-3">
                <ProgressBar value={(used[t] / e.leaveQuota[t]) * 100} />
              </div>
            </div>
          );
        })}
      </section>

      <Card title="My applications">
        {mine.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No leave applications yet.
          </p>
        ) : (
          <div className="divide-y">
            {mine.map((l) => (
              <div key={l.id} className="flex items-start gap-3 py-3.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">
                      {l.type} leave · {l.days} day{l.days > 1 ? "s" : ""}
                    </p>
                    <Pill tone={leaveTone(l.status)}>{l.status}</Pill>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {fmtDate(l.from)}
                    {l.to !== l.from ? ` – ${fmtDate(l.to)}` : ""} · Applied {fmtDate(l.appliedOn)}
                    {l.decidedBy ? ` · by ${l.decidedBy}` : ""}
                  </p>
                  <p className="mt-1 text-sm">{l.reason}</p>
                </div>
                {l.status === "Pending" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={async () => {
                      const err = await payrollServer.cancelLeave(l.id);
                      if (err) toast.error(err);
                      else toast("Application withdrawn");
                    }}
                  >
                    Withdraw
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <ApplyDialog
        open={open}
        onOpenChange={setOpen}
        remaining={(type, from) => leaveLeft(e, type, all, leaveYear({ from }))}
        onSubmit={async ({ type, from, to, reason, contact }) => {
          const err = await payrollServer.requestLeave({ type, from, to, reason, contact });
          if (err) return void toast.error(err);
          toast.success("Leave application sent to HR");
          setOpen(false);
        }}
        defaultContact={e.phone}
      />
    </div>
  );
}

function ApplyDialog({
  open,
  onOpenChange,
  onSubmit,
  remaining,
  defaultContact,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  remaining: (type: LeaveType, from: string) => number;
  defaultContact: string;
  onSubmit: (r: {
    type: "Annual" | "Special" | "Short" | "Early";
    from: string;
    to: string;
    days: number;
    reason: string;
    contact: string;
  }) => void;
}) {
  const today = isoDate();
  const [type, setType] = useState<LeaveType>("Annual");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [reason, setReason] = useState("");
  const [contact, setContact] = useState(defaultContact);
  const single = type === "Short" || type === "Early";
  const days = single
    ? 1
    : Math.max(1, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000) + 1);
  const left = remaining(type, from);
  const err =
    !single && to < from
      ? "End date is before start date."
      : days > left
        ? `Only ${left} ${type.toLowerCase()} leave day(s) left.`
        : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-primary">Apply for leave</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-muted p-1">
            {TYPES.map((t) => (
              <button
                key={t}
                onClick={() => setType(t)}
                className={`rounded-lg py-2 text-xs font-semibold ${type === t ? "bg-card text-primary shadow-soft" : "text-muted-foreground"}`}
              >
                {t}
              </button>
            ))}
          </div>
          <div className={`grid gap-3 ${single ? "" : "grid-cols-2"}`}>
            <DateField
              label={single ? "Date" : "From"}
              value={from}
              onChange={(v) => {
                setFrom(v);
                if (single || to < v) setTo(v);
              }}
            />
            {!single && <DateField label="To" value={to} min={from} onChange={setTo} />}
          </div>
          <div className="space-y-1.5">
            <Label>Reason for application</Label>
            <Textarea
              value={reason}
              onChange={(ev) => setReason(ev.target.value)}
              placeholder="Briefly explain the reason…"
              className="min-h-20 rounded-xl"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Contact number during leave</Label>
            <Input
              value={contact}
              onChange={(ev) => setContact(ev.target.value)}
              className="h-11 rounded-xl"
            />
          </div>
          <div className="flex items-center justify-between rounded-xl bg-brand-soft px-4 py-3 text-sm text-accent-foreground">
            <span>Total</span>
            <span className="font-bold">
              {days} day{days > 1 ? "s" : ""}
            </span>
          </div>
          {err && <p className="text-sm text-destructive">{err}</p>}
          <Button
            disabled={!!err || !reason.trim()}
            onClick={() =>
              onSubmit({ type, from, to: single ? from : to, days, reason: reason.trim(), contact })
            }
            className="h-11 w-full rounded-xl bg-brand text-brand-foreground hover:bg-brand/90"
          >
            Submit application
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
