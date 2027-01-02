import { createFileRoute } from "@tanstack/react-router";
import { SafeguardingPage } from "@/components/app/workflow-requests-ui";

export const Route = createFileRoute("/staff/workflow/safeguarding")({
  head: () => ({
    meta: [{ title: "Safeguarding (DSL) — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <SafeguardingPage />,
});
