import { createFileRoute } from "@tanstack/react-router";
import { ApplicantListPage } from "@/components/app/talent-recruit-ui";

export const Route = createFileRoute("/staff/hr/recruit-applicants")({
  head: () => ({
    meta: [
      { title: "Recruitment Applicant List — ROOH ERP" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <ApplicantListPage />,
});
