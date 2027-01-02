import { createFileRoute } from "@tanstack/react-router";
import { EvaluationPage } from "@/components/app/talent-eval-ui";

export const Route = createFileRoute("/staff/hr/eval-admin-hr")({
  head: () => ({
    meta: [{ title: "Admin by HR — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <EvaluationPage kind="admin-hr" />,
});
