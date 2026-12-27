import { createFileRoute } from "@tanstack/react-router";
import { EligibleList } from "@/components/app/EligibleList";

export const Route = createFileRoute("/staff/students/pending")({
  head: () => ({
    meta: [{ title: "Admission Pending — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <EligibleList
      title="Admission Pending"
      subtitle="Eligible applicants who have not been admitted yet."
      onlyPending
    />
  ),
});
