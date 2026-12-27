import { createFileRoute } from "@tanstack/react-router";
import { AuditTrailPage } from "@/components/app/ops-ui";

export const Route = createFileRoute("/staff/ops/audit")({
  head: () => ({
    meta: [{ title: "Audit Trail — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <AuditTrailPage />,
});
