import { createFileRoute } from "@tanstack/react-router";
import { CsGeneratePage } from "@/components/app/ops-ui";

export const Route = createFileRoute("/staff/ops/cs-generate")({
  head: () => ({
    meta: [{ title: "CS Generation — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <CsGeneratePage />,
});
