import { createFileRoute } from "@tanstack/react-router";
import { PartyPage } from "@/components/app/ops-catalog-ui";

export const Route = createFileRoute("/staff/ops/vendors")({
  head: () => ({ meta: [{ title: "Vendor — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <PartyPage kind="vendors" />,
});
