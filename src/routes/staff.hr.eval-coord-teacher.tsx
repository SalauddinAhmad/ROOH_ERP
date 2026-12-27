import { createFileRoute } from "@tanstack/react-router";
import { EvaluationPage } from "@/components/app/talent-ui";

export const Route = createFileRoute("/staff/hr/eval-coord-teacher")({
  head: () => ({
    meta: [
      { title: "AC/Co-Ordinator by Teacher — ROOH ERP" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <EvaluationPage kind="coord-teacher" />,
});
