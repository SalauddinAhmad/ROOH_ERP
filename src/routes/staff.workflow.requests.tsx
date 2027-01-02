import { createFileRoute } from "@tanstack/react-router";
import { RequestsPage } from "@/components/app/workflow-requests-ui";

export const Route = createFileRoute("/staff/workflow/requests")({
  head: () => ({
    meta: [{ title: "Requests — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <RequestsPage />,
});
