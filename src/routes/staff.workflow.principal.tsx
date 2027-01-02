import { createFileRoute } from "@tanstack/react-router";
import { PrincipalDashboardPage } from "@/components/app/workflow-overview-ui";

export const Route = createFileRoute("/staff/workflow/principal")({
  head: () => ({
    meta: [{ title: "Principal Dashboard — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <PrincipalDashboardPage />,
});
