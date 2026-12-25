import { createFileRoute } from "@tanstack/react-router";
import { TaskPage } from "@/components/app/academics-ui";

export const Route = createFileRoute("/staff/academics/classwork")({
  head: () => ({
    meta: [{ title: "Class Work — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <TaskPage kind="Class Work" />,
});
