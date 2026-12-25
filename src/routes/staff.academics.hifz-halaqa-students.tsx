import { createFileRoute } from "@tanstack/react-router";
import { HalaqaStudentsPage } from "@/components/app/spr-ui";

export const Route = createFileRoute("/staff/academics/hifz-halaqa-students")({
  head: () => ({
    meta: [{ title: "Hifz Halaqa Students — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <HalaqaStudentsPage program="Hifz" />,
});
