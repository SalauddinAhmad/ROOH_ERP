import { createFileRoute } from "@tanstack/react-router";
import { FrontGate } from "@/components/app/front-ui";
import { EventsPage } from "@/components/app/front-events";

export const Route = createFileRoute("/staff/front/events")({
  head: () => ({
    meta: [{ title: "Events List — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <FrontGate>
      <EventsPage />
    </FrontGate>
  ),
});
