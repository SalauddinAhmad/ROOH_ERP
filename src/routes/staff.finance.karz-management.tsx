import { createFileRoute } from "@tanstack/react-router";
import { KarzManagementPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/karz-management")({
  head: () => ({
    meta: [{ title: "Karz Management — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <KarzManagementPage />,
});
