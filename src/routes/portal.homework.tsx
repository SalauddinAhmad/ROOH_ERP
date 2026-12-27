import { createFileRoute } from "@tanstack/react-router";
import { TaskList } from "@/components/app/portal-tasks";

export const Route = createFileRoute("/portal/homework")({
  head: () => ({
    meta: [
      { title: "Homework — ROOH Student Portal" },
      { name: "description", content: "Homework set by teachers." },
    ],
  }),
  component: () => <TaskList kind="Home Work" title="Homework" />,
});
