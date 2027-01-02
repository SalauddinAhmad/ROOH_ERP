import { createFileRoute } from "@tanstack/react-router";
import { CvBankPage } from "@/components/app/talent-recruit-ui";

export const Route = createFileRoute("/staff/hr/cv-bank")({
  head: () => ({ meta: [{ title: "CV Bank — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <CvBankPage />,
});
