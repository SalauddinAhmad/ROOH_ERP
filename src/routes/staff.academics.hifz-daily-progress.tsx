import { createFileRoute } from "@tanstack/react-router";
import { DailyProgressPage } from "@/components/app/spr-ui";

export const Route = createFileRoute("/staff/academics/hifz-daily-progress")({
  head: () => ({
    meta: [{ title: "Hifz Daily Progress — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <DailyProgressPage program="Hifz" />,
});
