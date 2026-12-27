import { createFileRoute } from "@tanstack/react-router";
import { Card } from "@/components/app/ui";
import { IdCardPair, STAFF_TERMS } from "@/components/app/IdCard";
import { HRPage, useStaffFilter } from "@/components/app/hr-ui";
import { PrintBtn } from "@/components/app/forms";

export const Route = createFileRoute("/staff/hr/id-cards")({
  head: () => ({
    meta: [{ title: "Employee ID Card — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: IdCards,
});

function IdCards() {
  const f = useStaffFilter();
  return (
    <HRPage
      title="Employee ID Card"
      subtitle="Printable staff ID cards."
      action={<PrintBtn label="Print cards" />}
    >
      <div className="print:hidden">
        <Card>{f.ui}</Card>
      </div>
      <div data-no-pad className="grid gap-6 lg:grid-cols-2 print:grid-cols-2 print:gap-4">
        {f.list.map((e) => (
          <IdCardPair
            key={e.id}
            terms={STAFF_TERMS}
            p={{
              id: e.id,
              name: e.name,
              badge: "Employee",
              rows: [
                ["Designation", e.designation],
                ["Department", e.department],
                ["Mobile", e.phone],
                ["Email", e.email],
              ],
            }}
          />
        ))}
      </div>
    </HRPage>
  );
}
