import { createFileRoute } from "@tanstack/react-router";
import { TargetPage } from "@/components/app/spr-ui";

export const Route = createFileRoute("/staff/academics/arabic-term-target")({
  head: () => ({
    meta: [{ title: "Arabic Term Target — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <TargetPage program="Arabic" mode="term" />,
});
