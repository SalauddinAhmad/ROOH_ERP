import { createFileRoute } from "@tanstack/react-router";
import { RolesAdminPage } from "@/components/app/workflow-overview-ui";

export const Route = createFileRoute("/staff/workflow/roles")({
  head: () => ({
    meta: [{ title: "Posts & JD Tasks — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <RolesAdminPage />,
});
