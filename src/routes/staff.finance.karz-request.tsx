import { createFileRoute } from "@tanstack/react-router";
import { KarzRequestPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/karz-request")({
  head: () => ({
    meta: [{ title: "Karz Request — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <KarzRequestPage />,
});
