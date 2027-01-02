import { createFileRoute } from "@tanstack/react-router";
import { FrListPage } from "@/components/app/ops-payment-ui";

export const Route = createFileRoute("/staff/ops/fr-list")({
  head: () => ({ meta: [{ title: "FR List — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <FrListPage kind="FR" />,
});
