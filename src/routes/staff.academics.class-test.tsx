import { createFileRoute } from "@tanstack/react-router";
import { TaskPage } from "@/components/app/academics-ui";

export const Route = createFileRoute("/staff/academics/class-test")({
  head: () => ({
    meta: [{ title: "Class Test — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <TaskPage kind="Class Test" />,
});
