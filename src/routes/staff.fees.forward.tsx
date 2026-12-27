import { createFileRoute } from "@tanstack/react-router";
import { FeesPage, ForwardForm } from "@/components/app/fees-ui";

export const Route = createFileRoute("/staff/fees/forward")({
  head: () => ({
    meta: [{ title: "Fees Forward — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <FeesPage
      title="Fees Forward"
      subtitle="Send this month's fees to students. Auto fees forward adds every monthly fee for all classes."
    >
      <ForwardForm kind="Regular" />
    </FeesPage>
  ),
});
