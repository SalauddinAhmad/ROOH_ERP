import { createFileRoute } from "@tanstack/react-router";
import { LetterPage } from "@/components/app/hr-letters";
import { NOC_TYPES } from "@/lib/payroll-store";

export const Route = createFileRoute("/staff/hr/noc")({
  head: () => ({
    meta: [{ title: "NOC Letter — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <LetterPage
      title="NOC Letter"
      subtitle="No-objection certificates (general, medical, abroad)."
      kinds={NOC_TYPES}
      withStart
    />
  ),
});
