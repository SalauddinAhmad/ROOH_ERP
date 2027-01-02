import { createFileRoute } from "@tanstack/react-router";
import { RecruitmentRequestPage } from "@/components/app/talent-recruit-ui";

export const Route = createFileRoute("/staff/hr/recruit-requests")({
  head: () => ({
    meta: [{ title: "Recruitment Request — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <RecruitmentRequestPage />,
});
