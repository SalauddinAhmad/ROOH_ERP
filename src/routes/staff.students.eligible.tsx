import { createFileRoute } from "@tanstack/react-router";
import { EligibleList } from "@/components/app/EligibleList";

export const Route = createFileRoute("/staff/students/eligible")({
  head: () => ({
    meta: [{ title: "Eligible Student — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <EligibleList
      title="Eligible Student"
      subtitle="Applicants who passed the admission test."
      onlyPending={false}
    />
  ),
});
