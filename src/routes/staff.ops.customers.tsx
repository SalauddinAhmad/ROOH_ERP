import { createFileRoute } from "@tanstack/react-router";
import { PartyPage } from "@/components/app/ops-catalog-ui";

export const Route = createFileRoute("/staff/ops/customers")({
  head: () => ({
    meta: [{ title: "Customer — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <PartyPage kind="customers" />,
});
