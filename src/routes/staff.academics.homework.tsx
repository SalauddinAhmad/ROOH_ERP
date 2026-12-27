import { createFileRoute } from "@tanstack/react-router";
import { TaskPage } from "@/components/app/academics-ui";

export const Route = createFileRoute("/staff/academics/homework")({
  head: () => ({
    meta: [{ title: "Home Work — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <TaskPage kind="Home Work" />,
});
