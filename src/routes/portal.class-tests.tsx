import { createFileRoute } from "@tanstack/react-router";
import { TaskList } from "@/components/app/portal-tasks";

export const Route = createFileRoute("/portal/class-tests")({
  head: () => ({
    meta: [
      { title: "Class Tests — ROOH Student Portal" },
      { name: "description", content: "Class test topics and marks." },
    ],
  }),
  component: () => <TaskList kind="Class Test" title="Class Tests" />,
});
