import { createFileRoute } from "@tanstack/react-router";
import { TargetPage } from "@/components/app/spr-ui";

export const Route = createFileRoute("/staff/academics/arabic-month-target")({
  head: () => ({
    meta: [{ title: "Arabic Month Target — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <TargetPage program="Arabic" mode="month" />,
});
