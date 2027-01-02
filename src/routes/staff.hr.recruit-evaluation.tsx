import { createFileRoute } from "@tanstack/react-router";
import { ApplicantEvaluationPage } from "@/components/app/talent-recruit-ui";

export const Route = createFileRoute("/staff/hr/recruit-evaluation")({
  head: () => ({
    meta: [{ title: "Applicant Evaluation — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <ApplicantEvaluationPage />,
});
