import { createFileRoute } from "@tanstack/react-router";
import { AuditLogPage } from "@/components/app/workflow-requests-ui";

export const Route = createFileRoute("/staff/workflow/audit")({
  head: () => ({
    meta: [{ title: "Audit Log — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <AuditLogPage />,
});
