import { createFileRoute } from "@tanstack/react-router";
import { HalaqaStudentsPage } from "@/components/app/spr-ui";

export const Route = createFileRoute("/staff/academics/arabic-halaqa-students")({
  head: () => ({
    meta: [{ title: "Arabic Halaqa Students — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <HalaqaStudentsPage program="Arabic" />,
});
