import { createFileRoute } from "@tanstack/react-router";
import { CsGeneratePage } from "@/components/app/ops-order-ui";

export const Route = createFileRoute("/staff/ops/cs-generate")({
  head: () => ({
    meta: [{ title: "CS Generation — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <CsGeneratePage />,
});
