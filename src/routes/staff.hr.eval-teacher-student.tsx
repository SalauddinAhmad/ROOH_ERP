import { createFileRoute } from "@tanstack/react-router";
import { StudentFeedbackPage } from "@/components/app/talent-eval-ui";

export const Route = createFileRoute("/staff/hr/eval-teacher-student")({
  head: () => ({
    meta: [{ title: "Teacher by Student — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <StudentFeedbackPage />,
});
