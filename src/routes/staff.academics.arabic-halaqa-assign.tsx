import { createFileRoute } from "@tanstack/react-router";
import { HalaqaAssignPage } from "@/components/app/spr-ui";

export const Route = createFileRoute("/staff/academics/arabic-halaqa-assign")({
  head: () => ({
    meta: [{ title: "Arabic Halaqa Assign — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <HalaqaAssignPage program="Arabic" />,
});
