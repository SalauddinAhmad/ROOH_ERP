import { createFileRoute } from "@tanstack/react-router";
import { FrListPage } from "@/components/app/ops-payment-ui";

export const Route = createFileRoute("/staff/ops/sp-list")({
  head: () => ({ meta: [{ title: "SP List — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <FrListPage kind="SP" />,
});
