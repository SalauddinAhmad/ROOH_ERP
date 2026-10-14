import { createFileRoute } from "@tanstack/react-router";
import { MyDayPage } from "@/components/app/workflow-ui";

export const Route = createFileRoute("/staff/workflow/my-day")({
  head: () => ({ meta: [{ title: "My Day — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <MyDayPage />,
});
