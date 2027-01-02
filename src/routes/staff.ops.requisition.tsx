import { createFileRoute } from "@tanstack/react-router";
import { MakeRequisitionPage } from "@/components/app/ops-requisition-ui";

export const Route = createFileRoute("/staff/ops/requisition")({
  head: () => ({
    meta: [{ title: "Make Requisition — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <MakeRequisitionPage />,
});
