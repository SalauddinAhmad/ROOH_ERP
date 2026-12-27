import { createFileRoute } from "@tanstack/react-router";
import { HRPage, ListEditor } from "@/components/app/hr-ui";

export const Route = createFileRoute("/staff/hr/titles")({
  head: () => ({
    meta: [{ title: "Employee Titles — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <HRPage title="Title" subtitle="Employee titles used on staff records and letters.">
      <ListEditor kind="titles" label="Title" />
    </HRPage>
  ),
});
