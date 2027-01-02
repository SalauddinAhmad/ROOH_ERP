import { createFileRoute } from "@tanstack/react-router";
import { TaskManagementPage } from "@/components/app/talent-task-ui";

export const Route = createFileRoute("/staff/hr/task-management")({
  head: () => ({
    meta: [{ title: "Task Management — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <TaskManagementPage />,
});
