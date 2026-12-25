import { createFileRoute } from "@tanstack/react-router";
import { TaskViewPage } from "@/components/app/talent-ui";

export const Route = createFileRoute("/staff/hr/task-view")({
  head: () => ({
    meta: [{ title: "Task View — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <TaskViewPage />,
});
