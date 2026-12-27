import { createFileRoute } from "@tanstack/react-router";
import { ProgressReportPage } from "@/components/app/spr-ui";

export const Route = createFileRoute("/staff/academics/hifz-progress-report")({
  head: () => ({
    meta: [{ title: "Hifz Progress Report — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <ProgressReportPage program="Hifz" />,
});
