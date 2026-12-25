import { createFileRoute } from "@tanstack/react-router";
import { FrontGate } from "@/components/app/front-ui";
import { PostalPage } from "@/components/app/front-postal";

export const Route = createFileRoute("/staff/front/postal-receive")({
  head: () => ({
    meta: [{ title: "Postal Receive — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <FrontGate>
      <PostalPage kind="receive" />
    </FrontGate>
  ),
});
