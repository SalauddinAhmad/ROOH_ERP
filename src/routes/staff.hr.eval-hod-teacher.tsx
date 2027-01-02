import { createFileRoute } from "@tanstack/react-router";
import { EvaluationPage } from "@/components/app/talent-eval-ui";

export const Route = createFileRoute("/staff/hr/eval-hod-teacher")({
  head: () => ({
    meta: [{ title: "A/HoD by Teacher — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <EvaluationPage kind="hod-teacher" />,
});
