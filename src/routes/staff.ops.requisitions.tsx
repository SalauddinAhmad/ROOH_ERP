import { createFileRoute } from "@tanstack/react-router";
import { RequisitionListPage } from "@/components/app/ops-requisition-ui";

export const Route = createFileRoute("/staff/ops/requisitions")({
  head: () => ({
    meta: [{ title: "Requisition List — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <RequisitionListPage />,
});
