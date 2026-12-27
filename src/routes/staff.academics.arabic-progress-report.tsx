import { createFileRoute } from "@tanstack/react-router";
import { ProgressReportPage } from "@/components/app/spr-ui";

export const Route = createFileRoute("/staff/academics/arabic-progress-report")({
  head: () => ({
    meta: [{ title: "Arabic Progress Report — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <ProgressReportPage program="Arabic" />,
});
