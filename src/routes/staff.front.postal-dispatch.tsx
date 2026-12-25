import { createFileRoute } from "@tanstack/react-router";
import { FrontGate } from "@/components/app/front-ui";
import { PostalPage } from "@/components/app/front-postal";

export const Route = createFileRoute("/staff/front/postal-dispatch")({
  head: () => ({
    meta: [{ title: "Postal Dispatch — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <FrontGate>
      <PostalPage kind="dispatch" />
    </FrontGate>
  ),
});
