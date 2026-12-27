import { createFileRoute } from "@tanstack/react-router";
import { FeesPage, ForwardForm } from "@/components/app/fees-ui";

export const Route = createFileRoute("/staff/fees/extra-forward")({
  head: () => ({
    meta: [{ title: "Extra Fees Forward — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <FeesPage
      title="Extra Fees Forward"
      subtitle="Charge a facility fee to every student enrolled in it."
    >
      <ForwardForm kind="Extra" />
    </FeesPage>
  ),
});
