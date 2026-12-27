import { createFileRoute } from "@tanstack/react-router";
import { HRPage, ListEditor } from "@/components/app/hr-ui";

export const Route = createFileRoute("/staff/hr/designations")({
  head: () => ({
    meta: [{ title: "Designations — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <HRPage title="Designation" subtitle="Job designations for every employee.">
      <ListEditor kind="designations" label="Designation" />
    </HRPage>
  ),
});
