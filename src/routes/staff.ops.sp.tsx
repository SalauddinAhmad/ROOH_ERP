import { createFileRoute } from "@tanstack/react-router";
import { MakeFrPage } from "@/components/app/ops-payment-ui";

export const Route = createFileRoute("/staff/ops/sp")({
  head: () => ({ meta: [{ title: "Make SP — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <MakeFrPage kind="SP" />,
});
