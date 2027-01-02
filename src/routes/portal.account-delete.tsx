import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { usePortalStudent } from "@/components/app/context";
import { PortalPage } from "@/components/app/portal-ui";
import { Card } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { guardians } from "@/lib/guardian-store";
import { guardianDeleteStatusFn } from "@/lib/guardian-login.functions";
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
  const [last, setLast] = useState<{ status: string; requestedAt: string } | null>(null);
  const sent = last?.status === "Pending";
  useEffect(() => {
    void guardianDeleteStatusFn()
      .then((r) => {
        if (r.status === "ok") setLast(r.last);
      })
      .catch(() => {
        toast.error("Could not load your last request from the school server", {
          id: "portal-load",
        });
      });
  }, []);
  const submit = async () => {
    const err = await guardians.requestDelete(reason);
    if (err) {
      toast.error(err);
      return;
    }
    setReason("");
    setLast({ status: "Pending", requestedAt: new Date().toISOString() });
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
            Your request of {last ? dmy(last.requestedAt.slice(0, 10)) : ""} is waiting for the
            office. They will contact you.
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
              onClick={() => void submit()}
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
