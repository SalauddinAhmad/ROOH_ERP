import { createFileRoute } from "@tanstack/react-router";
import { EvaluationPage } from "@/components/app/talent-eval-ui";

export const Route = createFileRoute("/staff/hr/eval-teacher-hod")({
  head: () => ({
    meta: [{ title: "Teacher by A/HoD — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <EvaluationPage kind="teacher-hod" />,
});
