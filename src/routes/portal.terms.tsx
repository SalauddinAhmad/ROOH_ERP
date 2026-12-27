import { createFileRoute } from "@tanstack/react-router";
import { PortalPage } from "@/components/app/portal-ui";
import { Card } from "@/components/app/ui";

export const Route = createFileRoute("/portal/terms")({
  head: () => ({
    meta: [
      { title: "Terms & Conditions — ROOH Student Portal" },
      { name: "description", content: "Terms for using the ROOH Students & Parents app." },
    ],
  }),
  component: () => (
    <PortalPage title="Terms & Conditions">
      <Card>
        <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
          <p>By using this app you agree to the following terms.</p>
          <h2 className="font-semibold text-primary">1. Account</h2>
          <p>
            Login details are issued by the school for the student's guardians only. Keep them
            private.
          </p>
          <h2 className="font-semibold text-primary">2. Fees</h2>
          <p>
            If fees remain unpaid after the due date and grace period, access is limited to the fee
            page until payment is recorded.
          </p>
          <h2 className="font-semibold text-primary">3. Content</h2>
          <p>
            Records shown are maintained by the school. Report any mistake to the school office.
          </p>
        </div>
      </Card>
    </PortalPage>
  ),
});
