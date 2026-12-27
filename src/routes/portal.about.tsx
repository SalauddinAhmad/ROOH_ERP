import { createFileRoute } from "@tanstack/react-router";
import { Brand } from "@/components/app/Brand";
import { PortalPage } from "@/components/app/portal-ui";
import { Card } from "@/components/app/ui";

export const Route = createFileRoute("/portal/about")({
  head: () => ({
    meta: [
      { title: "About ROOH — ROOH Student Portal" },
      { name: "description", content: "About ROOH International School." },
    ],
  }),
  component: () => (
    <PortalPage title="About ROOH School">
      <Card>
        <div className="grid place-items-center gap-5 py-4 text-center">
          <Brand className="h-14" />
          <p className="font-semibold text-primary">Welcome to ROOH School</p>
          <p className="max-w-md text-sm text-muted-foreground">
            An institution that combines Cambridge curriculum with Islamic education. Our aim is to
            provide quality education in English medium while inculcating the teachings of Islam in
            the hearts and minds of our students.
          </p>
          <p className="text-xs text-muted-foreground">
            House 35, Road 05, Sector 13, Uttara, Dhaka
          </p>
        </div>
      </Card>
    </PortalPage>
  ),
});
