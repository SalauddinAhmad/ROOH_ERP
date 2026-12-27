import { createFileRoute } from "@tanstack/react-router";
import { TaskList } from "@/components/app/portal-tasks";

export const Route = createFileRoute("/portal/classwork")({
  head: () => ({
    meta: [
      { title: "Class Work — ROOH Student Portal" },
      { name: "description", content: "Class work given in your child's class." },
    ],
  }),
  component: () => <TaskList kind="Class Work" title="Class Work" />,
});
