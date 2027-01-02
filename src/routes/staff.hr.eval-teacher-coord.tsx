import { createFileRoute } from "@tanstack/react-router";
import { EvaluationPage } from "@/components/app/talent-eval-ui";

export const Route = createFileRoute("/staff/hr/eval-teacher-coord")({
  head: () => ({
    meta: [
      { title: "Teacher by AC/Co-Ordinator — ROOH ERP" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <EvaluationPage kind="teacher-coord" />,
});
