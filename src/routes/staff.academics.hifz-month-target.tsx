import { createFileRoute } from "@tanstack/react-router";
import { TargetPage } from "@/components/app/spr-ui";

export const Route = createFileRoute("/staff/academics/hifz-month-target")({
  head: () => ({
    meta: [{ title: "Hifz Month Target — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <TargetPage program="Hifz" mode="month" />,
});
