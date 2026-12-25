import { createFileRoute } from "@tanstack/react-router";
import { TaskPage } from "@/components/app/academics-ui";

export const Route = createFileRoute("/staff/academics/term-project")({
  head: () => ({
    meta: [{ title: "Term Project — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <TaskPage kind="Term Project" />,
});
