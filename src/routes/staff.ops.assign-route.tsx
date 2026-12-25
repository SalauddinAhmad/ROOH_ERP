import { createFileRoute } from "@tanstack/react-router";
import { AssignRoutePage } from "@/components/app/ops-ui";

export const Route = createFileRoute("/staff/ops/assign-route")({
  head: () => ({
    meta: [{ title: "Assign Route — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <AssignRoutePage />,
});
