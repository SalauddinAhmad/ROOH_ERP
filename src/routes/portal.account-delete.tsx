import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { usePortalStudent } from "@/components/app/context";
import { PortalPage } from "@/components/app/portal-ui";
import { Card } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { guardians, useGuardians } from "@/lib/guardian-store";
import { dmy } from "@/components/app/portal-ui";

export const Route = createFileRoute("/portal/account-delete")({
  head: () => ({
    meta: [
      { title: "Request Account Delete — ROOH Student Portal" },
      { name: "description", content: "Ask the school office to close this app account." },
    ],
  }),
  component: Del,
});

function Del() {
  const s = usePortalStudent();
  const [reason, setReason] = useState("");
  const last = useGuardians((g) => g.deleteRequests.find((d) => d.studentId === s.id));
  const sent = last?.status === "Pending";
  const submit = () => {
    const err = guardians.requestDelete(s.id, reason);
    if (err) {
      toast.error(err);
      return;
    }
    setReason("");
    toast.success("Request sent to the school office");
  };
  return (
    <PortalPage title="Request Account Delete">
      <Card>
        <p className="text-sm text-muted-foreground">
          The school office will review this request for{" "}
          <span className="font-semibold text-foreground">
            {s.name} ({s.id})
          </span>
          . Nothing is deleted immediately; school records are kept as required.
        </p>
        {last?.status === "Rejected" && (
          <p className="mt-4 rounded-2xl bg-muted p-3 text-sm">
            Your last request was declined by the office. You can contact them or send a new
            request.
          </p>
        )}
        {sent ? (
          <p className="mt-4 rounded-2xl bg-success-soft p-4 text-sm font-medium text-success">
            Your request of {last ? dmy(last.requestedOn) : ""} is waiting for the office. They will
            contact you.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              placeholder="Reason"
              className="min-h-28 rounded-xl"
            />
            <Button
              onClick={submit}
              className="h-12 w-full rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Send request
            </Button>
          </div>
        )}
      </Card>
    </PortalPage>
  );
}
