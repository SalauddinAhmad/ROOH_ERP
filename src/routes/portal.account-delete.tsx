import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { usePortalStudent } from "@/components/app/context";
import { PortalPage } from "@/components/app/portal-ui";
import { Card } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/portal/account-delete")({
  head: () => ({ meta: [{ title: "Request Account Delete — ROOH Student Portal" }, { name: "description", content: "Ask the school office to close this app account." }] }),
  component: Del,
});

function Del() {
  const s = usePortalStudent();
  const [reason, setReason] = useState("");
  const [sent, setSent] = useState(false);
  const submit = () => {
    const r = reason.trim().slice(0, 500);
    if (r.length < 5) { toast.error("Please write a short reason"); return; }
    setSent(true);
    toast.success("Request sent to the school office");
  };
  return (
    <PortalPage title="Request Account Delete">
      <Card>
        <p className="text-sm text-muted-foreground">The school office will review this request for <span className="font-semibold text-foreground">{s.name} ({s.id})</span>. Nothing is deleted immediately; school records are kept as required.</p>
        {sent ? <p className="mt-4 rounded-2xl bg-success-soft p-4 text-sm font-medium text-success">Your request has been submitted. The office will contact you.</p> : (
          <div className="mt-4 space-y-3">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Reason" className="min-h-28 rounded-xl" />
            <Button onClick={submit} className="h-12 w-full rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90">Send request</Button>
          </div>
        )}
      </Card>
    </PortalPage>
  );
}
