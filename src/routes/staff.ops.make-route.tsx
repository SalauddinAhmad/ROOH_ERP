import { createFileRoute } from "@tanstack/react-router";
import { MakeRoutePage } from "@/components/app/ops-transport-ui";

export const Route = createFileRoute("/staff/ops/make-route")({
  head: () => ({
    meta: [{ title: "Make Route — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <MakeRoutePage />,
});
