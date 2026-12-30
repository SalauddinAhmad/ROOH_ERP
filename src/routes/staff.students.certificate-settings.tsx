import { createFileRoute } from "@tanstack/react-router";
import type { FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import { Field, FormGrid, SubmitBtn, TextArea, parseForm, v } from "@/components/app/forms";
import { students, useStudents } from "@/lib/student-store";

export const Route = createFileRoute("/staff/students/certificate-settings")({
  head: () => ({
    meta: [{ title: "Certificate Customize — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: CertSettingsPage,
});
const schema = z.object({ title: v.req(80), body: v.req(600), sign1: v.req(40), sign2: v.req(40) });

function CertSettingsPage() {
  const cert = useStudents((s) => s.cert);
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const err = await students.saveCert(d);
    if (err) return void toast.error(err);
    toast.success("Certificate saved");
  };
  return (
    <StudentsPage title="Certificate Customize" subtitle="Wording used on program certificates.">
      <Card>
        <form key={JSON.stringify(cert)} onSubmit={save} className="space-y-4" noValidate>
          <Field label="Title" name="title" required defaultValue={cert.title} />
          <TextArea
            label="Wording — use {name}, {class} and {program}"
            name="body"
            required
            defaultValue={cert.body}
          />
          <FormGrid>
            <Field label="Left signature" name="sign1" required defaultValue={cert.sign1} />
            <Field label="Right signature" name="sign2" required defaultValue={cert.sign2} />
          </FormGrid>
          <SubmitBtn>Save</SubmitBtn>
        </form>
      </Card>
    </StudentsPage>
  );
}
