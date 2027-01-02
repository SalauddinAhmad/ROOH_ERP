import { createFileRoute } from "@tanstack/react-router";
import { CsListPage } from "@/components/app/ops-order-ui";

export const Route = createFileRoute("/staff/ops/cs-list")({
  head: () => ({ meta: [{ title: "CS List — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <CsListPage />,
});
