import { createFileRoute } from "@tanstack/react-router";
import { MakeFrPage } from "@/components/app/ops-payment-ui";

export const Route = createFileRoute("/staff/ops/fr")({
  head: () => ({ meta: [{ title: "Make FR — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <MakeFrPage kind="FR" />,
});
