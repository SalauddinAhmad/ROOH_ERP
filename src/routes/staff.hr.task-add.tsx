import { createFileRoute } from "@tanstack/react-router";
import { AddTaskPage } from "@/components/app/talent-task-ui";

export const Route = createFileRoute("/staff/hr/task-add")({
  head: () => ({
    meta: [{ title: "Add Task — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <AddTaskPage />,
});
