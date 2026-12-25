import { createFileRoute } from "@tanstack/react-router";
import { PortalPage } from "@/components/app/portal-ui";
import { Card } from "@/components/app/ui";

export const Route = createFileRoute("/portal/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — ROOH Student Portal" },
      { name: "description", content: "How ROOH School handles student and guardian data." },
    ],
  }),
  component: () => (
    <PortalPage title="Privacy Policy">
      <Card>
        <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            Your privacy is important to us. This policy explains how ROOH School collects, uses and
            protects information in the Students & Parents app.
          </p>
          <h2 className="font-semibold text-primary">1. Information we hold</h2>
          <p>
            Student identifiers (name, Student ID), academic records (attendance, assignments,
            results), class schedules, fee records, and guardian contact details provided to the
            school.
          </p>
          <h2 className="font-semibold text-primary">2. How it is used</h2>
          <p>
            Only for school-to-home communication and tracking the student's progress. We do not
            sell or share it with advertisers.
          </p>
          <h2 className="font-semibold text-primary">3. Storage</h2>
          <p>
            Data is stored on the school's own server and is visible only to the student's guardians
            and authorised staff.
          </p>
          <h2 className="font-semibold text-primary">4. Contact</h2>
          <p>
            For questions, contact the school office at House 35, Road 05, Sector 13, Uttara, Dhaka.
          </p>
        </div>
      </Card>
    </PortalPage>
  ),
});
