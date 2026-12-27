import { createFileRoute } from "@tanstack/react-router";
import { FeesPage, ForwardForm } from "@/components/app/fees-ui";

export const Route = createFileRoute("/staff/fees/dues-forward")({
  head: () => ({
    meta: [{ title: "Dues Fees Forward — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <FeesPage
      title="Dues Fees Forward"
      subtitle="Bring old unpaid amounts (e.g. from the previous system) into a month."
    >
      <ForwardForm kind="Dues" />
    </FeesPage>
  ),
});
