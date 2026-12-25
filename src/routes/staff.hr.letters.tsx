import { createFileRoute } from "@tanstack/react-router";
import { LetterPage } from "@/components/app/hr-letters";
import { LETTER_TYPES } from "@/lib/payroll-store";

export const Route = createFileRoute("/staff/hr/letters")({
  head: () => ({
    meta: [{ title: "HR Letters — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <LetterPage
      title="Letters"
      subtitle="Show cause, appointment, confirmation, warning and termination letters."
      kinds={LETTER_TYPES}
    />
  ),
});
