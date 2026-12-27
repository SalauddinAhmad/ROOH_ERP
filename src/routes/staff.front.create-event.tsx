import { createFileRoute } from "@tanstack/react-router";
import { FrontGate } from "@/components/app/front-ui";
import { EventsPage } from "@/components/app/front-events";

export const Route = createFileRoute("/staff/front/create-event")({
  head: () => ({
    meta: [{ title: "Create Events — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <FrontGate>
      <EventsPage create />
    </FrontGate>
  ),
});
