import { createFileRoute } from "@tanstack/react-router";
import { TaskList } from "@/components/app/portal-tasks";
import { HOMEWORK } from "@/lib/portal-data";

export const Route = createFileRoute("/portal/homework")({
  head: () => ({ meta: [{ title: "Homework — ROOH Student Portal" }, { name: "description", content: "Homework with due dates." }] }),
  component: () => <TaskList kind="Home Work" title="Homework" fallback={HOMEWORK} />,
});
