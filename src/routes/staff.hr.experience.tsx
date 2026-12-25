import { createFileRoute } from "@tanstack/react-router";
import { LetterPage } from "@/components/app/hr-letters";

export const Route = createFileRoute("/staff/hr/experience")({
  head: () => ({
    meta: [{ title: "Experience Certificate — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <LetterPage
      title="Experience Certificate"
      subtitle="Experience certificates for current and former staff."
      kinds={["Experience Certificate"] as const}
    />
  ),
});
