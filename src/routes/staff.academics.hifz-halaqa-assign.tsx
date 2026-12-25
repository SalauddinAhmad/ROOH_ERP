import { createFileRoute } from "@tanstack/react-router";
import { HalaqaAssignPage } from "@/components/app/spr-ui";

export const Route = createFileRoute("/staff/academics/hifz-halaqa-assign")({
  head: () => ({
    meta: [{ title: "Hifz Halaqa Assign — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <HalaqaAssignPage program="Hifz" />,
});
