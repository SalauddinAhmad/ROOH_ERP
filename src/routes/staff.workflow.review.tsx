import { createFileRoute } from "@tanstack/react-router";
import { ReviewQueuePage } from "@/components/app/workflow-ui";

export const Route = createFileRoute("/staff/workflow/review")({
  head: () => ({
    meta: [{ title: "Review Queue — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <ReviewQueuePage />,
});
