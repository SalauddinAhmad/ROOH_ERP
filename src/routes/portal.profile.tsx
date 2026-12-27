import { createFileRoute } from "@tanstack/react-router";
import { usePortalStudent } from "@/components/app/context";
import { Field, PortalPage } from "@/components/app/portal-ui";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/portal/profile")({
  head: () => ({
    meta: [
      { title: "Profile — ROOH Student Portal" },
      { name: "description", content: "Student basic and contact information." },
    ],
  }),
  component: Profile,
});

function Profile() {
  const s = usePortalStudent();
  const photo = s.photo?.dataUrl || s.photo?.url;
  return (
    <PortalPage title="Student Info">
      <div className="flex items-center gap-4 rounded-3xl border bg-card p-5 shadow-soft">
        {photo ? (
          <img src={photo} alt={s.name} className="size-16 shrink-0 rounded-2xl object-cover" />
        ) : (
          <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-hero text-xl font-bold text-primary-foreground">
            {s.name
              .split(" ")
              .map((p) => p[0])
              .join("")
              .slice(0, 2)}
          </div>
        )}
        <div className="min-w-0">
          <h2 className="truncate text-lg font-bold text-primary">{s.name}</h2>
          <p className="text-sm text-muted-foreground">
            {s.id} · {s.className} · Section {s.section}
          </p>
        </div>
      </div>
      <Tabs defaultValue="basic">
        <TabsList className="grid h-12 w-full grid-cols-2 rounded-2xl">
          <TabsTrigger value="basic" className="rounded-xl">
            Basic Info
          </TabsTrigger>
          <TabsTrigger value="contact" className="rounded-xl">
            Contact Info
          </TabsTrigger>
        </TabsList>
        <TabsContent value="basic">
          <dl className="divide-y rounded-3xl border bg-card px-4 shadow-soft">
            <Field label="Name" value={s.name} />
            <Field label="Class" value={s.className} />
            <Field label="Section" value={s.section} />
            <Field label="Roll" value={s.roll} />
            <Field label="Session" value={s.session} />
            <Field label="Gender" value={s.gender} />
            <Field label="Blood group" value={s.bloodGroup} />
            <Field label="Date of birth" value={s.dob ? fmtDate(s.dob) : ""} />
            <Field label="House" value={s.house} />
            <Field label="Place of birth" value={s.placeOfBirth} />
            <Field label="Nationality" value={s.nationality} />
            <Field label="Religion" value={s.religion} />
            <Field label="Admitted on" value={s.admittedOn ? fmtDate(s.admittedOn) : ""} />
            <Field label="Class teacher" value={s.classTeacher} />
          </dl>
        </TabsContent>
        <TabsContent value="contact">
          <dl className="divide-y rounded-3xl border bg-card px-4 shadow-soft">
            <Field label="Father's name" value={s.father} />
            <Field label="Father's mobile" value={s.fatherPhone} />
            <Field label="Mother's name" value={s.mother} />
            <Field label="Mother's mobile" value={s.motherPhone} />
            <Field label="Local guardian" value={s.guardianName} />
            <Field label="Guardian's mobile" value={s.guardianPhone} />
            <Field label="Address" value={s.address} />
          </dl>
        </TabsContent>
      </Tabs>
    </PortalPage>
  );
}
