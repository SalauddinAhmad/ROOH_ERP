import { createFileRoute } from "@tanstack/react-router";
import { TargetPage } from "@/components/app/spr-ui";

export const Route = createFileRoute("/staff/academics/hifz-term-target")({
  head: () => ({
    meta: [{ title: "Hifz Term Target — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <TargetPage program="Hifz" mode="term" />,
});
